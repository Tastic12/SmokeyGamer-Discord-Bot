export default async function GuildOverviewPage({
  params,
}: {
  params: Promise<{ guildId: string }>;
}) {
  const { guildId } = await params;
  return (
    <section className="panel">
      <h2>Server overview</h2>
      <p className="muted">
        Guild ID: <code>{guildId}</code>
      </p>
      <p>
        Use the tabs above to manage moderation cases, active punishments, AutoMod filters, log
        history, and server settings.
      </p>
    </section>
  );
}
