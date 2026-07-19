import {
  ChatInputCommandInteraction,
  Events,
  GuildMember,
  Interaction,
  MessageFlags,
} from "discord.js";
import { hasPermission } from "@smokey/shared";
import type { SmokeyClient } from "../client.js";
import { getMemberRank } from "../lib/guild-config.js";
import { logger } from "../lib/logger.js";
import type { BotEvent } from "../types.js";

function inviteUrl(): string {
  const clientId = process.env.DISCORD_CLIENT_ID ?? "YOUR_CLIENT_ID";
  return `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=1099780068534&scope=bot%20applications.commands`;
}

async function handleChatInput(
  interaction: ChatInputCommandInteraction,
  client: SmokeyClient,
) {
  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  // Ping never needs guild membership / cache.
  if (command.data.name === "ping") {
    try {
      await command.execute(interaction, client);
    } catch (err) {
      logger.error({ err, command: command.data.name }, "Command error");
      if (!interaction.replied && !interaction.deferred) {
        await interaction
          .reply({
            content: "Something went wrong running that command.",
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => null);
      }
    }
    return;
  }

  const guildId = interaction.guildId;
  if (!guildId) {
    await interaction.reply({
      content: "This command can only be used in a server.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  let guild = interaction.guild;
  if (!guild) {
    try {
      guild = await client.guilds.fetch(guildId);
    } catch (err) {
      logger.warn(
        {
          err,
          guildId,
          cachedGuilds: [...client.guilds.cache.keys()],
        },
        "Guild fetch failed for interaction",
      );
      await interaction.reply({
        content: [
          "I'm not in this server yet (slash commands can appear before the bot is invited).",
          "",
          "Invite me with this link, then try again:",
          inviteUrl(),
        ].join("\n"),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
  }

  let member: GuildMember;
  try {
    member =
      interaction.member instanceof GuildMember
        ? interaction.member
        : await guild.members.fetch(interaction.user.id);
  } catch (err) {
    logger.warn({ err, guildId, userId: interaction.user.id }, "Member fetch failed");
    await interaction.reply({
      content: "Couldn't load your member profile in this server. Try again in a moment.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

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
