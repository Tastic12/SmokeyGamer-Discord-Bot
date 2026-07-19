import { Events, type GuildMember, EmbedBuilder, Colors, ChannelType, TextChannel } from "discord.js";
import type { BotModule } from "../../types.js";
import { getGuildSettings } from "../../lib/guild-config.js";
import { logger } from "../../lib/logger.js";

const welcomeModule: BotModule = {
  name: "welcome",
  events: [
    {
      name: Events.GuildMemberAdd,
      async execute(...args: unknown[]) {
        const member = args[0] as GuildMember;
        try {
          const settings = await getGuildSettings(member.guild.id);

          if (settings.autoRoleId) {
            await member.roles.add(settings.autoRoleId, "Auto-role on join (People)").catch((err) => {
              logger.warn({ err }, "Failed to add auto-role");
            });
          }

          if (!settings.welcomeEnabled || !settings.welcomeChannelId) return;
          // Avoid double posts when welcome and member logs share a channel
          if (settings.welcomeChannelId === settings.memberLogChannelId) return;

          const channel = await member.guild.channels.fetch(settings.welcomeChannelId).catch(() => null);
          if (!channel || channel.type !== ChannelType.GuildText) return;

          const accountAgeDays = Math.floor(
            (Date.now() - member.user.createdTimestamp) / (1000 * 60 * 60 * 24),
          );

          const embed = new EmbedBuilder()
            .setColor(Colors.Green)
            .setTitle("New member joined")
            .setThumbnail(member.user.displayAvatarURL())
            .addFields(
              { name: "User", value: `${member} (\`${member.id}\`)`, inline: false },
              { name: "Account age", value: `${accountAgeDays} days`, inline: true },
              {
                name: "Account created",
                value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`,
                inline: true,
              },
            )
            .setFooter({ text: "Staff-only join notice — not posted in public chat" })
            .setTimestamp();

          await (channel as TextChannel).send({ embeds: [embed] });
        } catch (err) {
          logger.error({ err }, "Welcome handler error");
        }
      },
    },
  ],
};

export default welcomeModule;
