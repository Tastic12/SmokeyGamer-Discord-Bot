import { readdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { SmokeyClient } from "./client.js";
import type { BotModule } from "./types.js";
import { logger } from "./lib/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export async function loadModules(client: SmokeyClient): Promise<void> {
  const modulesDir = join(__dirname, "modules");
  const entries = await readdir(modulesDir, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const indexPath = join(modulesDir, entry.name, "index.ts");
    const indexJs = join(modulesDir, entry.name, "index.js");

    let mod: BotModule;
    try {
      const imported = await import(pathToFileURL(indexPath).href);
      mod = imported.default ?? imported.module;
    } catch {
      const imported = await import(pathToFileURL(indexJs).href);
      mod = imported.default ?? imported.module;
    }

    if (!mod?.name) {
      logger.warn({ dir: entry.name }, "Skipping invalid module");
      continue;
    }

    for (const command of mod.commands ?? []) {
      client.commands.set(command.data.name, command);
    }

    for (const event of mod.events ?? []) {
      const handler = (...args: unknown[]) => event.execute(...args, client);
      if (event.once) {
        client.once(event.name, handler);
      } else {
        client.on(event.name, handler);
      }
    }

    logger.info(
      {
        module: mod.name,
        commands: mod.commands?.length ?? 0,
        events: mod.events?.length ?? 0,
      },
      "Loaded module",
    );
  }
}
