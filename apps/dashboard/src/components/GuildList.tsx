"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/api";
import Link from "next/link";

type Guild = {
  id: string;
  name: string;
  icon: string | null;
  botPresent: boolean;
};

export function GuildList() {
  const [guilds, setGuilds] = useState<Guild[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/guilds`, { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          setGuilds([]);
          return;
        }
        if (!res.ok) throw new Error(await res.text());
        setGuilds(await res.json());
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error) {
    return <p className="muted">Could not load servers. Login first. ({error})</p>;
  }

  if (!guilds) {
    return <p className="muted">Loading servers…</p>;
  }

  if (guilds.length === 0) {
    return <p className="muted">No manageable servers found. Login with Discord to continue.</p>;
  }

  return (
    <div className="grid" style={{ marginTop: "1rem" }}>
      {guilds.map((g) => (
        <Link key={g.id} href={`/guilds/${g.id}`} className="panel" style={{ display: "block" }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h3 style={{ margin: 0 }}>{g.name}</h3>
            <span className={`badge ${g.botPresent ? "ok" : "danger"}`}>
              {g.botPresent ? "Bot present" : "Invite bot"}
            </span>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            Open settings, cases, and filters
          </p>
        </Link>
      ))}
    </div>
  );
}
