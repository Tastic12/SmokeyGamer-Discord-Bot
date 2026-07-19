import { SlashCommandBuilder, MessageFlags, EmbedBuilder, Colors } from "discord.js";
import { prisma } from "@smokey/db";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";

export const caseCommand: Command = {
  permission: Permission.ViewCases,
  data: new SlashCommandBuilder()
    .setName("case")
    .setDescription("View or close a moderation case")
    .addSubcommand((s) =>
      s
        .setName("view")
        .setDescription("View a case by number")
        .addIntegerOption((o) => o.setName("number").setDescription("Case number").setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName("close")
        .setDescription("Close a case")
        .addIntegerOption((o) => o.setName("number").setDescription("Case number").setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName("search")
        .setDescription("Search cases for a user")
        .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true)),
    ),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId!;

    if (sub === "view" || sub === "close") {
      const number = interaction.options.getInteger("number", true);
      const c = await prisma.case.findUnique({
        where: { guildId_caseNumber: { guildId, caseNumber: number } },
        include: { warnings: true, evidence: true, notes: true, punishment: true },
      });
      if (!c) {
        await interaction.reply({ content: "Case not found.", flags: MessageFlags.Ephemeral });
        return;
      }

      if (sub === "close") {
        await prisma.case.update({
          where: { id: c.id },
          data: { status: "CLOSED", closedAt: new Date() },
        });
        await interaction.reply({
          content: `Closed case #${number}.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(c.status === "OPEN" ? Colors.Blurple : Colors.Grey)
        .setTitle(`Case #${c.caseNumber}`)
        .addFields(
          { name: "Type", value: c.type, inline: true },
          { name: "Status", value: c.status, inline: true },
          { name: "Target", value: `<@${c.targetId}>`, inline: true },
          { name: "Moderator", value: `<@${c.moderatorId}>`, inline: true },
          { name: "Reason", value: c.reason.slice(0, 1000) },
          {
            name: "Evidence",
            value: c.evidence.length ? `${c.evidence.length} item(s)` : "None",
            inline: true,
          },
          {
            name: "Staff notes",
            value: c.notes.length ? c.notes.map((n) => `• ${n.content}`).join("\n").slice(0, 1000) : "None",
          },
        )
        .setTimestamp(c.createdAt);

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return;
    }

    const user = interaction.options.getUser("user", true);
    const cases = await prisma.case.findMany({
      where: { guildId, targetId: user.id },
      orderBy: { caseNumber: "desc" },
      take: 15,
    });

    if (cases.length === 0) {
      await interaction.reply({
        content: `No cases found for <@${user.id}>.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const lines = cases.map(
      (c) => `\`#${c.caseNumber}\` **${c.type}** (${c.status}) — ${c.reason.slice(0, 60)}`,
    );
    await interaction.reply({
      content: `Cases for <@${user.id}>:\n${lines.join("\n")}`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
