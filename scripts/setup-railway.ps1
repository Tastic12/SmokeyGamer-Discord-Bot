#Requires -Version 5.1
<#
.SYNOPSIS
  One-command Railway setup for Smokey's Discord Bot.

.DESCRIPTION
  Creates project, Postgres, Redis, bot/api/dashboard/migrate services,
  sets variables, generates domains, and triggers deploys.

  Prerequisites:
    1. railway login   (run once — opens browser)
    2. A filled .env.railway file (copied from .env.railway.example)
#>

$ErrorActionPreference = "Stop"
$Repo = "Tastic12/SmokeyGamer-Discord-Bot"
$Branch = "main"
$ProjectName = "smokey-discord-bot"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Assert-RailwayLoggedIn {
  try {
    $null = railway whoami 2>&1
    if ($LASTEXITCODE -ne 0) { throw "not logged in" }
  } catch {
    Write-Host ""
    Write-Host "Not logged into Railway yet." -ForegroundColor Yellow
    Write-Host "Run this once in a terminal, finish the browser login, then re-run this script:" -ForegroundColor Yellow
    Write-Host "  railway login" -ForegroundColor Cyan
    Write-Host ""
    exit 1
  }
}

function Read-EnvFile([string]$Path) {
  $map = @{}
  Get-Content $Path | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith("#")) { return }
    $i = $line.IndexOf("=")
    if ($i -lt 1) { return }
    $key = $line.Substring(0, $i).Trim()
    $val = $line.Substring($i + 1).Trim()
    if (
      ($val.StartsWith('"') -and $val.EndsWith('"')) -or
      ($val.StartsWith("'") -and $val.EndsWith("'"))
    ) {
      $val = $val.Substring(1, $val.Length - 2)
    }
    $map[$key] = $val
  }
  return $map
}

function Require-Keys($map, [string[]]$keys) {
  $missing = @()
  foreach ($k in $keys) {
    if (-not $map.ContainsKey($k) -or [string]::IsNullOrWhiteSpace($map[$k])) {
      $missing += $k
    }
  }
  if ($missing.Count -gt 0) {
    throw "Missing required keys in .env.railway: $($missing -join ', ')"
  }
}

Assert-RailwayLoggedIn

$envFile = Join-Path $Root ".env.railway"
if (-not (Test-Path $envFile)) {
  Copy-Item (Join-Path $Root ".env.railway.example") $envFile
  Write-Host "Created .env.railway — fill in your Discord secrets, then run this script again." -ForegroundColor Yellow
  Write-Host "File: $envFile" -ForegroundColor Cyan
  exit 1
}

$envMap = Read-EnvFile $envFile
Require-Keys $envMap @(
  "DISCORD_TOKEN",
  "DISCORD_CLIENT_ID",
  "DISCORD_CLIENT_SECRET",
  "DISCORD_GUILD_ID",
  "SESSION_SECRET"
)

Write-Host "==> Creating / linking Railway project: $ProjectName" -ForegroundColor Green
$linked = $false
try {
  $status = railway status --json 2>$null | ConvertFrom-Json
  if ($status.project) { $linked = $true }
} catch { $linked = $false }

if (-not $linked) {
  railway init --name $ProjectName --json | Out-Null
}

Write-Host "==> Adding Postgres + Redis" -ForegroundColor Green
railway add --database postgres --json | Out-Null
railway add --database redis --json | Out-Null

function Add-RepoService([string]$Name, [string]$Dockerfile) {
  Write-Host "==> Adding service $Name ($Dockerfile)" -ForegroundColor Green
  railway add --repo $Repo --branch $Branch --service $Name --json | Out-Null
  # Railway reads this variable as the Dockerfile path for Docker builds
  railway variable set "RAILWAY_DOCKERFILE_PATH=$Dockerfile" --service $Name --skip-deploys | Out-Null
}

Add-RepoService "migrate" "deploy/Dockerfile.migrate"
Add-RepoService "bot" "deploy/Dockerfile.bot"
Add-RepoService "api" "deploy/Dockerfile.api"
Add-RepoService "dashboard" "deploy/Dockerfile.dashboard"

Write-Host "==> Generating public domains for api + dashboard" -ForegroundColor Green
$apiDomainJson = railway domain --service api --port 4000 --json | ConvertFrom-Json
$dashDomainJson = railway domain --service dashboard --port 3000 --json | ConvertFrom-Json

# Domain JSON shape can vary; normalize to a hostname/url string
function Get-DomainUrl($obj) {
  if ($null -eq $obj) { return $null }
  if ($obj.domain) {
    $d = $obj.domain
    if ($d -match '^https?://') { return $d }
    return "https://$d"
  }
  if ($obj.domains -and $obj.domains.Count -gt 0) {
    $d = $obj.domains[0].domain
    if ($d -match '^https?://') { return $d }
    return "https://$d"
  }
  return $null
}

$apiUrl = Get-DomainUrl $apiDomainJson
$dashUrl = Get-DomainUrl $dashDomainJson

if (-not $apiUrl -or -not $dashUrl) {
  # Fallback: list domains
  $apiList = railway domain list --service api --json | ConvertFrom-Json
  $dashList = railway domain list --service dashboard --json | ConvertFrom-Json
  if (-not $apiUrl) { $apiUrl = Get-DomainUrl $apiList }
  if (-not $dashUrl) { $dashUrl = Get-DomainUrl $dashList }
}

if (-not $apiUrl -or -not $dashUrl) {
  Write-Host "Could not auto-detect domains. Generate them in the Railway UI for api/dashboard, put URLs in .env.railway, re-run." -ForegroundColor Red
  Write-Host "api domain output: $($apiDomainJson | ConvertTo-Json -Compress)" 
  Write-Host "dashboard domain output: $($dashDomainJson | ConvertTo-Json -Compress)"
  exit 1
}

Write-Host "API:       $apiUrl" -ForegroundColor Cyan
Write-Host "Dashboard: $dashUrl" -ForegroundColor Cyan

# Discover DB service names (Railway may name them Postgres / Redis)
$status = railway status --json | ConvertFrom-Json
$services = @()
if ($status.services) { $services = $status.services }
elseif ($status.project.services) { $services = $status.project.services }

$pgName = "Postgres"
$redisName = "Redis"
foreach ($s in $services) {
  $n = if ($s.name) { $s.name } else { "$s" }
  if ($n -match '(?i)postgres|postgresql') { $pgName = $n }
  if ($n -match '(?i)redis') { $redisName = $n }
}

$shared = @{
  DISCORD_TOKEN          = $envMap.DISCORD_TOKEN
  DISCORD_CLIENT_ID      = $envMap.DISCORD_CLIENT_ID
  DISCORD_CLIENT_SECRET  = $envMap.DISCORD_CLIENT_SECRET
  DISCORD_GUILD_ID       = $envMap.DISCORD_GUILD_ID
  SESSION_SECRET         = $envMap.SESSION_SECRET
  COOKIE_SAME_SITE       = "none"
  NODE_ENV               = "production"
  DATABASE_URL           = "`${{$pgName.DATABASE_URL}}"
  REDIS_URL              = "`${{$redisName.REDIS_URL}}"
  API_PUBLIC_URL         = $apiUrl
  DISCORD_REDIRECT_URI   = "$apiUrl/auth/callback"
  DASHBOARD_URL          = $dashUrl
  CORS_ORIGIN            = $dashUrl
  NEXT_PUBLIC_API_URL    = $apiUrl
  API_HOST               = "0.0.0.0"
  API_PORT               = "4000"
  EVIDENCE_DIR           = "/app/data/evidence"
}

function Set-ServiceVars([string]$Service, $vars) {
  Write-Host "==> Setting variables on $Service" -ForegroundColor Green
  $pairs = @()
  foreach ($key in $vars.Keys) {
    $pairs += "$key=$($vars[$key])"
  }
  railway variable set @pairs --service $Service --skip-deploys | Out-Null
}

foreach ($svc in @("migrate", "bot", "api", "dashboard")) {
  Set-ServiceVars $svc $shared
}

# Dashboard needs NEXT_PUBLIC_API_URL at build time too
railway variable set "NEXT_PUBLIC_API_URL=$apiUrl" --service dashboard --skip-deploys | Out-Null

Write-Host "==> Triggering deploys" -ForegroundColor Green
foreach ($svc in @("migrate", "api", "bot", "dashboard")) {
  Write-Host "    redeploy $svc"
  railway redeploy --service $svc --yes 2>$null
  if ($LASTEXITCODE -ne 0) {
    # Fallback for services that haven't deployed yet — linking GitHub usually auto-deploys
    Write-Host "    (redeploy skipped/failed for $svc — check Railway UI if needed)" -ForegroundColor Yellow
  }
}

$out = @"

========================================
 Railway setup complete
========================================
API:        $apiUrl
Dashboard:  $dashUrl
Health:     $apiUrl/health

NEXT STEPS (you still need these):
1. Discord Developer Portal -> OAuth2 Redirects -> add:
   $apiUrl/auth/callback
2. Enable Message Content + Server Members intents
3. Invite the bot to your server
4. From this project folder, register slash commands:
   pnpm register-commands
5. Open $dashUrl and Login with Discord

"@
Write-Host $out -ForegroundColor Green

@"
API_PUBLIC_URL=$apiUrl
DASHBOARD_URL=$dashUrl
DISCORD_REDIRECT_URI=$apiUrl/auth/callback
"@ | Set-Content (Join-Path $Root ".railway-urls.txt")
Write-Host "Saved URLs to .railway-urls.txt" -ForegroundColor Cyan
