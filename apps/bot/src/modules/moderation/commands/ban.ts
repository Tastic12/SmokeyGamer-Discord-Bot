import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { createCase, parseDuration } from "../../../services/moderation.js";
import { caseEmbed, sendLogEmbed } from "../../../services/logging.js";
import { getGuildSettings } from "../../../lib/guild-config.js";

export const banCommand: Command = {
  permission: Permission.BanMembers,
  data: new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Ban a member")
    .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
    .addStringOption((o) =>
      o.setName("duration").setDescription("Optional temp ban e.g. 7d").setRequired(false),
    )
    .addIntegerOption((o) =>
      o
        .setName("delete_days")
        .setDescription("Delete message history (0-7 days)")
        .setMinValue(0)
        .setMaxValue(7)
        .setRequired(false),
    ),
  async execute(interaction) {
    const user = interaction.options.getUser("user", true);
    const settings = await getGuildSettings(interaction.guildId!);
    const reason =
      interaction.options.getString("reason") ??
      (settings.reasonRequired ? null : "No reason provided");
    if (!reason) {
      await interaction.reply({ content: "A reason is required.", flags: MessageFlags.Ephemeral });
      return;
    }

    const durationSeconds = parseDuration(interaction.options.getString("duration"));
    const deleteDays = interaction.options.getInteger("delete_days") ?? 0;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.guild!.members.ban(user.id, {
      reason,
      deleteMessageSeconds: deleteDays * 24 * 60 * 60,
    });

    const created = await createCase({
      guild: interaction.guild!,
      target: user,
      moderator: interaction.user,
      type: "BAN",
      reason,
      durationSeconds,
    });

    const embed = caseEmbed({
      title: durationSeconds ? "Temporary ban issued" : "Member banned",
      caseNumber: created.caseNumber,
      targetId: user.id,
      moderatorId: interaction.user.id,
      reason,
      color: 0xc0392b,
      extra: durationSeconds
        ? [{ name: "Duration", value: interaction.options.getString("duration")!, inline: true }]
        : undefined,
    });
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply(`Banned <@${user.id}> — case #${created.caseNumber}.`);
  },
};
