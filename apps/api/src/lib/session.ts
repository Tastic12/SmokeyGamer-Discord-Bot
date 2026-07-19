import { prisma } from "@smokey/db";
import type { FastifyRequest } from "fastify";

export async function getSession(req: FastifyRequest) {
  const sessionId = req.cookies.smokey_session;
  if (!sessionId) return null;
  const session = await prisma.dashboardSession.findUnique({ where: { id: sessionId } });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.dashboardSession.delete({ where: { id: sessionId } }).catch(() => null);
    return null;
  }
  return session;
}

export async function requireSession(req: FastifyRequest) {
  const session = await getSession(req);
  if (!session) {
    const err = new Error("Unauthorized");
    (err as Error & { statusCode: number }).statusCode = 401;
    throw err;
  }
  return session;
}
