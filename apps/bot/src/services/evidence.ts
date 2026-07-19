import { mkdir, writeFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { prisma, type Prisma } from "@smokey/db";
import type { Message, Attachment } from "discord.js";
import { logger } from "../lib/logger.js";

export async function saveEvidenceFromMessage(message: Message, caseId?: string) {
  const evidenceDir = process.env.EVIDENCE_DIR ?? "./data/evidence";
  await mkdir(evidenceDir, { recursive: true });

  const savedAttachments: Array<{ name: string; url: string; localPath?: string }> = [];

  for (const attachment of message.attachments.values()) {
    const saved = await downloadAttachment(evidenceDir, message.guildId!, message.id, attachment);
    savedAttachments.push(saved);
  }

  return prisma.evidence.create({
    data: {
      guildId: message.guildId!,
      caseId: caseId ?? null,
      messageId: message.id,
      channelId: message.channelId,
      authorId: message.author.id,
      content: message.content?.slice(0, 4000) ?? null,
      attachments: savedAttachments as Prisma.InputJsonValue,
      messageUrl: message.url,
    },
  });
}

async function downloadAttachment(
  baseDir: string,
  guildId: string,
  messageId: string,
  attachment: Attachment,
) {
  const dir = join(baseDir, guildId, messageId);
  await mkdir(dir, { recursive: true });
  const ext = extname(attachment.name) || "";
  const filename = `${attachment.id}${ext}`;
  const localPath = join(dir, filename);

  try {
    const res = await fetch(attachment.url);
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      await writeFile(localPath, buf);
      return { name: attachment.name, url: attachment.url, localPath };
    }
  } catch (err) {
    logger.warn({ err, url: attachment.url }, "Failed to download attachment");
  }

  return { name: attachment.name, url: attachment.url };
}
