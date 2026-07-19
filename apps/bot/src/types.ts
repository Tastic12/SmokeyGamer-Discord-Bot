import type {
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  ClientEvents,
  Collection,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from "discord.js";
import type { Permission, StaffRank } from "@smokey/shared";
import type { SmokeyClient } from "./client.js";

export type CommandBuilder =
  | SlashCommandBuilder
  | SlashCommandOptionsOnlyBuilder
  | SlashCommandSubcommandsOnlyBuilder
  | Omit<SlashCommandBuilder, "addSubcommand" | "addSubcommandGroup">;

export interface Command {
  data: CommandBuilder;
  permission?: Permission;
  minRank?: StaffRank;
  execute: (interaction: ChatInputCommandInteraction, client: SmokeyClient) => Promise<void>;
  autocomplete?: (
    interaction: AutocompleteInteraction,
    client: SmokeyClient,
  ) => Promise<void>;
}

export interface BotEvent<K extends keyof ClientEvents = keyof ClientEvents> {
  name: K;
  once?: boolean;
  // Client is passed last by the loader; keep loose for module ergonomics.
  execute: (...args: unknown[]) => Promise<void> | void;
}

export interface BotModule {
  name: string;
  commands?: Command[];
  events?: BotEvent[];
}

declare module "discord.js" {
  interface Client {
    commands: Collection<string, Command>;
  }
}
