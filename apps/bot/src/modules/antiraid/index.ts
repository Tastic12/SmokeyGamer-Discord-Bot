import { Events, type GuildMember } from "discord.js";
import type { BotModule } from "../../types.js";
import { recordJoin, shouldRestrictNewMember } from "./services/raid.js";
import { lockdownCommand } from "./commands/lockdown.js";
import { unlockCommand } from "./commands/unlock.js";
import { logger } from "../../lib/logger.js";

const antiraidModule: BotModule = {
  name: "antiraid",
  commands: [lockdownCommand, unlockCommand],
  events: [
    {
      name: Events.GuildMemberAdd,
      async execute(...args: unknown[]) {
        const member = args[0] as GuildMember;
        try {
          await recordJoin(member);
          if (await shouldRestrictNewMember(member.guild.id)) {
            const accountAgeMs = Date.now() - member.user.createdTimestamp;
            if (accountAgeMs < 1000 * 60 * 60 * 24 * 3 && member.moderatable) {
              await member.timeout(
                10 * 60 * 1000,
                "Anti-raid: new account restricted during active raid",
              );
            }
          }
        } catch (err) {
          logger.error({ err }, "Anti-raid join handler error");
        }
      },
    },
  ],
};

export default antiraidModule;
