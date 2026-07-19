import { prisma, type Prisma } from "@smokey/db";
import type { CaseType } from "@smokey/shared";
import { GuildSettingsSchema, defaultGuildSettings } from "@smokey/shared";
import { broadcast } from "../ws.js";

async function nextCaseNumber(guildId: string): Promise<number> {
  const last = await prisma.case.findFirst({
    where: { guildId },
    orderBy: { caseNumber: "desc" },
    select: { caseNumber: true },
  });
  return (last?.caseNumber ?? 0) + 1;
}

export async function createModCase(input: {
  guildId: string;
  targetId: string;
  moderatorId: string;
  type: CaseType;
  reason: string;
  durationSeconds?: number;
}) {
  await prisma.guild.upsert({
    where: { id: input.guildId },
    create: {
      id: input.guildId,
      settings: defaultGuildSettings() as Prisma.InputJsonValue,
    },
    update: {},
  });

  const guild = await prisma.guild.findUnique({ where: { id: input.guildId } });
  const settings = GuildSettingsSchema.parse(guild?.settings ?? {});
  const caseNumber = await nextCaseNumber(input.guildId);

  const created = await prisma.case.create({
    data: {
      guildId: input.guildId,
      caseNumber,
      targetId: input.targetId,
      moderatorId: input.moderatorId,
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
        guildId: input.guildId,
        caseId: created.id,
        targetId: input.targetId,
        reason: input.reason,
        expiresAt,
      },
    });
  }

  if (input.type === "TIMEOUT" || input.type === "BAN") {
    await prisma.punishment.create({
      data: {
        guildId: input.guildId,
        caseId: created.id,
        targetId: input.targetId,
        type: input.type === "TIMEOUT" ? "TIMEOUT" : "BAN",
        expiresAt: input.durationSeconds
          ? new Date(Date.now() + input.durationSeconds * 1000)
          : null,
        active: true,
      },
    });
  }

  await prisma.modLog.create({
    data: {
      guildId: input.guildId,
      eventType: `dashboard.${input.type.toLowerCase()}`,
      actorId: input.moderatorId,
      targetId: input.targetId,
      payload: {
        caseNumber,
        reason: input.reason,
        durationSeconds: input.durationSeconds ?? null,
      },
    },
  });

  broadcast({
    type: "case.created",
    payload: { guildId: input.guildId, caseNumber, type: input.type },
  });

  return created;
}
