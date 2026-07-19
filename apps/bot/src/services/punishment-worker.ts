import { prisma } from "@smokey/db";
import type { SmokeyClient } from "../client.js";
import { logger } from "../lib/logger.js";

export function startPunishmentWorker(client: SmokeyClient): NodeJS.Timeout {
  const tick = async () => {
    try {
      const now = new Date();
      const expired = await prisma.punishment.findMany({
        where: {
          active: true,
          expiresAt: { lte: now },
        },
        take: 50,
      });

      for (const punishment of expired) {
        const guild = await client.guilds.fetch(punishment.guildId).catch(() => null);
        if (guild && punishment.type === "TIMEOUT") {
          const member = await guild.members.fetch(punishment.targetId).catch(() => null);
          if (member?.isCommunicationDisabled()) {
            await member.timeout(null, "Temporary timeout expired").catch(() => null);
          }
        }
        if (guild && punishment.type === "BAN") {
          await guild.members
            .unban(punishment.targetId, "Temporary ban expired")
            .catch(() => null);
        }

        await prisma.punishment.update({
          where: { id: punishment.id },
          data: { active: false },
        });
        await prisma.case.update({
          where: { id: punishment.caseId },
          data: { status: "CLOSED", closedAt: now },
        });
      }

      await prisma.warning.updateMany({
        where: {
          active: true,
          expiresAt: { lte: now },
        },
        data: { active: false },
      });
    } catch (err) {
      logger.error({ err }, "Punishment worker error");
    }
  };

  void tick();
  return setInterval(tick, 30_000);
}
