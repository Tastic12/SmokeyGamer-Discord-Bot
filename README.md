# Smokey's Discord Bot

Cloud-hosted Discord moderation suite. Phase 1 includes core moderation, cases/warnings/escalation, rule-based AutoMod, anti-raid lockdown, evidence + logs, and a web dashboard.

## Stack

- **Bot:** Discord.js v14 (TypeScript)
- **API:** Fastify + WebSocket
- **Dashboard:** Next.js
- **DB:** PostgreSQL (Prisma)
- **Cache:** Redis
- **Hosting:** [Railway](https://railway.app) (recommended) — or Docker anywhere

## Deploy on Railway (recommended)

You do **not** need a second PC online. Railway runs the bot, API, dashboard, Postgres, and Redis in the cloud.

Full step-by-step: **[deploy/RAILWAY.md](deploy/RAILWAY.md)**

Short version:

1. Create a Railway project → add **PostgreSQL** + **Redis**
2. Add 4 services from this repo using:
   - `deploy/Dockerfile.migrate`
   - `deploy/Dockerfile.bot`
   - `deploy/Dockerfile.api` (generate public domain)
   - `deploy/Dockerfile.dashboard` (generate public domain)
3. Set Discord tokens + `DATABASE_URL` / `REDIS_URL` from the plugins
4. Set production URLs (`API_PUBLIC_URL`, `DASHBOARD_URL`, `CORS_ORIGIN`, `DISCORD_REDIRECT_URI`, `NEXT_PUBLIC_API_URL`)
5. Set `COOKIE_SAME_SITE=none` and `NODE_ENV=production`
6. Add the API callback URL in the Discord Developer Portal
7. Run migrations, then `pnpm register-commands` from your PC
8. Open the dashboard → Login with Discord

## Discord application setup

1. Open [Discord Developer Portal](https://discord.com/developers/applications) → **New Application**
2. **Bot** → Add Bot → copy the token
3. Enable privileged intents:
   - Server Members Intent
   - Message Content Intent
4. **OAuth2** → copy Client ID and Client Secret
5. Add redirect URL:
   - Cloud: `https://YOUR-API.up.railway.app/auth/callback`
   - Local: `http://localhost:4000/auth/callback`
6. Invite the bot (replace `CLIENT_ID`):

```
https://discord.com/api/oauth2/authorize?client_id=CLIENT_ID&permissions=1099780068534&scope=bot%20applications.commands
```

## Local development (optional)

```bash
cp .env.example .env
# fill DISCORD_* and SESSION_SECRET

docker compose up -d postgres redis
pnpm install
pnpm db:generate
pnpm --filter @smokey/db exec prisma migrate deploy
pnpm --filter @smokey/shared build
pnpm register-commands

pnpm dev:bot
pnpm dev:api
pnpm dev:dashboard
```

- Dashboard: http://localhost:3000  
- API health: http://localhost:4000/health  

## First-server checklist

1. Invite the bot and place its role **above** roles it should moderate
2. Create channels: `#mod-logs`, `#message-logs`, `#raid-alerts`
3. `/settings logs` — set mod / messages / members / raid channels
4. `/setstaff` — map your mod roles to bot ranks (Trial → Owner)
5. `/settings automod enabled:True` and `/filter add` for words/domains
6. `/settings raid` — tune join threshold for your community size
7. Open the cloud dashboard → Login with Discord → select your server

## Slash commands (Phase 1)

| Command | Purpose |
|---------|---------|
| `/warn` `/timeout` `/kick` `/ban` `/unban` `/unmute` | Punishments + cases |
| `/purge` | Bulk delete |
| `/case` `/warnings` `/userinfo` `/note` | Case history & notes |
| `/filter` | Word/phrase/regex/domain lists |
| `/lockdown` `/unlock` | Manual anti-raid |
| `/settings` | Logs, AutoMod, raid config |
| `/setstaff` | Role → staff rank mapping |
| `/ping` | Latency check |

## Project layout

```
apps/bot              Discord bot modules
apps/api              REST + WebSocket API
apps/dashboard        Next.js control panel
packages/db           Prisma schema & client
packages/shared       Permissions, settings types
deploy/               Cloud Dockerfiles + Railway guide
```

## Staff ranks

Owner → Administrator → Senior Moderator → Moderator → Trial Moderator

Discord server owners and users with Administrator always map to high bot ranks. Other staff must be mapped with `/setstaff`.

## Phase roadmap

- **Phase 2:** Anti-nuke, verification gates  
- **Phase 3:** Custom IF/THEN rules, temp punishments, appeals  
- **Phase 4:** Analytics, tickets, starboard, reaction roles  
- **Phase 5:** Optional AI moderation, ban sharing, backups  

## License

Private / for your own server use unless you add a license later.
