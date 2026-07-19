import { prisma, type Prisma } from "@smokey/db";
import { defaultGuildSettings, GuildSettingsSchema } from "@smokey/shared";
import {
  addRole,
  createChannel,
  createRole,
  getGuild,
  getGuildChannels,
  getGuildRoles,
  listGuildMembers,
  modifyChannel,
  type DiscordChannel,
  type DiscordMember,
  type DiscordRole,
} from "../lib/bot-discord.js";
import type { ServerTemplate, TemplateChannel } from "./templates.js";

const VIEW_CHANNEL = 1n << 10n;
const SEND_MESSAGES = 1n << 11n;
const CONNECT = 1n << 20n;
const SPEAK = 1n << 21n;

export type Snapshot = {
  takenAt: string;
  guildId: string;
  channels: DiscordChannel[];
  roles: DiscordRole[];
};

export type ApplyPlan = {
  templateId: string;
  createRoles: { key: string; name: string }[];
  createChannels: { key: string; name: string; type: string }[];
  roleMappingSuggestions: { oldRoleId: string; oldName: string; templateKey: string | null }[];
  archiveOldChannels: boolean;
};

export function buildPlan(
  template: ServerTemplate,
  snapshot: Snapshot,
  archiveOldChannels: boolean,
): ApplyPlan {
  const existingRoleNames = new Set(snapshot.roles.map((r) => r.name.toLowerCase()));
  const createRoles = template.roles
    .filter((r) => !existingRoleNames.has(r.name.toLowerCase()))
    .map((r) => ({ key: r.key, name: r.name }));

  const existingChannelNames = new Set(snapshot.channels.map((c) => c.name.toLowerCase()));
  const createChannels = template.channels
    .filter((c) => !existingChannelNames.has(c.name.toLowerCase()))
    .map((c) => ({ key: c.key, name: c.name, type: c.type }));

  const roleMappingSuggestions = snapshot.roles
    .filter((r) => r.name !== "@everyone" && !r.managed)
    .map((r) => {
      const lower = r.name.toLowerCase();
      let templateKey: string | null = null;
      if (/^owner$|server owner/.test(lower)) templateKey = "owner";
      else if (/(admin|owner)/.test(lower)) templateKey = "admin";
      else if (/(mod|staff)/.test(lower)) templateKey = template.roles.some((x) => x.key === "mod")
        ? "mod"
        : "admin";
      else if (/(gamer|gaming)/.test(lower)) templateKey = "gamer";
      else if (/(friend|homie|close)/.test(lower)) templateKey = template.roles.some((x) => x.key === "friends")
        ? "friends"
        : "gamer";
      else if (/(people|member|verified|newbie|new)/.test(lower)) templateKey = template.roles.some((x) => x.key === "people")
        ? "people"
        : "member";
      return { oldRoleId: r.id, oldName: r.name, templateKey };
    });

  return {
    templateId: template.id,
    createRoles,
    createChannels,
    roleMappingSuggestions,
    archiveOldChannels,
  };
}

export async function applyTemplate(options: {
  guildId: string;
  template: ServerTemplate;
  archiveOldChannels: boolean;
  roleMapping: Record<string, string>;
  actorId: string;
}) {
  const { guildId, template, archiveOldChannels, roleMapping, actorId } = options;
  const log: string[] = [];
  const guildInfo = await getGuild(guildId);

  const roles = await getGuildRoles(guildId);
  const roleIdByKey = new Map<string, string>();

  for (const tr of template.roles) {
    const existing = roles.find((r) => r.name.toLowerCase() === tr.name.toLowerCase());
    if (existing) {
      roleIdByKey.set(tr.key, existing.id);
      log.push(`role.exists:${tr.name}`);
      continue;
    }
    const created = await createRole(guildId, {
      name: tr.name,
      color: tr.color,
      hoist: tr.hoist ?? false,
      mentionable: tr.mentionable ?? false,
      permissions: tr.permissions ?? "0",
    });
    roleIdByKey.set(tr.key, created.id);
    log.push(`role.created:${tr.name}`);
    await sleep(350);
  }

  // Give Owner role to Discord server owner (display + hierarchy)
  const ownerRoleId = roleIdByKey.get("owner");
  if (ownerRoleId && guildInfo.owner_id) {
    await addRole(guildId, guildInfo.owner_id, ownerRoleId, "Server organizer: Owner role").catch(
      () => null,
    );
    log.push(`owner.roleAssigned:${guildInfo.owner_id}`);
  }

  const channels = await getGuildChannels(guildId);
  const channelIdByKey = new Map<string, string>();

  for (const tc of template.channels.filter((c) => c.type === "category")) {
    const existing = channels.find(
      (c) => c.type === 4 && c.name.toLowerCase() === tc.name.toLowerCase(),
    );
    if (existing) {
      channelIdByKey.set(tc.key, existing.id);
      continue;
    }
    const created = await createChannel(guildId, {
      name: tc.name,
      type: 4,
      permission_overwrites: buildOverwrites(tc, roleIdByKey, guildId),
    });
    channelIdByKey.set(tc.key, created.id);
    log.push(`category.created:${tc.name}`);
    await sleep(350);
  }

  for (const tc of template.channels.filter((c) => c.type !== "category")) {
    const type = tc.type === "voice" ? 2 : 0;
    const existing = channels.find(
      (c) => c.type === type && c.name.toLowerCase() === tc.name.toLowerCase(),
    );
    if (existing) {
      channelIdByKey.set(tc.key, existing.id);
      continue;
    }
    const parentId = tc.parentKey ? channelIdByKey.get(tc.parentKey) : undefined;
    const created = await createChannel(guildId, {
      name: tc.name,
      type,
      parent_id: parentId,
      topic: tc.topic,
      permission_overwrites: buildOverwrites(tc, roleIdByKey, guildId),
    });
    channelIdByKey.set(tc.key, created.id);
    log.push(`channel.created:${tc.name}`);
    await sleep(350);
  }

  const members = await fetchAllMembers(guildId);
  let mapped = 0;
  for (const member of members) {
    if (!member.user || member.user.bot) continue;
    const keys = new Set<string>();
    for (const roleId of member.roles) {
      const mappedKey = roleMapping[roleId];
      if (mappedKey) keys.add(mappedKey);
    }
    for (const key of keys) {
      const newRoleId = roleIdByKey.get(key);
      if (!newRoleId || member.roles.includes(newRoleId)) continue;
      await addRole(guildId, member.user.id, newRoleId, "Server organizer role mapping").catch(
        () => null,
      );
      mapped += 1;
      await sleep(250);
    }
  }
  log.push(`members.mapped:${mapped}`);

  if (archiveOldChannels) {
    const templateNames = new Set(template.channels.map((c) => c.name.toLowerCase()));
    const fresh = await getGuildChannels(guildId);
    let archived = 0;
    for (const ch of fresh) {
      if (ch.type === 4) continue;
      if (templateNames.has(ch.name.toLowerCase())) continue;
      if (ch.name.startsWith("z-archive-")) continue;
      await modifyChannel(
        ch.id,
        { name: `z-archive-${ch.name}`.slice(0, 100) },
        "Server organizer archive — history kept, reopen anytime",
      ).catch(() => null);
      archived += 1;
      await sleep(300);
    }
    log.push(`channels.archived:${archived}`);
  }

  // Wire bot settings to staff channels + People auto-role
  const joinsId = channelIdByKey.get("joins");
  const adminLogsId = channelIdByKey.get("admin-logs") ?? channelIdByKey.get("mod-logs");
  const peopleRoleId = roleIdByKey.get("people") ?? roleIdByKey.get("member");
  const adminRoleId = roleIdByKey.get("admin");
  const ownerRoleId2 = roleIdByKey.get("owner");

  const guildRow = await prisma.guild.upsert({
    where: { id: guildId },
    create: { id: guildId, settings: defaultGuildSettings() as Prisma.InputJsonValue },
    update: {},
  });
  const current = GuildSettingsSchema.parse(guildRow.settings ?? {});
  const next = GuildSettingsSchema.parse({
    ...current,
    welcomeEnabled: true,
    welcomeChannelId: joinsId ?? current.welcomeChannelId,
    autoRoleId: peopleRoleId ?? current.autoRoleId,
    modLogChannelId: adminLogsId ?? current.modLogChannelId,
    messageLogChannelId: adminLogsId ?? current.messageLogChannelId,
    memberLogChannelId: joinsId ?? current.memberLogChannelId,
    raidAlertChannelId: adminLogsId ?? current.raidAlertChannelId,
    modAlertRoleId: adminRoleId ?? current.modAlertRoleId,
  });
  await prisma.guild.update({
    where: { id: guildId },
    data: { settings: next as Prisma.InputJsonValue },
  });
  log.push("settings.wired");

  if (adminRoleId) {
    await prisma.staffRole.upsert({
      where: { guildId_roleId: { guildId, roleId: adminRoleId } },
      create: { guildId, roleId: adminRoleId, rank: 40 },
      update: { rank: 40 },
    });
  }
  if (ownerRoleId2) {
    await prisma.staffRole.upsert({
      where: { guildId_roleId: { guildId, roleId: ownerRoleId2 } },
      create: { guildId, roleId: ownerRoleId2, rank: 50 },
      update: { rank: 50 },
    });
  }

  await prisma.modLog.create({
    data: {
      guildId,
      eventType: "organizer.apply",
      actorId,
      payload: { templateId: template.id, log },
    },
  });

  return { ok: true, log, roleIdByKey: Object.fromEntries(roleIdByKey) };
}

function buildOverwrites(
  tc: TemplateChannel,
  roleIdByKey: Map<string, string>,
  everyoneId: string,
) {
  const isVoice = tc.type === "voice";
  const viewAllow = isVoice ? VIEW_CHANNEL | CONNECT | SPEAK : VIEW_CHANNEL | SEND_MESSAGES;
  const viewOnly = VIEW_CHANNEL;

  // Restricted access list (staff / gamers / etc.)
  if (tc.access?.length) {
    const overwrites: Array<{ id: string; type: number; allow: string; deny: string }> = [
      { id: everyoneId, type: 0, allow: "0", deny: VIEW_CHANNEL.toString() },
    ];
    for (const key of tc.access) {
      const id = roleIdByKey.get(key);
      if (!id) continue;
      overwrites.push({ id, type: 0, allow: viewAllow.toString(), deny: "0" });
    }
    return overwrites;
  }

  // Everyone can view; only listed roles can send (announcements)
  if (tc.sendAccess?.length && !isVoice) {
    const overwrites: Array<{ id: string; type: number; allow: string; deny: string }> = [
      {
        id: everyoneId,
        type: 0,
        allow: viewOnly.toString(),
        deny: SEND_MESSAGES.toString(),
      },
    ];
    for (const key of tc.sendAccess) {
      const id = roleIdByKey.get(key);
      if (!id) continue;
      overwrites.push({
        id,
        type: 0,
        allow: (VIEW_CHANNEL | SEND_MESSAGES).toString(),
        deny: "0",
      });
    }
    return overwrites;
  }

  return [];
}

async function fetchAllMembers(guildId: string): Promise<DiscordMember[]> {
  const members: DiscordMember[] = [];
  let after: string | undefined;
  for (let i = 0; i < 20; i++) {
    const batch = await listGuildMembers(guildId, after);
    if (!batch.length) break;
    members.push(...batch);
    after = batch[batch.length - 1]?.user?.id;
    if (batch.length < 1000) break;
    await sleep(400);
  }
  return members;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
