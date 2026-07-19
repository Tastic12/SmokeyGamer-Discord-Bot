import type { FastifyPluginAsync } from "fastify";
import { prisma, type Prisma } from "@smokey/db";
import {
  GuildSettingsSchema,
  defaultGuildSettings,
  StaffRank,
} from "@smokey/shared";
import { fetchUserGuilds, hasManageGuild } from "../lib/discord.js";
import { botGuilds, getGuildChannels, getGuildRoles } from "../lib/bot-discord.js";
import { requireSession } from "../lib/session.js";
import { broadcast } from "../ws.js";

async function ensureAccess(accessToken: string, guildId: string) {
  const guilds = await fetchUserGuilds(accessToken);
  const guild = guilds.find((g) => g.id === guildId);
  if (!guild || (!guild.owner && !hasManageGuild(guild.permissions))) {
    const err = new Error("Forbidden");
    (err as Error & { statusCode: number }).statusCode = 403;
    throw err;
  }
  return guild;
}

export const guildRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", async (req) => {
    const session = await requireSession(req);
    const discordGuilds = await fetchUserGuilds(session.accessToken);
    const manageable = discordGuilds.filter((g) => g.owner || hasManageGuild(g.permissions));
    let botGuildIds = new Set<string>();
    try {
      botGuildIds = new Set((await botGuilds()).map((g) => g.id));
    } catch {
      botGuildIds = new Set(
        (await prisma.guild.findMany({ select: { id: true } })).map((g) => g.id),
      );
    }

    return manageable.map((g) => ({
      id: g.id,
      name: g.name,
      icon: g.icon,
      botPresent: botGuildIds.has(g.id),
    }));
  });


  app.get<{ Params: { guildId: string } }>("/:guildId/settings", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);

    const guild = await prisma.guild.upsert({
      where: { id: req.params.guildId },
      create: {
        id: req.params.guildId,
        settings: defaultGuildSettings() as Prisma.InputJsonValue,
      },
      update: {},
    });
    const settings = GuildSettingsSchema.parse(guild.settings ?? {});

    // Include channel/role lists here so Settings dropdowns work even if /meta fails
    let channels: Array<{ id: string; name: string; type: number }> = [];
    let roles: Array<{ id: string; name: string }> = [];
    let metaError: string | null = null;
    try {
      const [ch, rl] = await Promise.all([
        getGuildChannels(req.params.guildId),
        getGuildRoles(req.params.guildId),
      ]);
      channels = ch
        .filter((c) => [0, 5].includes(c.type))
        .map((c) => ({ id: c.id, name: c.name, type: c.type }))
        .sort((a, b) => a.name.localeCompare(b.name));
      roles = rl
        .filter((r) => r.name !== "@everyone" && !r.managed)
        .map((r) => ({ id: r.id, name: r.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch (err) {
      metaError = err instanceof Error ? err.message : "Could not load channels from Discord";
    }

    return { ...settings, channels, roles, metaError };
  });

  app.patch<{ Params: { guildId: string }; Body: Record<string, unknown> }>(
    "/:guildId/settings",
    async (req) => {
      const session = await requireSession(req);
      await ensureAccess(session.accessToken, req.params.guildId);

      const guild = await prisma.guild.upsert({
        where: { id: req.params.guildId },
        create: {
          id: req.params.guildId,
          settings: defaultGuildSettings() as Prisma.InputJsonValue,
        },
        update: {},
      });
      const current = GuildSettingsSchema.parse(guild.settings ?? {});
      const next = GuildSettingsSchema.parse({ ...current, ...req.body });
      await prisma.guild.update({
        where: { id: req.params.guildId },
        data: { settings: next as Prisma.InputJsonValue },
      });
      broadcast({ type: "settings.updated", payload: { guildId: req.params.guildId } });
      return next;
    },
  );

  app.get<{ Params: { guildId: string }; Querystring: { q?: string; status?: string } }>(
    "/:guildId/cases",
    async (req) => {
      const session = await requireSession(req);
      await ensureAccess(session.accessToken, req.params.guildId);

      return prisma.case.findMany({
        where: {
          guildId: req.params.guildId,
          status: req.query.status || undefined,
          OR: req.query.q
            ? [
                { targetId: { contains: req.query.q } },
                { reason: { contains: req.query.q, mode: "insensitive" } },
              ]
            : undefined,
        },
        orderBy: { caseNumber: "desc" },
        take: 50,
        include: { punishment: true, warnings: true },
      });
    },
  );

  app.get<{ Params: { guildId: string; caseNumber: string } }>(
    "/:guildId/cases/:caseNumber",
    async (req) => {
      const session = await requireSession(req);
      await ensureAccess(session.accessToken, req.params.guildId);
      const caseNumber = Number(req.params.caseNumber);
      return prisma.case.findUnique({
        where: {
          guildId_caseNumber: { guildId: req.params.guildId, caseNumber },
        },
        include: { evidence: true, notes: true, warnings: true, punishment: true },
      });
    },
  );

  app.get<{ Params: { guildId: string } }>("/:guildId/punishments", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    return prisma.punishment.findMany({
      where: { guildId: req.params.guildId, active: true },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { case: true },
    });
  });

  app.get<{ Params: { guildId: string } }>("/:guildId/filters", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    return prisma.filterList.findMany({
      where: { guildId: req.params.guildId },
      orderBy: { createdAt: "desc" },
    });
  });

  app.post<{
    Params: { guildId: string };
    Body: { type: string; pattern: string };
  }>("/:guildId/filters", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const created = await prisma.filterList.create({
      data: {
        guildId: req.params.guildId,
        type: req.body.type,
        pattern: req.body.pattern,
      },
    });
    broadcast({ type: "filters.updated", payload: { guildId: req.params.guildId } });
    return created;
  });

  app.delete<{ Params: { guildId: string; filterId: string } }>(
    "/:guildId/filters/:filterId",
    async (req) => {
      const session = await requireSession(req);
      await ensureAccess(session.accessToken, req.params.guildId);
      await prisma.filterList.deleteMany({
        where: { id: req.params.filterId, guildId: req.params.guildId },
      });
      return { ok: true };
    },
  );

  app.patch<{
    Params: { guildId: string; filterId: string };
    Body: { enabled?: boolean };
  }>("/:guildId/filters/:filterId", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    return prisma.filterList.update({
      where: { id: req.params.filterId },
      data: { enabled: req.body.enabled },
    });
  });

  app.get<{ Params: { guildId: string }; Querystring: { limit?: string } }>(
    "/:guildId/logs",
    async (req) => {
      const session = await requireSession(req);
      await ensureAccess(session.accessToken, req.params.guildId);
      const limit = Math.min(Number(req.query.limit ?? 50), 200);
      return prisma.modLog.findMany({
        where: { guildId: req.params.guildId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
    },
  );

  app.get<{ Params: { guildId: string } }>("/:guildId/staff-roles", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    return prisma.staffRole.findMany({ where: { guildId: req.params.guildId } });
  });

  app.put<{
    Params: { guildId: string };
    Body: { roleId: string; rank: number };
  }>("/:guildId/staff-roles", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const rank = req.body.rank as StaffRank;
    return prisma.staffRole.upsert({
      where: {
        guildId_roleId: { guildId: req.params.guildId, roleId: req.body.roleId },
      },
      create: { guildId: req.params.guildId, roleId: req.body.roleId, rank },
      update: { rank },
    });
  });
};
