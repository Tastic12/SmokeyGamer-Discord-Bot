"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type Log = {
  id: string;
  eventType: string;
  actorId: string | null;
  targetId: string | null;
  createdAt: string;
  payload: Record<string, unknown>;
};

export default function LogsPage() {
  const params = useParams<{ guildId: string }>();
  const [logs, setLogs] = useState<Log[]>([]);

  useEffect(() => {
    fetch(`${API_URL}/guilds/${params.guildId}/logs?limit=100`, { credentials: "include" })
      .then((r) => r.json())
      .then(setLogs)
      .catch(() => setLogs([]));
  }, [params.guildId]);

  return (
    <section className="panel">
      <h2>Moderation logs</h2>
      <table className="table">
        <thead>
          <tr>
            <th>When</th>
            <th>Event</th>
            <th>Actor</th>
            <th>Target</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => (
            <tr key={log.id}>
              <td>{new Date(log.createdAt).toLocaleString()}</td>
              <td>{log.eventType}</td>
              <td>
                <code>{log.actorId ?? "-"}</code>
              </td>
              <td>
                <code>{log.targetId ?? "-"}</code>
              </td>
              <td>
                <code style={{ whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(log.payload).slice(0, 120)}
                </code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!logs.length && <p className="muted">No logs yet.</p>}
    </section>
  );
}
