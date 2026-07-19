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

type ChannelOpt = { id: string; name: string };
type RoleOpt = { id: string; name: string };

function ChannelSelect({
  value,
  onChange,
  channels,
  disabled,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  channels: ChannelOpt[];
  disabled?: boolean;
}) {
  return (
    <select
      value={value ?? ""}
      disabled={disabled || !channels.length}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">{channels.length ? "None" : "No channels loaded"}</option>
      {channels.map((c) => (
        <option key={c.id} value={c.id}>
          #{c.name}
        </option>
      ))}
    </select>
  );
}

function settingsOnly(data: Settings & Record<string, unknown>): Settings {
  return {
    automodEnabled: Boolean(data.automodEnabled),
    antiRaidEnabled: Boolean(data.antiRaidEnabled),
    blockInvites: Boolean(data.blockInvites),
    blockScams: Boolean(data.blockScams),
    raidJoinThreshold: Number(data.raidJoinThreshold ?? 8),
    raidJoinWindowSeconds: Number(data.raidJoinWindowSeconds ?? 10),
    raidSlowmodeSeconds: Number(data.raidSlowmodeSeconds ?? 10),
    modLogChannelId: (data.modLogChannelId as string | null) ?? null,
    messageLogChannelId: (data.messageLogChannelId as string | null) ?? null,
    memberLogChannelId: (data.memberLogChannelId as string | null) ?? null,
    raidAlertChannelId: (data.raidAlertChannelId as string | null) ?? null,
    modAlertRoleId: (data.modAlertRoleId as string | null) ?? null,
    welcomeChannelId: (data.welcomeChannelId as string | null) ?? null,
    autoRoleId: (data.autoRoleId as string | null) ?? null,
    welcomeEnabled: Boolean(data.welcomeEnabled),
  };
}

export default function SettingsPage() {
  const params = useParams<{ guildId: string }>();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [channels, setChannels] = useState<ChannelOpt[]>([]);
  const [roles, setRoles] = useState<RoleOpt[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);

  async function load() {
    setStatus("Loading…");
    setMetaError(null);
    try {
      const res = await fetch(`${API_URL}/guilds/${params.guildId}/settings`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data.error || data.message || "Failed to load settings");
        return;
      }
      setSettings(settingsOnly(data));
      const ch = (data.channels as ChannelOpt[] | undefined) ?? [];
      const rl = (data.roles as RoleOpt[] | undefined) ?? [];
      setChannels(ch);
      setRoles(rl);
      if (data.metaError) {
        setMetaError(String(data.metaError));
        setStatus("Settings loaded, but Discord channel list failed");
      } else if (!ch.length) {
        setMetaError(
          "No text channels came back from Discord. Is the bot still in this server with permission to view channels?",
        );
        setStatus("Loaded — channel list empty");
      } else {
        setStatus(null);
      }

      // Fallback: /meta if settings payload had no channels
      if (!ch.length) {
        const metaRes = await fetch(`${API_URL}/guilds/${params.guildId}/meta`, {
          credentials: "include",
        });
        const meta = await metaRes.json().catch(() => ({}));
        if (metaRes.ok && Array.isArray(meta.channels) && meta.channels.length) {
          setChannels(meta.channels);
          if (Array.isArray(meta.roles) && meta.roles.length) {
            setRoles(meta.roles.map((r: RoleOpt) => ({ id: r.id, name: r.name })));
          }
          setMetaError(null);
          setStatus(null);
        } else if (meta.discordError) {
          setMetaError(String(meta.discordError));
        }
      }
    } catch {
      setStatus("Failed to load settings");
    }
  }

  useEffect(() => {
    void load();
  }, [params.guildId]);

  const channelName = useMemo(() => {
    const map = new Map(channels.map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? map.get(id) ?? id : "None");
  }, [channels]);

  const welcomeLogsMixed =
    settings?.welcomeChannelId &&
    settings.memberLogChannelId &&
    settings.welcomeChannelId === settings.memberLogChannelId;

  const suggestedLogsId = useMemo(() => {
    return (
      channels.find((c) => c.name === "server-logs")?.id ??
      channels.find((c) => c.name === "owner-chat")?.id ??
      channels.find((c) => /log/i.test(c.name))?.id ??
      null
    );
  }, [channels]);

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

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    await saveSettings(settings, "Saved");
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

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      {(metaError || !channels.length) && (
        <section className="panel">
          <h3>Channel list problem</h3>
          <p className="muted">
            {metaError ||
              "Dropdowns only show “None” when the API can’t read your Discord channels."}
          </p>
          <button className="btn" type="button" onClick={() => void load()}>
            Retry loading channels
          </button>
        </section>
      )}

      {welcomeLogsMixed && (
        <section className="panel" style={{ borderColor: "var(--danger, #c0392b)" }}>
          <h3>Role updates are going to welcome</h3>
          <p>
            Member logs and welcome point at the same channel (
            #{channelName(settings.welcomeChannelId)}).
          </p>
          <button className="btn" type="button" onClick={() => void fixWelcomeLogsMix()}>
            {suggestedLogsId
              ? `Move role logs to #${channelName(suggestedLogsId)}`
              : "Clear role logs from welcome"}
          </button>
        </section>
      )}

      <section className="panel">
        <h2>Server settings</h2>
        <p className="muted">
          {channels.length
            ? `${channels.length} text channels loaded — pick from the lists below.`
            : "Channels not loaded yet — use Retry above."}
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
              channels={channels}
            />
          </label>
          <label>
            Auto-role for new joiners
            <select
              value={settings.autoRoleId ?? ""}
              onChange={(e) => setSettings({ ...settings, autoRoleId: e.target.value || null })}
              disabled={!roles.length}
            >
              <option value="">{roles.length ? "None" : "No roles loaded"}</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  @{r.name}
                </option>
              ))}
            </select>
          </label>

          <h3 style={{ marginTop: "1rem" }}>Server logs</h3>
          <p className="muted">
            Put everything in #server-logs: pick it below and click the button (joins/leaves, roles,
            channels, mod actions, message edits).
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
              channels={channels}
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
                : "Load channels to enable this"}
            </button>
          </div>

          <details>
            <summary style={{ cursor: "pointer", marginBottom: "0.75rem" }}>
              Advanced: separate log channels
            </summary>
            <label>
              Member log
              <ChannelSelect
                value={settings.memberLogChannelId}
                onChange={(id) => setSettings({ ...settings, memberLogChannelId: id })}
                channels={channels}
              />
            </label>
            <label>
              Mod log
              <ChannelSelect
                value={settings.modLogChannelId}
                onChange={(id) => setSettings({ ...settings, modLogChannelId: id })}
                channels={channels}
              />
            </label>
            <label>
              Message log
              <ChannelSelect
                value={settings.messageLogChannelId}
                onChange={(id) => setSettings({ ...settings, messageLogChannelId: id })}
                channels={channels}
              />
            </label>
            <label>
              Raid alert channel
              <ChannelSelect
                value={settings.raidAlertChannelId}
                onChange={(id) => setSettings({ ...settings, raidAlertChannelId: id })}
                channels={channels}
              />
            </label>
          </details>

          <label>
            Raid alert role
            <select
              value={settings.modAlertRoleId ?? ""}
              onChange={(e) => setSettings({ ...settings, modAlertRoleId: e.target.value || null })}
              disabled={!roles.length}
            >
              <option value="">{roles.length ? "None" : "No roles loaded"}</option>
              {roles.map((r) => (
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
