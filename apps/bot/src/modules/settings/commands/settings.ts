import { SlashCommandBuilder, MessageFlags, ChannelType } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { getGuildSettings, updateGuildSettings } from "../../../lib/guild-config.js";

export const settingsCommand: Command = {
  permission: Permission.ManageSettings,
  data: new SlashCommandBuilder()
    .setName("settings")
    .setDescription("Configure Smokey bot settings")
    .addSubcommand((s) =>
      s
        .setName("logs")
        .setDescription("Set log channels")
        .addChannelOption((o) =>
          o
            .setName("mod")
            .setDescription("Mod action log channel")
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false),
        )
        .addChannelOption((o) =>
          o
            .setName("messages")
            .setDescription("Message log channel")
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false),
        )
        .addChannelOption((o) =>
          o
            .setName("members")
            .setDescription("Member log channel")
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false),
        )
        .addChannelOption((o) =>
          o
            .setName("raid")
            .setDescription("Raid alert channel")
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false),
        )
        .addRoleOption((o) =>
          o.setName("alert_role").setDescription("Role to ping on raid").setRequired(false),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName("automod")
        .setDescription("Toggle AutoMod features")
        .addBooleanOption((o) => o.setName("enabled").setDescription("Enable AutoMod").setRequired(false))
        .addBooleanOption((o) => o.setName("block_invites").setDescription("Block invites").setRequired(false))
        .addBooleanOption((o) => o.setName("block_scams").setDescription("Block scam heuristics").setRequired(false)),
    )
    .addSubcommand((s) =>
      s
        .setName("raid")
        .setDescription("Configure anti-raid thresholds")
        .addBooleanOption((o) => o.setName("enabled").setDescription("Enable anti-raid").setRequired(false))
        .addIntegerOption((o) =>
          o.setName("join_threshold").setDescription("Joins to trigger").setMinValue(3).setMaxValue(50).setRequired(false),
        )
        .addIntegerOption((o) =>
          o.setName("window_seconds").setDescription("Window in seconds").setMinValue(3).setMaxValue(120).setRequired(false),
        )
        .addIntegerOption((o) =>
          o.setName("slowmode").setDescription("Slowmode seconds on trigger").setMinValue(0).setMaxValue(120).setRequired(false),
        ),
    )
    .addSubcommand((s) => s.setName("view").setDescription("View current settings")),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId!;

    if (sub === "view") {
      const settings = await getGuildSettings(guildId);
      await interaction.reply({
        content: "```json\n" + JSON.stringify(settings, null, 2).slice(0, 1800) + "\n```",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === "logs") {
      const patch: Record<string, string | null> = {};
      const mod = interaction.options.getChannel("mod");
      const messages = interaction.options.getChannel("messages");
      const members = interaction.options.getChannel("members");
      const raid = interaction.options.getChannel("raid");
      const alertRole = interaction.options.getRole("alert_role");
      if (mod) patch.modLogChannelId = mod.id;
      if (messages) patch.messageLogChannelId = messages.id;
      if (members) patch.memberLogChannelId = members.id;
      if (raid) patch.raidAlertChannelId = raid.id;
      if (alertRole) patch.modAlertRoleId = alertRole.id;
      await updateGuildSettings(guildId, patch);
      await interaction.reply({ content: "Log settings updated.", flags: MessageFlags.Ephemeral });
      return;
    }

    if (sub === "automod") {
      const patch: Record<string, boolean> = {};
      const enabled = interaction.options.getBoolean("enabled");
      const invites = interaction.options.getBoolean("block_invites");
      const scams = interaction.options.getBoolean("block_scams");
      if (enabled != null) patch.automodEnabled = enabled;
      if (invites != null) patch.blockInvites = invites;
      if (scams != null) patch.blockScams = scams;
      await updateGuildSettings(guildId, patch);
      await interaction.reply({ content: "AutoMod settings updated.", flags: MessageFlags.Ephemeral });
      return;
    }

    if (sub === "raid") {
      const patch: Record<string, boolean | number> = {};
      const enabled = interaction.options.getBoolean("enabled");
      const threshold = interaction.options.getInteger("join_threshold");
      const window = interaction.options.getInteger("window_seconds");
      const slowmode = interaction.options.getInteger("slowmode");
      if (enabled != null) patch.antiRaidEnabled = enabled;
      if (threshold != null) patch.raidJoinThreshold = threshold;
      if (window != null) patch.raidJoinWindowSeconds = window;
      if (slowmode != null) patch.raidSlowmodeSeconds = slowmode;
      await updateGuildSettings(guildId, patch);
      await interaction.reply({ content: "Anti-raid settings updated.", flags: MessageFlags.Ephemeral });
    }
  },
};
