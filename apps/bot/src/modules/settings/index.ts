import type { BotModule } from "../../types.js";
import { settingsCommand } from "./commands/settings.js";

const settingsModule: BotModule = {
  name: "settings",
  commands: [settingsCommand],
};

export default settingsModule;
