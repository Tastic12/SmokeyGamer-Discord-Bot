import { prisma, type Prisma } from "@smokey/db";
import {
  GuildSettings,
  StaffRank,
  defaultGuildSettings,
  GuildSettingsSchema,
  highestRank,
} from "@smokey/shared";
import type { GuildMember } from "discord.js";
import { redis } from "./redis.js";

const CACHE_TTL = 60;

export async function ensureGuild(guildId: string, name?: string | null) {
  return prisma.guild.upsert({
    where: { id: guildId },
    create: {
      id: guildId,
      name: name ?? null,
      settings: defaultGuildSettings() as Prisma.InputJsonValue,
    },
    update: name ? { name } : {},
  });
}

export async function getGuildSettings(guildId: string): Promise<GuildSettings> {
  const cacheKey = `guild:settings:${guildId}`;
  const cached = await redis.get(cacheKey);
  if (cached) {
    return GuildSettingsSchema.parse(JSON.parse(cached));
  }

  const guild = await ensureGuild(guildId);
  const settings = GuildSettingsSchema.parse(guild.settings ?? {});
  await redis.setex(cacheKey, CACHE_TTL, JSON.stringify(settings));
  return settings;
}

export async function updateGuildSettings(
  guildId: string,
  patch: Partial<GuildSettings>,
): Promise<GuildSettings> {
  const current = await getGuildSettings(guildId);
  const next = GuildSettingsSchema.parse({ ...current, ...patch });
  await prisma.guild.update({
    where: { id: guildId },
    data: { settings: next as Prisma.InputJsonValue },
  });
  await redis.del(`guild:settings:${guildId}`);
  return next;
}

export async function getMemberRank(member: GuildMember): Promise<StaffRank | null> {
  if (member.id === member.guild.ownerId) {
    return StaffRank.Owner;
  }
  if (member.permissions.has("Administrator")) {
    return StaffRank.Administrator;
  }

  const cacheKey = `guild:staffroles:${member.guild.id}`;
  let roleMap: Record<string, number>;
  const cached = await redis.get(cacheKey);
  if (cached) {
    roleMap = JSON.parse(cached) as Record<string, number>;
  } else {
    const roles = await prisma.staffRole.findMany({ where: { guildId: member.guild.id } });
    roleMap = Object.fromEntries(roles.map((r) => [r.roleId, r.rank]));
    await redis.setex(cacheKey, CACHE_TTL, JSON.stringify(roleMap));
  }

  const ranks: StaffRank[] = [];
  for (const role of member.roles.cache.values()) {
    const rank = roleMap[role.id];
    if (rank != null) ranks.push(rank as StaffRank);
  }
  return highestRank(ranks);
}

export async function invalidateStaffRoleCache(guildId: string): Promise<void> {
  await redis.del(`guild:staffroles:${guildId}`);
}
