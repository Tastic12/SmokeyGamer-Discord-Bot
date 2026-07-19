import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { createCase } from "../../../services/moderation.js";
import { caseEmbed, sendLogEmbed } from "../../../services/logging.js";
import { prisma } from "@smokey/db";

export const unmuteCommand: Command = {
  permission: Permission.TimeoutMembers,
  data: new SlashCommandBuilder()
    .setName("unmute")
    .setDescription("Remove a member timeout")
    .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false)),
  async execute(interaction) {
    const user = interaction.options.getUser("user", true);
    const reason = interaction.options.getString("reason") ?? "Timeout removed";
    const member = await interaction.guild!.members.fetch(user.id).catch(() => null);
    if (!member) {
      await interaction.reply({ content: "User is not in this server.", flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await member.timeout(null, reason);
    await prisma.punishment.updateMany({
      where: {
        guildId: interaction.guildId!,
        targetId: user.id,
        type: "TIMEOUT",
        active: true,
      },
      data: { active: false },
    });

    const created = await createCase({
      guild: interaction.guild!,
      target: member,
      moderator: interaction.user,
      type: "UNMUTE",
      reason,
    });

    const embed = caseEmbed({
      title: "Timeout removed",
      caseNumber: created.caseNumber,
      targetId: user.id,
      moderatorId: interaction.user.id,
      reason,
      color: 0x2ecc71,
    });
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply(`Removed timeout for <@${user.id}> — case #${created.caseNumber}.`);
  },
};
