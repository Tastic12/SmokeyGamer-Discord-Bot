import { SlashCommandBuilder, MessageFlags, EmbedBuilder, Colors } from "discord.js";
import { prisma } from "@smokey/db";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { countActiveWarnings } from "../../../services/moderation.js";
import { getMemberRank } from "../../../lib/guild-config.js";
import { STAFF_RANK_LABELS } from "@smokey/shared";

export const userinfoCommand: Command = {
  permission: Permission.ViewCases,
  data: new SlashCommandBuilder()
    .setName("userinfo")
    .setDescription("Show moderation summary for a user")
    .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true)),
  async execute(interaction) {
    const user = interaction.options.getUser("user", true);
    const member = await interaction.guild!.members.fetch(user.id).catch(() => null);
    const guildId = interaction.guildId!;

    const [warnCount, caseCount, activePunishments, rank] = await Promise.all([
      countActiveWarnings(guildId, user.id),
      prisma.case.count({ where: { guildId, targetId: user.id } }),
      prisma.punishment.findMany({
        where: { guildId, targetId: user.id, active: true },
      }),
      member ? getMemberRank(member) : Promise.resolve(null),
    ]);

    const embed = new EmbedBuilder()
      .setColor(Colors.Blurple)
      .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
      .addFields(
        { name: "ID", value: user.id, inline: true },
        {
          name: "Account created",
          value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`,
          inline: true,
        },
        {
          name: "Joined",
          value: member?.joinedTimestamp
            ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`
            : "N/A",
          inline: true,
        },
        { name: "Active warnings", value: String(warnCount), inline: true },
        { name: "Total cases", value: String(caseCount), inline: true },
        {
          name: "Staff rank",
          value: rank != null ? STAFF_RANK_LABELS[rank] : "None",
          inline: true,
        },
        {
          name: "Active punishments",
          value: activePunishments.length
            ? activePunishments.map((p) => `${p.type}${p.expiresAt ? ` until <t:${Math.floor(p.expiresAt.getTime() / 1000)}:f>` : ""}`).join("\n")
            : "None",
        },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
