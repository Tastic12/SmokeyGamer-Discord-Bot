import { Events } from "discord.js";
import type { BotModule } from "../../types.js";
import { interactionEvent } from "../../handlers/interactions.js";
import { ensureGuild } from "../../lib/guild-config.js";
import { logger } from "../../lib/logger.js";
import { pingCommand } from "./commands/ping.js";
import { setstaffCommand } from "./commands/setstaff.js";
import type { SmokeyClient } from "../../client.js";

const coreModule: BotModule = {
  name: "core",
  commands: [pingCommand, setstaffCommand],
  events: [
    interactionEvent,
    {
      name: Events.ClientReady,
      once: true,
      async execute(...args: unknown[]) {
        const readyClient = args[0] as SmokeyClient;
        logger.info(`Logged in as ${readyClient.user?.tag}`);
        for (const guild of readyClient.guilds.cache.values()) {
          await ensureGuild(guild.id, guild.name);
        }
      },
    },
    {
      name: Events.GuildCreate,
      async execute(...args: unknown[]) {
        const guild = args[0] as { id: string; name: string };
        await ensureGuild(guild.id, guild.name);
        logger.info({ guildId: guild.id, name: guild.name }, "Joined guild");
      },
    },
  ],
};

export default coreModule;
