"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type ChannelOpt = { id: string; name: string };
type MemberOpt = { id: string; displayName: string; username: string };

const WINDOWS = [
  { minutes: 15, label: "Last 15 minutes" },
  { minutes: 30, label: "Last 30 minutes" },
  { minutes: 60, label: "Last 1 hour" },
  { minutes: 120, label: "Last 2 hours" },
  { minutes: 360, label: "Last 6 hours" },
  { minutes: 1440, label: "Last 24 hours" },
];

async function loadChannels(guildId: string): Promise<{
  channels: ChannelOpt[];
  error: string | null;
}> {
  const errors: string[] = [];

  // 1) Dedicated channels endpoint
  try {
    const res = await fetch(`${API_URL}/guilds/${guildId}/channels`, {
      credentials: "include",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.channels) && data.channels.length) {
      return { channels: data.channels, error: null };
    }
    if (!res.ok) errors.push(data.error || `channels ${res.status}`);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "channels fetch failed");
  }

  // 2) Settings payload (same source Settings page uses)
  try {
    const res = await fetch(`${API_URL}/guilds/${guildId}/settings`, {
      credentials: "include",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.channels) && data.channels.length) {
      return { channels: data.channels, error: null };
    }
    if (data.metaError) errors.push(String(data.metaError));
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "settings fetch failed");
  }

  // 3) Meta
  try {
    const res = await fetch(`${API_URL}/guilds/${guildId}/meta`, {
      credentials: "include",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.channels) && data.channels.length) {
      return { channels: data.channels, error: null };
    }
    if (data.discordError) errors.push(String(data.discordError));
    else if (!res.ok) errors.push(data.error || `meta ${res.status}`);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "meta fetch failed");
  }

  // 4) Organizer snapshot (known to work when Organize can pull)
  try {
    const res = await fetch(`${API_URL}/organizer/${guildId}/snapshot`, {
      credentials: "include",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const list = (data.textChannels ?? data.channels ?? []) as Array<{
        id: string;
        name: string;
        typeLabel?: string;
        type?: number;
      }>;
      const channels = list
        .filter((c) => c.typeLabel === "text" || c.type === 0 || c.type === 5 || !c.typeLabel)
        .map((c) => ({ id: c.id, name: c.name }));
      // de-dupe
      const byId = new Map(channels.map((c) => [c.id, c]));
      if (byId.size) return { channels: [...byId.values()], error: null };
    } else {
      errors.push(data.error || `snapshot ${res.status}`);
    }
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "snapshot fetch failed");
  }

  return {
    channels: [],
    error: errors[0] || "Could not load any text channels",
  };
}

export default function CleanupPage() {
  const params = useParams<{ guildId: string }>();
  const guildId = String(params.guildId);
  const [channels, setChannels] = useState<ChannelOpt[]>([]);
  const [members, setMembers] = useState<MemberOpt[]>([]);
  const [selectedChannels, setSelectedChannels] = useState<Set<string>>(new Set());
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [windowMinutes, setWindowMinutes] = useState(30);
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState<string | null>("Loading…");
  const [result, setResult] = useState<string | null>(null);

  async function reload() {
    setStatus("Loading channels & members…");
    setResult(null);

    const channelResult = await loadChannels(guildId);
    setChannels(channelResult.channels);

    try {
      const memRes = await fetch(`${API_URL}/guilds/${guildId}/members?limit=500`, {
        credentials: "include",
      });
      const mem = await memRes.json().catch(() => ({}));
      if (memRes.ok) setMembers(mem.members ?? []);
      else setMembers([]);
    } catch {
      setMembers([]);
    }

    if (!channelResult.channels.length) {
      setStatus(channelResult.error || "No channels found");
    } else {
      setStatus(null);
    }
  }

  useEffect(() => {
    void reload();
  }, [guildId]);

  const filteredMembers = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        m.id.includes(q),
    );
  }, [members, filter]);

  function toggle(set: Set<string>, id: string, on: boolean) {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  }

  async function runCleanup() {
    if (!selectedChannels.size || !selectedUsers.size) {
      setStatus("Pick at least one channel and one person");
      return;
    }
    const names = [...selectedUsers]
      .map((id) => members.find((m) => m.id === id)?.displayName ?? id)
      .join(", ");
    if (
      !confirm(
        `Delete messages from ${names} in ${selectedChannels.size} channel(s) from the ${WINDOWS.find((w) => w.minutes === windowMinutes)?.label.toLowerCase()}?\n\nThis cannot be undone.`,
      )
    ) {
      return;
    }

    setStatus("Cleaning up — this can take a bit…");
    setResult(null);
    const res = await fetch(`${API_URL}/guilds/${guildId}/cleanup`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channelIds: [...selectedChannels],
        userIds: [...selectedUsers],
        windowMinutes,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setStatus(data.error || data.message || "Cleanup failed");
      return;
    }
    setStatus(null);
    const lines = (data.perChannel ?? []).map(
      (c: { channelId: string; deleted: number; error?: string }) => {
        const name = channels.find((x) => x.id === c.channelId)?.name ?? c.channelId;
        return c.error
          ? `#${name}: error — ${c.error}`
          : `#${name}: deleted ${c.deleted}`;
      },
    );
    setResult(`Deleted ${data.totalDeleted} message(s) total.\n${lines.join("\n")}`);
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <section className="panel">
        <h2>Cleanup spam</h2>
        <p className="muted">
          Delete recent messages from one or more people in the channels you pick — e.g. last 30
          minutes of spam. Also available in Discord as <code>/purge</code> in a channel.
        </p>
        <button className="btn secondary" type="button" onClick={() => void reload()}>
          Reload channels
        </button>
      </section>

      <section className="panel">
        <h3>1. Time window</h3>
        <select
          value={windowMinutes}
          onChange={(e) => setWindowMinutes(Number(e.target.value))}
        >
          {WINDOWS.map((w) => (
            <option key={w.minutes} value={w.minutes}>
              {w.label}
            </option>
          ))}
        </select>
      </section>

      <div
        style={{
          display: "grid",
          gap: "1rem",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
        }}
      >
        <section className="panel" style={{ maxHeight: "60vh", overflow: "auto" }}>
          <h3>2. Channels ({channels.length})</h3>
          <div className="row" style={{ marginBottom: "0.5rem" }}>
            <button
              className="btn secondary"
              type="button"
              onClick={() => setSelectedChannels(new Set(channels.map((c) => c.id)))}
              disabled={!channels.length}
            >
              Select all
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => setSelectedChannels(new Set())}
            >
              Clear
            </button>
          </div>
          {channels.map((c) => (
            <label key={c.id} style={{ display: "block", marginBottom: "0.35rem" }}>
              <input
                type="checkbox"
                checked={selectedChannels.has(c.id)}
                onChange={(e) =>
                  setSelectedChannels(toggle(selectedChannels, c.id, e.target.checked))
                }
              />{" "}
              #{c.name}
            </label>
          ))}
          {!channels.length && (
            <p className="muted">
              No channels loaded. {status ? `(${status})` : "Try Reload channels."}
            </p>
          )}
        </section>

        <section className="panel" style={{ maxHeight: "60vh", overflow: "auto" }}>
          <h3>3. People ({members.length})</h3>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter members…"
            style={{ marginBottom: "0.5rem" }}
          />
          {filteredMembers.map((m) => (
            <label key={m.id} style={{ display: "block", marginBottom: "0.35rem" }}>
              <input
                type="checkbox"
                checked={selectedUsers.has(m.id)}
                onChange={(e) =>
                  setSelectedUsers(toggle(selectedUsers, m.id, e.target.checked))
                }
              />{" "}
              {m.displayName} <span className="muted">@{m.username}</span>
            </label>
          ))}
          {!filteredMembers.length && <p className="muted">No members match</p>}
        </section>
      </div>

      <section className="panel">
        <button
          className="btn"
          type="button"
          onClick={() => void runCleanup()}
          disabled={!selectedChannels.size || !selectedUsers.size}
        >
          Delete their messages in selected channels
        </button>
        {status && <p className="muted">{status}</p>}
        {result && (
          <pre style={{ marginTop: "0.75rem", whiteSpace: "pre-wrap" }}>{result}</pre>
        )}
      </section>
    </div>
  );
}
