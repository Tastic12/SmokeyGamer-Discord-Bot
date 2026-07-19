"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type Punishment = {
  id: string;
  type: string;
  targetId: string;
  expiresAt: string | null;
  case: { caseNumber: number; reason: string };
};

export default function PunishmentsPage() {
  const params = useParams<{ guildId: string }>();
  const [rows, setRows] = useState<Punishment[]>([]);

  useEffect(() => {
    fetch(`${API_URL}/guilds/${params.guildId}/punishments`, { credentials: "include" })
      .then((r) => r.json())
      .then(setRows)
      .catch(() => setRows([]));
  }, [params.guildId]);

  return (
    <section className="panel">
      <h2>Active punishments</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Case</th>
            <th>Type</th>
            <th>Target</th>
            <th>Expires</th>
            <th>Reason</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>#{p.case.caseNumber}</td>
              <td>{p.type}</td>
              <td>
                <code>{p.targetId}</code>
              </td>
              <td>{p.expiresAt ? new Date(p.expiresAt).toLocaleString() : "Permanent"}</td>
              <td>{p.case.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="muted">No active punishments.</p>}
    </section>
  );
}
