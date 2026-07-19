"use client";

import { useEffect, useMemo, useState } from "react";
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
  permissionLabels: string[];
  isAdmin: boolean;
};

type MemberRow = {
  id: string;
  displayName: string;
  username: string;
  isOwner: boolean;
  isAdmin: boolean;
  roles: Array<{ id: string; name: string; color: number }>;
  importantPermissions: string[];
};

function roleColor(color: number): string {
  if (!color) return "var(--muted)";
  return `#${color.toString(16).padStart(6, "0")}`;
}

export default function PermissionsPage() {
  const params = useParams<{ guildId: string }>();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<"roles" | "people">("roles");
  const [status, setStatus] = useState<string | null>("Loading…");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    setStatus("Loading permissions…");
    fetch(`${API_URL}/guilds/${params.guildId}/permissions`, { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        setRoles(data.roles ?? []);
        setMembers(data.members ?? []);
        setStatus(null);
      })
      .catch(() => setStatus("Could not load permissions"));
  }, [params.guildId]);

  const filteredMembers = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        m.roles.some((r) => r.name.toLowerCase().includes(q)),
    );
  }, [members, filter]);

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <section className="panel">
        <h2>Permissions</h2>
        <p className="muted">
          See what each Discord role can do, and which powerful perms each person currently has.
          Channel overrides (like Owner-only chats) are still managed in Discord.
        </p>
        <div className="row">
          <button
            className={tab === "roles" ? "btn" : "btn secondary"}
            type="button"
            onClick={() => setTab("roles")}
          >
            Roles
          </button>
          <button
            className={tab === "people" ? "btn" : "btn secondary"}
            type="button"
            onClick={() => setTab("people")}
          >
            People
          </button>
        </div>
        {status && <p className="muted">{status}</p>}
      </section>

      {tab === "roles" && (
        <section className="panel">
          <h3>Roles</h3>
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
                    {r.managed ? " · bot/integration" : ""}
                    {r.botStaffRank != null ? ` · bot staff rank ${r.botStaffRank}` : ""}
                  </span>
                </div>
                <div style={{ marginTop: "0.5rem", display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                  {(r.importantPermissions.length
                    ? r.importantPermissions
                    : ["No elevated Discord permissions"]
                  ).map((p) => (
                    <span key={p} className={r.isAdmin ? "badge danger" : "badge"}>
                      {p}
                    </span>
                  ))}
                </div>
                <button
                  className="btn secondary"
                  type="button"
                  style={{ marginTop: "0.65rem" }}
                  onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                >
                  {expanded === r.id ? "Hide full list" : "Show all permissions"}
                </button>
                {expanded === r.id && (
                  <ul style={{ marginTop: "0.5rem" }}>
                    {r.permissionLabels.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                    {!r.permissionLabels.length && (
                      <li className="muted">No special permissions (basic member)</li>
                    )}
                  </ul>
                )}
              </div>
            ))}
            {!roles.length && !status && <p className="muted">No roles found.</p>}
          </div>
        </section>
      )}

      {tab === "people" && (
        <section className="panel">
          <h3>People</h3>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by name or role…"
            style={{ marginBottom: "0.75rem" }}
          />
          <div style={{ display: "grid", gap: "0.65rem" }}>
            {filteredMembers.map((m) => (
              <div
                key={m.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: "0.65rem",
                  padding: "0.75rem 1rem",
                }}
              >
                <strong>{m.displayName}</strong>
                <span className="muted"> @{m.username}</span>
                {m.isOwner && <span className="badge danger"> Server owner</span>}
                <div className="muted" style={{ marginTop: "0.35rem" }}>
                  Roles:{" "}
                  {m.roles.length
                    ? m.roles.map((r) => (
                        <span key={r.id} style={{ color: roleColor(r.color), marginRight: "0.5rem" }}>
                          @{r.name}
                        </span>
                      ))
                    : "@everyone only"}
                </div>
                <div style={{ marginTop: "0.4rem", display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                  {(m.importantPermissions.length
                    ? m.importantPermissions
                    : ["No elevated permissions"]
                  ).map((p) => (
                    <span key={p} className={m.isAdmin || m.isOwner ? "badge danger" : "badge ok"}>
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {!filteredMembers.length && !status && (
              <p className="muted">No people match.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
