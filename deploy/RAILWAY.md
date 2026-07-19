# Deploy Smokey's Discord Bot on Railway

Railway runs the bot 24/7 in the cloud (no second PC required). You create one project with Postgres, Redis, and three app services.

## 1. Create the project

1. Sign up at [railway.app](https://railway.app)
2. **New Project** → **Empty Project**
3. Click **Add Service** → **Database** → **PostgreSQL**
4. Click **Add Service** → **Database** → **Redis**

## 2. Push this repo

Connect GitHub (recommended) or deploy from the Railway CLI:

```bash
npm i -g @railway/cli
railway login
railway link
```

## 3. Create three services from the same repo

| Service | Dockerfile | Notes |
|---------|------------|--------|
| `migrate` | `deploy/Dockerfile.migrate` | Run once (or on each deploy) |
| `bot` | `deploy/Dockerfile.bot` | No public HTTP port |
| `api` | `deploy/Dockerfile.api` | Generate a public domain |
| `dashboard` | `deploy/Dockerfile.dashboard` | Generate a public domain |

For each service:

1. **Add Service** → **GitHub Repo** (same repo)
2. **Settings** → **Dockerfile path** → set path from the table
3. Under **Networking**, for `api` and `dashboard` click **Generate Domain**

## 4. Shared variables

In the project, open **Variables** (or each service) and set:

```env
DISCORD_TOKEN=...
DISCORD_CLIENT_ID=...
DISCORD_CLIENT_SECRET=...
DISCORD_GUILD_ID=...
SESSION_SECRET=long-random-string
COOKIE_SAME_SITE=none
NODE_ENV=production
```

Reference Railway plugins (variable names may vary slightly):

```env
DATABASE_URL=${{Postgres.DATABASE_URL}}
REDIS_URL=${{Redis.REDIS_URL}}
```

After you have public domains (example names):

```env
API_PUBLIC_URL=https://smokey-api-production.up.railway.app
DISCORD_REDIRECT_URI=https://smokey-api-production.up.railway.app/auth/callback
DASHBOARD_URL=https://smokey-dashboard-production.up.railway.app
CORS_ORIGIN=https://smokey-dashboard-production.up.railway.app
NEXT_PUBLIC_API_URL=https://smokey-api-production.up.railway.app
```

### Dashboard build arg

On the **dashboard** service, add a **build variable**:

```env
NEXT_PUBLIC_API_URL=https://smokey-api-production.up.railway.app
```

Railway passes this into `deploy/Dockerfile.dashboard` as `ARG NEXT_PUBLIC_API_URL`. Redeploy the dashboard after changing it.

## 5. Discord Developer Portal

1. Enable **Server Members Intent** and **Message Content Intent**
2. OAuth2 → Redirects → add:
   `https://YOUR-API.up.railway.app/auth/callback`
3. Invite the bot (replace `CLIENT_ID`):

```
https://discord.com/api/oauth2/authorize?client_id=CLIENT_ID&permissions=1099780068534&scope=bot%20applications.commands
```

## 6. Migrate the database

Deploy the `migrate` service once (or run from your machine against the Railway `DATABASE_URL`):

```bash
# from your PC, with Railway DATABASE_URL in .env
pnpm --filter @smokey/db exec prisma migrate deploy
```

Or set the migrate service to run, confirm logs show `migrate deploy` success, then you can leave it or remove it.

## 7. Register slash commands

From your PC (with production token / client id / guild id in `.env`):

```bash
pnpm register-commands
```

## 8. Verify

- `https://YOUR-API.up.railway.app/health` → `{ "ok": true }`
- Open the dashboard URL → **Login with Discord**
- In Discord: `/ping`

## Cost notes

Hobby Railway usage is usually a few dollars/month for a small bot + Postgres + Redis. Watch the usage dashboard and set spending limits.

## Evidence files

Attachment evidence is stored on the bot container disk (`EVIDENCE_DIR`). Railway disks are ephemeral unless you attach a volume. For Phase 1 this is fine; add a volume or object storage later if you need permanent evidence retention.
