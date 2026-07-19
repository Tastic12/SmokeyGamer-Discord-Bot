import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../../../types.js";

export const pingCommand: Command = {
  data: new SlashCommandBuilder().setName("ping").setDescription("Check bot latency"),
  async execute(interaction) {
    const sent = await interaction.reply({ content: "Pinging...", fetchReply: true });
    const latency = sent.createdTimestamp - interaction.createdTimestamp;
    await interaction.editReply(`Pong! Latency ${latency}ms · WS ${interaction.client.ws.ping}ms`);
  },
};
