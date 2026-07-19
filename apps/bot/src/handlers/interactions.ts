import {
  ChatInputCommandInteraction,
  Events,
  Interaction,
  MessageFlags,
} from "discord.js";
import { hasPermission } from "@smokey/shared";
import type { SmokeyClient } from "../client.js";
import { getMemberRank } from "../lib/guild-config.js";
import { logger } from "../lib/logger.js";
import type { BotEvent } from "../types.js";

async function handleChatInput(
  interaction: ChatInputCommandInteraction,
  client: SmokeyClient,
) {
  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  if (!interaction.inGuild() || !interaction.guild || !interaction.member) {
    await interaction.reply({
      content: "This command can only be used in a server.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const member = await interaction.guild.members.fetch(interaction.user.id);
  const rank = await getMemberRank(member);

  if (command.minRank != null && (rank == null || rank < command.minRank)) {
    await interaction.reply({
      content: "You do not have a high enough staff rank for this command.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (command.permission && !hasPermission(rank, command.permission)) {
    await interaction.reply({
      content: "You lack permission to use this command.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  try {
    await command.execute(interaction, client);
  } catch (err) {
    logger.error({ err, command: command.data.name }, "Command error");
    const payload = {
      content: "Something went wrong running that command.",
      flags: MessageFlags.Ephemeral as const,
    };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(payload).catch(() => null);
    } else {
      await interaction.reply(payload).catch(() => null);
    }
  }
}

export const interactionEvent: BotEvent = {
  name: Events.InteractionCreate,
  async execute(...args: unknown[]) {
    const interaction = args[0] as Interaction;
    const client = args[args.length - 1] as SmokeyClient;
    if (interaction.isChatInputCommand()) {
      await handleChatInput(interaction, client);
      return;
    }
    if (interaction.isAutocomplete()) {
      const command = client.commands.get(interaction.commandName);
      if (command?.autocomplete) {
        await command.autocomplete(interaction, client).catch((err) => {
          logger.error({ err }, "Autocomplete error");
        });
      }
    }
  },
};
