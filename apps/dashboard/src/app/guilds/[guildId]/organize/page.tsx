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

type ChannelRow = {
  id: string;
  name: string;
  typeLabel: string;
  parentName: string | null;
};

type SnapshotResponse = {
  takenAt: string;
  channelCount: number;
  roleCount: number;
  categories: ChannelRow[];
  textChannels: ChannelRow[];
  voiceChannels: ChannelRow[];
  roles: Array<{ id: string; name: string }>;
  snapshot: unknown;
};

type Plan = {
  createRoles: Array<{ key: string; name: string }>;
  createChannels: Array<{ key: string; name: string; type: string }>;
  reuseRoles: Array<{ key: string; name: string; existingId: string }>;
  reuseChannels: Array<{ key: string; name: string; type: string; existingId: string }>;
  keepAsIsChannels: Array<{ id: string; name: string; type: string }>;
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
  const [archive, setArchive] = useState(false);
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
    setStatus("Reading your current server…");
    const res = await fetch(`${API_URL}/organizer/${params.guildId}/snapshot`, {
      credentials: "include",
    });
    if (!res.ok) {
      setStatus("Snapshot failed — is the bot in this server with Manage Channels/Roles?");
      return;
    }
    const data = (await res.json()) as SnapshotResponse;
    setSnapshot(data);
    setPlan(null);
    setStatus(null);
    setStep(1);
  }

  async function preview() {
    if (!snapshot) return;
    setStatus("Comparing template to what you already have…");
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
    const msg = archive
      ? "Apply changes? Matching channels/roles are reused. Extra channels will be archived (renamed), not deleted."
      : "Apply changes? Matching channels/roles are reused. Everything else stays exactly as it is (nothing archived).";
    if (!confirm(msg)) return;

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
      setStatus(data.error || data.message || "Apply failed");
      return;
    }
    setResultLog(data.log ?? []);
    setStatus("Done");
    setStep(4);
  }

  const templateKeys = Array.from(
    new Set([
      "owner",
      "judges",
      "solicitors",
      "deejay",
      "admin",
      "mod",
      "friends",
      "member",
      ...(plan?.createRoles.map((r) => r.key) ?? []),
      ...(plan?.reuseRoles.map((r) => r.key) ?? []),
    ]),
  );

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <section className="panel">
        <h2>Organize server</h2>
        <p className="muted">
          First we pull what you already have. Then we reuse matching channels/roles and only add
          what&apos;s missing. Archiving is optional and off by default.
        </p>
      </section>

      <section className="panel">
        <h3>1. See what you currently have</h3>
        <button className="btn" type="button" onClick={takeSnapshot}>
          Pull current channels & roles
        </button>

        {snapshot && (
          <div style={{ marginTop: "1.25rem", display: "grid", gap: "1rem" }}>
            <p className="muted">
              Snapshot from {new Date(snapshot.takenAt).toLocaleString()} —{" "}
              <strong>{snapshot.textChannels.length}</strong> text,{" "}
              <strong>{snapshot.voiceChannels.length}</strong> voice,{" "}
              <strong>{snapshot.categories.length}</strong> categories,{" "}
              <strong>{snapshot.roleCount}</strong> roles
            </p>

            <div className="grid">
              <div>
                <h4>Text channels</h4>
                <ul>
                  {snapshot.textChannels.map((c) => (
                    <li key={c.id}>
                      #{c.name}
                      {c.parentName ? (
                        <span className="muted"> · in {c.parentName}</span>
                      ) : null}
                    </li>
                  ))}
                  {!snapshot.textChannels.length && <li className="muted">None</li>}
                </ul>
              </div>
              <div>
                <h4>Voice channels</h4>
                <ul>
                  {snapshot.voiceChannels.map((c) => (
                    <li key={c.id}>
                      {c.name}
                      {c.parentName ? (
                        <span className="muted"> · in {c.parentName}</span>
                      ) : null}
                    </li>
                  ))}
                  {!snapshot.voiceChannels.length && <li className="muted">None</li>}
                </ul>
              </div>
              <div>
                <h4>Categories</h4>
                <ul>
                  {snapshot.categories.map((c) => (
                    <li key={c.id}>{c.name}</li>
                  ))}
                  {!snapshot.categories.length && <li className="muted">None</li>}
                </ul>
              </div>
              <div>
                <h4>Roles</h4>
                <ul>
                  {snapshot.roles.map((r) => (
                    <li key={r.id}>@{r.name}</li>
                  ))}
                  {!snapshot.roles.length && <li className="muted">None</li>}
                </ul>
              </div>
            </div>

            <button className="btn secondary" type="button" onClick={() => setStep(2)}>
              Next: choose template
            </button>
          </div>
        )}
      </section>

      {snapshot && step >= 2 && (
        <section className="panel">
          <h3>2. Choose template</h3>
          <p className="muted">
            If a template channel/role name already exists (e.g. <code>general</code>), we{" "}
            <strong>keep and use it</strong> — we do not recreate it.
          </p>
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
              </label>
            ))}
          </div>
          <label style={{ marginTop: "1rem", display: "block" }}>
            <input
              type="checkbox"
              checked={archive}
              onChange={(e) => setArchive(e.target.checked)}
            />{" "}
            Also archive channels that are <em>not</em> in the template (rename to{" "}
            <code>z-archive-…</code>). Leave unchecked to keep all existing channels as they are.
          </label>
          <div className="row" style={{ marginTop: "1rem" }}>
            <button className="btn" type="button" onClick={preview}>
              Preview: reuse vs create
            </button>
          </div>
        </section>
      )}

      {plan && step >= 3 && (
        <section className="panel">
          <h3>3. Preview</h3>

          <h4>Will reuse (already on your server)</h4>
          <ul>
            {plan.reuseChannels.map((c) => (
              <li key={c.key}>
                <span className="badge ok">reuse</span> {c.type}: <strong>{c.name}</strong>
              </li>
            ))}
            {plan.reuseRoles.map((r) => (
              <li key={r.key}>
                <span className="badge ok">reuse</span> role: <strong>@{r.name}</strong>
              </li>
            ))}
            {!plan.reuseChannels.length && !plan.reuseRoles.length && (
              <li className="muted">Nothing matched by name yet</li>
            )}
          </ul>

          <h4>Will create (missing)</h4>
          <ul>
            {plan.createChannels.map((c) => (
              <li key={c.key}>
                <span className="badge">new</span> {c.type}: {c.name}
              </li>
            ))}
            {plan.createRoles.map((r) => (
              <li key={r.key}>
                <span className="badge">new</span> role: @{r.name}
              </li>
            ))}
            {!plan.createChannels.length && !plan.createRoles.length && (
              <li className="muted">Nothing new needed</li>
            )}
          </ul>

          <h4>Your other existing channels</h4>
          <p className="muted">
            {archive
              ? "These would be archived (renamed). Uncheck archive in step 2 to leave them alone."
              : "These stay exactly as they are — history untouched."}
          </p>
          <ul>
            {plan.keepAsIsChannels.map((c) => (
              <li key={c.id}>
                {c.type}: {c.name}
              </li>
            ))}
            {!plan.keepAsIsChannels.length && <li className="muted">None</li>}
          </ul>

          <h4>Map old roles → template roles</h4>
          <p className="muted">
            People keep their old role; we can also add the mapped template role.{" "}
            <strong>Owner</strong> is only ever given to the Discord server owner — Judge stays
            Judge. Leave Peasants / Very Smart / Server Developer as Skip.
          </p>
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
            Apply (reuse existing + add missing only)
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
