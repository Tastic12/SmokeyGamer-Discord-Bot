import type { FastifyPluginAsync } from "fastify";
import { fetchUserGuilds, hasManageGuild } from "../lib/discord.js";
import { requireSession } from "../lib/session.js";
import { getGuildChannels, getGuildRoles } from "../lib/bot-discord.js";
import { TEMPLATES, getTemplate } from "../organizer/templates.js";
import { applyTemplate, buildPlan, type Snapshot } from "../organizer/apply.js";

async function ensureAccess(accessToken: string, guildId: string) {
  const guilds = await fetchUserGuilds(accessToken);
  const guild = guilds.find((g) => g.id === guildId);
  if (!guild || (!guild.owner && !hasManageGuild(guild.permissions))) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }
  return guild;
}

export const organizerRoutes: FastifyPluginAsync = async (app) => {
  app.get("/templates", async (req) => {
    await requireSession(req);
    return TEMPLATES.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      roleCount: t.roles.length,
      channelCount: t.channels.length,
    }));
  });

  app.get<{ Params: { guildId: string } }>("/:guildId/snapshot", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const [channels, roles] = await Promise.all([
      getGuildChannels(req.params.guildId),
      getGuildRoles(req.params.guildId),
    ]);
    const snapshot: Snapshot = {
      takenAt: new Date().toISOString(),
      guildId: req.params.guildId,
      channels,
      roles,
    };
    return {
      takenAt: snapshot.takenAt,
      channelCount: channels.length,
      roleCount: roles.filter((r) => !r.managed && r.name !== "@everyone").length,
      channels: channels.map((c) => ({ id: c.id, name: c.name, type: c.type })),
      roles: roles
        .filter((r) => !r.managed && r.name !== "@everyone")
        .map((r) => ({ id: r.id, name: r.name })),
      snapshot,
    };
  });

  app.post<{
    Params: { guildId: string };
    Body: { templateId: string; archiveOldChannels?: boolean; snapshot: Snapshot };
  }>("/:guildId/preview", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const template = getTemplate(req.body.templateId);
    if (!template) throw Object.assign(new Error("Unknown template"), { statusCode: 400 });
    return buildPlan(template, req.body.snapshot, Boolean(req.body.archiveOldChannels));
  });

  app.post<{
    Params: { guildId: string };
    Body: {
      templateId: string;
      archiveOldChannels?: boolean;
      roleMapping: Record<string, string>;
    };
  }>("/:guildId/apply", async (req) => {
    const session = await requireSession(req);
    await ensureAccess(session.accessToken, req.params.guildId);
    const template = getTemplate(req.body.templateId);
    if (!template) throw Object.assign(new Error("Unknown template"), { statusCode: 400 });

    const result = await applyTemplate({
      guildId: req.params.guildId,
      template,
      archiveOldChannels: Boolean(req.body.archiveOldChannels),
      roleMapping: req.body.roleMapping ?? {},
      actorId: session.userId,
    });
    return result;
  });
};
