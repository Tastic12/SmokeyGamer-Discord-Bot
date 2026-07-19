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
 * Smokey's friends gaming layout — matches how the server is actually used.
 * Roles: Judge → Solicitors → Peasants (no Owner/Admin ladder).
 * Text up top; voice is just AFK at the bottom. No rules/announcements.
 */
export const SMOKEY_FRIENDS_GAMING: ServerTemplate = {
  id: "smokey-friends-gaming",
  name: "Smokey Friends Gaming",
  description:
    "Judge / Solicitors / Peasants. Reuses general + music; private solicitors & judges chats; AFK voice only. No rules/announcements.",
  roles: [
    {
      key: "judge",
      name: "Judge",
      color: 0xe74c3c,
      hoist: true,
      // Strong mod powers — Discord server owner still owns the guild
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
      key: "peasants",
      name: "Peasants",
      color: 0x95a5a6,
      hoist: true,
      permissions: "0",
    },
  ],
  channels: [
    { key: "cat_text", name: "TEXT", type: "category" },
    {
      key: "general",
      name: "general",
      type: "text",
      parentKey: "cat_text",
      topic: "Main chat — everyone hangs out here",
    },
    {
      key: "music",
      name: "music",
      type: "text",
      parentKey: "cat_text",
      topic: "Music box commands — keep other chats clean",
    },
    {
      key: "mark-score",
      name: "mark-score",
      type: "text",
      parentKey: "cat_text",
      topic: "Scores / mark tracking",
    },
    {
      key: "solicitors",
      name: "solicitors",
      type: "text",
      parentKey: "cat_text",
      topic: "Solicitors private chat",
      access: ["judge", "solicitors"],
    },
    {
      key: "judges",
      name: "judges",
      type: "text",
      parentKey: "cat_text",
      topic: "Judges only",
      access: ["judge"],
    },

    { key: "cat_voice", name: "VOICE", type: "category" },
    {
      key: "afk",
      name: "AFK",
      type: "voice",
      parentKey: "cat_voice",
      topic: "AFK channel — set as server AFK in Discord settings if needed",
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
