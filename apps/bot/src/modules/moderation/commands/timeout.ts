import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { createCase, parseDuration } from "../../../services/moderation.js";
import { caseEmbed, sendLogEmbed } from "../../../services/logging.js";
import { getGuildSettings } from "../../../lib/guild-config.js";

export const timeoutCommand: Command = {
  permission: Permission.TimeoutMembers,
  data: new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("Timeout a member")
    .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    .addStringOption((o) =>
      o
        .setName("duration")
        .setDescription("Duration e.g. 10m, 1h, 1d")
        .setRequired(true),
    )
    .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false)),
  async execute(interaction) {
    const user = interaction.options.getUser("user", true);
    const durationStr = interaction.options.getString("duration", true);
    const durationSeconds = parseDuration(durationStr);
    if (!durationSeconds) {
      await interaction.reply({
        content: "Invalid duration. Use formats like `10m`, `1h`, `1d`.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const settings = await getGuildSettings(interaction.guildId!);
    const reason =
      interaction.options.getString("reason") ??
      (settings.reasonRequired ? null : "No reason provided");
    if (!reason) {
      await interaction.reply({ content: "A reason is required.", flags: MessageFlags.Ephemeral });
      return;
    }

    const member = await interaction.guild!.members.fetch(user.id).catch(() => null);
    if (!member) {
      await interaction.reply({ content: "User is not in this server.", flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await member.timeout(Math.min(durationSeconds * 1000, 28 * 24 * 60 * 60 * 1000), reason);
    const created = await createCase({
      guild: interaction.guild!,
      target: member,
      moderator: interaction.user,
      type: "TIMEOUT",
      reason,
      durationSeconds,
    });

    const embed = caseEmbed({
      title: "Timeout issued",
      caseNumber: created.caseNumber,
      targetId: user.id,
      moderatorId: interaction.user.id,
      reason,
      color: 0xe67e22,
      extra: [{ name: "Duration", value: durationStr, inline: true }],
    });
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply(`Timed out <@${user.id}> for ${durationStr} — case #${created.caseNumber}.`);
  },
};
