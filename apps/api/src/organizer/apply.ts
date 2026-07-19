import { prisma, type Prisma } from "@smokey/db";
import { defaultGuildSettings, GuildSettingsSchema } from "@smokey/shared";
import {
  addRole,
  createChannel,
  createRole,
  getGuild,
  getGuildChannels,
  getGuildRoles,
  listGuildMembers,
  modifyChannel,
  type DiscordChannel,
  type DiscordMember,
  type DiscordRole,
} from "../lib/bot-discord.js";
import type { ServerTemplate, TemplateChannel } from "./templates.js";

const VIEW_CHANNEL = 1n << 10n;
const SEND_MESSAGES = 1n << 11n;
const CONNECT = 1n << 20n;
const SPEAK = 1n << 21n;

export type Snapshot = {
  takenAt: string;
  guildId: string;
  channels: DiscordChannel[];
  roles: DiscordRole[];
};

export type ApplyPlan = {
  templateId: string;
  createRoles: { key: string; name: string }[];
  createChannels: { key: string; name: string; type: string }[];
  /** Template slots that already exist by name — we keep/use these */
  reuseRoles: { key: string; name: string; existingId: string }[];
  reuseChannels: { key: string; name: string; type: string; existingId: string }[];
  /** Existing channels not in the template — left untouched unless archive is on */
  keepAsIsChannels: { id: string; name: string; type: string }[];
  roleMappingSuggestions: { oldRoleId: string; oldName: string; templateKey: string | null }[];
  archiveOldChannels: boolean;
};

function channelTypeLabel(type: number): string {
  if (type === 4) return "category";
  if (type === 2) return "voice";
  if (type === 0 || type === 5) return "text";
  return `other(${type})`;
}

export function buildPlan(
  template: ServerTemplate,
  snapshot: Snapshot,
  archiveOldChannels: boolean,
): ApplyPlan {
  const rolesByName = new Map(
    snapshot.roles.map((r) => [r.name.toLowerCase(), r] as const),
  );
  const channelsByName = new Map(
    snapshot.channels.map((c) => [c.name.toLowerCase(), c] as const),
  );

  const createRoles: ApplyPlan["createRoles"] = [];
  const reuseRoles: ApplyPlan["reuseRoles"] = [];
  for (const r of template.roles) {
    const existing = findRoleByAliases(r.name, rolesByName);
    if (existing) reuseRoles.push({ key: r.key, name: r.name, existingId: existing.id });
    else createRoles.push({ key: r.key, name: r.name });
  }

  const createChannels: ApplyPlan["createChannels"] = [];
  const reuseChannels: ApplyPlan["reuseChannels"] = [];
  const reusedChannelIds = new Set<string>();
  for (const c of template.channels) {
    const existing = findChannelByAliases(c.name, channelsByName);
    if (existing) {
      reusedChannelIds.add(existing.id);
      reuseChannels.push({
        key: c.key,
        name: `${c.name}${existing.name.toLowerCase() !== c.name.toLowerCase() ? ` (as #${existing.name})` : ""}`,
        type: c.type,
        existingId: existing.id,
      });
    } else {
      createChannels.push({ key: c.key, name: c.name, type: c.type });
    }
  }

  const templateNames = new Set(
    template.channels.flatMap((c) => channelNameAliases(c.name)),
  );
  const keepAsIsChannels = snapshot.channels
    .filter((c) => !reusedChannelIds.has(c.id))
    .filter((c) => !templateNames.has(c.name.toLowerCase()))
    .filter((c) => !c.name.startsWith("z-archive-"))
    .map((c) => ({
      id: c.id,
      name: c.name,
      type: channelTypeLabel(c.type),
    }));

  const roleMappingSuggestions = snapshot.roles
    .filter((r) => r.name !== "@everyone" && !r.managed)
    .map((r) => {
      const lower = r.name.toLowerCase();
      const has = (key: string) => template.roles.some((x) => x.key === key);
      let templateKey: string | null = null;

      // Owner is exact-name only — never map Judge/Admin → Owner
      if (/^owners?$/.test(lower) && has("owner")) templateKey = "owner";
      else if (/^judges?$/.test(lower) && has("judges")) templateKey = "judges";
      else if (/^judges?$/.test(lower) && has("judge")) templateKey = "judge";
      else if (/solicitor/.test(lower) && has("solicitors")) templateKey = "solicitors";
      else if (/^(deejay|dj)$/.test(lower) && has("deejay")) templateKey = "deejay";
      else if (/peasant|very\s*smart|server\s*developer/.test(lower)) {
        templateKey = null; // leave alone / skip
      } else if (/^(admin|moderator|mod|staff)$/.test(lower)) {
        if (has("judges")) templateKey = "judges";
        else if (has("admin")) templateKey = "admin";
        else if (has("mod")) templateKey = "mod";
      } else if (/friend|homie|gamer/.test(lower) && has("friends")) {
        templateKey = "friends";
      } else if (/^(member|people)$/.test(lower) && has("member")) {
        templateKey = "member";
      }

      return { oldRoleId: r.id, oldName: r.name, templateKey };
    });

  return {
    templateId: template.id,
    createRoles,
    createChannels,
    reuseRoles,
    reuseChannels,
    keepAsIsChannels,
    roleMappingSuggestions,
    archiveOldChannels,
  };
}

export async function applyTemplate(options: {
  guildId: string;
  template: ServerTemplate;
  archiveOldChannels: boolean;
  roleMapping: Record<string, string>;
  actorId: string;
}) {
  const { guildId, template, archiveOldChannels, roleMapping, actorId } = options;
  const log: string[] = [];
  const guildInfo = await getGuild(guildId);

  const roles = await getGuildRoles(guildId);
  const roleIdByKey = new Map<string, string>();

  const rolesByNameLive = new Map(roles.map((r) => [r.name.toLowerCase(), r] as const));
  for (const tr of template.roles) {
    const existing = findRoleByAliases(tr.name, rolesByNameLive);
    if (existing) {
      roleIdByKey.set(tr.key, existing.id);
      log.push(`role.exists:${tr.name}`);
      continue;
    }
    const created = await createRole(guildId, {
      name: tr.name,
      color: tr.color,
      hoist: tr.hoist ?? false,
      mentionable: tr.mentionable ?? false,
      permissions: tr.permissions ?? "0",
    });
    roleIdByKey.set(tr.key, created.id);
    log.push(`role.created:${tr.name}`);
    await sleep(350);
  }

  // Give Owner role to Discord server owner (display + hierarchy)
  const ownerRoleId = roleIdByKey.get("owner");
  if (ownerRoleId && guildInfo.owner_id) {
    await addRole(guildId, guildInfo.owner_id, ownerRoleId, "Server organizer: Owner role").catch(
      () => null,
    );
    log.push(`owner.roleAssigned:${guildInfo.owner_id}`);
  }

  const channels = await getGuildChannels(guildId);
  const channelIdByKey = new Map<string, string>();

  const channelsByNameLive = new Map(
    channels.map((c) => [c.name.toLowerCase(), c] as const),
  );
  for (const tc of template.channels.filter((c) => c.type === "category")) {
    const existing = findChannelByAliases(tc.name, channelsByNameLive, 4);
    if (existing) {
      channelIdByKey.set(tc.key, existing.id);
      log.push(`category.reuse:${tc.name}`);
      continue;
    }
    const created = await createChannel(guildId, {
      name: tc.name,
      type: 4,
      permission_overwrites: buildOverwrites(tc, roleIdByKey, guildId),
    });
    channelIdByKey.set(tc.key, created.id);
    log.push(`category.created:${tc.name}`);
    await sleep(350);
  }

  for (const tc of template.channels.filter((c) => c.type !== "category")) {
    const type = tc.type === "voice" ? 2 : 0;
    const existing = findChannelByAliases(tc.name, channelsByNameLive, type);
    if (existing) {
      channelIdByKey.set(tc.key, existing.id);
      log.push(`channel.reuse:${tc.name}`);
      continue;
    }
    const parentId = tc.parentKey ? channelIdByKey.get(tc.parentKey) : undefined;
    const created = await createChannel(guildId, {
      name: tc.name,
      type,
      parent_id: parentId,
      topic: tc.topic,
      permission_overwrites: buildOverwrites(tc, roleIdByKey, guildId),
    });
    channelIdByKey.set(tc.key, created.id);
    log.push(`channel.created:${tc.name}`);
    await sleep(350);
  }

  const members = await fetchAllMembers(guildId);
  let mapped = 0;
  for (const member of members) {
    if (!member.user || member.user.bot) continue;
    const keys = new Set<string>();
    for (const roleId of member.roles) {
      const mappedKey = roleMapping[roleId];
      if (mappedKey) keys.add(mappedKey);
    }
    for (const key of keys) {
      // Owner role is only for the Discord server owner — never mass-assign
      if (key === "owner" && member.user.id !== guildInfo.owner_id) continue;
      const newRoleId = roleIdByKey.get(key);
      if (!newRoleId || member.roles.includes(newRoleId)) continue;
      await addRole(guildId, member.user.id, newRoleId, "Server organizer role mapping").catch(
        () => null,
      );
      mapped += 1;
      await sleep(250);
    }
  }
  log.push(`members.mapped:${mapped}`);

  if (archiveOldChannels) {
    const templateNames = new Set(
      template.channels.flatMap((c) => channelNameAliases(c.name)),
    );
    const fresh = await getGuildChannels(guildId);
    let archived = 0;
    for (const ch of fresh) {
      if (ch.type === 4) continue;
      if (templateNames.has(ch.name.toLowerCase())) continue;
      if (channelIdByKey && [...channelIdByKey.values()].includes(ch.id)) continue;
      if (ch.name.startsWith("z-archive-")) continue;
      await modifyChannel(
        ch.id,
        { name: `z-archive-${ch.name}`.slice(0, 100) },
        "Server organizer archive — history kept, reopen anytime",
      ).catch(() => null);
      archived += 1;
      await sleep(300);
    }
    log.push(`channels.archived:${archived}`);
  }

  // Wire bot settings:
  // #welcome = join greetings only
  // #server-logs (or owner-chat) = role updates / nicknames / mod noise
  const welcomeId =
    channelIdByKey.get("welcome") ?? channelIdByKey.get("joins");
  const logsId =
    channelIdByKey.get("server-logs") ??
    channelIdByKey.get("owner-chat") ??
    channelIdByKey.get("admin-logs") ??
    channelIdByKey.get("mod-logs");
  const ownerRoleId2 = roleIdByKey.get("owner");
  const judgesRoleId =
    roleIdByKey.get("judges") ?? roleIdByKey.get("judge");
  const staffRoleId =
    judgesRoleId ??
    roleIdByKey.get("admin") ??
    roleIdByKey.get("mod");

  const guildRow = await prisma.guild.upsert({
    where: { id: guildId },
    create: { id: guildId, settings: defaultGuildSettings() as Prisma.InputJsonValue },
    update: {},
  });
  const current = GuildSettingsSchema.parse(guildRow.settings ?? {});
  // If member logs were wrongly pointed at welcome, move them to the logs channel
  const memberLogWasWelcome =
    current.memberLogChannelId &&
    welcomeId &&
    current.memberLogChannelId === welcomeId;

  const next = GuildSettingsSchema.parse({
    ...current,
    welcomeEnabled: Boolean(welcomeId ?? current.welcomeChannelId),
    welcomeChannelId: welcomeId ?? current.welcomeChannelId,
    autoRoleId: null,
    modLogChannelId: logsId ?? current.modLogChannelId,
    messageLogChannelId: logsId ?? current.messageLogChannelId,
    // Never keep role-update logs on #welcome
    memberLogChannelId: logsId ?? (memberLogWasWelcome ? null : current.memberLogChannelId),
    raidAlertChannelId: logsId ?? current.raidAlertChannelId,
    modAlertRoleId: staffRoleId ?? current.modAlertRoleId,
  });
  await prisma.guild.update({
    where: { id: guildId },
    data: { settings: next as Prisma.InputJsonValue },
  });
  log.push("settings.wired");

  if (ownerRoleId2) {
    await prisma.staffRole.upsert({
      where: { guildId_roleId: { guildId, roleId: ownerRoleId2 } },
      create: { guildId, roleId: ownerRoleId2, rank: 50 },
      update: { rank: 50 },
    });
  }
  if (judgesRoleId) {
    await prisma.staffRole.upsert({
      where: { guildId_roleId: { guildId, roleId: judgesRoleId } },
      create: { guildId, roleId: judgesRoleId, rank: 40 },
      update: { rank: 40 },
    });
  }

  await prisma.modLog.create({
    data: {
      guildId,
      eventType: "organizer.apply",
      actorId,
      payload: { templateId: template.id, log },
    },
  });

  return { ok: true, log, roleIdByKey: Object.fromEntries(roleIdByKey) };
}

function buildOverwrites(
  tc: TemplateChannel,
  roleIdByKey: Map<string, string>,
  everyoneId: string,
) {
  const isVoice = tc.type === "voice";
  const viewAllow = isVoice ? VIEW_CHANNEL | CONNECT | SPEAK : VIEW_CHANNEL | SEND_MESSAGES;
  const viewOnly = VIEW_CHANNEL;

  // Restricted access list (staff / gamers / etc.)
  if (tc.access?.length) {
    const overwrites: Array<{ id: string; type: number; allow: string; deny: string }> = [
      { id: everyoneId, type: 0, allow: "0", deny: VIEW_CHANNEL.toString() },
    ];
    for (const key of tc.access) {
      const id = roleIdByKey.get(key);
      if (!id) continue;
      overwrites.push({ id, type: 0, allow: viewAllow.toString(), deny: "0" });
    }
    return overwrites;
  }

  // Everyone can view; only listed roles can send (announcements)
  if (tc.sendAccess?.length && !isVoice) {
    const overwrites: Array<{ id: string; type: number; allow: string; deny: string }> = [
      {
        id: everyoneId,
        type: 0,
        allow: viewOnly.toString(),
        deny: SEND_MESSAGES.toString(),
      },
    ];
    for (const key of tc.sendAccess) {
      const id = roleIdByKey.get(key);
      if (!id) continue;
      overwrites.push({
        id,
        type: 0,
        allow: (VIEW_CHANNEL | SEND_MESSAGES).toString(),
        deny: "0",
      });
    }
    return overwrites;
  }

  return [];
}

async function fetchAllMembers(guildId: string): Promise<DiscordMember[]> {
  const members: DiscordMember[] = [];
  let after: string | undefined;
  for (let i = 0; i < 20; i++) {
    const batch = await listGuildMembers(guildId, after);
    if (!batch.length) break;
    members.push(...batch);
    after = batch[batch.length - 1]?.user?.id;
    if (batch.length < 1000) break;
    await sleep(400);
  }
  return members;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Names that count as the same channel/role when reusing. */
function channelNameAliases(canonical: string): string[] {
  const n = canonical.toLowerCase();
  const map: Record<string, string[]> = {
    music: ["music", "music-box", "musicbox", "music-commands"],
    "music-commands": ["music-commands", "music", "music-box", "musicbox"],
    "music-box": ["music", "music-box", "musicbox", "music-commands"],
    "game-updates": ["game-updates", "game-announcements", "steam-updates"],
    "cod-class-setups": ["cod-class-setups", "cod-classes", "call-of-duty-classes"],
    "arena-breakout-builds": [
      "arena-breakout-builds",
      "arena-breakout",
      "abi-builds",
    ],
    "owner-chat": ["owner-chat", "owner", "owners"],
    "server-logs": ["server-logs", "logs", "mod-logs", "admin-logs"],
    welcome: ["welcome", "joins"],
    afk: ["afk", "afk-channel"],
    general: ["general", "chat"],
    clips: ["clips", "clip"],
  };
  return map[n] ?? [n];
}

function roleNameAliases(canonical: string): string[] {
  const n = canonical.toLowerCase();
  const map: Record<string, string[]> = {
    owner: ["owner", "owners"],
    judge: ["judge", "judges"],
    judges: ["judge", "judges"],
    solicitors: ["solicitors", "solicitor"],
    deejay: ["deejay", "dj", "dee-jay"],
  };
  return map[n] ?? [n];
}

function findChannelByAliases(
  canonical: string,
  byName: Map<string, DiscordChannel>,
  type?: number,
): DiscordChannel | undefined {
  for (const alias of channelNameAliases(canonical)) {
    const hit = byName.get(alias);
    if (!hit) continue;
    if (type !== undefined && hit.type !== type) continue;
    return hit;
  }
  return undefined;
}

function findRoleByAliases(
  canonical: string,
  byName: Map<string, DiscordRole>,
): DiscordRole | undefined {
  for (const alias of roleNameAliases(canonical)) {
    const hit = byName.get(alias);
    if (hit) return hit;
  }
  return undefined;
}
