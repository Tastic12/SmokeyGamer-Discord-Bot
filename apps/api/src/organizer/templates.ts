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
  /** role keys that can view/send; empty = @everyone */
  access?: string[];
};

export type ServerTemplate = {
  id: string;
  name: string;
  description: string;
  roles: TemplateRole[];
  channels: TemplateChannel[];
};

/** Friendly community layout for friend groups */
export const FRIENDS_COMMUNITY: ServerTemplate = {
  id: "friends-community",
  name: "Friends Community",
  description:
    "Clean layout for a friends server: info, general chat, voice, memes, and clear staff roles.",
  roles: [
    {
      key: "admin",
      name: "Admin",
      color: 0xe74c3c,
      hoist: true,
      permissions: "8", // Administrator
    },
    {
      key: "mod",
      name: "Moderator",
      color: 0x3498db,
      hoist: true,
      permissions: "1099780068534",
    },
    {
      key: "friends",
      name: "Friends",
      color: 0x9b59b6,
      hoist: true,
    },
    {
      key: "member",
      name: "Member",
      color: 0x95a5a6,
      hoist: true,
    },
  ],
  channels: [
    { key: "cat_info", name: "INFORMATION", type: "category" },
    {
      key: "rules",
      name: "rules",
      type: "text",
      parentKey: "cat_info",
      topic: "Server rules and expectations",
    },
    {
      key: "announcements",
      name: "announcements",
      type: "text",
      parentKey: "cat_info",
      topic: "Important updates",
    },
    { key: "cat_chat", name: "CHAT", type: "category" },
    {
      key: "general",
      name: "general",
      type: "text",
      parentKey: "cat_chat",
      topic: "Main hangout",
    },
    {
      key: "memes",
      name: "memes",
      type: "text",
      parentKey: "cat_chat",
    },
    {
      key: "gaming",
      name: "gaming",
      type: "text",
      parentKey: "cat_chat",
    },
    { key: "cat_voice", name: "VOICE", type: "category" },
    { key: "lounge", name: "Lounge", type: "voice", parentKey: "cat_voice" },
    { key: "gaming_vc", name: "Gaming", type: "voice", parentKey: "cat_voice" },
    { key: "cat_staff", name: "STAFF", type: "category", access: ["admin", "mod"] },
    {
      key: "mod-chat",
      name: "mod-chat",
      type: "text",
      parentKey: "cat_staff",
      access: ["admin", "mod"],
    },
    {
      key: "mod-logs",
      name: "mod-logs",
      type: "text",
      parentKey: "cat_staff",
      access: ["admin", "mod"],
    },
  ],
};

export const GAMING_HUB: ServerTemplate = {
  id: "gaming-hub",
  name: "Gaming Hub",
  description: "Gaming-focused layout with LFG, clips, and multiple voice rooms.",
  roles: [
    { key: "admin", name: "Admin", color: 0xe74c3c, hoist: true, permissions: "8" },
    { key: "mod", name: "Moderator", color: 0x3498db, hoist: true, permissions: "1099780068534" },
    { key: "vip", name: "VIP", color: 0xf1c40f, hoist: true },
    { key: "member", name: "Gamer", color: 0x2ecc71, hoist: true },
  ],
  channels: [
    { key: "cat_info", name: "INFO", type: "category" },
    { key: "rules", name: "rules", type: "text", parentKey: "cat_info" },
    { key: "announcements", name: "announcements", type: "text", parentKey: "cat_info" },
    { key: "cat_chat", name: "COMMUNITY", type: "category" },
    { key: "general", name: "general", type: "text", parentKey: "cat_chat" },
    { key: "lfg", name: "looking-for-group", type: "text", parentKey: "cat_chat" },
    { key: "clips", name: "clips", type: "text", parentKey: "cat_chat" },
    { key: "cat_voice", name: "VOICE", type: "category" },
    { key: "lobby", name: "Lobby", type: "voice", parentKey: "cat_voice" },
    { key: "squad1", name: "Squad 1", type: "voice", parentKey: "cat_voice" },
    { key: "squad2", name: "Squad 2", type: "voice", parentKey: "cat_voice" },
    { key: "cat_staff", name: "STAFF", type: "category", access: ["admin", "mod"] },
    {
      key: "mod-chat",
      name: "mod-chat",
      type: "text",
      parentKey: "cat_staff",
      access: ["admin", "mod"],
    },
  ],
};

export const TEMPLATES: ServerTemplate[] = [FRIENDS_COMMUNITY, GAMING_HUB];

export function getTemplate(id: string): ServerTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}
