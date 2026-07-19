import { SlashCommandBuilder, MessageFlags, TextChannel } from "discord.js";
import { Permission } from "@smokey/shared";
import type { Command } from "../../../types.js";
import { writeModLog, sendLogEmbed } from "../../../services/logging.js";
import { EmbedBuilder, Colors } from "discord.js";

export const purgeCommand: Command = {
  permission: Permission.PurgeMessages,
  data: new SlashCommandBuilder()
    .setName("purge")
    .setDescription("Bulk delete messages")
    .addIntegerOption((o) =>
      o.setName("amount").setDescription("1-100").setRequired(true).setMinValue(1).setMaxValue(100),
    )
    .addUserOption((o) => o.setName("user").setDescription("Only delete from this user").setRequired(false)),
  async execute(interaction) {
    const amount = interaction.options.getInteger("amount", true);
    const user = interaction.options.getUser("user");
    const channel = interaction.channel;
    if (!channel || !channel.isTextBased() || channel.isDMBased()) {
      await interaction.reply({ content: "Cannot purge here.", flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const text = channel as TextChannel;
    let deleted = 0;

    if (user) {
      const fetched = await text.messages.fetch({ limit: 100 });
      const filtered = fetched.filter((m) => m.author.id === user.id).first(amount);
      const result = await text.bulkDelete(filtered, true);
      deleted = result.size;
    } else {
      const result = await text.bulkDelete(amount, true);
      deleted = result.size;
    }

    await writeModLog({
      guildId: interaction.guildId!,
      eventType: "messages.purge",
      actorId: interaction.user.id,
      channelId: channel.id,
      payload: { amount: deleted, targetUserId: user?.id ?? null },
    });

    const embed = new EmbedBuilder()
      .setColor(Colors.Grey)
      .setTitle("Messages purged")
      .setDescription(`Deleted **${deleted}** messages in <#${channel.id}>`)
      .addFields({ name: "Moderator", value: `<@${interaction.user.id}>` })
      .setTimestamp();
    await sendLogEmbed(interaction.guild!, "modLogChannelId", embed);
    await interaction.editReply(`Deleted ${deleted} message(s).`);
  },
};
