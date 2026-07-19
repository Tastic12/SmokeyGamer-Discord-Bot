import {
  Events,
  Message,
  PartialMessage,
  GuildMember,
  PartialGuildMember,
  GuildChannel,
  DMChannel,
  EmbedBuilder,
  Colors,
  AuditLogEvent,
  VoiceState,
  GuildBan,
  Role,
} from "discord.js";
import type { BotModule } from "../../types.js";
import { saveEvidenceFromMessage } from "../../services/evidence.js";
import { sendLogEmbed, writeModLog } from "../../services/logging.js";
import { logger } from "../../lib/logger.js";

async function resolveMessage(message: Message | PartialMessage): Promise<Message | null> {
  if (message.partial) {
    try {
      return await message.fetch();
    } catch {
      return null;
    }
  }
  return message;
}

const loggingModule: BotModule = {
  name: "logging",
  events: [
    {
      name: Events.GuildMemberAdd,
      async execute(...args: unknown[]) {
        const member = args[0] as GuildMember;
        await writeModLog({
          guildId: member.guild.id,
          eventType: "member.join",
          targetId: member.id,
          payload: { username: member.user.tag },
        });
        const embed = new EmbedBuilder()
          .setColor(Colors.Green)
          .setTitle("Member joined")
          .setThumbnail(member.user.displayAvatarURL())
          .addFields(
            { name: "User", value: `${member} (\`${member.id}\`)` },
            {
              name: "Account created",
              value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`,
              inline: true,
            },
          )
          .setTimestamp();
        await sendLogEmbed(member.guild, "memberLogChannelId", embed);
      },
    },
    {
      name: Events.GuildMemberRemove,
      async execute(...args: unknown[]) {
        const member = args[0] as GuildMember | PartialGuildMember;
        const user = member.user;
        if (!user) return;
        await writeModLog({
          guildId: member.guild.id,
          eventType: "member.leave",
          targetId: user.id,
          payload: { username: user.tag },
        });
        const embed = new EmbedBuilder()
          .setColor(Colors.DarkGrey)
          .setTitle("Member left")
          .addFields({ name: "User", value: `${user.tag} (\`${user.id}\`)` })
          .setTimestamp();
        await sendLogEmbed(member.guild, "memberLogChannelId", embed);
      },
    },
    {
      name: Events.GuildRoleCreate,
      async execute(...args: unknown[]) {
        const role = args[0] as Role;
        const embed = new EmbedBuilder()
          .setColor(Colors.Green)
          .setTitle("Role created")
          .setDescription(`${role} (\`${role.name}\`)`)
          .setTimestamp();
        await writeModLog({
          guildId: role.guild.id,
          eventType: "role.create",
          payload: { roleId: role.id, name: role.name },
        });
        await sendLogEmbed(role.guild, "memberLogChannelId", embed);
      },
    },
    {
      name: Events.GuildRoleDelete,
      async execute(...args: unknown[]) {
        const role = args[0] as Role;
        const embed = new EmbedBuilder()
          .setColor(Colors.Red)
          .setTitle("Role deleted")
          .setDescription(`\`${role.name}\``)
          .setTimestamp();
        await writeModLog({
          guildId: role.guild.id,
          eventType: "role.delete",
          payload: { roleId: role.id, name: role.name },
        });
        await sendLogEmbed(role.guild, "memberLogChannelId", embed);
      },
    },
    {
      name: Events.GuildRoleUpdate,
      async execute(...args: unknown[]) {
        const oldRole = args[0] as Role;
        const newRole = args[1] as Role;
        const changes: string[] = [];
        if (oldRole.name !== newRole.name) {
          changes.push(`Name: \`${oldRole.name}\` → \`${newRole.name}\``);
        }
        if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) {
          changes.push("Permissions updated");
        }
        if (oldRole.color !== newRole.color) changes.push("Color changed");
        if (oldRole.hoist !== newRole.hoist) changes.push(`Hoist: ${newRole.hoist}`);
        if (oldRole.mentionable !== newRole.mentionable) {
          changes.push(`Mentionable: ${newRole.mentionable}`);
        }
        if (!changes.length) return;

        await writeModLog({
          guildId: newRole.guild.id,
          eventType: "role.update",
          payload: { roleId: newRole.id, changes },
        });
        const embed = new EmbedBuilder()
          .setColor(Colors.Purple)
          .setTitle("Role / permissions updated")
          .setDescription(`${newRole}`)
          .addFields({ name: "Changes", value: changes.join("\n").slice(0, 1000) })
          .setTimestamp();
        await sendLogEmbed(newRole.guild, "memberLogChannelId", embed);
      },
    },
    {
      name: Events.MessageDelete,
      async execute(...args: unknown[]) {
        const message = args[0] as Message | PartialMessage;
        if (!message.guild) return;
        const full = await resolveMessage(message);
        if (!full || full.author?.bot) return;

        await saveEvidenceFromMessage(full).catch(() => null);
        await writeModLog({
          guildId: message.guild.id,
          eventType: "message.delete",
          targetId: full.author.id,
          channelId: full.channelId,
          payload: {
            content: full.content?.slice(0, 1500) ?? null,
            attachmentCount: full.attachments.size,
          },
        });

        const embed = new EmbedBuilder()
          .setColor(Colors.Orange)
          .setTitle("Message deleted")
          .addFields(
            { name: "Author", value: `<@${full.author.id}>`, inline: true },
            { name: "Channel", value: `<#${full.channelId}>`, inline: true },
            {
              name: "Content",
              value: full.content?.slice(0, 1000) || "*empty / embed / attachment*",
            },
          )
          .setTimestamp();
        await sendLogEmbed(message.guild, "messageLogChannelId", embed);
      },
    },
    {
      name: Events.MessageUpdate,
      async execute(...args: unknown[]) {
        const oldMessage = args[0] as Message | PartialMessage;
        const newMessage = args[1] as Message | PartialMessage;
        if (!newMessage.guild) return;
        const oldFull = await resolveMessage(oldMessage);
        const newFull = await resolveMessage(newMessage);
        if (!newFull || newFull.author.bot) return;
        if ((oldFull?.content ?? "") === (newFull.content ?? "")) return;

        await writeModLog({
          guildId: newMessage.guild.id,
          eventType: "message.edit",
          targetId: newFull.author.id,
          channelId: newFull.channelId,
          payload: {
            before: oldFull?.content?.slice(0, 1000) ?? null,
            after: newFull.content?.slice(0, 1000) ?? null,
          },
        });

        const embed = new EmbedBuilder()
          .setColor(Colors.Yellow)
          .setTitle("Message edited")
          .setURL(newFull.url)
          .addFields(
            { name: "Author", value: `<@${newFull.author.id}>`, inline: true },
            { name: "Channel", value: `<#${newFull.channelId}>`, inline: true },
            { name: "Before", value: oldFull?.content?.slice(0, 900) || "*unknown*" },
            { name: "After", value: newFull.content?.slice(0, 900) || "*empty*" },
          )
          .setTimestamp();
        await sendLogEmbed(newMessage.guild, "messageLogChannelId", embed);
      },
    },
    {
      name: Events.GuildMemberUpdate,
      async execute(...args: unknown[]) {
        const oldMember = args[0] as GuildMember | PartialGuildMember;
        const newMember = args[1] as GuildMember;
        const oldNick = oldMember.nickname;
        const newNick = newMember.nickname;
        if (oldNick !== newNick) {
          await writeModLog({
            guildId: newMember.guild.id,
            eventType: "member.nickname",
            targetId: newMember.id,
            payload: { before: oldNick, after: newNick },
          });
          const embed = new EmbedBuilder()
            .setColor(Colors.Blue)
            .setTitle("Nickname changed")
            .addFields(
              { name: "User", value: `<@${newMember.id}>` },
              { name: "Before", value: oldNick || "*none*", inline: true },
              { name: "After", value: newNick || "*none*", inline: true },
            )
            .setTimestamp();
          await sendLogEmbed(newMember.guild, "memberLogChannelId", embed);
        }

        const oldRoles = oldMember.roles?.cache;
        if (oldRoles) {
          const added = newMember.roles.cache.filter((r) => !oldRoles.has(r.id));
          const removed = oldRoles.filter((r) => !newMember.roles.cache.has(r.id));
          if (added.size || removed.size) {
            await writeModLog({
              guildId: newMember.guild.id,
              eventType: "member.roles",
              targetId: newMember.id,
              payload: {
                added: [...added.keys()],
                removed: [...removed.keys()],
              },
            });
            const embed = new EmbedBuilder()
              .setColor(Colors.Purple)
              .setTitle("Roles updated")
              .addFields(
                { name: "User", value: `<@${newMember.id}>` },
                {
                  name: "Added",
                  value: added.size ? added.map((r) => `<@&${r.id}>`).join(", ") : "None",
                },
                {
                  name: "Removed",
                  value: removed.size ? removed.map((r) => `<@&${r.id}>`).join(", ") : "None",
                },
              )
              .setTimestamp();
            await sendLogEmbed(newMember.guild, "memberLogChannelId", embed);
          }
        }
      },
    },
    {
      name: Events.ChannelCreate,
      async execute(...args: unknown[]) {
        const channel = args[0] as GuildChannel | DMChannel;
        if (channel.isDMBased()) return;
        await writeModLog({
          guildId: channel.guild.id,
          eventType: "channel.create",
          channelId: channel.id,
          payload: { name: channel.name, type: channel.type },
        });
        const embed = new EmbedBuilder()
          .setColor(Colors.Green)
          .setTitle("Channel created")
          .setDescription(`<#${channel.id}> (\`${channel.name}\`)`)
          .setTimestamp();
        await sendLogEmbed(channel.guild, "modLogChannelId", embed);
      },
    },
    {
      name: Events.ChannelDelete,
      async execute(...args: unknown[]) {
        const channel = args[0] as GuildChannel | DMChannel;
        if (channel.isDMBased()) return;
        const guildChannel = channel as GuildChannel;
        await writeModLog({
          guildId: guildChannel.guild.id,
          eventType: "channel.delete",
          channelId: guildChannel.id,
          payload: { name: guildChannel.name, type: guildChannel.type },
        });
        const embed = new EmbedBuilder()
          .setColor(Colors.Red)
          .setTitle("Channel deleted")
          .setDescription(`\`${guildChannel.name}\``)
          .setTimestamp();
        await sendLogEmbed(guildChannel.guild, "modLogChannelId", embed);
      },
    },
    {
      name: Events.GuildBanAdd,
      async execute(...args: unknown[]) {
        const ban = args[0] as GuildBan;
        let actorId: string | null = null;
        try {
          const logs = await ban.guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanAdd, limit: 1 });
          const entry = logs.entries.first();
          const target = entry?.target as { id?: string } | null | undefined;
          if (entry && target?.id === ban.user.id) {
            actorId = entry.executor?.id ?? null;
          }
        } catch {
          // missing audit permission
        }
        await writeModLog({
          guildId: ban.guild.id,
          eventType: "member.ban",
          actorId,
          targetId: ban.user.id,
          payload: { reason: ban.reason },
        });
      },
    },
    {
      name: Events.VoiceStateUpdate,
      async execute(...args: unknown[]) {
        const oldState = args[0] as VoiceState;
        const newState = args[1] as VoiceState;
        if (!newState.guild) return;
        const userId = newState.member?.id ?? oldState.member?.id;
        if (!userId) return;

        let eventType: string | null = null;
        let detail = "";
        if (!oldState.channelId && newState.channelId) {
          eventType = "voice.join";
          detail = `Joined <#${newState.channelId}>`;
        } else if (oldState.channelId && !newState.channelId) {
          eventType = "voice.leave";
          detail = `Left <#${oldState.channelId}>`;
        } else if (oldState.channelId !== newState.channelId) {
          eventType = "voice.move";
          detail = `<#${oldState.channelId}> → <#${newState.channelId}>`;
        }
        if (!eventType) return;

        await writeModLog({
          guildId: newState.guild.id,
          eventType,
          targetId: userId,
          channelId: newState.channelId ?? oldState.channelId,
          payload: { detail },
        }).catch((err) => logger.warn({ err }, "voice log failed"));
      },
    },
  ],
};

export default loggingModule;
