# Easiest setup (automated)

You only do **3 things**. The script does the rest on Railway.

## 1. Log into Railway once

Open a terminal in this project folder and run:

```powershell
railway login
```

Finish the browser login, then come back.

## 2. Add your Discord secrets

```powershell
copy .env.railway.example .env.railway
notepad .env.railway
```

Fill in:

- `DISCORD_TOKEN`
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `DISCORD_GUILD_ID` (right‑click your server → Copy Server ID)
- `SESSION_SECRET` (any long random password)

## 3. Run the setup script

```powershell
.\scripts\setup-railway.ps1
```

That creates Postgres, Redis, bot, API, dashboard, sets variables, generates URLs, and deploys.

When it finishes, it prints your API + dashboard URLs.

## After the script

1. Discord Developer Portal → OAuth2 → Redirects → add:  
   `https://YOUR-API-URL/auth/callback`
2. Enable **Message Content Intent** + **Server Members Intent**
3. Invite the bot (replace CLIENT_ID):

```
https://discord.com/api/oauth2/authorize?client_id=CLIENT_ID&permissions=1099780068534&scope=bot%20applications.commands
```

4. Register slash commands from this folder:

```powershell
pnpm register-commands
```

5. Open the dashboard URL → Login with Discord → `/ping` in your server
