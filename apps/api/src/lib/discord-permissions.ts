/** Discord permission flags with plain-English meaning for the dashboard. */
const FLAGS: Array<{
  bit: bigint;
  label: string;
  plain: string;
  important?: boolean;
}> = [
  {
    bit: 1n << 3n,
    label: "Administrator",
    plain: "Full power — same as owning the server. Almost nobody should have this.",
    important: true,
  },
  {
    bit: 1n << 5n,
    label: "Manage Server",
    plain: "Can change server settings and invite the community.",
    important: true,
  },
  {
    bit: 1n << 4n,
    label: "Manage Channels",
    plain: "Can create, edit, or delete channels.",
    important: true,
  },
  {
    bit: 1n << 28n,
    label: "Manage Roles",
    plain: "Can create roles and change what people can do.",
    important: true,
  },
  {
    bit: 1n << 1n,
    label: "Kick Members",
    plain: "Can remove people from the server (they can rejoin).",
    important: true,
  },
  {
    bit: 1n << 2n,
    label: "Ban Members",
    plain: "Can permanently ban people.",
    important: true,
  },
  {
    bit: 1n << 40n,
    label: "Timeout Members",
    plain: "Can mute / timeout people temporarily.",
    important: true,
  },
  {
    bit: 1n << 13n,
    label: "Manage Messages",
    plain: "Can delete other people’s messages.",
    important: true,
  },
  {
    bit: 1n << 17n,
    label: "Mention @everyone",
    plain: "Can ping the whole server.",
    important: true,
  },
  { bit: 1n << 10n, label: "View Channels", plain: "Can see channels." },
  { bit: 1n << 11n, label: "Send Messages", plain: "Can chat in text channels." },
  { bit: 1n << 12n, label: "Send TTS", plain: "Can send text-to-speech messages." },
  { bit: 1n << 14n, label: "Embed Links", plain: "Links can show previews." },
  { bit: 1n << 15n, label: "Attach Files", plain: "Can upload files and clips." },
  { bit: 1n << 16n, label: "Read Message History", plain: "Can scroll back through old messages." },
  { bit: 1n << 18n, label: "Use External Emojis", plain: "Can use emojis from other servers." },
  { bit: 1n << 20n, label: "Connect (Voice)", plain: "Can join voice channels." },
  { bit: 1n << 21n, label: "Speak", plain: "Can talk in voice." },
  { bit: 1n << 22n, label: "Mute Members", plain: "Can server-mute people in voice." },
  { bit: 1n << 23n, label: "Deafen Members", plain: "Can deafen people in voice." },
  { bit: 1n << 24n, label: "Move Members", plain: "Can drag people between voice channels." },
  { bit: 1n << 27n, label: "Change Nickname", plain: "Can change their own nickname." },
  { bit: 1n << 26n, label: "Manage Nicknames", plain: "Can change other people’s nicknames." },
  { bit: 1n << 31n, label: "Manage Webhooks", plain: "Can create webhooks (post as the server)." },
  { bit: 1n << 32n, label: "Manage Expressions", plain: "Can manage emoji/stickers." },
  { bit: 1n << 7n, label: "View Audit Log", plain: "Can see who changed what in the audit log." },
  {
    bit: 1n << 43n,
    label: "Use Application Commands",
    plain: "Can use slash commands from bots.",
  },
];

export type DecodedPermissions = {
  labels: string[];
  important: string[];
  importantPlain: Array<{ label: string; plain: string }>;
  isAdmin: boolean;
};

export function decodePermissionFlags(permissions: string | number | bigint): DecodedPermissions {
  let bits: bigint;
  try {
    bits = BigInt(permissions);
  } catch {
    return { labels: [], important: [], importantPlain: [], isAdmin: false };
  }

  const isAdmin = (bits & (1n << 3n)) !== 0n;
  if (isAdmin) {
    const item = {
      label: "Administrator",
      plain: "Full power — same as owning the server. Almost nobody should have this.",
    };
    return {
      labels: [item.label],
      important: [item.label],
      importantPlain: [item],
      isAdmin: true,
    };
  }

  const labels: string[] = [];
  const important: string[] = [];
  const importantPlain: Array<{ label: string; plain: string }> = [];
  for (const f of FLAGS) {
    if ((bits & f.bit) === 0n) continue;
    labels.push(f.label);
    if (f.important) {
      important.push(f.label);
      importantPlain.push({ label: f.label, plain: f.plain });
    }
  }
  return { labels, important, importantPlain, isAdmin: false };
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
