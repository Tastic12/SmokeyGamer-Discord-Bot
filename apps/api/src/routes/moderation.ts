import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@smokey/db";
import { GuildSettingsSchema } from "@smokey/shared";
import { fetchUserGuilds, hasManageGuild } from "../lib/discord.js";
import { requireSession } from "../lib/session.js";
import {
  addRole,
  banMember,
  botGuilds,
  bulkDeleteMessages,
  collectUserMessagesInWindow,
  getGuild,
  getGuildChannels,
  getGuildMember,
  getGuildRoles,
  kickMember,
  listGuildMembers,
  removeRole,
  searchGuildMembers,
  setLockdown,
  timeoutMember,
} from "../lib/bot-discord.js";
import {
  combinePermissionBits,
  decodePermissionFlags,
} from "../lib/discord-permissions.js";
import { createModCase } from "../services/cases.js";

async function ensureAccess(accessToken: string, guildId: string) {
  const guilds = await fetchUserGuilds(accessToken);
  const guild = guilds.find((g) => g.id === guildId);
  if (!guild || (!guild.owner && !hasManageGuild(guild.permissions))) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }
  return guild;
}

function parseDuration(input: string | undefined): number | undefined {
  if (!input) return undefined;
  const match = /^(\d+)(s|m|h|d)$/i.exec(input.trim());
  if (!match) return undefined;
  const n = Number(match[1]);
  const unit = match[2]!.toLowerCase();
  const mult = unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86400;
  return n * mult;
}

export const moderationRoutes: FastifyPluginAsync = async (app) => {
  app.get("/bot-guilds", async (req) => {
    await requireSession(req);
    return botGuilds();
  });

  app.get<{ Params: { guildId: string } }>("/:guildId/channels", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    try {
      const channels = await getGuildChannels(req.params.guildId);
      return {
        channels: channels
          .filter((c) => [0, 5].includes(Number(c.type)))
          .map((c) => ({ id: c.id, name: c.name, type: Number(c.type) }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      };
    } catch (err) {
      throw Object.assign(
        new Error(err instanceof Error ? err.message : "Could not load channels"),
        { statusCode: 502 },
      );
    }
  });

  app.get<{ Params: { guildId: string } }>("/:guildId/meta", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);

    let channels: Awaited<ReturnType<typeof getGuildChannels>> = [];
    let roles: Awaited<ReturnType<typeof getGuildRoles>> = [];
    let discordError: string | null = null;
    try {
      [channels, roles] = await Promise.all([
        getGuildChannels(req.params.guildId),
        getGuildRoles(req.params.guildId),
      ]);
    } catch (err) {
      discordError = err instanceof Error ? err.message : "Discord API error";
    }

    const settingsRow = await prisma.guild.findUnique({ where: { id: req.params.guildId } });
    const settings = settingsRow
      ? GuildSettingsSchema.parse(settingsRow.settings ?? {})
      : null;

    let roleRows: Array<{
      id: string;
      name: string;
      position: number;
      color: number;
      managed: boolean;
      permissions: string;
      permissionLabels: string[];
      importantPermissions: string[];
      isAdmin: boolean;
    }> = [];
    try {
      roleRows = roles
        .filter((r) => r.name !== "@everyone")
        .map((r) => {
          const decoded = decodePermissionFlags(r.permissions ?? "0");
          return {
            id: r.id,
            name: r.name,
            position: r.position ?? 0,
            color: r.color ?? 0,
            managed: Boolean(r.managed),
            permissions: r.permissions ?? "0",
            permissionLabels: decoded.labels,
            importantPermissions: decoded.important,
            isAdmin: decoded.isAdmin,
          };
        })
        .sort((a, b) => b.position - a.position);
    } catch (err) {
      discordError =
        (discordError ? `${discordError}; ` : "") +
        (err instanceof Error ? err.message : "Failed to parse roles");
    }

    return {
      channels: channels
        .filter((c) => [0, 5].includes(Number(c.type)))
        .map((c) => ({ id: c.id, name: c.name, type: Number(c.type) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      roles: roleRows,
      settings,
      discordError,
    };
  });

  app.post<{
    Params: { guildId: string };
    Body: {
      channelIds: string[];
      userIds: string[];
      windowMinutes: number;
    };
  }>("/:guildId/cleanup", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);

    const channelIds = [...new Set(req.body.channelIds ?? [])].filter(Boolean);
    const userIds = [...new Set(req.body.userIds ?? [])].filter(Boolean);
    const windowMinutes = Number(req.body.windowMinutes);
    if (!channelIds.length) {
      throw Object.assign(new Error("Pick at least one channel"), { statusCode: 400 });
    }
    if (!userIds.length) {
      throw Object.assign(new Error("Pick at least one person"), { statusCode: 400 });
    }
    if (![15, 30, 60, 120, 360, 1440].includes(windowMinutes)) {
      throw Object.assign(new Error("Invalid time window"), { statusCode: 400 });
    }

    const sinceMs = Date.now() - windowMinutes * 60 * 1000;
    const userSet = new Set(userIds);
    const perChannel: Array<{ channelId: string; deleted: number; error?: string }> = [];
    let totalDeleted = 0;

    for (const channelId of channelIds) {
      try {
        const ids = await collectUserMessagesInWindow({
          channelId,
          userIds: userSet,
          sinceMs,
          maxScan: 800,
        });
        // Bulk delete only works for messages < 14 days (all of these are)
        await bulkDeleteMessages(
          channelId,
          ids,
          `Dashboard cleanup by ${session.userId} (${windowMinutes}m)`,
        );
        perChannel.push({ channelId, deleted: ids.length });
        totalDeleted += ids.length;
      } catch (err) {
        perChannel.push({
          channelId,
          deleted: 0,
          error: err instanceof Error ? err.message : "Failed",
        });
      }
      await new Promise((r) => setTimeout(r, 400));
    }

    await prisma.modLog.create({
      data: {
        guildId: req.params.guildId,
        eventType: "dashboard.cleanup",
        actorId: session.userId,
        payload: {
          windowMinutes,
          userIds,
          totalDeleted,
          perChannel,
        },
      },
    });

    return { ok: true, totalDeleted, perChannel };
  });

  app.get<{ Params: { guildId: string } }>("/:guildId/permissions", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);

    const [roles, membersPage, guildInfo, staffRoles] = await Promise.all([
      getGuildRoles(req.params.guildId),
      listGuildMembers(req.params.guildId),
      getGuild(req.params.guildId),
      prisma.staffRole.findMany({ where: { guildId: req.params.guildId } }),
    ]);

    // Load more members for counts (capped)
    const allMembers = [...membersPage];
    let after = membersPage[membersPage.length - 1]?.user?.id;
    for (let i = 0; i < 4 && after; i++) {
      const batch = await listGuildMembers(req.params.guildId, after);
      if (!batch.length) break;
      allMembers.push(...batch);
      after = batch[batch.length - 1]?.user?.id;
      if (batch.length < 1000) break;
    }

    const staffByRole = new Map(staffRoles.map((s) => [s.roleId, s.rank]));
    const everyone = roles.find((r) => r.id === req.params.guildId);
    const roleRows = roles
      .filter((r) => r.name !== "@everyone")
      .map((r) => {
        const decoded = decodePermissionFlags(r.permissions);
        const holders = allMembers.filter(
          (m) => m.roles.includes(r.id) && !m.user?.bot,
        ).length;
        return {
          id: r.id,
          name: r.name,
          color: r.color,
          position: r.position,
          managed: r.managed,
          memberCount: holders,
          botStaffRank: staffByRole.get(r.id) ?? null,
          permissionLabels: decoded.labels,
          importantPermissions: decoded.important,
          importantPlain: decoded.importantPlain,
          isAdmin: decoded.isAdmin,
        };
      })
      .sort((a, b) => b.position - a.position);

    const people = allMembers
      .filter((m) => m.user && !m.user.bot)
      .map((m) => {
        const memberRoles = roles.filter(
          (r) => r.name !== "@everyone" && m.roles.includes(r.id),
        );
        const bits = combinePermissionBits([
          everyone?.permissions ?? "0",
          ...memberRoles.map((r) => r.permissions),
        ]);
        const decoded = decodePermissionFlags(bits);
        const isOwner = m.user!.id === guildInfo.owner_id;
        return {
          id: m.user!.id,
          displayName: m.nick || m.user!.global_name || m.user!.username || "unknown",
          username: m.user!.username ?? "unknown",
          isOwner,
          roleIds: m.roles,
          roles: memberRoles
            .sort((a, b) => b.position - a.position)
            .map((r) => ({
              id: r.id,
              name: r.name,
              color: r.color,
              managed: r.managed,
              importantPermissions: decodePermissionFlags(r.permissions).important,
            })),
          importantPermissions: isOwner
            ? ["Server Owner (full control)"]
            : decoded.important,
          importantPlain: isOwner
            ? [
                {
                  label: "Server Owner",
                  plain: "Discord owner — full control of the server.",
                },
              ]
            : decoded.importantPlain,
          isAdmin: isOwner || decoded.isAdmin,
          needsReview: !isOwner && decoded.important.length > 0,
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    const assignableRoles = roles
      .filter((r) => r.name !== "@everyone" && !r.managed)
      .sort((a, b) => b.position - a.position)
      .map((r) => ({
        id: r.id,
        name: r.name,
        color: r.color,
        importantPermissions: decodePermissionFlags(r.permissions).important,
        isAdmin: decodePermissionFlags(r.permissions).isAdmin,
      }));

    return {
      roles: roleRows,
      members: people,
      assignableRoles,
      reviewCount: people.filter((p) => p.needsReview).length,
    };
  });

  app.post<{
    Params: { guildId: string; userId: string };
    Body: { roleId: string };
  }>("/:guildId/members/:userId/roles", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const roleId = req.body.roleId?.trim();
    if (!roleId) throw Object.assign(new Error("roleId required"), { statusCode: 400 });

    const [roles, guildInfo] = await Promise.all([
      getGuildRoles(req.params.guildId),
      getGuild(req.params.guildId),
    ]);
    const role = roles.find((r) => r.id === roleId);
    if (!role || role.managed || role.name === "@everyone") {
      throw Object.assign(new Error("That role can’t be assigned from the dashboard"), {
        statusCode: 400,
      });
    }
    // Never grant Owner role to anyone except Discord server owner
    if (/^owners?$/i.test(role.name) && req.params.userId !== guildInfo.owner_id) {
      throw Object.assign(new Error("Owner role is only for the Discord server owner"), {
        statusCode: 403,
      });
    }

    await addRole(
      req.params.guildId,
      req.params.userId,
      roleId,
      `Dashboard role add by ${session.userId}`,
    );
    return { ok: true };
  });

  app.delete<{
    Params: { guildId: string; userId: string; roleId: string };
  }>("/:guildId/members/:userId/roles/:roleId", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);

    const roles = await getGuildRoles(req.params.guildId);
    const role = roles.find((r) => r.id === req.params.roleId);
    if (!role || role.managed || role.name === "@everyone") {
      throw Object.assign(new Error("That role can’t be removed from the dashboard"), {
        statusCode: 400,
      });
    }

    await removeRole(
      req.params.guildId,
      req.params.userId,
      req.params.roleId,
      `Dashboard role remove by ${session.userId}`,
    );
    return { ok: true };
  });

  app.get<{
    Params: { guildId: string };
    Querystring: { after?: string; limit?: string };
  }>("/:guildId/members", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);

    const limit = Math.min(Number(req.query.limit ?? 100), 1000);
    // Fetch pages until we have enough for a usable list (cap ~500 for UI)
    const all: Array<{
      id: string;
      username: string;
      displayName: string;
      avatar: string | null;
      bot: boolean;
      roles: string[];
    }> = [];
    let after = req.query.after;
    for (let i = 0; i < 5 && all.length < 500; i++) {
      const batch = await listGuildMembers(req.params.guildId, after);
      if (!batch.length) break;
      for (const m of batch) {
        if (!m.user) continue;
        all.push({
          id: m.user.id,
          username: m.user.username ?? "unknown",
          displayName: m.nick || m.user.global_name || m.user.username || "unknown",
          avatar: m.user.avatar ?? null,
          bot: Boolean(m.user.bot),
          roles: m.roles,
        });
      }
      after = batch[batch.length - 1]?.user?.id;
      if (batch.length < 1000) break;
    }

    const people = all.filter((m) => !m.bot).sort((a, b) => a.displayName.localeCompare(b.displayName));
    return {
      members: people.slice(0, limit),
      totalLoaded: people.length,
      nextAfter: after ?? null,
    };
  });

  app.get<{ Params: { guildId: string }; Querystring: { q?: string } }>(
    "/:guildId/members/search",
    async (req) => {
      const session = await requireSession(req);
      await ensureAccess(session.accessToken, req.params.guildId);
      const q = (req.query.q ?? "").trim();
      if (q.length < 1) return [];

      // Discord snowflake lookup
      if (/^\d{16,20}$/.test(q)) {
        try {
          const m = await getGuildMember(req.params.guildId, q);
          return [
            {
              id: m.user?.id ?? q,
              username: m.user?.username ?? "unknown",
              displayName: m.nick || m.user?.global_name || m.user?.username || "unknown",
              avatar: m.user?.avatar ?? null,
              roles: m.roles,
            },
          ];
        } catch {
          return [];
        }
      }

      const members = await searchGuildMembers(req.params.guildId, q);
      return members.map((m) => ({
        id: m.user?.id,
        username: m.user?.username,
        displayName: m.nick || m.user?.global_name || m.user?.username,
        avatar: m.user?.avatar ?? null,
        roles: m.roles,
      }));
    },
  );

  app.get<{ Params: { guildId: string; userId: string } }>(
    "/:guildId/members/:userId",
    async (req) => {
      const session = await requireSession(req);
      await ensureAccess(session.accessToken, req.params.guildId);

      const [member, roles, guildInfo, warnings, cases, punishments, notes] =
        await Promise.all([
          getGuildMember(req.params.guildId, req.params.userId),
          getGuildRoles(req.params.guildId),
          getGuild(req.params.guildId),
          prisma.warning.findMany({
            where: { guildId: req.params.guildId, targetId: req.params.userId },
            orderBy: { createdAt: "desc" },
            take: 20,
            include: { case: true },
          }),
          prisma.case.findMany({
            where: { guildId: req.params.guildId, targetId: req.params.userId },
            orderBy: { caseNumber: "desc" },
            take: 20,
          }),
          prisma.punishment.findMany({
            where: {
              guildId: req.params.guildId,
              targetId: req.params.userId,
              active: true,
            },
          }),
          prisma.staffNote.findMany({
            where: { guildId: req.params.guildId, targetId: req.params.userId },
            orderBy: { createdAt: "desc" },
            take: 20,
          }),
        ]);

      const everyone = roles.find((r) => r.id === req.params.guildId);
      const memberRoles = roles
        .filter((r) => r.name !== "@everyone" && member.roles.includes(r.id))
        .sort((a, b) => b.position - a.position);
      const isOwner = member.user?.id === guildInfo.owner_id;
      const bits = combinePermissionBits([
        everyone?.permissions ?? "0",
        ...memberRoles.map((r) => r.permissions),
      ]);
      const decoded = decodePermissionFlags(bits);

      return {
        member: {
          id: member.user?.id,
          username: member.user?.username,
          displayName: member.nick || member.user?.global_name || member.user?.username,
          avatar: member.user?.avatar ?? null,
          roles: member.roles,
          roleDetails: memberRoles.map((r) => {
            const rd = decodePermissionFlags(r.permissions);
            return {
              id: r.id,
              name: r.name,
              color: r.color,
              importantPermissions: rd.important,
              isAdmin: rd.isAdmin,
            };
          }),
          isOwner,
          importantPermissions: isOwner
            ? ["Server Owner (full control)"]
            : decoded.important,
          permissionLabels: isOwner
            ? ["Server Owner (full control)"]
            : decoded.labels,
          joinedAt: member.joined_at,
          timedOutUntil: member.communication_disabled_until,
        },
        warnings,
        cases,
        punishments,
        notes,
        activeWarningCount: warnings.filter((w) => w.active).length,
      };
    },
  );

  app.post<{
    Params: { guildId: string };
    Body: { userId: string; reason?: string; note?: string };
  }>("/:guildId/actions/warn", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const reason = req.body.reason?.trim() || "No reason provided";
    const created = await createModCase({
      guildId: req.params.guildId,
      targetId: req.body.userId,
      moderatorId: session.userId,
      type: "WARN",
      reason,
    });
    if (req.body.note?.trim()) {
      await prisma.staffNote.create({
        data: {
          guildId: req.params.guildId,
          caseId: created.id,
          targetId: req.body.userId,
          authorId: session.userId,
          content: req.body.note.trim(),
        },
      });
    }
    return { ok: true, caseNumber: created.caseNumber };
  });

  app.post<{
    Params: { guildId: string };
    Body: { userId: string; duration?: string; reason?: string };
  }>("/:guildId/actions/timeout", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const seconds = parseDuration(req.body.duration) ?? 3600;
    const reason = req.body.reason?.trim() || "No reason provided";
    const until = new Date(Date.now() + Math.min(seconds, 28 * 24 * 3600) * 1000).toISOString();
    await timeoutMember(req.params.guildId, req.body.userId, until, reason);
    const created = await createModCase({
      guildId: req.params.guildId,
      targetId: req.body.userId,
      moderatorId: session.userId,
      type: "TIMEOUT",
      reason,
      durationSeconds: seconds,
    });
    return { ok: true, caseNumber: created.caseNumber };
  });

  app.post<{
    Params: { guildId: string };
    Body: { userId: string; reason?: string };
  }>("/:guildId/actions/kick", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const reason = req.body.reason?.trim() || "No reason provided";
    const created = await createModCase({
      guildId: req.params.guildId,
      targetId: req.body.userId,
      moderatorId: session.userId,
      type: "KICK",
      reason,
    });
    await kickMember(req.params.guildId, req.body.userId, reason);
    return { ok: true, caseNumber: created.caseNumber };
  });

  app.post<{
    Params: { guildId: string };
    Body: { userId: string; reason?: string; duration?: string };
  }>("/:guildId/actions/ban", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const reason = req.body.reason?.trim() || "No reason provided";
    const durationSeconds = parseDuration(req.body.duration);
    await banMember(req.params.guildId, req.body.userId, reason);
    const created = await createModCase({
      guildId: req.params.guildId,
      targetId: req.body.userId,
      moderatorId: session.userId,
      type: "BAN",
      reason,
      durationSeconds,
    });
    return { ok: true, caseNumber: created.caseNumber };
  });

  app.post<{
    Params: { guildId: string };
    Body: { userId: string; reason?: string };
  }>("/:guildId/actions/unmute", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const reason = req.body.reason?.trim() || "Timeout removed";
    await timeoutMember(req.params.guildId, req.body.userId, null, reason);
    await prisma.punishment.updateMany({
      where: {
        guildId: req.params.guildId,
        targetId: req.body.userId,
        type: "TIMEOUT",
        active: true,
      },
      data: { active: false },
    });
    const created = await createModCase({
      guildId: req.params.guildId,
      targetId: req.body.userId,
      moderatorId: session.userId,
      type: "UNMUTE",
      reason,
    });
    return { ok: true, caseNumber: created.caseNumber };
  });

  app.post<{
    Params: { guildId: string };
    Body: { locked: boolean };
  }>("/:guildId/actions/lockdown", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const settingsRow = await prisma.guild.findUnique({ where: { id: req.params.guildId } });
    const settings = GuildSettingsSchema.parse(settingsRow?.settings ?? {});
    const actions = await setLockdown(
      req.params.guildId,
      req.body.locked,
      settings.raidSlowmodeSeconds,
    );
    await prisma.modLog.create({
      data: {
        guildId: req.params.guildId,
        eventType: req.body.locked ? "dashboard.lockdown" : "dashboard.unlock",
        actorId: session.userId,
        payload: { actions: actions.slice(0, 50) },
      },
    });
    return { ok: true, actions: actions.length };
  });

  app.get<{ Params: { guildId: string } }>("/:guildId/overview", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const guildId = req.params.guildId;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [openCases, activePunishments, recentLogs, warnsToday] = await Promise.all([
      prisma.case.count({ where: { guildId, status: "OPEN" } }),
      prisma.punishment.count({ where: { guildId, active: true } }),
      prisma.modLog.findMany({
        where: { guildId },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.warning.count({ where: { guildId, createdAt: { gte: since } } }),
    ]);

    return { openCases, activePunishments, warnsToday, recentLogs };
  });
};
