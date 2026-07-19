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
        const guilds = [...readyClient.guilds.cache.values()];
        logger.info(
          {
            tag: readyClient.user?.tag,
            guildCount: guilds.length,
            guilds: guilds.map((g) => ({ id: g.id, name: g.name })),
          },
          "Bot ready",
        );
        if (guilds.length === 0) {
          logger.warn(
            "Bot is in 0 servers. Invite it with scope bot + applications.commands",
          );
        }
        for (const guild of guilds) {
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
