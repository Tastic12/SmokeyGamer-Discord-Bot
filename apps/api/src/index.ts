import { config } from "dotenv";
import { resolve } from "node:path";
import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import { authRoutes } from "./routes/auth.js";
import { guildRoutes } from "./routes/guilds.js";
import { moderationRoutes } from "./routes/moderation.js";
import { organizerRoutes } from "./routes/organizer.js";
import { registerWs } from "./ws.js";

config({ path: resolve(process.cwd(), "../../.env") });
config();

const port = Number(process.env.API_PORT ?? 4000);
const host = process.env.API_HOST ?? "0.0.0.0";

async function main() {
  const app = Fastify({
    logger: true,
    trustProxy: true, // Railway / reverse proxies
  });

  const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:3000";
  await app.register(cors, {
    origin: corsOrigin.split(",").map((s) => s.trim()),
    credentials: true,
  });
  await app.register(cookie, {
    secret: process.env.SESSION_SECRET ?? "dev-secret-change-me",
  });
  await app.register(rateLimit, {
    max: 200,
    timeWindow: "1 minute",
  });
  await app.register(websocket);

  app.get("/health", async () => ({ ok: true, service: "smokey-api" }));

  app.setErrorHandler((err: unknown, _req, reply) => {
    const e = err as Error & { statusCode?: number };
    const status = e.statusCode ?? 500;
    reply.status(status).send({
      error: e.message ?? "Internal Server Error",
      statusCode: status,
    });
  });

  await app.register(authRoutes, { prefix: "/auth" });
  await app.register(guildRoutes, { prefix: "/guilds" });
  await app.register(moderationRoutes, { prefix: "/guilds" });
  await app.register(organizerRoutes, { prefix: "/organizer" });
  await registerWs(app);

  await app.listen({ port, host });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
