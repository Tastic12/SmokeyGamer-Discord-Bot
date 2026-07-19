/** Common Discord permission flags we surface in the dashboard. */
const FLAGS: Array<{ bit: bigint; label: string; important?: boolean }> = [
  { bit: 1n << 3n, label: "Administrator", important: true },
  { bit: 1n << 5n, label: "Manage Server", important: true },
  { bit: 1n << 4n, label: "Manage Channels", important: true },
  { bit: 1n << 28n, label: "Manage Roles", important: true },
  { bit: 1n << 1n, label: "Kick Members", important: true },
  { bit: 1n << 2n, label: "Ban Members", important: true },
  { bit: 1n << 40n, label: "Timeout Members", important: true },
  { bit: 1n << 13n, label: "Manage Messages", important: true },
  { bit: 1n << 17n, label: "Mention @everyone", important: true },
  { bit: 1n << 10n, label: "View Channels" },
  { bit: 1n << 11n, label: "Send Messages" },
  { bit: 1n << 12n, label: "Send TTS" },
  { bit: 1n << 14n, label: "Embed Links" },
  { bit: 1n << 15n, label: "Attach Files" },
  { bit: 1n << 16n, label: "Read Message History" },
  { bit: 1n << 18n, label: "Use External Emojis" },
  { bit: 1n << 20n, label: "Connect (Voice)" },
  { bit: 1n << 21n, label: "Speak" },
  { bit: 1n << 22n, label: "Mute Members" },
  { bit: 1n << 23n, label: "Deafen Members" },
  { bit: 1n << 24n, label: "Move Members" },
  { bit: 1n << 27n, label: "Change Nickname" },
  { bit: 1n << 26n, label: "Manage Nicknames" },
  { bit: 1n << 31n, label: "Manage Webhooks" },
  { bit: 1n << 32n, label: "Manage Expressions" },
  { bit: 1n << 7n, label: "View Audit Log" },
  { bit: 1n << 43n, label: "Use Application Commands" },
];

export function decodePermissionFlags(permissions: string | number | bigint): {
  labels: string[];
  important: string[];
  isAdmin: boolean;
} {
  let bits: bigint;
  try {
    bits = BigInt(permissions);
  } catch {
    return { labels: [], important: [], isAdmin: false };
  }

  const isAdmin = (bits & (1n << 3n)) !== 0n;
  if (isAdmin) {
    return {
      labels: ["Administrator (all permissions)"],
      important: ["Administrator (all permissions)"],
      isAdmin: true,
    };
  }

  const labels: string[] = [];
  const important: string[] = [];
  for (const f of FLAGS) {
    if ((bits & f.bit) === 0n) continue;
    labels.push(f.label);
    if (f.important) important.push(f.label);
  }
  return { labels, important, isAdmin: false };
}

export function combinePermissionBits(permissionStrings: string[]): bigint {
  let bits = 0n;
  for (const p of permissionStrings) {
    try {
      bits |= BigInt(p);
    } catch {
      /* ignore */
    }
  }
  return bits;
}
