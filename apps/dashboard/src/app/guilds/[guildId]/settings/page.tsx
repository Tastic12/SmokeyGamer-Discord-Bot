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
  reasonRequired: boolean;
  dmOnPunish: boolean;
};

export default function SettingsPage() {
  const params = useParams<{ guildId: string }>();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/guilds/${params.guildId}/settings`, { credentials: "include" })
      .then((r) => r.json())
      .then(setSettings)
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

  return (
    <section className="panel">
      <h2>Server settings</h2>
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
        <label>
          Raid slowmode (seconds)
          <input
            type="number"
            value={settings.raidSlowmodeSeconds}
            onChange={(e) =>
              setSettings({ ...settings, raidSlowmodeSeconds: Number(e.target.value) })
            }
          />
        </label>
        <label>
          Mod log channel ID
          <input
            value={settings.modLogChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, modLogChannelId: e.target.value || null })
            }
          />
        </label>
        <label>
          Message log channel ID
          <input
            value={settings.messageLogChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, messageLogChannelId: e.target.value || null })
            }
          />
        </label>
        <label>
          Member log channel ID
          <input
            value={settings.memberLogChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, memberLogChannelId: e.target.value || null })
            }
          />
        </label>
        <label>
          Raid alert channel ID
          <input
            value={settings.raidAlertChannelId ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, raidAlertChannelId: e.target.value || null })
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
