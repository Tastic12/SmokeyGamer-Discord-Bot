export enum StaffRank {
  TrialModerator = 10,
  Moderator = 20,
  SeniorModerator = 30,
  Administrator = 40,
  Owner = 50,
}

export const STAFF_RANK_LABELS: Record<StaffRank, string> = {
  [StaffRank.TrialModerator]: "Trial Moderator",
  [StaffRank.Moderator]: "Moderator",
  [StaffRank.SeniorModerator]: "Senior Moderator",
  [StaffRank.Administrator]: "Administrator",
  [StaffRank.Owner]: "Owner",
};

/** Capability bits used by commands and the dashboard API. */
export enum Permission {
  ViewCases = "view_cases",
  ManageWarnings = "manage_warnings",
  TimeoutMembers = "timeout_members",
  KickMembers = "kick_members",
  BanMembers = "ban_members",
  PurgeMessages = "purge_messages",
  ManageFilters = "manage_filters",
  ManageSettings = "manage_settings",
  ManageStaff = "manage_staff",
  Lockdown = "lockdown",
  ViewLogs = "view_logs",
  ManagePunishments = "manage_punishments",
  ViewStaffNotes = "view_staff_notes",
}

const RANK_PERMISSIONS: Record<StaffRank, Permission[]> = {
  [StaffRank.TrialModerator]: [
    Permission.ViewCases,
    Permission.ManageWarnings,
    Permission.TimeoutMembers,
    Permission.PurgeMessages,
    Permission.ViewLogs,
    Permission.ViewStaffNotes,
  ],
  [StaffRank.Moderator]: [
    Permission.ViewCases,
    Permission.ManageWarnings,
    Permission.TimeoutMembers,
    Permission.KickMembers,
    Permission.PurgeMessages,
    Permission.ViewLogs,
    Permission.ManagePunishments,
    Permission.ViewStaffNotes,
  ],
  [StaffRank.SeniorModerator]: [
    Permission.ViewCases,
    Permission.ManageWarnings,
    Permission.TimeoutMembers,
    Permission.KickMembers,
    Permission.BanMembers,
    Permission.PurgeMessages,
    Permission.ManageFilters,
    Permission.Lockdown,
    Permission.ViewLogs,
    Permission.ManagePunishments,
    Permission.ViewStaffNotes,
  ],
  [StaffRank.Administrator]: [
    Permission.ViewCases,
    Permission.ManageWarnings,
    Permission.TimeoutMembers,
    Permission.KickMembers,
    Permission.BanMembers,
    Permission.PurgeMessages,
    Permission.ManageFilters,
    Permission.ManageSettings,
    Permission.ManageStaff,
    Permission.Lockdown,
    Permission.ViewLogs,
    Permission.ManagePunishments,
    Permission.ViewStaffNotes,
  ],
  [StaffRank.Owner]: Object.values(Permission),
};

export function permissionsForRank(rank: StaffRank): Set<Permission> {
  return new Set(RANK_PERMISSIONS[rank] ?? []);
}

export function hasPermission(rank: StaffRank | null | undefined, permission: Permission): boolean {
  if (rank == null) return false;
  return permissionsForRank(rank).has(permission);
}

export function meetsRank(userRank: StaffRank | null | undefined, required: StaffRank): boolean {
  if (userRank == null) return false;
  return userRank >= required;
}

export function highestRank(ranks: StaffRank[]): StaffRank | null {
  if (ranks.length === 0) return null;
  return ranks.reduce((a, b) => (a > b ? a : b));
}
