import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { createCase } from "../../../services/moderation.js";
import { caseEmbed, sendLogEmbed } from "../../../services/logging.js";
import { prisma } from "@smokey/db";

export const unbanCommand: Command = {
  permission: Permission.BanMembers,
  data: new SlashCommandBuilder()
    .setName("unban")
    .setDescription("Unban a user by ID")
    .addStringOption((o) => o.setName("userid").setDescription("User ID").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false)),
  async execute(interaction) {
    const userId = interaction.options.getString("userid", true);
    const reason = interaction.options.getString("reason") ?? "No reason provided";

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.guild!.members.unban(userId, reason);

    await prisma.punishment.updateMany({
      where: { guildId: interaction.guildId!, targetId: userId, type: "BAN", active: true },
      data: { active: false },
    });

    const created = await createCase({
      guild: interaction.guild!,
      target: await interaction.client.users.fetch(userId),
      moderator: interaction.user,
      type: "UNBAN",
      reason,
    });

    const embed = caseEmbed({
      title: "Member unbanned",
      caseNumber: created.caseNumber,
      targetId: userId,
      moderatorId: interaction.user.id,
      reason,
      color: 0x2ecc71,
    });
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply(`Unbanned \`${userId}\` — case #${created.caseNumber}.`);
  },
};
