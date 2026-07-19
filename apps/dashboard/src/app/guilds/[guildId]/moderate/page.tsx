"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type MemberRow = {
  id: string;
  username: string;
  displayName: string;
  avatar: string | null;
  roles: string[];
};

type MemberDetails = {
  member: MemberRow & {
    timedOutUntil?: string | null;
    isOwner?: boolean;
    roleDetails?: Array<{
      id: string;
      name: string;
      color: number;
      importantPermissions: string[];
      isAdmin: boolean;
    }>;
    importantPermissions?: string[];
  };
  activeWarningCount: number;
  cases: Array<{ caseNumber: number; type: string; reason: string }>;
};

export default function ModeratePage() {
  const params = useParams<{ guildId: string }>();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<MemberDetails | null>(null);
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState("1h");
  const [status, setStatus] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  useEffect(() => {
    setLoadingList(true);
    fetch(`${API_URL}/guilds/${params.guildId}/members?limit=500`, { credentials: "include" })
      .then((r) => r.json())
      .then((data) => setMembers(data.members ?? []))
      .catch(() => setMembers([]))
      .finally(() => setLoadingList(false));
  }, [params.guildId]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        m.id.includes(q),
    );
  }, [members, filter]);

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

  async function action(path: string) {
    if (!selected?.member.id) return;
    setStatus("Working…");
    const res = await fetch(`${API_URL}/guilds/${params.guildId}/actions/${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: selected.member.id, reason, duration }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setStatus(data.error || data.message || "Action failed");
      return;
    }
    setStatus(`Done — case #${data.caseNumber}`);
    await loadUser(selected.member.id);
  }

  return (
    <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "minmax(240px, 1fr) 1.4fr" }}>
      <section className="panel" style={{ maxHeight: "75vh", overflow: "auto" }}>
        <h2>Members</h2>
        <p className="muted">{loadingList ? "Loading…" : `${members.length} people in the server`}</p>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter the list…"
          style={{ marginBottom: "0.75rem" }}
        />
        <div style={{ display: "grid", gap: "0.35rem" }}>
          {filtered.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => loadUser(m.id)}
              style={{
                textAlign: "left",
                padding: "0.55rem 0.65rem",
                borderRadius: "0.55rem",
                border: "1px solid var(--border)",
                background:
                  selected?.member.id === m.id ? "var(--accent-soft)" : "var(--bg)",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <strong>{m.displayName}</strong>
              <div className="muted" style={{ fontSize: "0.85rem" }}>
                @{m.username}
              </div>
            </button>
          ))}
          {!loadingList && !filtered.length && <p className="muted">No members match.</p>}
        </div>
      </section>

      <section className="panel">
        {!selected ? (
          <>
            <h2>Moderate</h2>
            <p className="muted">Click someone on the left to warn, timeout, kick, or ban.</p>
          </>
        ) : (
          <>
            <h2>{selected.member.displayName}</h2>
            <p className="muted">
              @{selected.member.username} · <code>{selected.member.id}</code>
            </p>
            <p>
              Active warnings: <strong>{selected.activeWarningCount}</strong>
            </p>

            <h3 style={{ marginTop: "1rem" }}>Roles & permissions</h3>
            {selected.member.isOwner && (
              <p>
                <span className="badge danger">Server owner</span>
              </p>
            )}
            <ul>
              {(selected.member.roleDetails ?? []).map((r) => (
                <li key={r.id}>
                  <strong>@{r.name}</strong>
                  {r.importantPermissions.length > 0 && (
                    <span className="muted">
                      {" "}
                      — {r.importantPermissions.join(", ")}
                    </span>
                  )}
                </li>
              ))}
              {!selected.member.roleDetails?.length && (
                <li className="muted">@everyone only</li>
              )}
            </ul>
            <p className="muted" style={{ marginTop: "0.35rem" }}>
              Elevated:{" "}
              {(selected.member.importantPermissions ?? []).join(", ") || "none"}
            </p>

            <label>
              Reason
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why are you taking action?"
              />
            </label>
            <label>
              Duration (timeout)
              <select value={duration} onChange={(e) => setDuration(e.target.value)}>
                <option value="10m">10 minutes</option>
                <option value="1h">1 hour</option>
                <option value="1d">1 day</option>
                <option value="7d">7 days</option>
              </select>
            </label>

            <div className="row" style={{ marginTop: "0.75rem" }}>
              <button className="btn" type="button" onClick={() => action("warn")}>
                Warn
              </button>
              <button className="btn secondary" type="button" onClick={() => action("timeout")}>
                Timeout
              </button>
              <button className="btn secondary" type="button" onClick={() => action("unmute")}>
                Remove timeout
              </button>
              <button className="btn secondary" type="button" onClick={() => action("kick")}>
                Kick
              </button>
              <button className="btn" type="button" onClick={() => action("ban")}>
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
              {!selected.cases.length && <li className="muted">No cases yet</li>}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
