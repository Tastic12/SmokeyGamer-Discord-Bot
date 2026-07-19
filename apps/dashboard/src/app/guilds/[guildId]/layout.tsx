import { GuildNav } from "@/components/GuildNav";

export default async function GuildLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ guildId: string }>;
}) {
  const { guildId } = await params;
  return (
    <div>
      <GuildNav guildId={guildId} />
      {children}
    </div>
  );
}
