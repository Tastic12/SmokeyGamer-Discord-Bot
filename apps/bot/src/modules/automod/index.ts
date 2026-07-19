import { Events, type Message } from "discord.js";
import type { BotModule } from "../../types.js";
import { getGuildSettings, getMemberRank } from "../../lib/guild-config.js";
import { StaffRank } from "@smokey/shared";
import { evaluateMessage, enforceAutomod } from "./services/engine.js";
import { filterCommand } from "./commands/filter.js";
import { logger } from "../../lib/logger.js";

const automodModule: BotModule = {
  name: "automod",
  commands: [filterCommand],
  events: [
    {
      name: Events.MessageCreate,
      async execute(...args: unknown[]) {
        const message = args[0] as Message;
        if (!message.guild || message.author.bot) return;
        try {
          const settings = await getGuildSettings(message.guild.id);
          const member = message.member ?? (await message.guild.members.fetch(message.author.id));
          const rank = await getMemberRank(member);
          if (rank != null && rank >= StaffRank.TrialModerator) return;

          const hit = await evaluateMessage(message, settings);
          if (hit) {
            await enforceAutomod(message, hit, member);
          }
        } catch (err) {
          logger.error({ err }, "AutoMod error");
        }
      },
    },
  ],
};

export default automodModule;
