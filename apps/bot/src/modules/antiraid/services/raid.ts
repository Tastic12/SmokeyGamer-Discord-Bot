import {
  Guild,
  GuildMember,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  Colors,
} from "discord.js";
import { prisma, type Prisma } from "@smokey/db";
import type { GuildSettings } from "@smokey/shared";
import { redis } from "../../../lib/redis.js";
import { getGuildSettings } from "../../../lib/guild-config.js";
import { sendLogEmbed, writeModLog } from "../../../services/logging.js";
import { logger } from "../../../lib/logger.js";

const LOCKDOWN_KEY = (guildId: string) => `raid:lockdown:${guildId}`;

export async function recordJoin(member: GuildMember): Promise<boolean> {
  const settings = await getGuildSettings(member.guild.id);
  if (!settings.antiRaidEnabled) return false;

  const key = `raid:joins:${member.guild.id}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, settings.raidJoinWindowSeconds);
  }

  if (count >= settings.raidJoinThreshold) {
    const already = await redis.get(LOCKDOWN_KEY(member.guild.id));
    if (already) return true;
    await triggerRaidResponse(member.guild, settings, count);
    return true;
  }
  return false;
}

export async function triggerRaidResponse(
  guild: Guild,
  settings: GuildSettings,
  joinCount: number,
) {
  const actions: string[] = [];
  await redis.setex(LOCKDOWN_KEY(guild.id), 60 * 30, "1");

  if (settings.raidLockdownOnTrigger) {
    await applyLockdown(guild, settings.raidSlowmodeSeconds);
    actions.push("lockdown", `slowmode:${settings.raidSlowmodeSeconds}`);
  } else if (settings.raidSlowmodeSeconds > 0) {
    await applySlowmode(guild, settings.raidSlowmodeSeconds);
    actions.push(`slowmode:${settings.raidSlowmodeSeconds}`);
  }

  if (settings.raidRestrictNewMembers) {
    actions.push("restrict_new_members");
    // Soft restriction: timeout brand-new accounts briefly is handled per-join below via flag.
    await redis.setex(`raid:restrict_new:${guild.id}`, 60 * 30, "1");
  }

  await prisma.raidEvent.create({
    data: {
      guildId: guild.id,
      joinCount,
      windowSec: settings.raidJoinWindowSeconds,
      actions: actions as Prisma.InputJsonValue,
      active: true,
    },
  });

  await writeModLog({
    guildId: guild.id,
    eventType: "raid.triggered",
    payload: { joinCount, actions },
  });

  const mention = settings.modAlertRoleId ? `<@&${settings.modAlertRoleId}>` : undefined;
  const embed = new EmbedBuilder()
    .setColor(Colors.Red)
    .setTitle("Anti-raid triggered")
    .setDescription(
      `Detected **${joinCount}** joins in **${settings.raidJoinWindowSeconds}s**.\nActions: ${actions.join(", ") || "none"}`,
    )
    .setTimestamp();

  await sendLogEmbed(guild, "raidAlertChannelId", embed, mention);
  await sendLogEmbed(guild, "modLogChannelId", embed, mention);
  logger.warn({ guildId: guild.id, joinCount }, "Raid triggered");
}

export async function applyLockdown(guild: Guild, slowmodeSeconds: number) {
  try {
    await guild.roles.everyone.setPermissions(
      guild.roles.everyone.permissions.remove([
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.AddReactions,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.CreatePrivateThreads,
        PermissionFlagsBits.SendMessagesInThreads,
      ]),
      "Anti-raid lockdown",
    );
    await applySlowmode(guild, slowmodeSeconds);
  } catch (err) {
    logger.warn({ err }, "Failed to update @everyone for lockdown; applying channel overwrites");
    for (const channel of guild.channels.cache.values()) {
      if (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildForum) continue;
      if (!("permissionOverwrites" in channel)) continue;
      await channel.permissionOverwrites
        .edit(guild.roles.everyone, { SendMessages: false, AddReactions: false })
        .catch(() => null);
      if ("setRateLimitPerUser" in channel && slowmodeSeconds > 0) {
        await channel.setRateLimitPerUser(slowmodeSeconds, "Anti-raid").catch(() => null);
      }
    }
  }
}

export async function applySlowmode(guild: Guild, seconds: number) {
  for (const channel of guild.channels.cache.values()) {
    if (channel.type !== ChannelType.GuildText) continue;
    if (!("setRateLimitPerUser" in channel)) continue;
    await channel.setRateLimitPerUser(seconds, "Anti-raid slowmode").catch(() => null);
  }
}

export async function liftLockdown(guild: Guild) {
  await redis.del(LOCKDOWN_KEY(guild.id));
  await redis.del(`raid:restrict_new:${guild.id}`);

  for (const channel of guild.channels.cache.values()) {
    if (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildForum) continue;
    await channel.permissionOverwrites
      .edit(guild.roles.everyone, { SendMessages: null, AddReactions: null })
      .catch(() => null);
    if ("setRateLimitPerUser" in channel) {
      await channel.setRateLimitPerUser(0, "Lockdown lifted").catch(() => null);
    }
  }

  // Restore SendMessages on @everyone if we stripped it (best-effort: re-add common defaults)
  try {
    const perms = guild.roles.everyone.permissions
      .add(PermissionFlagsBits.SendMessages)
      .add(PermissionFlagsBits.AddReactions)
      .add(PermissionFlagsBits.CreatePublicThreads)
      .add(PermissionFlagsBits.SendMessagesInThreads);
    await guild.roles.everyone.setPermissions(perms, "Lockdown lifted");
  } catch {
    // ignore if missing perms
  }

  await prisma.raidEvent.updateMany({
    where: { guildId: guild.id, active: true },
    data: { active: false, resolvedAt: new Date() },
  });

  await writeModLog({
    guildId: guild.id,
    eventType: "raid.resolved",
    payload: {},
  });
}

export async function shouldRestrictNewMember(guildId: string): Promise<boolean> {
  return Boolean(await redis.get(`raid:restrict_new:${guildId}`));
}
