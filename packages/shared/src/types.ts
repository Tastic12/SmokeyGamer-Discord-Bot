import { z } from "zod";
import { StaffRank } from "./permissions.js";

export const CaseTypeSchema = z.enum([
  "WARN",
  "TIMEOUT",
  "KICK",
  "BAN",
  "UNBAN",
  "UNMUTE",
  "NOTE",
  "AUTOMOD",
  "OTHER",
]);
export type CaseType = z.infer<typeof CaseTypeSchema>;

export const CaseStatusSchema = z.enum(["OPEN", "CLOSED"]);
export type CaseStatus = z.infer<typeof CaseStatusSchema>;

export const PunishmentTypeSchema = z.enum([
  "TIMEOUT",
  "MUTE",
  "BAN",
  "ROLE_REMOVE",
]);
export type PunishmentType = z.infer<typeof PunishmentTypeSchema>;

export const EscalationStepSchema = z.object({
  offense: z.number().int().min(1),
  action: z.enum(["WARN", "TIMEOUT", "KICK", "BAN"]),
  durationSeconds: z.number().int().positive().optional(),
});
export type EscalationStep = z.infer<typeof EscalationStepSchema>;

export const DEFAULT_ESCALATION: EscalationStep[] = [
  { offense: 1, action: "WARN" },
  { offense: 2, action: "TIMEOUT", durationSeconds: 60 * 60 },
  { offense: 3, action: "KICK" },
  { offense: 4, action: "BAN" },
];

export const GuildSettingsSchema = z.object({
  reasonRequired: z.boolean().default(true),
  dmOnPunish: z.boolean().default(true),
  warningExpiryDays: z.number().int().positive().nullable().default(90),
  escalation: z.array(EscalationStepSchema).default(DEFAULT_ESCALATION),
  modLogChannelId: z.string().nullable().default(null),
  messageLogChannelId: z.string().nullable().default(null),
  memberLogChannelId: z.string().nullable().default(null),
  raidAlertChannelId: z.string().nullable().default(null),
  modAlertRoleId: z.string().nullable().default(null),
  /** Admin-only channel for join/welcome notices */
  welcomeChannelId: z.string().nullable().default(null),
  /** Role given automatically on join (e.g. People) */
  autoRoleId: z.string().nullable().default(null),
  welcomeEnabled: z.boolean().default(true),

  automodEnabled: z.boolean().default(true),
  antiRaidEnabled: z.boolean().default(true),
  raidJoinThreshold: z.number().int().positive().default(8),
  raidJoinWindowSeconds: z.number().int().positive().default(10),
  raidSlowmodeSeconds: z.number().int().nonnegative().default(10),
  raidLockdownOnTrigger: z.boolean().default(true),
  raidRestrictNewMembers: z.boolean().default(true),
  spamDuplicateThreshold: z.number().int().positive().default(3),
  spamFloodCount: z.number().int().positive().default(5),
  spamFloodWindowSeconds: z.number().int().positive().default(5),
  maxMentions: z.number().int().positive().default(5),
  maxEmojis: z.number().int().positive().default(12),
  blockInvites: z.boolean().default(true),
  blockScams: z.boolean().default(true),
  exemptRoleIds: z.array(z.string()).default([]),
  exemptChannelIds: z.array(z.string()).default([]),
});
export type GuildSettings = z.infer<typeof GuildSettingsSchema>;

export function defaultGuildSettings(): GuildSettings {
  return GuildSettingsSchema.parse({});
}

export const StaffRankSchema = z.nativeEnum(StaffRank);

export const FilterTypeSchema = z.enum(["WORD", "PHRASE", "REGEX", "DOMAIN"]);
export type FilterType = z.infer<typeof FilterTypeSchema>;
