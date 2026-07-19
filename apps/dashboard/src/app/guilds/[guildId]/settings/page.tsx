"use client";

import { useEffect, useState } from "react";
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

  if (!settings) return <p className="muted">{status ?? "Loading…"}</p>;

  const channelOptions = meta?.channels ?? [];
  const roleOptions = meta?.roles ?? [];

  return (
    <section className="panel">
      <h2>Server settings</h2>
      <p className="muted">Pick channels and roles from the lists — no copying IDs.</p>
      <form className="stack" onSubmit={save}>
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
          Mod log channel
          <select
            value={settings.modLogChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, modLogChannelId: e.target.value || null })
            }
          >
            <option value="">None</option>
            {channelOptions.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Message log channel
          <select
            value={settings.messageLogChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, messageLogChannelId: e.target.value || null })
            }
          >
            <option value="">None</option>
            {channelOptions.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Member log channel
          <select
            value={settings.memberLogChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, memberLogChannelId: e.target.value || null })
            }
          >
            <option value="">None</option>
            {channelOptions.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Raid alert channel
          <select
            value={settings.raidAlertChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, raidAlertChannelId: e.target.value || null })
            }
          >
            <option value="">None</option>
            {channelOptions.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Raid alert role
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

        <label>
          <span>Staff-only join notices enabled</span>
          <input
            type="checkbox"
            checked={settings.welcomeEnabled}
            onChange={(e) => setSettings({ ...settings, welcomeEnabled: e.target.checked })}
          />
        </label>
        <label>
          Joins / welcome channel (staff only)
          <select
            value={settings.welcomeChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, welcomeChannelId: e.target.value || null })
            }
          >
            <option value="">None</option>
            {channelOptions.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Auto-role for new joiners (People)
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
  );
}
