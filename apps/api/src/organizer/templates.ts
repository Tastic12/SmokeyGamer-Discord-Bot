export type TemplateRole = {
  key: string;
  name: string;
  color: number;
  hoist?: boolean;
  mentionable?: boolean;
  permissions?: string;
};

export type TemplateChannel = {
  key: string;
  name: string;
  type: "category" | "text" | "voice";
  parentKey?: string;
  topic?: string;
  /** role keys that can view; empty = @everyone */
  access?: string[];
  /** if set, @everyone can view but only these roles can send (announcements-style) */
  sendAccess?: string[];
};

export type ServerTemplate = {
  id: string;
  name: string;
  description: string;
  roles: TemplateRole[];
  channels: TemplateChannel[];
};

/**
 * Smokey Friends Gaming — Welcome → General → Showcases → Owner, plus AFK.
 * Roles: Owner (one person) · Judge (staff, many) · Solicitors · Deejay.
 * Reuses existing Judge / Solicitors / Deejay; does not create Peasants.
 */
export const SMOKEY_FRIENDS_GAMING: ServerTemplate = {
  id: "smokey-friends-gaming",
  name: "Smokey Friends Gaming",
  description:
    "Owner (solo) + Judge staff + Solicitors + Deejay. Welcome/general/clips/music/showcases, owner lounge, AFK.",
  roles: [
    {
      key: "owner",
      name: "Owner",
      color: 0xf1c40f,
      hoist: true,
      // Display + owner lounge; true ownership stays with Discord server owner
      permissions: "8",
    },
    {
      key: "judges",
      name: "Judge",
      color: 0xe74c3c,
      hoist: true,
      permissions: "1099780068534",
    },
    {
      key: "solicitors",
      name: "Solicitors",
      color: 0x3498db,
      hoist: true,
      permissions: "0",
    },
    {
      key: "deejay",
      name: "Deejay",
      color: 0x9b59b6,
      hoist: true,
      permissions: "0",
    },
  ],
  channels: [
    { key: "cat_welcome", name: "WELCOME", type: "category" },
    {
      key: "welcome",
      name: "welcome",
      type: "text",
      parentKey: "cat_welcome",
      topic: "Welcome new people — say hi here",
    },
    {
      key: "announcements",
      name: "announcements",
      type: "text",
      parentKey: "cat_welcome",
      topic: "Server announcements",
      sendAccess: ["owner", "judges"],
    },
    {
      key: "game-updates",
      name: "game-updates",
      type: "text",
      parentKey: "cat_welcome",
      topic: "Game / Steam updates (feed coming soon)",
      sendAccess: ["owner", "judges"],
    },

    { key: "cat_general", name: "GENERAL", type: "category" },
    {
      key: "general",
      name: "general",
      type: "text",
      parentKey: "cat_general",
      topic: "Main chat",
    },
    {
      key: "clips",
      name: "clips",
      type: "text",
      parentKey: "cat_general",
      topic: "Upload clips / highlights / MP4s",
    },
    {
      key: "music-commands",
      name: "music-commands",
      type: "text",
      parentKey: "cat_general",
      topic: "Music bot commands only",
    },

    { key: "cat_showcases", name: "SHOWCASES", type: "category" },
    {
      key: "cod-class-setups",
      name: "cod-class-setups",
      type: "text",
      parentKey: "cat_showcases",
      topic: "Best Call of Duty class setups",
    },
    {
      key: "arena-breakout-builds",
      name: "arena-breakout-builds",
      type: "text",
      parentKey: "cat_showcases",
      topic: "Best Arena Breakout Infinite weapon builds",
    },

    { key: "cat_owner", name: "OWNER", type: "category", access: ["owner"] },
    {
      key: "owner-chat",
      name: "owner-chat",
      type: "text",
      parentKey: "cat_owner",
      topic: "Owner private chat — grant others access in Discord if you want",
      access: ["owner"],
    },
    {
      key: "server-logs",
      name: "server-logs",
      type: "text",
      parentKey: "cat_owner",
      topic: "Role updates, joins/leaves, nicknames — not the public welcome chat",
      access: ["owner", "judges"],
    },
    {
      key: "owner-vc",
      name: "Owner",
      type: "voice",
      parentKey: "cat_owner",
      access: ["owner"],
    },

    { key: "cat_voice", name: "VOICE", type: "category" },
    {
      key: "afk",
      name: "AFK",
      type: "voice",
      parentKey: "cat_voice",
    },
  ],
};

export const FRIENDS_COMMUNITY: ServerTemplate = {
  id: "friends-community",
  name: "Friends Community (simple)",
  description: "Simpler friends layout if you do not need the full gaming setup.",
  roles: [
    { key: "admin", name: "Admin", color: 0xe74c3c, hoist: true, permissions: "8" },
    { key: "mod", name: "Moderator", color: 0x3498db, hoist: true, permissions: "1099780068534" },
    { key: "friends", name: "Friends", color: 0x9b59b6, hoist: true },
    { key: "member", name: "Member", color: 0x95a5a6, hoist: true },
  ],
  channels: [
    { key: "cat_chat", name: "CHAT", type: "category" },
    { key: "general", name: "general", type: "text", parentKey: "cat_chat" },
    { key: "cat_voice", name: "VOICE", type: "category" },
    { key: "afk", name: "AFK", type: "voice", parentKey: "cat_voice" },
    { key: "cat_staff", name: "STAFF", type: "category", access: ["admin", "mod"] },
    { key: "joins", name: "joins", type: "text", parentKey: "cat_staff", access: ["admin", "mod"] },
    { key: "mod-logs", name: "mod-logs", type: "text", parentKey: "cat_staff", access: ["admin", "mod"] },
  ],
};

export const TEMPLATES: ServerTemplate[] = [SMOKEY_FRIENDS_GAMING, FRIENDS_COMMUNITY];

export function getTemplate(id: string): ServerTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}
