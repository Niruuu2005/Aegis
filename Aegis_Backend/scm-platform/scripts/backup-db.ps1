#!/usr/bin/env pwsh
param(
  [string]$OutDir = "./data/backups",
  [string]$DatabaseUrl = $env:DATABASE_URL
)
if (-not $DatabaseUrl) { $DatabaseUrl = "postgres://scm:scm@localhost:5432/scm" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $OutDir "scm-$stamp.sql"
# Prefer docker exec when scm-p0-pg / compose postgres is available
$container = docker ps --format "{{.Names}}" | Select-String -Pattern "postgres|scm-p0-pg" | Select-Object -First 1
if ($container) {
  docker exec $container.ToString().Trim() pg_dump -U scm -d scm | Set-Content -Path $outFile -Encoding utf8
} else {
  Write-Error "No postgres container found; set up docker postgres or run pg_dump manually to $outFile"
  exit 1
}
if ((Get-Item $outFile).Length -lt 100) {
  Write-Error "Backup file looks empty: $outFile"
  exit 1
}
Write-Host "Backup written: $outFile"
