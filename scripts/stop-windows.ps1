# Stops Prelegal and removes its container (the database is discarded with it).
# Docker reports progress on stderr, so rely on its exit code rather than $ErrorActionPreference.
Set-Location (Join-Path $PSScriptRoot "..") -ErrorAction Stop

docker compose down
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Prelegal has stopped."
