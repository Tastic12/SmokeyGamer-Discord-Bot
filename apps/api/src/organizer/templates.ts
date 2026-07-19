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
 * Default layout for Smokey's friends gaming community.
 * Owner = Discord server owner (+ optional Owner role for display).
 * Admins = staff. Gamers = trusted community. People = new joiners (basics only).
 */
export const SMOKEY_FRIENDS_GAMING: ServerTemplate = {
  id: "smokey-friends-gaming",
  name: "Smokey Friends Gaming",
  description:
    "Owner → Admins → Gamers → People. Admin-only joins/logs, music-box, clips, game-updates. Old channels can be archived, not deleted.",
  roles: [
    {
      key: "owner",
      name: "Owner",
      color: 0xf1c40f,
      hoist: true,
      // Nearly full power; true ownership stays with Discord server owner
      permissions: "8",
    },
    {
      key: "admin",
      name: "Admin",
      color: 0xe74c3c,
      hoist: true,
      // Strong mod powers without forcing Administrator bit — owner can upgrade in Discord
      permissions: "1099780068534",
    },
    {
      key: "gamer",
      name: "Gamer",
      color: 0x2ecc71,
      hoist: true,
      permissions: "0",
    },
    {
      key: "people",
      name: "People",
      color: 0x95a5a6,
      hoist: true,
      permissions: "0",
    },
  ],
  channels: [
    { key: "cat_info", name: "INFORMATION", type: "category" },
    {
      key: "rules",
      name: "rules",
      type: "text",
      parentKey: "cat_info",
      topic: "Server rules — please read",
    },
    {
      key: "announcements",
      name: "announcements",
      type: "text",
      parentKey: "cat_info",
      topic: "Official updates",
      sendAccess: ["owner", "admin"],
    },

    { key: "cat_community", name: "COMMUNITY", type: "category", access: ["owner", "admin", "gamer"] },
    {
      key: "general",
      name: "general",
      type: "text",
      parentKey: "cat_community",
      topic: "Main chat",
      access: ["owner", "admin", "gamer"],
    },
    {
      key: "music-box",
      name: "music-box",
      type: "text",
      parentKey: "cat_community",
      topic: "Music bot commands only — keep other chats clean",
      access: ["owner", "admin", "gamer"],
    },
    {
      key: "clips",
      name: "clips",
      type: "text",
      parentKey: "cat_community",
      topic: "Upload clips / Twitch highlights / MP4s",
      access: ["owner", "admin", "gamer"],
    },
    {
      key: "game-updates",
      name: "game-updates",
      type: "text",
      parentKey: "cat_community",
      topic: "Game patches & Steam updates",
      access: ["owner", "admin", "gamer"],
    },

    {
      key: "cat_newcomers",
      name: "NEWCOMERS",
      type: "category",
      access: ["owner", "admin", "people", "gamer"],
    },
    {
      key: "introduce",
      name: "introduce-yourself",
      type: "text",
      parentKey: "cat_newcomers",
      topic: "New people can say hi here",
      access: ["owner", "admin", "people", "gamer"],
    },

    { key: "cat_voice", name: "VOICE", type: "category" },
    {
      key: "waiting",
      name: "Waiting Room",
      type: "voice",
      parentKey: "cat_voice",
      access: ["owner", "admin", "people", "gamer"],
    },
    {
      key: "lounge",
      name: "Lounge",
      type: "voice",
      parentKey: "cat_voice",
      access: ["owner", "admin", "gamer"],
    },
    {
      key: "gaming_vc",
      name: "Gaming",
      type: "voice",
      parentKey: "cat_voice",
      access: ["owner", "admin", "gamer"],
    },
    {
      key: "admin_vc",
      name: "Admin Lounge",
      type: "voice",
      parentKey: "cat_voice",
      access: ["owner", "admin"],
    },

    { key: "cat_staff", name: "STAFF", type: "category", access: ["owner", "admin"] },
    {
      key: "joins",
      name: "joins",
      type: "text",
      parentKey: "cat_staff",
      topic: "Welcome / join notices (staff only — not in public chat)",
      access: ["owner", "admin"],
    },
    {
      key: "admin-chat",
      name: "admin-chat",
      type: "text",
      parentKey: "cat_staff",
      topic: "Private staff discussion",
      access: ["owner", "admin"],
    },
    {
      key: "admin-logs",
      name: "admin-logs",
      type: "text",
      parentKey: "cat_staff",
      topic: "Moderation & server logs",
      access: ["owner", "admin"],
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
    { key: "cat_info", name: "INFORMATION", type: "category" },
    { key: "rules", name: "rules", type: "text", parentKey: "cat_info" },
    { key: "announcements", name: "announcements", type: "text", parentKey: "cat_info", sendAccess: ["admin", "mod"] },
    { key: "cat_chat", name: "CHAT", type: "category" },
    { key: "general", name: "general", type: "text", parentKey: "cat_chat" },
    { key: "cat_voice", name: "VOICE", type: "category" },
    { key: "lounge", name: "Lounge", type: "voice", parentKey: "cat_voice" },
    { key: "cat_staff", name: "STAFF", type: "category", access: ["admin", "mod"] },
    { key: "joins", name: "joins", type: "text", parentKey: "cat_staff", access: ["admin", "mod"] },
    { key: "mod-logs", name: "mod-logs", type: "text", parentKey: "cat_staff", access: ["admin", "mod"] },
  ],
};

export const TEMPLATES: ServerTemplate[] = [SMOKEY_FRIENDS_GAMING, FRIENDS_COMMUNITY];

export function getTemplate(id: string): ServerTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}
