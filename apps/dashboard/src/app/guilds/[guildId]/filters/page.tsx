"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { API_URL } from "@/lib/api";

type Filter = {
  id: string;
  type: string;
  pattern: string;
  enabled: boolean;
};

export default function FiltersPage() {
  const params = useParams<{ guildId: string }>();
  const [filters, setFilters] = useState<Filter[]>([]);
  const [type, setType] = useState("WORD");
  const [pattern, setPattern] = useState("");

  async function reload() {
    const res = await fetch(`${API_URL}/guilds/${params.guildId}/filters`, {
      credentials: "include",
    });
    setFilters(await res.json());
  }

  useEffect(() => {
    reload().catch(() => setFilters([]));
  }, [params.guildId]);

  async function addFilter(e: React.FormEvent) {
    e.preventDefault();
    await fetch(`${API_URL}/guilds/${params.guildId}/filters`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, pattern }),
    });
    setPattern("");
    await reload();
  }

  async function toggle(id: string, enabled: boolean) {
    await fetch(`${API_URL}/guilds/${params.guildId}/filters/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    await reload();
  }

  async function remove(id: string) {
    await fetch(`${API_URL}/guilds/${params.guildId}/filters/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    await reload();
  }

  return (
    <section className="panel">
      <h2>AutoMod filters</h2>
      <form className="stack" onSubmit={addFilter}>
        <label>
          Type
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="WORD">Word</option>
            <option value="PHRASE">Phrase</option>
            <option value="REGEX">Regex</option>
            <option value="DOMAIN">Domain</option>
          </select>
        </label>
        <label>
          Pattern
          <input value={pattern} onChange={(e) => setPattern(e.target.value)} required />
        </label>
        <button className="btn" type="submit">
          Add filter
        </button>
      </form>

      <table className="table" style={{ marginTop: "1.25rem" }}>
        <thead>
          <tr>
            <th>Type</th>
            <th>Pattern</th>
            <th>Enabled</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {filters.map((f) => (
            <tr key={f.id}>
              <td>{f.type}</td>
              <td>
                <code>{f.pattern}</code>
              </td>
              <td>
                <input
                  type="checkbox"
                  checked={f.enabled}
                  onChange={(e) => toggle(f.id, e.target.checked)}
                />
              </td>
              <td>
                <button className="btn secondary" type="button" onClick={() => remove(f.id)}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
