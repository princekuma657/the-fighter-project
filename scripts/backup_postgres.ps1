param(
    [string]$PgBin = "C:\Program Files\PostgreSQL\18\bin",
    [string]$DbUrl = $env:DATABASE_URL,
    [string]$OutFile = ".\backups\fightfor_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump"
)
$ErrorActionPreference = "Stop"
if (-not $DbUrl) { throw "Set -DbUrl or DATABASE_URL environment variable." }
New-Item -ItemType Directory -Force -Path (Split-Path $OutFile) | Out-Null
& "$PgBin\pg_dump.exe" --format=custom --no-owner --no-privileges --dbname="$DbUrl" --file="$OutFile"
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
Write-Host "Backup created: $OutFile (encrypt with age/GPG before off-site storage!)"
