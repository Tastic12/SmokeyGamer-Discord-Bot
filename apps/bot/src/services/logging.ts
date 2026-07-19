import { prisma, type Prisma } from "@smokey/db";
import {
  Colors,
  EmbedBuilder,
  Guild,
  TextChannel,
  ChannelType,
} from "discord.js";
import { getGuildSettings } from "../lib/guild-config.js";
import { logger } from "../lib/logger.js";

export async function writeModLog(input: {
  guildId: string;
  eventType: string;
  actorId?: string | null;
  targetId?: string | null;
  channelId?: string | null;
  payload?: Record<string, unknown>;
}) {
  return prisma.modLog.create({
    data: {
      guildId: input.guildId,
      eventType: input.eventType,
      actorId: input.actorId ?? null,
      targetId: input.targetId ?? null,
      channelId: input.channelId ?? null,
      payload: (input.payload ?? {}) as Prisma.InputJsonValue,
    },
  });
}

export async function sendLogEmbed(
  guild: Guild,
  channelKey: "modLogChannelId" | "messageLogChannelId" | "memberLogChannelId" | "raidAlertChannelId",
  embed: EmbedBuilder,
  content?: string,
) {
  const settings = await getGuildSettings(guild.id);
  const channelId = settings[channelKey];
  if (!channelId) return;

  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (!channel || channel.type !== ChannelType.GuildText) return;

  try {
    await (channel as TextChannel).send({ content, embeds: [embed] });
  } catch (err) {
    logger.warn({ err, channelId }, "Failed to send log embed");
  }
}

export function caseEmbed(options: {
  title: string;
  caseNumber: number;
  targetId: string;
  moderatorId: string;
  reason: string;
  color?: number;
  extra?: { name: string; value: string; inline?: boolean }[];
}) {
  const embed = new EmbedBuilder()
    .setColor(options.color ?? Colors.Blurple)
    .setTitle(options.title)
    .addFields(
      { name: "Case", value: `#${options.caseNumber}`, inline: true },
      { name: "User", value: `<@${options.targetId}> (\`${options.targetId}\`)`, inline: true },
      { name: "Moderator", value: `<@${options.moderatorId}>`, inline: true },
      { name: "Reason", value: options.reason.slice(0, 1000) },
      ...(options.extra ?? []),
    )
    .setTimestamp();
  return embed;
}
