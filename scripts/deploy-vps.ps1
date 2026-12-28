param(
  [string]$CommitMessage = "Update Motel Divine PMS",
  [switch]$SkipGitPush,
  [string]$SshKey = "C:\Users\abhis\Downloads\ssh-key-2026-12-28.key",
  [string]$ServerHost = "ubuntu@137.23.43.227"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot

if (-not $SkipGitPush) {
  Write-Host "=== 1/2 Pushing latest code to GitHub (main) ===" -ForegroundColor Cyan
  Push-Location $RepoRoot
  try {
    git add -A
    $status = git status --porcelain
    if ($status) {
      git commit -m $CommitMessage
      git push origin main
    } else {
      Write-Host "No local changes to commit; pulling remote onto VPS..."
    }
  } finally {
    Pop-Location
  }
}

Write-Host "=== 2/2 Deploying directly to Oracle VPS ($ServerHost) ===" -ForegroundColor Cyan
$remote = @'
set -euo pipefail
cd /var/www/motel-divine
git pull origin main

echo "--- Building backend ---"
cd /var/www/motel-divine/backend
npm install --no-audit --no-fund
npm run build
npx prisma db push --skip-generate

echo "--- Building frontend ---"
cd /var/www/motel-divine/frontend
NODE_OPTIONS="--max-old-space-size=1536" npm install --no-audit --no-fund
NODE_OPTIONS="--max-old-space-size=1536" npm run build

echo "--- Restarting PM2 API & reloading Nginx ---"
pm2 restart motel-divine-api
sudo nginx -t
sudo systemctl reload nginx

sleep 2
curl -sS -m 5 http://127.0.0.1:4000/api/health && echo ""
echo "DEPLOY_SUCCESS"
'@
$remote = $remote -replace "`r`n", "`n"
$b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($remote))
ssh -i $SshKey -o StrictHostKeyChecking=no -o ServerAliveInterval=15 -o ServerAliveCountMax=6 $ServerHost "echo $b64 | base64 -d | bash"
