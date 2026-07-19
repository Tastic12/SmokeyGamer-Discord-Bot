import { prisma, type Prisma } from "@smokey/db";
import {
  addRole,
  createChannel,
  createRole,
  getGuildChannels,
  getGuildRoles,
  listGuildMembers,
  modifyChannel,
  type DiscordChannel,
  type DiscordMember,
  type DiscordRole,
} from "../lib/bot-discord.js";
import type { ServerTemplate } from "./templates.js";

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
      if (/(admin|owner)/.test(lower)) templateKey = "admin";
      else if (/(mod|staff)/.test(lower)) templateKey = "mod";
      else if (/(friend|homie|close)/.test(lower)) templateKey = "friends";
      else if (/(vip|og)/.test(lower)) templateKey = "vip";
      else if (/(member|gamer|verified)/.test(lower)) templateKey = "member";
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
      permission_overwrites: overwritesFor(tc.access, roleIdByKey, guildId, "category"),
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
      permission_overwrites: overwritesFor(tc.access, roleIdByKey, guildId, tc.type),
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
        "Server organizer archive",
      ).catch(() => null);
      archived += 1;
      await sleep(300);
    }
    log.push(`channels.archived:${archived}`);
  }

  const modLogsId = channelIdByKey.get("mod-logs");
  if (modLogsId) {
    const guild = await prisma.guild.upsert({
      where: { id: guildId },
      create: { id: guildId, settings: {} },
      update: {},
    });
    const settings = (guild.settings as Record<string, unknown>) ?? {};
    await prisma.guild.update({
      where: { id: guildId },
      data: {
        settings: {
          ...settings,
          modLogChannelId: modLogsId,
          messageLogChannelId: modLogsId,
          memberLogChannelId: modLogsId,
          raidAlertChannelId: modLogsId,
        } as Prisma.InputJsonValue,
      },
    });
    log.push("settings.modLogsWired");
  }

  const modRole = roleIdByKey.get("mod");
  const adminRole = roleIdByKey.get("admin");
  if (modRole) {
    await prisma.staffRole.upsert({
      where: { guildId_roleId: { guildId, roleId: modRole } },
      create: { guildId, roleId: modRole, rank: 20 },
      update: { rank: 20 },
    });
  }
  if (adminRole) {
    await prisma.staffRole.upsert({
      where: { guildId_roleId: { guildId, roleId: adminRole } },
      create: { guildId, roleId: adminRole, rank: 40 },
      update: { rank: 40 },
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

function overwritesFor(
  access: string[] | undefined,
  roleIdByKey: Map<string, string>,
  everyoneId: string,
  kind: string,
) {
  if (!access?.length) return [];
  const allowBits =
    kind === "voice" ? VIEW_CHANNEL | CONNECT | SPEAK : VIEW_CHANNEL | SEND_MESSAGES;
  const overwrites: Array<{ id: string; type: number; allow: string; deny: string }> = [
    { id: everyoneId, type: 0, allow: "0", deny: VIEW_CHANNEL.toString() },
  ];
  for (const key of access) {
    const id = roleIdByKey.get(key);
    if (!id) continue;
    overwrites.push({ id, type: 0, allow: allowBits.toString(), deny: "0" });
  }
  return overwrites;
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
