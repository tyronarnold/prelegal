# Builds and starts Prelegal in Docker, at http://localhost:8000.
# Docker reports progress on stderr, so rely on its exit code rather than $ErrorActionPreference.
Set-Location (Join-Path $PSScriptRoot "..") -ErrorAction Stop

docker compose up --build --detach --wait
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Prelegal is running at http://localhost:8000"
