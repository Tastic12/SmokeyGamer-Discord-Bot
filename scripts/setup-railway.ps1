#Requires -Version 5.1
$ErrorActionPreference = "Stop"
$Repo = "Tastic12/SmokeyGamer-Discord-Bot"
$Branch = "main"
$ProjectName = "smokey-discord-bot"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Assert-RailwayLoggedIn {
  $out = railway whoami 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0 -or $out -match "Unauthorized") {
    Write-Host "Not logged into Railway. Run: railway login" -ForegroundColor Yellow
    exit 1
  }
  Write-Host $out.Trim()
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
    if (-not $map.ContainsKey($k) -or [string]::IsNullOrWhiteSpace([string]$map[$k])) {
      $missing += $k
    }
  }
  if ($missing.Count -gt 0) {
    throw "Missing required keys in .env.railway: $($missing -join ', ')"
  }
}

function Get-DomainUrl($obj) {
  if ($null -eq $obj) { return $null }
  if ($obj -is [string] -and $obj) {
    if ($obj -match '^https?://') { return $obj }
    return "https://$obj"
  }
  if ($obj.domain) {
    $d = [string]$obj.domain
    if ($d -match '^https?://') { return $d }
    return "https://$d"
  }
  if ($obj.domains) {
    $first = @($obj.domains)[0]
    if ($first.domain) {
      $d = [string]$first.domain
      if ($d -match '^https?://') { return $d }
      return "https://$d"
    }
  }
  return $null
}

Assert-RailwayLoggedIn

$envFile = Join-Path $Root ".env.railway"
if (-not (Test-Path $envFile)) {
  Copy-Item (Join-Path $Root ".env.railway.example") $envFile
  Write-Host "Created .env.railway - fill Discord secrets, then re-run." -ForegroundColor Yellow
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
  $statusRaw = railway status --json 2>$null
  if ($LASTEXITCODE -eq 0 -and $statusRaw) {
    $status = $statusRaw | ConvertFrom-Json
    if ($status.id -or $status.project -or $status.name) { $linked = $true }
  }
} catch {
  $linked = $false
}

if (-not $linked) {
  railway init --name $ProjectName --json | Out-Null
}

Write-Host "==> Adding Postgres + Redis" -ForegroundColor Green
railway add --database postgres --json 2>&1 | Out-Null
railway add --database redis --json 2>&1 | Out-Null

function Add-RepoService([string]$Name, [string]$Dockerfile) {
  Write-Host "==> Adding service $Name ($Dockerfile)" -ForegroundColor Green
  railway add --repo $Repo --branch $Branch --service $Name --json 2>&1 | Out-Null
  railway variable set "RAILWAY_DOCKERFILE_PATH=$Dockerfile" --service $Name --skip-deploys 2>&1 | Out-Null
}

Add-RepoService "migrate" "deploy/Dockerfile.migrate"
Add-RepoService "bot" "deploy/Dockerfile.bot"
Add-RepoService "api" "deploy/Dockerfile.api"
Add-RepoService "dashboard" "deploy/Dockerfile.dashboard"

Write-Host "==> Generating public domains for api + dashboard" -ForegroundColor Green
$apiDomainJson = railway domain --service api --port 4000 --json 2>&1 | Out-String
$dashDomainJson = railway domain --service dashboard --port 3000 --json 2>&1 | Out-String

$apiUrl = $null
$dashUrl = $null
try { $apiUrl = Get-DomainUrl ($apiDomainJson | ConvertFrom-Json) } catch {}
try { $dashUrl = Get-DomainUrl ($dashDomainJson | ConvertFrom-Json) } catch {}

if (-not $apiUrl -or -not $dashUrl) {
  try {
    $apiList = railway domain list --service api --json 2>&1 | Out-String | ConvertFrom-Json
    $dashList = railway domain list --service dashboard --json 2>&1 | Out-String | ConvertFrom-Json
    if (-not $apiUrl) { $apiUrl = Get-DomainUrl $apiList }
    if (-not $dashUrl) { $dashUrl = Get-DomainUrl $dashList }
  } catch {}
}

if (-not $apiUrl -or -not $dashUrl) {
  Write-Host "Could not auto-detect domains. Check Railway UI for api/dashboard networking." -ForegroundColor Red
  Write-Host "api raw: $apiDomainJson"
  Write-Host "dashboard raw: $dashDomainJson"
  exit 1
}

Write-Host "API:       $apiUrl" -ForegroundColor Cyan
Write-Host "Dashboard: $dashUrl" -ForegroundColor Cyan

$pgName = "Postgres"
$redisName = "Redis"
try {
  $status = railway status --json 2>&1 | Out-String | ConvertFrom-Json
  $services = @()
  if ($status.services) { $services = @($status.services) }
  foreach ($s in $services) {
    $n = [string]$s.name
    if ($n -match '(?i)postgres|postgresql') { $pgName = $n }
    if ($n -match '(?i)redis') { $redisName = $n }
  }
} catch {}

$dbUrlRef = '${{' + $pgName + '.DATABASE_URL}}'
$redisUrlRef = '${{' + $redisName + '.REDIS_URL}}'

$sharedPairs = @(
  "DISCORD_TOKEN=$($envMap.DISCORD_TOKEN)",
  "DISCORD_CLIENT_ID=$($envMap.DISCORD_CLIENT_ID)",
  "DISCORD_CLIENT_SECRET=$($envMap.DISCORD_CLIENT_SECRET)",
  "DISCORD_GUILD_ID=$($envMap.DISCORD_GUILD_ID)",
  "SESSION_SECRET=$($envMap.SESSION_SECRET)",
  "COOKIE_SAME_SITE=none",
  "NODE_ENV=production",
  "DATABASE_URL=$dbUrlRef",
  "REDIS_URL=$redisUrlRef",
  "API_PUBLIC_URL=$apiUrl",
  "DISCORD_REDIRECT_URI=$apiUrl/auth/callback",
  "DASHBOARD_URL=$dashUrl",
  "CORS_ORIGIN=$dashUrl",
  "NEXT_PUBLIC_API_URL=$apiUrl",
  "API_HOST=0.0.0.0",
  "API_PORT=4000",
  "EVIDENCE_DIR=/app/data/evidence"
)

foreach ($svc in @("migrate", "bot", "api", "dashboard")) {
  Write-Host "==> Setting variables on $svc" -ForegroundColor Green
  railway variable set @sharedPairs --service $svc --skip-deploys 2>&1 | Out-Null
}

railway variable set "NEXT_PUBLIC_API_URL=$apiUrl" --service dashboard --skip-deploys 2>&1 | Out-Null

Write-Host "==> Triggering deploys" -ForegroundColor Green
foreach ($svc in @("migrate", "api", "bot", "dashboard")) {
  Write-Host "    redeploy $svc"
  railway redeploy --service $svc --yes 2>&1 | Out-Null
}

$callback = "$apiUrl/auth/callback"
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host " Railway setup complete" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "API:        $apiUrl"
Write-Host "Dashboard:  $dashUrl"
Write-Host "Health:     $apiUrl/health"
Write-Host ""
Write-Host "NEXT STEPS:"
Write-Host "1. Discord OAuth2 Redirects -> add: $callback"
Write-Host "2. Enable Message Content + Server Members intents"
Write-Host "3. Invite the bot to your server"
Write-Host "4. Run: pnpm register-commands"
Write-Host "5. Open $dashUrl and Login with Discord"

@(
  "API_PUBLIC_URL=$apiUrl",
  "DASHBOARD_URL=$dashUrl",
  "DISCORD_REDIRECT_URI=$callback"
) | Set-Content (Join-Path $Root ".railway-urls.txt")
Write-Host "Saved URLs to .railway-urls.txt" -ForegroundColor Cyan
