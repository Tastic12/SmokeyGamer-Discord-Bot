"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type SearchHit = {
  id: string;
  username: string;
  displayName: string;
  avatar: string | null;
};

type MemberDetails = {
  member: SearchHit & { roles: string[]; timedOutUntil?: string | null };
  activeWarningCount: number;
  cases: Array<{ caseNumber: number; type: string; reason: string }>;
  warnings: Array<{ reason: string; active: boolean }>;
};

export default function ModeratePage() {
  const params = useParams<{ guildId: string }>();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [selected, setSelected] = useState<MemberDetails | null>(null);
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState("1h");
  const [status, setStatus] = useState<string | null>(null);

  async function search() {
    setStatus(null);
    const res = await fetch(
      `${API_URL}/guilds/${params.guildId}/members/search?q=${encodeURIComponent(q)}`,
      { credentials: "include" },
    );
    setHits(await res.json());
  }

  async function loadUser(userId: string) {
    setStatus("Loading…");
    const res = await fetch(`${API_URL}/guilds/${params.guildId}/members/${userId}`, {
      credentials: "include",
    });
    if (!res.ok) {
      setStatus("Could not load member");
      return;
    }
    setSelected(await res.json());
    setStatus(null);
  }

  async function action(path: string, body: Record<string, unknown>) {
    if (!selected?.member.id) return;
    setStatus("Working…");
    const res = await fetch(`${API_URL}/guilds/${params.guildId}/actions/${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: selected.member.id, reason, duration, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setStatus(data.message || data.error || "Action failed");
      return;
    }
    setStatus(`Done — case #${data.caseNumber}`);
    await loadUser(selected.member.id);
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <section className="panel">
        <h2>Moderate a member</h2>
        <p className="muted">Search by Discord username or paste their user ID.</p>
        <div className="row">
          <input
            style={{ flex: 1, minWidth: 200 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Username or user ID"
            onKeyDown={(e) => e.key === "Enter" && search()}
          />
          <button className="btn" type="button" onClick={search}>
            Search
          </button>
        </div>
        {hits.length > 0 && (
          <div className="grid" style={{ marginTop: "1rem" }}>
            {hits.map((h) => (
              <button
                key={h.id}
                type="button"
                className="panel"
                style={{ textAlign: "left", cursor: "pointer" }}
                onClick={() => loadUser(h.id)}
              >
                <strong>{h.displayName}</strong>
                <div className="muted">@{h.username}</div>
              </button>
            ))}
          </div>
        )}
      </section>

      {selected && (
        <section className="panel">
          <h2>{selected.member.displayName}</h2>
          <p className="muted">
            @{selected.member.username} · <code>{selected.member.id}</code>
          </p>
          <p>
            Active warnings: <strong>{selected.activeWarningCount}</strong>
          </p>

          <label>
            Reason
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why?" />
          </label>
          <label>
            Duration (for timeout / temp ban)
            <select value={duration} onChange={(e) => setDuration(e.target.value)}>
              <option value="10m">10 minutes</option>
              <option value="1h">1 hour</option>
              <option value="1d">1 day</option>
              <option value="7d">7 days</option>
            </select>
          </label>

          <div className="row" style={{ marginTop: "0.75rem" }}>
            <button className="btn" type="button" onClick={() => action("warn", {})}>
              Warn
            </button>
            <button className="btn secondary" type="button" onClick={() => action("timeout", {})}>
              Timeout
            </button>
            <button className="btn secondary" type="button" onClick={() => action("unmute", {})}>
              Remove timeout
            </button>
            <button className="btn secondary" type="button" onClick={() => action("kick", {})}>
              Kick
            </button>
            <button className="btn" type="button" onClick={() => action("ban", {})}>
              Ban
            </button>
          </div>
          {status && <p className="muted">{status}</p>}

          <h3 style={{ marginTop: "1.5rem" }}>Recent cases</h3>
          <ul>
            {selected.cases.map((c) => (
              <li key={c.caseNumber}>
                #{c.caseNumber} <strong>{c.type}</strong> — {c.reason}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
