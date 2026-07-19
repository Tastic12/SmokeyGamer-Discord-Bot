"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type CaseRow = {
  id: string;
  caseNumber: number;
  type: string;
  status: string;
  targetId: string;
  moderatorId: string;
  reason: string;
  createdAt: string;
};

export default function CasesPage() {
  const params = useParams<{ guildId: string }>();
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    const url = new URL(`${API_URL}/guilds/${params.guildId}/cases`);
    if (q) url.searchParams.set("q", q);
    fetch(url, { credentials: "include" })
      .then((r) => r.json())
      .then(setCases)
      .catch(() => setCases([]));
  }, [params.guildId, q]);

  return (
    <section className="panel">
      <h2>Moderation cases</h2>
      <label>
        Search
        <input
          placeholder="User ID or reason"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <table className="table" style={{ marginTop: "1rem" }}>
        <thead>
          <tr>
            <th>#</th>
            <th>Type</th>
            <th>Status</th>
            <th>Target</th>
            <th>Reason</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((c) => (
            <tr key={c.id}>
              <td>{c.caseNumber}</td>
              <td>{c.type}</td>
              <td>
                <span className={`badge ${c.status === "OPEN" ? "ok" : ""}`}>{c.status}</span>
              </td>
              <td>
                <code>{c.targetId}</code>
              </td>
              <td>{c.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!cases.length && <p className="muted">No cases found.</p>}
    </section>
  );
}
