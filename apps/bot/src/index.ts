import { loadEnv } from "./lib/env.js";
import { connectRedis } from "./lib/redis.js";
import { logger } from "./lib/logger.js";
import { SmokeyClient } from "./client.js";
import { loadModules } from "./load-modules.js";
import { startPunishmentWorker } from "./services/punishment-worker.js";

async function main() {
  const env = loadEnv();
  process.env.BOT_LOG_LEVEL = env.BOT_LOG_LEVEL;

  await connectRedis();

  const client = new SmokeyClient();
  await loadModules(client);

  const worker = startPunishmentWorker(client);

  client.on("error", (err) => logger.error({ err }, "Client error"));

  process.on("SIGINT", async () => {
    clearInterval(worker);
    client.destroy();
    process.exit(0);
  });

  await client.login(env.DISCORD_TOKEN);
}

main().catch((err) => {
  logger.error({ err }, "Fatal bot error");
  process.exit(1);
});
