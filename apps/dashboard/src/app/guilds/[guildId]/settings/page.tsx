"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type Settings = {
  automodEnabled: boolean;
  antiRaidEnabled: boolean;
  blockInvites: boolean;
  blockScams: boolean;
  raidJoinThreshold: number;
  raidJoinWindowSeconds: number;
  raidSlowmodeSeconds: number;
  modLogChannelId: string | null;
  messageLogChannelId: string | null;
  memberLogChannelId: string | null;
  raidAlertChannelId: string | null;
  modAlertRoleId: string | null;
  welcomeChannelId: string | null;
  autoRoleId: string | null;
  welcomeEnabled: boolean;
};

type Meta = {
  channels: Array<{ id: string; name: string }>;
  roles: Array<{ id: string; name: string }>;
};

function ChannelSelect({
  value,
  onChange,
  channels,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  channels: Array<{ id: string; name: string }>;
}) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">None</option>
      {channels.map((c) => (
        <option key={c.id} value={c.id}>
          #{c.name}
        </option>
      ))}
    </select>
  );
}

export default function SettingsPage() {
  const params = useParams<{ guildId: string }>();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/guilds/${params.guildId}/settings`, { credentials: "include" }).then((r) =>
        r.json(),
      ),
      fetch(`${API_URL}/guilds/${params.guildId}/meta`, { credentials: "include" }).then((r) =>
        r.json(),
      ),
    ])
      .then(([s, m]) => {
        setSettings(s);
        setMeta(m);
      })
      .catch(() => setStatus("Failed to load settings"));
  }, [params.guildId]);

  const channelName = useMemo(() => {
    const map = new Map((meta?.channels ?? []).map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? map.get(id) ?? id : "None");
  }, [meta]);

  const welcomeLogsMixed =
    settings?.welcomeChannelId &&
    settings.memberLogChannelId &&
    settings.welcomeChannelId === settings.memberLogChannelId;

  const suggestedLogsId = useMemo(() => {
    const channels = meta?.channels ?? [];
    return (
      channels.find((c) => c.name === "server-logs")?.id ??
      channels.find((c) => c.name === "owner-chat")?.id ??
      channels.find((c) => /log/i.test(c.name))?.id ??
      null
    );
  }, [meta]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setStatus("Saving…");
    const res = await fetch(`${API_URL}/guilds/${params.guildId}/settings`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    setStatus(res.ok ? "Saved" : "Save failed");
  }

  async function saveSettings(next: Settings, okMessage: string) {
    setSettings(next);
    setStatus("Saving…");
    const res = await fetch(`${API_URL}/guilds/${params.guildId}/settings`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    setStatus(res.ok ? okMessage : "Save failed");
  }

  async function fixWelcomeLogsMix() {
    if (!settings) return;
    const next = {
      ...settings,
      memberLogChannelId: suggestedLogsId,
      modLogChannelId:
        settings.modLogChannelId === settings.welcomeChannelId
          ? suggestedLogsId
          : settings.modLogChannelId,
      messageLogChannelId:
        settings.messageLogChannelId === settings.welcomeChannelId
          ? suggestedLogsId
          : settings.messageLogChannelId,
    };
    await saveSettings(
      next,
      suggestedLogsId
        ? `Fixed — role updates now go to #${channelName(suggestedLogsId)}`
        : "Cleared member log from welcome (pick a logs channel below)",
    );
  }

  /** Point every log type at one channel (e.g. #server-logs). Welcome stays separate. */
  async function useOneChannelForAllLogs(channelId: string | null) {
    if (!settings || !channelId) return;
    const next = {
      ...settings,
      memberLogChannelId: channelId,
      modLogChannelId: channelId,
      messageLogChannelId: channelId,
      raidAlertChannelId: channelId,
    };
    await saveSettings(
      next,
      `All server logs now go to #${channelName(channelId)}. Welcome channel is unchanged.`,
    );
  }

  if (!settings) return <p className="muted">{status ?? "Loading…"}</p>;

  const channelOptions = meta?.channels ?? [];
  const roleOptions = meta?.roles ?? [];

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      {welcomeLogsMixed && (
        <section className="panel" style={{ borderColor: "var(--danger, #c0392b)" }}>
          <h3>Role updates are going to welcome</h3>
          <p>
            Right now <strong>member logs</strong> (role changes, nicknames) and{" "}
            <strong>welcome</strong> point at the same channel (#{channelName(settings.welcomeChannelId)}
            ). That&apos;s why you see &quot;Roles updated&quot; in welcome.
          </p>
          <button className="btn" type="button" onClick={fixWelcomeLogsMix}>
            {suggestedLogsId
              ? `Move role logs to #${channelName(suggestedLogsId)}`
              : "Clear role logs from welcome"}
          </button>
        </section>
      )}

      <section className="panel">
        <h2>Server settings</h2>
        <p className="muted">
          Welcome is only for join messages. Role updates and other noise belong in a separate logs
          channel (usually #server-logs or #owner-chat).
        </p>
        <form className="stack" onSubmit={save}>
          <h3>Welcome (joins only)</h3>
          <label>
            <span>Post a welcome when someone joins</span>
            <input
              type="checkbox"
              checked={settings.welcomeEnabled}
              onChange={(e) => setSettings({ ...settings, welcomeEnabled: e.target.checked })}
            />
          </label>
          <label>
            Welcome channel
            <span className="muted" style={{ display: "block", fontWeight: 400 }}>
              Only join greetings — not role updates.
            </span>
            <ChannelSelect
              value={settings.welcomeChannelId}
              onChange={(id) => setSettings({ ...settings, welcomeChannelId: id })}
              channels={channelOptions}
            />
          </label>
          <label>
            Auto-role for new joiners
            <span className="muted" style={{ display: "block", fontWeight: 400 }}>
              Optional. Leave as None if you don&apos;t want an automatic role.
            </span>
            <select
              value={settings.autoRoleId ?? ""}
              onChange={(e) => setSettings({ ...settings, autoRoleId: e.target.value || null })}
            >
              <option value="">None</option>
              {roleOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  @{r.name}
                </option>
              ))}
            </select>
          </label>

          <h3 style={{ marginTop: "1rem" }}>Server logs</h3>
          <p className="muted">
            To put <strong>everything</strong> in #server-logs under Owner: pick that channel below
            and click the button. That covers joins/leaves, role & permission changes, channels
            created/deleted, mod actions, and message edits/deletes.
          </p>
          <label>
            Send all server logs to this channel
            <ChannelSelect
              value={
                settings.memberLogChannelId &&
                settings.memberLogChannelId === settings.modLogChannelId &&
                settings.memberLogChannelId === settings.messageLogChannelId
                  ? settings.memberLogChannelId
                  : suggestedLogsId
              }
              onChange={(id) => {
                if (id) void useOneChannelForAllLogs(id);
              }}
              channels={channelOptions}
            />
          </label>
          <div className="row" style={{ marginBottom: "1rem" }}>
            <button
              className="btn"
              type="button"
              disabled={!suggestedLogsId}
              onClick={() => void useOneChannelForAllLogs(suggestedLogsId)}
            >
              {suggestedLogsId
                ? `Use #${channelName(suggestedLogsId)} for all logs`
                : "Create #server-logs first"}
            </button>
          </div>

          <details>
            <summary style={{ cursor: "pointer", marginBottom: "0.75rem" }}>
              Advanced: separate log channels
            </summary>
            <label>
              Member log (joins, leaves, roles, nicknames, role permission changes)
              <ChannelSelect
                value={settings.memberLogChannelId}
                onChange={(id) => setSettings({ ...settings, memberLogChannelId: id })}
                channels={channelOptions}
              />
            </label>
            <label>
              Mod log (warns, kicks, bans, channel create/delete)
              <ChannelSelect
                value={settings.modLogChannelId}
                onChange={(id) => setSettings({ ...settings, modLogChannelId: id })}
                channels={channelOptions}
              />
            </label>
            <label>
              Message log (deleted / edited messages)
              <ChannelSelect
                value={settings.messageLogChannelId}
                onChange={(id) => setSettings({ ...settings, messageLogChannelId: id })}
                channels={channelOptions}
              />
            </label>
            <label>
              Raid alert channel
              <ChannelSelect
                value={settings.raidAlertChannelId}
                onChange={(id) => setSettings({ ...settings, raidAlertChannelId: id })}
                channels={channelOptions}
              />
            </label>
          </details>
          <label>
            Raid alert role (who gets pinged)
            <select
              value={settings.modAlertRoleId ?? ""}
              onChange={(e) => setSettings({ ...settings, modAlertRoleId: e.target.value || null })}
            >
              <option value="">None</option>
              {roleOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  @{r.name}
                </option>
              ))}
            </select>
          </label>

          <h3 style={{ marginTop: "1rem" }}>Safety</h3>
          <label>
            <span>AutoMod enabled</span>
            <input
              type="checkbox"
              checked={settings.automodEnabled}
              onChange={(e) => setSettings({ ...settings, automodEnabled: e.target.checked })}
            />
          </label>
          <label>
            <span>Anti-raid enabled</span>
            <input
              type="checkbox"
              checked={settings.antiRaidEnabled}
              onChange={(e) => setSettings({ ...settings, antiRaidEnabled: e.target.checked })}
            />
          </label>
          <label>
            <span>Block invites</span>
            <input
              type="checkbox"
              checked={settings.blockInvites}
              onChange={(e) => setSettings({ ...settings, blockInvites: e.target.checked })}
            />
          </label>
          <label>
            <span>Block scam heuristics</span>
            <input
              type="checkbox"
              checked={settings.blockScams}
              onChange={(e) => setSettings({ ...settings, blockScams: e.target.checked })}
            />
          </label>
          <label>
            Raid join threshold
            <input
              type="number"
              value={settings.raidJoinThreshold}
              onChange={(e) =>
                setSettings({ ...settings, raidJoinThreshold: Number(e.target.value) })
              }
            />
          </label>
          <label>
            Raid window (seconds)
            <input
              type="number"
              value={settings.raidJoinWindowSeconds}
              onChange={(e) =>
                setSettings({ ...settings, raidJoinWindowSeconds: Number(e.target.value) })
              }
            />
          </label>

          <div className="row">
            <button className="btn" type="submit">
              Save settings
            </button>
            {status && <span className="muted">{status}</span>}
          </div>
        </form>
      </section>
    </div>
  );
}
