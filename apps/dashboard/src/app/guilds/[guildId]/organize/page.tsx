"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type Template = {
  id: string;
  name: string;
  description: string;
  roleCount: number;
  channelCount: number;
};

type SnapshotResponse = {
  takenAt: string;
  channelCount: number;
  roleCount: number;
  roles: Array<{ id: string; name: string }>;
  snapshot: unknown;
};

type Plan = {
  createRoles: Array<{ key: string; name: string }>;
  createChannels: Array<{ key: string; name: string; type: string }>;
  roleMappingSuggestions: Array<{
    oldRoleId: string;
    oldName: string;
    templateKey: string | null;
  }>;
  archiveOldChannels: boolean;
};

export default function OrganizePage() {
  const params = useParams<{ guildId: string }>();
  const [step, setStep] = useState(1);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState("smokey-friends-gaming");
  const [snapshot, setSnapshot] = useState<SnapshotResponse | null>(null);
  const [archive, setArchive] = useState(true);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [resultLog, setResultLog] = useState<string[] | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/organizer/templates`, { credentials: "include" })
      .then((r) => r.json())
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, []);

  async function takeSnapshot() {
    setStatus("Reading your server…");
    const res = await fetch(`${API_URL}/organizer/${params.guildId}/snapshot`, {
      credentials: "include",
    });
    if (!res.ok) {
      setStatus("Snapshot failed — is the bot in this server with Manage Channels/Roles?");
      return;
    }
    const data = (await res.json()) as SnapshotResponse;
    setSnapshot(data);
    setStatus(`Snapshot ready: ${data.roleCount} roles, ${data.channelCount} channels`);
    setStep(2);
  }

  async function preview() {
    if (!snapshot) return;
    setStatus("Building preview…");
    const res = await fetch(`${API_URL}/organizer/${params.guildId}/preview`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId,
        archiveOldChannels: archive,
        snapshot: snapshot.snapshot,
      }),
    });
    if (!res.ok) {
      setStatus("Preview failed");
      return;
    }
    const p = (await res.json()) as Plan;
    setPlan(p);
    const initial: Record<string, string> = {};
    for (const s of p.roleMappingSuggestions) {
      if (s.templateKey) initial[s.oldRoleId] = s.templateKey;
    }
    setMapping(initial);
    setStatus(null);
    setStep(3);
  }

  async function apply() {
    if (!confirm("Apply this cleanup? People keep their access via role mapping. Old channels can be archived (renamed), not deleted.")) {
      return;
    }
    setStatus("Applying — this can take a minute…");
    const res = await fetch(`${API_URL}/organizer/${params.guildId}/apply`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId,
        archiveOldChannels: archive,
        roleMapping: mapping,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setStatus(data.message || "Apply failed");
      return;
    }
    setResultLog(data.log ?? []);
    setStatus("Done — server organized");
    setStep(4);
  }

  const templateKeys = Array.from(
    new Set([
      "owner",
      "admin",
      "gamer",
      "people",
      "mod",
      "friends",
      "member",
      ...(plan?.createRoles.map((r) => r.key) ?? []),
    ]),
  );

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <section className="panel">
        <h2>Organize server</h2>
        <p className="muted">
          Tidy roles and channels with a community template. We snapshot first, preview changes,
          map old roles onto new ones, then apply — members are not kicked and bans are kept.
        </p>
        <p>
          Step <strong>{step}</strong> of 4
        </p>
      </section>

      {step >= 1 && (
        <section className="panel">
          <h3>1. Snapshot</h3>
          <button className="btn" type="button" onClick={takeSnapshot}>
            Read current server
          </button>
          {snapshot && (
            <p className="muted">
              Taken {new Date(snapshot.takenAt).toLocaleString()} · {snapshot.roleCount} roles ·{" "}
              {snapshot.channelCount} channels
            </p>
          )}
        </section>
      )}

      {step >= 2 && (
        <section className="panel">
          <h3>2. Choose template</h3>
          <div className="grid">
            {templates.map((t) => (
              <label key={t.id} className="panel" style={{ cursor: "pointer" }}>
                <input
                  type="radio"
                  name="template"
                  checked={templateId === t.id}
                  onChange={() => setTemplateId(t.id)}
                />{" "}
                <strong>{t.name}</strong>
                <p className="muted">{t.description}</p>
                <span className="badge">
                  {t.roleCount} roles · {t.channelCount} channels
                </span>
              </label>
            ))}
          </div>
          <label style={{ marginTop: "1rem" }}>
            <input
              type="checkbox"
              checked={archive}
              onChange={(e) => setArchive(e.target.checked)}
            />{" "}
            Archive old channels (rename with <code>z-archive-</code> — keeps years of history; you can
            reopen anytime. Nothing is deleted.)
          </label>
          <div className="row" style={{ marginTop: "1rem" }}>
            <button className="btn" type="button" onClick={preview} disabled={!snapshot}>
              Preview changes
            </button>
          </div>
        </section>
      )}

      {step >= 3 && plan && (
        <section className="panel">
          <h3>3. Preview & role mapping</h3>
          <p>
            Will create <strong>{plan.createRoles.length}</strong> roles and{" "}
            <strong>{plan.createChannels.length}</strong> channels (skips names that already exist).
          </p>
          <h4>New roles</h4>
          <ul>
            {plan.createRoles.map((r) => (
              <li key={r.key}>{r.name}</li>
            ))}
            {!plan.createRoles.length && <li className="muted">None — names already exist</li>}
          </ul>
          <h4>New channels</h4>
          <ul>
            {plan.createChannels.map((c) => (
              <li key={c.key}>
                {c.type}: {c.name}
              </li>
            ))}
            {!plan.createChannels.length && <li className="muted">None — names already exist</li>}
          </ul>
          <h4>Map old roles → new roles</h4>
          <p className="muted">People with the old role get the new one added (old role stays).</p>
          <table className="table">
            <thead>
              <tr>
                <th>Current role</th>
                <th>Maps to</th>
              </tr>
            </thead>
            <tbody>
              {plan.roleMappingSuggestions.map((s) => (
                <tr key={s.oldRoleId}>
                  <td>{s.oldName}</td>
                  <td>
                    <select
                      value={mapping[s.oldRoleId] ?? ""}
                      onChange={(e) =>
                        setMapping({ ...mapping, [s.oldRoleId]: e.target.value })
                      }
                    >
                      <option value="">Skip</option>
                      {templateKeys.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="btn" type="button" onClick={apply}>
            Apply cleanup
          </button>
        </section>
      )}

      {step >= 4 && (
        <section className="panel">
          <h3>4. Result</h3>
          <ul>
            {(resultLog ?? []).map((line) => (
              <li key={line}>
                <code>{line}</code>
              </li>
            ))}
          </ul>
        </section>
      )}

      {status && (
        <section className="panel">
          <p className="muted">{status}</p>
        </section>
      )}
    </div>
  );
}
