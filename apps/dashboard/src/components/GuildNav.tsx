"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "", label: "Overview" },
  { href: "/settings", label: "Settings" },
  { href: "/cases", label: "Cases" },
  { href: "/punishments", label: "Punishments" },
  { href: "/filters", label: "Filters" },
  { href: "/logs", label: "Logs" },
];

export function GuildNav({ guildId }: { guildId: string }) {
  const pathname = usePathname();
  const base = `/guilds/${guildId}`;

  return (
    <nav className="nav-row">
      {links.map((link) => {
        const href = `${base}${link.href}`;
        const active = pathname === href;
        return (
          <Link key={href} href={href} className={active ? "active" : undefined}>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
