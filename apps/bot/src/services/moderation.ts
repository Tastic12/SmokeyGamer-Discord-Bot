import { prisma } from "@smokey/db";
import {
  CaseType,
  GuildSettings,
  defaultGuildSettings,
  GuildSettingsSchema,
} from "@smokey/shared";
import {
  Guild,
  GuildMember,
  User,
  EmbedBuilder,
  Colors,
} from "discord.js";
import { getGuildSettings } from "../lib/guild-config.js";
import { saveEvidenceFromMessage } from "./evidence.js";
import { writeModLog } from "./logging.js";
import type { Message } from "discord.js";

export interface CreateCaseInput {
  guild: Guild;
  target: User | GuildMember;
  moderator: User;
  type: CaseType;
  reason: string;
  durationSeconds?: number;
  evidenceMessage?: Message | null;
  staffNote?: string;
}

async function nextCaseNumber(guildId: string): Promise<number> {
  const last = await prisma.case.findFirst({
    where: { guildId },
    orderBy: { caseNumber: "desc" },
    select: { caseNumber: true },
  });
  return (last?.caseNumber ?? 0) + 1;
}

export async function createCase(input: CreateCaseInput) {
  const settings = await getGuildSettings(input.guild.id);
  const targetId = "user" in input.target ? input.target.id : input.target.id;
  const caseNumber = await nextCaseNumber(input.guild.id);

  const created = await prisma.case.create({
    data: {
      guildId: input.guild.id,
      caseNumber,
      targetId,
      moderatorId: input.moderator.id,
      type: input.type,
      reason: input.reason,
      status: "OPEN",
    },
  });

  if (input.type === "WARN") {
    const expiresAt =
      settings.warningExpiryDays != null
        ? new Date(Date.now() + settings.warningExpiryDays * 24 * 60 * 60 * 1000)
        : null;
    await prisma.warning.create({
      data: {
        guildId: input.guild.id,
        caseId: created.id,
        targetId,
        reason: input.reason,
        expiresAt,
      },
    });
  }

  if (input.type === "TIMEOUT" || input.type === "BAN") {
    await prisma.punishment.create({
      data: {
        guildId: input.guild.id,
        caseId: created.id,
        targetId,
        type: input.type === "TIMEOUT" ? "TIMEOUT" : "BAN",
        expiresAt: input.durationSeconds
          ? new Date(Date.now() + input.durationSeconds * 1000)
          : null,
        active: true,
      },
    });
  }

  if (input.evidenceMessage) {
    await saveEvidenceFromMessage(input.evidenceMessage, created.id);
  }

  if (input.staffNote) {
    await prisma.staffNote.create({
      data: {
        guildId: input.guild.id,
        caseId: created.id,
        targetId,
        authorId: input.moderator.id,
        content: input.staffNote,
        noteType: "INTERNAL",
      },
    });
  }

  await writeModLog({
    guildId: input.guild.id,
    eventType: `case.${input.type.toLowerCase()}`,
    actorId: input.moderator.id,
    targetId,
    payload: {
      caseNumber,
      reason: input.reason,
      durationSeconds: input.durationSeconds ?? null,
    },
  });

  if (settings.dmOnPunish) {
    await dmUser(input.target, input.guild, created.caseNumber, input.type, input.reason);
  }

  return created;
}

async function dmUser(
  target: User | GuildMember,
  guild: Guild,
  caseNumber: number,
  type: CaseType,
  reason: string,
) {
  const user = "user" in target ? target.user : target;
  try {
    const embed = new EmbedBuilder()
      .setColor(Colors.Orange)
      .setTitle(`Moderation action in ${guild.name}`)
      .addFields(
        { name: "Action", value: type, inline: true },
        { name: "Case", value: `#${caseNumber}`, inline: true },
        { name: "Reason", value: reason.slice(0, 1000) },
      )
      .setTimestamp();
    await user.send({ embeds: [embed] });
  } catch {
    // DMs closed
  }
}

export async function countActiveWarnings(guildId: string, targetId: string): Promise<number> {
  return prisma.warning.count({
    where: { guildId, targetId, active: true },
  });
}

export async function getEscalationAction(guildId: string, targetId: string) {
  const settings = await getGuildSettings(guildId);
  const count = await countActiveWarnings(guildId, targetId);
  const nextOffense = count + 1;
  const step =
    settings.escalation.find((s) => s.offense === nextOffense) ??
    settings.escalation[settings.escalation.length - 1];
  return { nextOffense, step, settings };
}

export async function applyDiscordAction(options: {
  guild: Guild;
  target: GuildMember;
  type: "TIMEOUT" | "KICK" | "BAN" | "WARN";
  reason: string;
  durationSeconds?: number;
}): Promise<void> {
  const { guild, target, type, reason, durationSeconds } = options;
  switch (type) {
    case "WARN":
      break;
    case "TIMEOUT": {
      const ms = (durationSeconds ?? 3600) * 1000;
      await target.timeout(Math.min(ms, 28 * 24 * 60 * 60 * 1000), reason);
      break;
    }
    case "KICK":
      await target.kick(reason);
      break;
    case "BAN":
      await guild.members.ban(target.id, { reason, deleteMessageSeconds: 0 });
      break;
  }
}

export function parseDuration(input: string | null | undefined): number | undefined {
  if (!input) return undefined;
  const match = /^(\d+)(s|m|h|d)$/i.exec(input.trim());
  if (!match) return undefined;
  const n = Number(match[1]);
  const unit = match[2]!.toLowerCase();
  const mult = unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86400;
  return n * mult;
}

export function formatSettings(raw: unknown): GuildSettings {
  return GuildSettingsSchema.parse(raw ?? defaultGuildSettings());
}
