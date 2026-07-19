import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import {
  applyDiscordAction,
  createCase,
  getEscalationAction,
} from "../../../services/moderation.js";
import { caseEmbed, sendLogEmbed } from "../../../services/logging.js";
import { getGuildSettings } from "../../../lib/guild-config.js";

export const warnCommand: Command = {
  permission: Permission.ManageWarnings,
  data: new SlashCommandBuilder()
    .setName("warn")
    .setDescription("Warn a member (creates a case)")
    .addUserOption((o) => o.setName("user").setDescription("User to warn").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
    .addStringOption((o) =>
      o.setName("note").setDescription("Private staff note").setRequired(false),
    )
    .addBooleanOption((o) =>
      o.setName("escalate").setDescription("Apply escalation after this warn").setRequired(false),
    ),
  async execute(interaction) {
    const user = interaction.options.getUser("user", true);
    const settings = await getGuildSettings(interaction.guildId!);
    const reason =
      interaction.options.getString("reason") ??
      (settings.reasonRequired ? null : "No reason provided");
    if (!reason) {
      await interaction.reply({
        content: "A reason is required.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const member = await interaction.guild!.members.fetch(user.id).catch(() => null);
    if (!member) {
      await interaction.reply({ content: "User is not in this server.", flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const created = await createCase({
      guild: interaction.guild!,
      target: member,
      moderator: interaction.user,
      type: "WARN",
      reason,
      staffNote: interaction.options.getString("note") ?? undefined,
    });

    let escalateNote = "";
    if (interaction.options.getBoolean("escalate")) {
      const { step } = await getEscalationAction(interaction.guildId!, user.id);
      if (step && step.action !== "WARN") {
        await applyDiscordAction({
          guild: interaction.guild!,
          target: member,
          type: step.action,
          reason: `Escalation after warn: ${reason}`,
          durationSeconds: step.durationSeconds,
        });
        await createCase({
          guild: interaction.guild!,
          target: member,
          moderator: interaction.user,
          type: step.action,
          reason: `Escalation: ${reason}`,
          durationSeconds: step.durationSeconds,
        });
        escalateNote = `\nEscalated to **${step.action}**.`;
      }
    }

    const embed = caseEmbed({
      title: "Warning issued",
      caseNumber: created.caseNumber,
      targetId: user.id,
      moderatorId: interaction.user.id,
      reason,
      color: 0xf1c40f,
    });
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply(`Warned <@${user.id}> — case #${created.caseNumber}.${escalateNote}`);
  },
};
