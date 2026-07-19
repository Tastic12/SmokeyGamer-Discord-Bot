import { SlashCommandBuilder, MessageFlags, EmbedBuilder, Colors } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { liftLockdown } from "../services/raid.js";
import { sendLogEmbed } from "../../../services/logging.js";

export const unlockCommand: Command = {
  permission: Permission.Lockdown,
  data: new SlashCommandBuilder()
    .setName("unlock")
    .setDescription("Lift server lockdown"),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await liftLockdown(interaction.guild!);

    const embed = new EmbedBuilder()
      .setColor(Colors.Green)
      .setTitle("Lockdown lifted")
      .setDescription(`Lifted by <@${interaction.user.id}>`)
      .setTimestamp();
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply("Server lockdown lifted.");
  },
};
