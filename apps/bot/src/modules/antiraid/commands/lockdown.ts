import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { applyLockdown } from "../services/raid.js";
import { getGuildSettings } from "../../../lib/guild-config.js";
import { writeModLog, sendLogEmbed } from "../../../services/logging.js";
import { EmbedBuilder, Colors } from "discord.js";
import { redis } from "../../../lib/redis.js";

export const lockdownCommand: Command = {
  permission: Permission.Lockdown,
  data: new SlashCommandBuilder()
    .setName("lockdown")
    .setDescription("Manually lock the server (anti-raid mode)"),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const settings = await getGuildSettings(interaction.guildId!);
    await applyLockdown(interaction.guild!, settings.raidSlowmodeSeconds);
    await redis.setex(`raid:lockdown:${interaction.guildId}`, 60 * 60, "1");
    await redis.setex(`raid:restrict_new:${interaction.guildId}`, 60 * 60, "1");

    await writeModLog({
      guildId: interaction.guildId!,
      eventType: "raid.manual_lockdown",
      actorId: interaction.user.id,
    });

    const embed = new EmbedBuilder()
      .setColor(Colors.DarkRed)
      .setTitle("Manual lockdown enabled")
      .setDescription(`Enabled by <@${interaction.user.id}>`)
      .setTimestamp();
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply("Server lockdown enabled.");
  },
};
