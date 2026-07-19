import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { prisma } from "@smokey/db";
import { Permission, STAFF_RANK_LABELS, StaffRank } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { invalidateStaffRoleCache } from "../../../lib/guild-config.js";

export const setstaffCommand: Command = {
  permission: Permission.ManageStaff,
  minRank: StaffRank.Administrator,
  data: new SlashCommandBuilder()
    .setName("setstaff")
    .setDescription("Map a Discord role to a bot staff rank")
    .addRoleOption((o) => o.setName("role").setDescription("Staff role").setRequired(true))
    .addStringOption((o) =>
      o
        .setName("rank")
        .setDescription("Staff rank")
        .setRequired(true)
        .addChoices(
          { name: "Trial Moderator", value: String(StaffRank.TrialModerator) },
          { name: "Moderator", value: String(StaffRank.Moderator) },
          { name: "Senior Moderator", value: String(StaffRank.SeniorModerator) },
          { name: "Administrator", value: String(StaffRank.Administrator) },
          { name: "Owner", value: String(StaffRank.Owner) },
        ),
    )
    .addBooleanOption((o) =>
      o.setName("remove").setDescription("Remove this role mapping").setRequired(false),
    ),
  async execute(interaction) {
    const role = interaction.options.getRole("role", true);
    const remove = interaction.options.getBoolean("remove") ?? false;
    const guildId = interaction.guildId!;

    if (remove) {
      await prisma.staffRole.deleteMany({ where: { guildId, roleId: role.id } });
      await invalidateStaffRoleCache(guildId);
      await interaction.reply({
        content: `Removed staff mapping for ${role}.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const rank = Number(interaction.options.getString("rank", true)) as StaffRank;
    await prisma.staffRole.upsert({
      where: { guildId_roleId: { guildId, roleId: role.id } },
      create: { guildId, roleId: role.id, rank },
      update: { rank },
    });
    await invalidateStaffRoleCache(guildId);

    await interaction.reply({
      content: `Mapped ${role} → **${STAFF_RANK_LABELS[rank]}**.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
