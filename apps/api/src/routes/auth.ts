import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@smokey/db";
import { exchangeCode, fetchUser } from "../lib/discord.js";
import { getSession } from "../lib/session.js";

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.get("/login", async (_req, reply) => {
    const params = new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID!,
      redirect_uri: process.env.DISCORD_REDIRECT_URI!,
      response_type: "code",
      scope: "identify guilds",
    });
    return reply.redirect(`https://discord.com/api/oauth2/authorize?${params}`);
  });

  app.get<{ Querystring: { code?: string } }>("/callback", async (req, reply) => {
    const code = req.query.code;
    if (!code) {
      return reply.status(400).send({ error: "Missing code" });
    }

    const token = await exchangeCode(code);
    const user = await fetchUser(token.access_token);
    const expiresAt = new Date(Date.now() + token.expires_in * 1000);

    const session = await prisma.dashboardSession.create({
      data: {
        userId: user.id,
        username: user.global_name || user.username,
        avatar: user.avatar,
        accessToken: token.access_token,
        refreshToken: token.refresh_token ?? null,
        expiresAt,
      },
    });

    const cookie = sessionCookieOptions(token.expires_in);
    reply.setCookie("smokey_session", session.id, cookie);

    const dashboard = process.env.DASHBOARD_URL ?? "http://localhost:3000";
    return reply.redirect(`${dashboard}/`);
  });

  app.get("/me", async (req, reply) => {
    const session = await getSession(req);
    if (!session) return reply.status(401).send({ error: "Unauthorized" });
    return {
      id: session.userId,
      username: session.username,
      avatar: session.avatar,
    };
  });

  app.post("/logout", async (req, reply) => {
    const session = await getSession(req);
    if (session) {
      await prisma.dashboardSession.delete({ where: { id: session.id } }).catch(() => null);
    }
    reply.clearCookie("smokey_session", sessionCookieOptions());
    return { ok: true };
  });
};

function sessionCookieOptions(maxAge?: number) {
  // Separate API/dashboard hosts (e.g. Railway) need SameSite=None + Secure
  const crossSite = (process.env.COOKIE_SAME_SITE ?? "").toLowerCase() === "none";
  return {
    path: "/",
    httpOnly: true,
    sameSite: (crossSite ? "none" : "lax") as "none" | "lax",
    secure: crossSite || process.env.NODE_ENV === "production",
    ...(maxAge != null ? { maxAge } : {}),
  };
}
