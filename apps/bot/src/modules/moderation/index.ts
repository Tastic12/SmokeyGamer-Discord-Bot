import type { BotModule } from "../../types.js";
import { warnCommand } from "./commands/warn.js";
import { timeoutCommand } from "./commands/timeout.js";
import { kickCommand } from "./commands/kick.js";
import { banCommand } from "./commands/ban.js";
import { unbanCommand } from "./commands/unban.js";
import { unmuteCommand } from "./commands/unmute.js";
import { purgeCommand } from "./commands/purge.js";
import { caseCommand } from "./commands/case.js";
import { warningsCommand } from "./commands/warnings.js";
import { userinfoCommand } from "./commands/userinfo.js";
import { noteCommand } from "./commands/note.js";

const moderationModule: BotModule = {
  name: "moderation",
  commands: [
    warnCommand,
    timeoutCommand,
    kickCommand,
    banCommand,
    unbanCommand,
    unmuteCommand,
    purgeCommand,
    caseCommand,
    warningsCommand,
    userinfoCommand,
    noteCommand,
  ],
};

export default moderationModule;
