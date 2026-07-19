import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { prisma } from "@smokey/db";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";

export const filterCommand: Command = {
  permission: Permission.ManageFilters,
  data: new SlashCommandBuilder()
    .setName("filter")
    .setDescription("Manage word/phrase/regex/domain filters")
    .addSubcommand((s) =>
      s
        .setName("add")
        .setDescription("Add a filter")
        .addStringOption((o) =>
          o
            .setName("type")
            .setDescription("Filter type")
            .setRequired(true)
            .addChoices(
              { name: "Word", value: "WORD" },
              { name: "Phrase", value: "PHRASE" },
              { name: "Regex", value: "REGEX" },
              { name: "Domain", value: "DOMAIN" },
            ),
        )
        .addStringOption((o) => o.setName("pattern").setDescription("Pattern").setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName("remove")
        .setDescription("Remove a filter by ID")
        .addStringOption((o) => o.setName("id").setDescription("Filter ID").setRequired(true)),
    )
    .addSubcommand((s) => s.setName("list").setDescription("List filters")),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId!;

    if (sub === "add") {
      const type = interaction.options.getString("type", true);
      const pattern = interaction.options.getString("pattern", true);
      const created = await prisma.filterList.create({
        data: { guildId, type, pattern },
      });
      await interaction.reply({
        content: `Added ${type} filter \`${pattern}\` (id: \`${created.id}\`).`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === "remove") {
      const id = interaction.options.getString("id", true);
      await prisma.filterList.deleteMany({ where: { id, guildId } });
      await interaction.reply({ content: `Removed filter \`${id}\`.`, flags: MessageFlags.Ephemeral });
      return;
    }

    const filters = await prisma.filterList.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
      take: 25,
    });
    if (!filters.length) {
      await interaction.reply({ content: "No filters configured.", flags: MessageFlags.Ephemeral });
      return;
    }
    const lines = filters.map(
      (f) => `\`${f.id}\` [${f.type}] ${f.enabled ? "on" : "off"} — \`${f.pattern}\``,
    );
    await interaction.reply({ content: lines.join("\n"), flags: MessageFlags.Ephemeral });
  },
};
