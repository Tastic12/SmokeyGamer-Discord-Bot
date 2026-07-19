const API = "https://discord.com/api/v10";

function botToken(): string {
  const token = process.env.DISCORD_TOKEN;
  if (!token) throw Object.assign(new Error("DISCORD_TOKEN not configured"), { statusCode: 500 });
  return token;
}

async function botFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bot ${botToken()}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw Object.assign(new Error(`Discord API ${res.status}: ${text}`), {
      statusCode: res.status >= 400 && res.status < 500 ? res.status : 502,
    });
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export type DiscordChannel = {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
  position?: number;
};

export type DiscordRole = {
  id: string;
  name: string;
  color: number;
  position: number;
  permissions: string;
  managed: boolean;
};

export type DiscordMember = {
  user?: {
    id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
    bot?: boolean;
  };
  nick?: string | null;
  roles: string[];
  joined_at?: string;
  communication_disabled_until?: string | null;
};

export async function botGuilds(): Promise<{ id: string; name: string }[]> {
  return botFetch("/users/@me/guilds");
}

export async function getGuildChannels(guildId: string): Promise<DiscordChannel[]> {
  return botFetch(`/guilds/${guildId}/channels`);
}

export type DiscordMessage = {
  id: string;
  channel_id: string;
  author: { id: string; username?: string; bot?: boolean };
  content?: string;
  timestamp: string;
};

export async function getChannelMessages(
  channelId: string,
  options?: { limit?: number; before?: string },
): Promise<DiscordMessage[]> {
  const qs = new URLSearchParams({
    limit: String(Math.min(options?.limit ?? 100, 100)),
  });
  if (options?.before) qs.set("before", options.before);
  return botFetch(`/channels/${channelId}/messages?${qs}`);
}

export async function bulkDeleteMessages(
  channelId: string,
  messageIds: string[],
  reason: string,
): Promise<void> {
  if (messageIds.length === 0) return;
  if (messageIds.length === 1) {
    await botFetch(`/channels/${channelId}/messages/${messageIds[0]}`, {
      method: "DELETE",
      headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
    });
    return;
  }
  // Discord bulk-delete: 2–100 messages, all younger than 14 days
  for (let i = 0; i < messageIds.length; i += 100) {
    const chunk = messageIds.slice(i, i + 100);
    if (chunk.length === 1) {
      await botFetch(`/channels/${channelId}/messages/${chunk[0]}`, {
        method: "DELETE",
        headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
      });
    } else {
      await botFetch(`/channels/${channelId}/messages/bulk-delete`, {
        method: "POST",
        body: JSON.stringify({ messages: chunk }),
        headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
      });
    }
    await new Promise((r) => setTimeout(r, 350));
  }
}

/** Collect message IDs from users within a time window (newest first). */
export async function collectUserMessagesInWindow(options: {
  channelId: string;
  userIds: Set<string>;
  sinceMs: number;
  maxScan?: number;
}): Promise<string[]> {
  const { channelId, userIds, sinceMs } = options;
  const maxScan = options.maxScan ?? 500;
  const ids: string[] = [];
  let before: string | undefined;
  let scanned = 0;

  while (scanned < maxScan) {
    const batch = await getChannelMessages(channelId, { limit: 100, before });
    if (!batch.length) break;
    scanned += batch.length;
    let hitOlder = false;
    for (const msg of batch) {
      const ts = Date.parse(msg.timestamp);
      if (ts < sinceMs) {
        hitOlder = true;
        break;
      }
      if (userIds.has(msg.author.id)) ids.push(msg.id);
    }
    before = batch[batch.length - 1]?.id;
    if (hitOlder || batch.length < 100) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  return ids;
}

export async function getGuildRoles(guildId: string): Promise<DiscordRole[]> {
  return botFetch(`/guilds/${guildId}/roles`);
}

export async function getGuildMember(guildId: string, userId: string): Promise<DiscordMember> {
  return botFetch(`/guilds/${guildId}/members/${userId}`);
}

export async function searchGuildMembers(guildId: string, query: string): Promise<DiscordMember[]> {
  const q = encodeURIComponent(query);
  return botFetch(`/guilds/${guildId}/members/search?query=${q}&limit=10`);
}

export async function timeoutMember(
  guildId: string,
  userId: string,
  untilIso: string | null,
  reason: string,
) {
  return botFetch(`/guilds/${guildId}/members/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({ communication_disabled_until: untilIso }),
    headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
  });
}

export async function kickMember(guildId: string, userId: string, reason: string) {
  return botFetch(`/guilds/${guildId}/members/${userId}`, {
    method: "DELETE",
    headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
  });
}

export async function banMember(
  guildId: string,
  userId: string,
  reason: string,
  deleteMessageSeconds = 0,
) {
  return botFetch(`/guilds/${guildId}/bans/${userId}`, {
    method: "PUT",
    body: JSON.stringify({ delete_message_seconds: deleteMessageSeconds }),
    headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
  });
}

export async function createChannel(
  guildId: string,
  body: Record<string, unknown>,
): Promise<DiscordChannel> {
  return botFetch(`/guilds/${guildId}/channels`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function createRole(
  guildId: string,
  body: Record<string, unknown>,
): Promise<DiscordRole> {
  return botFetch(`/guilds/${guildId}/roles`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function addRole(guildId: string, userId: string, roleId: string, reason: string) {
  return botFetch(`/guilds/${guildId}/members/${userId}/roles/${roleId}`, {
    method: "PUT",
    headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
  });
}

export async function removeRole(guildId: string, userId: string, roleId: string, reason: string) {
  return botFetch(`/guilds/${guildId}/members/${userId}/roles/${roleId}`, {
    method: "DELETE",
    headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
  });
}

export async function editChannelPermissions(
  channelId: string,
  overwriteId: string,
  body: { type: number; allow: string; deny: string },
  reason: string,
) {
  return botFetch(`/channels/${channelId}/permissions/${overwriteId}`, {
    method: "PUT",
    body: JSON.stringify(body),
    headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
  });
}

export async function modifyChannel(
  channelId: string,
  body: Record<string, unknown>,
  reason: string,
) {
  return botFetch(`/channels/${channelId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "X-Audit-Log-Reason": reason.slice(0, 512) },
  });
}

export async function getGuild(guildId: string) {
  return botFetch<{ id: string; name: string; owner_id: string }>(`/guilds/${guildId}`);
}

export async function listGuildMembers(
  guildId: string,
  after?: string,
): Promise<DiscordMember[]> {
  const qs = new URLSearchParams({ limit: "1000" });
  if (after) qs.set("after", after);
  return botFetch(`/guilds/${guildId}/members?${qs}`);
}

/** Soft lockdown: deny Send Messages for @everyone on all text channels */
export async function setLockdown(guildId: string, locked: boolean, slowmodeSeconds = 10) {
  const channels = await getGuildChannels(guildId);
  const everyoneId = guildId; // @everyone role id === guild id
  const SEND = 1n << 11n;
  const ADD_REACTIONS = 1n << 6n;
  const actions: string[] = [];

  for (const ch of channels) {
    // 0 guild text, 5 announcement, 15 forum
    if (![0, 5, 15].includes(ch.type)) continue;
    if (locked) {
      await editChannelPermissions(
        ch.id,
        everyoneId,
        { type: 0, allow: "0", deny: (SEND | ADD_REACTIONS).toString() },
        "Dashboard lockdown",
      );
      if (ch.type === 0 || ch.type === 5) {
        await modifyChannel(ch.id, { rate_limit_per_user: slowmodeSeconds }, "Dashboard lockdown");
      }
      actions.push(`lock:${ch.name}`);
    } else {
      await editChannelPermissions(
        ch.id,
        everyoneId,
        { type: 0, allow: "0", deny: "0" },
        "Dashboard unlock",
      ).catch(() => null);
      if (ch.type === 0 || ch.type === 5) {
        await modifyChannel(ch.id, { rate_limit_per_user: 0 }, "Dashboard unlock").catch(() => null);
      }
      actions.push(`unlock:${ch.name}`);
    }
  }
  return actions;
}
