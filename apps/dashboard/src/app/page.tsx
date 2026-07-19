import { loginUrl } from "@/lib/api";
import { GuildList } from "@/components/GuildList";

export default async function HomePage() {
  return (
    <div>
      <section className="hero">
        <h1>Smokey&apos;s Discord Bot</h1>
        <p>
          Self-hosted moderation control panel. Manage cases, AutoMod filters, raid protection,
          and server settings for your Discord community.
        </p>
        <div className="row" style={{ marginTop: "1.25rem" }}>
          <a className="btn" href={loginUrl()}>
            Login with Discord
          </a>
          <a className="btn secondary" href="#servers">
            View servers
          </a>
        </div>
      </section>

      <section id="servers" className="panel">
        <h2>Your servers</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          After logging in, servers where you have Manage Server and where the bot is present will
          appear here.
        </p>
        <GuildList />
      </section>
    </div>
  );
}
