# CivicPulse launcher (Windows / PowerShell)
#
#   ./run.ps1              start backend + frontend
#   ./run.ps1 -Install     install deps first, then start
#   ./run.ps1 -Backend     backend only
#   ./run.ps1 -Frontend    frontend only
#
# Backend  -> http://127.0.0.1:5001
# Frontend -> http://localhost:3000   (open this one)

param(
  [switch]$Install,
  [switch]$Backend,
  [switch]$Frontend
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$backendDir = Join-Path $root "backend"
$frontendDir = Join-Path $root "frontend"

# Make sure Node (installed machine-wide by winget) is visible in this session.
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
[Environment]::GetEnvironmentVariable("Path", "User")

function Start-Backend {
  Write-Host "==> Starting backend on http://127.0.0.1:5001" -ForegroundColor Cyan
  if ($Install) {
    Write-Host "    installing Python deps..." -ForegroundColor DarkGray
    python -m pip install -r (Join-Path $backendDir "requirements.txt") --quiet
  }
  Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "title CivicPulse Backend && cd /d `"$backendDir`" && python app.py"
}

function Start-Frontend {
  Write-Host "==> Starting frontend on http://localhost:3000" -ForegroundColor Cyan
  if ($Install -or -not (Test-Path (Join-Path $frontendDir "node_modules"))) {
    Write-Host "    installing npm deps (first run can take a minute)..." -ForegroundColor DarkGray
    Push-Location $frontendDir; npm install; Pop-Location
  }
  Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "title CivicPulse Frontend && cd /d `"$frontendDir`" && npm run dev"
}

if ($Backend) { Start-Backend; return }
if ($Frontend) { Start-Frontend; return }

Start-Backend
Start-Sleep -Seconds 2
Start-Frontend

Write-Host ""
Write-Host "CivicPulse is starting in two new windows." -ForegroundColor Green
Write-Host "Open  http://localhost:3000  in your browser." -ForegroundColor Green
Write-Host "Demo admin login:  admin@civicpulse.gov  /  admin1234" -ForegroundColor Green
