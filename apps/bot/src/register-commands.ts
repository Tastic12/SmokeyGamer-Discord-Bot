import { REST, Routes } from "discord.js";
import { loadEnv } from "./lib/env.js";
import { SmokeyClient } from "./client.js";
import { loadModules } from "./load-modules.js";
import { logger } from "./lib/logger.js";

async function main() {
  const env = loadEnv();
  const client = new SmokeyClient();
  await loadModules(client);

  const body = [...client.commands.values()].map((c) => c.data.toJSON());
  const rest = new REST({ version: "10" }).setToken(env.DISCORD_TOKEN);

  if (env.DISCORD_GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DISCORD_GUILD_ID), {
      body,
    });
    logger.info({ count: body.length, guildId: env.DISCORD_GUILD_ID }, "Registered guild commands");
  } else {
    await rest.put(Routes.applicationCommands(env.DISCORD_CLIENT_ID), { body });
    logger.info({ count: body.length }, "Registered global commands");
  }
}

main().catch((err) => {
  logger.error({ err }, "Failed to register commands");
  process.exit(1);
});
