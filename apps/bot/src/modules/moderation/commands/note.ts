import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { prisma } from "@smokey/db";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";

export const noteCommand: Command = {
  permission: Permission.ViewStaffNotes,
  data: new SlashCommandBuilder()
    .setName("note")
    .setDescription("Add a private staff note on a user")
    .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    .addStringOption((o) => o.setName("content").setDescription("Note content").setRequired(true)),
  async execute(interaction) {
    const user = interaction.options.getUser("user", true);
    const content = interaction.options.getString("content", true);

    await prisma.staffNote.create({
      data: {
        guildId: interaction.guildId!,
        targetId: user.id,
        authorId: interaction.user.id,
        content,
        noteType: "INTERNAL",
      },
    });

    await interaction.reply({
      content: `Staff note added for <@${user.id}>.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
