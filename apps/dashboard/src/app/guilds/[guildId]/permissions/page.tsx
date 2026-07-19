"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type RoleRow = {
  id: string;
  name: string;
  color: number;
  memberCount: number;
  managed: boolean;
  botStaffRank: number | null;
  importantPermissions: string[];
  importantPlain?: Array<{ label: string; plain: string }>;
  permissionLabels: string[];
  isAdmin: boolean;
};

type MemberRow = {
  id: string;
  displayName: string;
  username: string;
  isOwner: boolean;
  isAdmin: boolean;
  needsReview?: boolean;
  roles: Array<{
    id: string;
    name: string;
    color: number;
    managed?: boolean;
    importantPermissions?: string[];
  }>;
  importantPermissions: string[];
  importantPlain?: Array<{ label: string; plain: string }>;
};

type AssignableRole = {
  id: string;
  name: string;
  color: number;
  importantPermissions: string[];
  isAdmin: boolean;
};

function roleColor(color: number): string {
  if (!color) return "var(--muted)";
  return `#${color.toString(16).padStart(6, "0")}`;
}

export default function PermissionsPage() {
  const params = useParams<{ guildId: string }>();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [assignableRoles, setAssignableRoles] = useState<AssignableRole[]>([]);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<"review" | "people" | "roles">("review");
  const [status, setStatus] = useState<string | null>("Loading…");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addRoleId, setAddRoleId] = useState("");

  const load = useCallback(() => {
    setStatus("Loading permissions…");
    return fetch(`${API_URL}/guilds/${params.guildId}/permissions`, { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        setRoles(data.roles ?? []);
        setMembers(data.members ?? []);
        setAssignableRoles(data.assignableRoles ?? []);
        setStatus(null);
      })
      .catch(() => setStatus("Could not load permissions"));
  }, [params.guildId]);

  useEffect(() => {
    void load();
  }, [load]);

  const reviewMembers = useMemo(
    () => members.filter((m) => m.needsReview || m.isAdmin),
    [members],
  );

  const filteredMembers = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = tab === "review" ? reviewMembers : members;
    if (!q) return list;
    return list.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        m.roles.some((r) => r.name.toLowerCase().includes(q)),
    );
  }, [members, reviewMembers, filter, tab]);

  const selected = members.find((m) => m.id === selectedId) ?? null;

  async function addRole(userId: string, roleId: string) {
    setStatus("Adding role…");
    const res = await fetch(`${API_URL}/guilds/${params.guildId}/members/${userId}/roles`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roleId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setStatus(data.error || data.message || "Could not add role");
      return;
    }
    setAddRoleId("");
    await load();
    setStatus("Role added");
  }

  async function removeRole(userId: string, roleId: string, roleName: string) {
    if (!confirm(`Remove @${roleName} from this person?`)) return;
    setStatus("Removing role…");
    const res = await fetch(
      `${API_URL}/guilds/${params.guildId}/members/${userId}/roles/${roleId}`,
      { method: "DELETE", credentials: "include" },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setStatus(data.error || data.message || "Could not remove role");
      return;
    }
    await load();
    setStatus("Role removed");
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <section className="panel">
        <h2>Permissions</h2>
        <p className="muted">
          Discord permissions come from <strong>roles</strong>. To take power away, remove the role
          that grants it. To give power, add the right role. Owner role stays for the server owner
          only.
        </p>
        <div className="row">
          <button
            className={tab === "review" ? "btn" : "btn secondary"}
            type="button"
            onClick={() => setTab("review")}
          >
            Needs review ({reviewMembers.length})
          </button>
          <button
            className={tab === "people" ? "btn" : "btn secondary"}
            type="button"
            onClick={() => setTab("people")}
          >
            Everyone
          </button>
          <button
            className={tab === "roles" ? "btn" : "btn secondary"}
            type="button"
            onClick={() => setTab("roles")}
          >
            Roles explained
          </button>
        </div>
        {status && <p className="muted">{status}</p>}
      </section>

      {(tab === "review" || tab === "people") && (
        <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "1fr 1.2fr" }}>
          <section className="panel" style={{ maxHeight: "75vh", overflow: "auto" }}>
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by name or role…"
              style={{ marginBottom: "0.75rem" }}
            />
            {tab === "review" && !reviewMembers.length && !status && (
              <p className="muted">Nobody outside the owner has elevated Discord permissions.</p>
            )}
            <div style={{ display: "grid", gap: "0.45rem" }}>
              {filteredMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedId(m.id)}
                  style={{
                    textAlign: "left",
                    padding: "0.55rem 0.65rem",
                    borderRadius: "0.55rem",
                    border: "1px solid var(--border)",
                    background: selectedId === m.id ? "var(--accent-soft)" : "var(--bg)",
                    color: "inherit",
                    cursor: "pointer",
                  }}
                >
                  <strong>{m.displayName}</strong>
                  {m.isOwner && <span className="badge danger"> owner</span>}
                  {!m.isOwner && m.needsReview && <span className="badge"> elevated</span>}
                  <div className="muted" style={{ fontSize: "0.85rem" }}>
                    {(m.importantPermissions.length
                      ? m.importantPermissions
                      : ["No elevated perms"]
                    ).join(" · ")}
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="panel">
            {!selected ? (
              <p className="muted">Pick someone to see what they can do and add/remove roles.</p>
            ) : (
              <>
                <h3>{selected.displayName}</h3>
                <p className="muted">@{selected.username}</p>

                <h4>What they can do (plain English)</h4>
                <ul>
                  {(selected.importantPlain?.length
                    ? selected.importantPlain
                    : [{ label: "Basic member", plain: "No elevated Discord powers." }]
                  ).map((p) => (
                    <li key={p.label}>
                      <strong>{p.label}</strong> — {p.plain}
                    </li>
                  ))}
                </ul>

                <h4 style={{ marginTop: "1rem" }}>Their roles</h4>
                <ul>
                  {selected.roles.map((r) => (
                    <li key={r.id} style={{ marginBottom: "0.4rem" }}>
                      <span style={{ color: roleColor(r.color) }}>@{r.name}</span>
                      {r.importantPermissions && r.importantPermissions.length > 0 && (
                        <span className="muted"> — {r.importantPermissions.join(", ")}</span>
                      )}{" "}
                      {!r.managed && !selected.isOwner && (
                        <button
                          className="btn secondary"
                          type="button"
                          style={{ marginLeft: "0.35rem" }}
                          onClick={() => removeRole(selected.id, r.id, r.name)}
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                  {!selected.roles.length && <li className="muted">@everyone only</li>}
                </ul>

                <h4 style={{ marginTop: "1rem" }}>Add a role</h4>
                <div className="row">
                  <select value={addRoleId} onChange={(e) => setAddRoleId(e.target.value)}>
                    <option value="">Pick a role…</option>
                    {assignableRoles
                      .filter((r) => !selected.roles.some((sr) => sr.id === r.id))
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          @{r.name}
                          {r.importantPermissions.length
                            ? ` (${r.importantPermissions.join(", ")})`
                            : ""}
                        </option>
                      ))}
                  </select>
                  <button
                    className="btn"
                    type="button"
                    disabled={!addRoleId}
                    onClick={() => addRole(selected.id, addRoleId)}
                  >
                    Add role
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {tab === "roles" && (
        <section className="panel">
          <h3>What each role can do</h3>
          <p className="muted">
            If a role has powers you don&apos;t want, edit that role in Discord (Server Settings →
            Roles), or remove the role from people here.
          </p>
          <div style={{ display: "grid", gap: "0.75rem" }}>
            {roles.map((r) => (
              <div
                key={r.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: "0.65rem",
                  padding: "0.85rem 1rem",
                }}
              >
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <strong style={{ color: roleColor(r.color) }}>@{r.name}</strong>
                  <span className="muted">
                    {r.memberCount} {r.memberCount === 1 ? "person" : "people"}
                    {r.managed ? " · bot role" : ""}
                  </span>
                </div>
                <ul style={{ marginTop: "0.5rem" }}>
                  {(r.importantPlain?.length
                    ? r.importantPlain
                    : [{ label: "No elevated powers", plain: "Basic chat / voice only." }]
                  ).map((p) => (
                    <li key={p.label}>
                      <strong>{p.label}</strong> — {p.plain}
                    </li>
                  ))}
                </ul>
                <button
                  className="btn secondary"
                  type="button"
                  style={{ marginTop: "0.5rem" }}
                  onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                >
                  {expanded === r.id ? "Hide full list" : "Show all Discord flags"}
                </button>
                {expanded === r.id && (
                  <ul style={{ marginTop: "0.5rem" }}>
                    {r.permissionLabels.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
