import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { createCase } from "../../../services/moderation.js";
import { caseEmbed, sendLogEmbed } from "../../../services/logging.js";
import { getGuildSettings } from "../../../lib/guild-config.js";

export const kickCommand: Command = {
  permission: Permission.KickMembers,
  data: new SlashCommandBuilder()
    .setName("kick")
    .setDescription("Kick a member")
    .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false)),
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

    const member = await interaction.guild!.members.fetch(user.id).catch(() => null);
    if (!member?.kickable) {
      await interaction.reply({
        content: "I cannot kick that user.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const created = await createCase({
      guild: interaction.guild!,
      target: member,
      moderator: interaction.user,
      type: "KICK",
      reason,
    });
    await member.kick(reason);

    const embed = caseEmbed({
      title: "Member kicked",
      caseNumber: created.caseNumber,
      targetId: user.id,
      moderatorId: interaction.user.id,
      reason,
      color: 0xe74c3c,
    });
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply(`Kicked <@${user.id}> — case #${created.caseNumber}.`);
  },
};
