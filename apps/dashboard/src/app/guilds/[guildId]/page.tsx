"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { API_URL } from "@/lib/api";

type Overview = {
  openCases: number;
  activePunishments: number;
  warnsToday: number;
  recentLogs: Array<{ id: string; eventType: string; createdAt: string; targetId: string | null }>;
};

export default function GuildHomePage() {
  const params = useParams<{ guildId: string }>();
  const [data, setData] = useState<Overview | null>(null);
  const [lockStatus, setLockStatus] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/guilds/${params.guildId}/overview`, { credentials: "include" })
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null));
  }, [params.guildId]);

  async function lockdown(locked: boolean) {
    setLockStatus(locked ? "Locking…" : "Unlocking…");
    const res = await fetch(`${API_URL}/guilds/${params.guildId}/actions/lockdown`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked }),
    });
    setLockStatus(res.ok ? (locked ? "Server locked" : "Server unlocked") : "Failed");
  }

  return (
    <div className="stack" style={{ gap: "1rem", display: "grid" }}>
      <section className="panel">
        <h2>Staff home</h2>
        <p className="muted">
          Everything your friend needs is clickable here — no Discord slash commands required.
        </p>
        <div className="row" style={{ marginTop: "1rem" }}>
          <Link className="btn" href={`/guilds/${params.guildId}/moderate`}>
            Moderate a member
          </Link>
          <Link className="btn secondary" href={`/guilds/${params.guildId}/organize`}>
            Organize server
          </Link>
          <Link className="btn secondary" href={`/guilds/${params.guildId}/settings`}>
            Settings
          </Link>
        </div>
      </section>

      <div className="grid">
        <section className="panel">
          <h3>Open cases</h3>
          <p style={{ fontSize: "2rem", margin: 0 }}>{data?.openCases ?? "—"}</p>
        </section>
        <section className="panel">
          <h3>Active punishments</h3>
          <p style={{ fontSize: "2rem", margin: 0 }}>{data?.activePunishments ?? "—"}</p>
        </section>
        <section className="panel">
          <h3>Warnings today</h3>
          <p style={{ fontSize: "2rem", margin: 0 }}>{data?.warnsToday ?? "—"}</p>
        </section>
      </div>

      <section className="panel">
        <h2>Quick lockdown</h2>
        <p className="muted">Stop everyone chatting during a raid or drama spike.</p>
        <div className="row">
          <button className="btn" type="button" onClick={() => lockdown(true)}>
            Lock server
          </button>
          <button className="btn secondary" type="button" onClick={() => lockdown(false)}>
            Unlock server
          </button>
          {lockStatus && <span className="muted">{lockStatus}</span>}
        </div>
      </section>

      <section className="panel">
        <h2>Recent activity</h2>
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Event</th>
              <th>Target</th>
            </tr>
          </thead>
          <tbody>
            {(data?.recentLogs ?? []).map((log) => (
              <tr key={log.id}>
                <td>{new Date(log.createdAt).toLocaleString()}</td>
                <td>{log.eventType}</td>
                <td>
                  <code>{log.targetId ?? "-"}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data?.recentLogs?.length && <p className="muted">No recent logs yet.</p>}
      </section>
    </div>
  );
}
