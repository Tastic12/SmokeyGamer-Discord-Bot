import { SlashCommandBuilder, MessageFlags, EmbedBuilder, Colors } from "discord.js";
import { prisma } from "@smokey/db";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";

export const warningsCommand: Command = {
  permission: Permission.ViewCases,
  data: new SlashCommandBuilder()
    .setName("warnings")
    .setDescription("View a user's warning history")
    .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true)),
  async execute(interaction) {
    const user = interaction.options.getUser("user", true);
    const warnings = await prisma.warning.findMany({
      where: { guildId: interaction.guildId!, targetId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { case: true },
    });

    const active = warnings.filter((w) => w.active).length;
    const embed = new EmbedBuilder()
      .setColor(Colors.Gold)
      .setTitle(`Warnings for ${user.tag}`)
      .setDescription(
        warnings.length
          ? warnings
              .map(
                (w) =>
                  `${w.active ? "🟢" : "⚪"} Case #${w.case.caseNumber} — ${w.reason.slice(0, 80)}${
                    w.expiresAt ? ` (expires <t:${Math.floor(w.expiresAt.getTime() / 1000)}:R>)` : ""
                  }`,
              )
              .join("\n")
          : "No warnings.",
      )
      .addFields({ name: "Active count", value: String(active), inline: true })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
