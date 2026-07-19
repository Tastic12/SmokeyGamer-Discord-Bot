import { prisma } from "@smokey/db";
import type { GuildSettings } from "@smokey/shared";
import type { Message, GuildMember } from "discord.js";
import { redis } from "../../../lib/redis.js";
import {
  applyDiscordAction,
  createCase,
  getEscalationAction,
} from "../../../services/moderation.js";
import { caseEmbed, sendLogEmbed, writeModLog } from "../../../services/logging.js";
import { saveEvidenceFromMessage } from "../../../services/evidence.js";
import { logger } from "../../../lib/logger.js";

const INVITE_REGEX = /(discord\.gg\/|discord(?:app)?\.com\/invite\/)/i;
const URL_REGEX = /https?:\/\/[^\s<]+/gi;
const SCAM_PATTERNS = [
  /free\s*nitro/i,
  /steam\s*gift/i,
  /discord\s*nitro\s*free/i,
  /@everyone.*http/i,
  /claim\s*your\s*prize/i,
  /airdrop/i,
  /wallet\s*connect/i,
];

export type AutomodHit = {
  rule: string;
  reason: string;
  deleteMessage?: boolean;
  escalate?: boolean;
};

export async function evaluateMessage(
  message: Message,
  settings: GuildSettings,
): Promise<AutomodHit | null> {
  if (!settings.automodEnabled) return null;
  if (!message.guild || message.author.bot) return null;
  if (settings.exemptChannelIds.includes(message.channelId)) return null;

  const member = message.member;
  if (member && settings.exemptRoleIds.some((id) => member.roles.cache.has(id))) {
    return null;
  }

  const content = message.content ?? "";

  if (settings.blockInvites && INVITE_REGEX.test(content)) {
    return { rule: "invite", reason: "Discord invite link detected", deleteMessage: true, escalate: true };
  }

  if (settings.blockScams && SCAM_PATTERNS.some((p) => p.test(content))) {
    return { rule: "scam", reason: "Suspected scam / phishing content", deleteMessage: true, escalate: true };
  }

  const mentionCount =
    message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 1 : 0);
  if (mentionCount > settings.maxMentions) {
    return {
      rule: "mention_spam",
      reason: `Excessive mentions (${mentionCount})`,
      deleteMessage: true,
      escalate: true,
    };
  }

  const emojiMatches = content.match(/<a?:\w+:\d+>|[\u{1F300}-\u{1FAFF}]/gu) ?? [];
  if (emojiMatches.length > settings.maxEmojis) {
    return {
      rule: "emoji_spam",
      reason: `Emoji spam (${emojiMatches.length})`,
      deleteMessage: true,
      escalate: true,
    };
  }

  if (message.stickers.size >= 3) {
    return { rule: "sticker_spam", reason: "Sticker spam", deleteMessage: true, escalate: true };
  }

  if (/(.)\1{9,}/.test(content)) {
    return { rule: "char_spam", reason: "Character spam", deleteMessage: true, escalate: true };
  }

  const flood = await checkFlood(message, settings);
  if (flood) return flood;

  const duplicate = await checkDuplicate(message, settings);
  if (duplicate) return duplicate;

  if (message.attachments.size >= 4) {
    return { rule: "image_spam", reason: "Too many attachments", deleteMessage: true, escalate: true };
  }

  const filterHit = await checkFilters(message.guild.id, content);
  if (filterHit) return filterHit;

  const urls = content.match(URL_REGEX) ?? [];
  if (urls.length) {
    const domainHit = await checkDomainFilters(message.guild.id, urls);
    if (domainHit) return domainHit;
  }

  return null;
}

async function checkFlood(message: Message, settings: GuildSettings): Promise<AutomodHit | null> {
  const key = `automod:flood:${message.guildId}:${message.author.id}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, settings.spamFloodWindowSeconds);
  }
  if (count > settings.spamFloodCount) {
    return {
      rule: "flood",
      reason: `Message flood (${count}/${settings.spamFloodWindowSeconds}s)`,
      deleteMessage: true,
      escalate: true,
    };
  }
  return null;
}

async function checkDuplicate(message: Message, settings: GuildSettings): Promise<AutomodHit | null> {
  const normalized = (message.content ?? "").trim().toLowerCase();
  if (normalized.length < 3) return null;
  const key = `automod:dup:${message.guildId}:${message.author.id}`;
  const prev = await redis.lrange(key, 0, settings.spamDuplicateThreshold - 1);
  await redis.lpush(key, normalized);
  await redis.ltrim(key, 0, settings.spamDuplicateThreshold);
  await redis.expire(key, 30);
  const same = prev.filter((p: string) => p === normalized).length + 1;
  if (same >= settings.spamDuplicateThreshold) {
    return {
      rule: "duplicate",
      reason: "Duplicate message spam",
      deleteMessage: true,
      escalate: true,
    };
  }
  return null;
}

async function checkFilters(guildId: string, content: string): Promise<AutomodHit | null> {
  const filters = await prisma.filterList.findMany({
    where: { guildId, enabled: true, type: { in: ["WORD", "PHRASE", "REGEX"] } },
  });
  const lower = content.toLowerCase();

  for (const filter of filters) {
    if (filter.type === "WORD") {
      const re = new RegExp(`\\b${escapeRegex(filter.pattern)}\\b`, "i");
      if (re.test(content)) {
        return { rule: "word_filter", reason: `Blocked word matched`, deleteMessage: true, escalate: true };
      }
    }
    if (filter.type === "PHRASE" && lower.includes(filter.pattern.toLowerCase())) {
      return { rule: "phrase_filter", reason: `Blocked phrase matched`, deleteMessage: true, escalate: true };
    }
    if (filter.type === "REGEX") {
      try {
        if (new RegExp(filter.pattern, "i").test(content)) {
          return { rule: "regex_filter", reason: `Regex filter matched`, deleteMessage: true, escalate: true };
        }
      } catch {
        logger.warn({ pattern: filter.pattern }, "Invalid regex filter");
      }
    }
  }
  return null;
}

async function checkDomainFilters(guildId: string, urls: string[]): Promise<AutomodHit | null> {
  const domains = await prisma.filterList.findMany({
    where: { guildId, enabled: true, type: "DOMAIN" },
  });
  if (!domains.length) return null;

  for (const url of urls) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (domains.some((d) => host === d.pattern.toLowerCase() || host.endsWith(`.${d.pattern.toLowerCase()}`))) {
        return { rule: "domain_filter", reason: `Blocked domain: ${host}`, deleteMessage: true, escalate: true };
      }
    } catch {
      // ignore bad urls
    }
  }
  return null;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function enforceAutomod(message: Message, hit: AutomodHit, member: GuildMember) {
  if (hit.deleteMessage) {
    await message.delete().catch(() => null);
  }

  await writeModLog({
    guildId: message.guildId!,
    eventType: `automod.${hit.rule}`,
    actorId: message.client.user?.id,
    targetId: message.author.id,
    channelId: message.channelId,
    payload: { reason: hit.reason, content: message.content?.slice(0, 500) },
  });

  await saveEvidenceFromMessage(message).catch(() => null);

  if (!hit.escalate) return;

  const { step } = await getEscalationAction(message.guildId!, message.author.id);
  const action = step?.action ?? "WARN";
  const reason = `AutoMod (${hit.rule}): ${hit.reason}`;
  const botUser = message.client.user!;

  // Always record a warning so escalation progresses.
  const warnCase = await createCase({
    guild: message.guild!,
    target: member,
    moderator: botUser,
    type: "WARN",
    reason,
    evidenceMessage: message,
  });

  let caseNumber = warnCase.caseNumber;
  if (action !== "WARN" && member.moderatable) {
    await applyDiscordAction({
      guild: message.guild!,
      target: member,
      type: action,
      reason,
      durationSeconds: step?.durationSeconds,
    }).catch((err) => logger.warn({ err }, "Failed automod action"));

    const punishCase = await createCase({
      guild: message.guild!,
      target: member,
      moderator: botUser,
      type: action,
      reason,
      durationSeconds: step?.durationSeconds,
    });
    caseNumber = punishCase.caseNumber;
  }

  const embed = caseEmbed({
    title: `AutoMod: ${hit.rule}`,
    caseNumber,
    targetId: message.author.id,
    moderatorId: botUser.id,
    reason: `${reason}${action !== "WARN" ? ` → ${action}` : ""}`,
    color: 0x9b59b6,
  });
  await sendLogEmbed(message.guild!, "modLogChannelId", embed);
}
