import type { FastifyInstance } from "fastify";
import { getSession } from "./lib/session.js";

type SocketLike = {
  readyState: number;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
  on: (event: string, cb: () => void) => void;
};

const clients = new Set<SocketLike>();

export async function registerWs(app: FastifyInstance) {
  app.get("/ws", { websocket: true }, async (socket: SocketLike, req) => {
    const session = await getSession(req);
    if (!session) {
      socket.close(4401, "Unauthorized");
      return;
    }
    clients.add(socket);
    socket.send(JSON.stringify({ type: "hello", userId: session.userId }));
    socket.on("close", () => clients.delete(socket));
  });
}

export function broadcast(event: { type: string; payload?: unknown }) {
  const data = JSON.stringify(event);
  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(data);
    }
  }
}
