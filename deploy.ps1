# Deploy Starfold (the site) or Paraclete (the bot): test, build, push, and
# roll out to the droplet. Run it through deploy.cmd (this machine blocks
# running .ps1 files directly).
#
#   deploy.cmd                    asks which app, then before the push and the droplet
#   deploy.cmd starfold           the site
#   deploy.cmd paraclete -Yes     the bot, no questions
#
# Steps: refuse uncommitted changes; run the app's tests (xUnit or vitest);
# docker build --pull, tagged <date>-<commit> (the site) or
# paraclete-<date>-<commit> (the bot); push to Docker Hub; copy
# deploy-remote.sh and compose.yaml to the droplet and run the script there.
# It switches only that app to the new tag, health-checks it, and puts the
# previous tag back if the check fails.
#
# Needs: Docker Desktop running and signed in with a read-and-write token,
# `ssh starfold-droplet` working (see ProjectPlans/ezra.md, step 8), for the
# site the git-ignored wwwroot/images/star-bg.gif, and for the bot its
# node_modules (npm ci in paraclete/).
# Keep this file ASCII: Windows PowerShell 5.1 misreads UTF-8 without a BOM.

param(
    [Parameter(Position = 0)][ValidateSet('starfold', 'paraclete')][string]$App,
    [switch]$Yes
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$Repo = 'renaiparagonic/renai-repo'
$Droplet = 'starfold-droplet'

function Write-Step([string]$Message) { Write-Host "`n== $Message" -ForegroundColor Cyan }

function Stop-Deploy([string]$Message) {
    Write-Host "`nSTOPPED: $Message" -ForegroundColor Red
    exit 1
}

# Runs a program and stops the deploy if it fails.
function Invoke-Checked([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { Stop-Deploy "$Program $($Arguments -join ' ') exited with $LASTEXITCODE." }
}

function Confirm-Step([string]$Question) {
    if ($Yes) { return }
    $answer = Read-Host "$Question [y/N]"
    if ($answer -notmatch '^(y|yes)$') { Stop-Deploy 'Not confirmed. Nothing after this point was done.' }
}

if (-not $App) {
    if ($Yes) { Stop-Deploy 'Name the app with -Yes: deploy.cmd starfold -Yes, or deploy.cmd paraclete -Yes.' }
    $App = (Read-Host 'Deploy which app? [starfold/paraclete]').Trim().ToLower()
    if ($App -notin 'starfold', 'paraclete') { Stop-Deploy "Unknown app '$App'. Nothing was done." }
}

Write-Step 'Checking the working tree'
$dirty = git status --porcelain
if ($dirty) {
    $dirty | ForEach-Object { Write-Host "  $_" }
    Stop-Deploy 'Commit (or stash) these first, so the image tag matches a commit.'
}
if ($App -eq 'starfold' -and -not (Test-Path 'wwwroot/images/star-bg.gif')) {
    Stop-Deploy 'wwwroot/images/star-bg.gif is missing (it is git-ignored; see the plan).'
}
$commit = git rev-parse --short HEAD
$tag = '{0}-{1}' -f (Get-Date -Format 'yyyy-MM-dd'), $commit
if ($App -eq 'paraclete') { $tag = "paraclete-$tag" }
$image = "${Repo}:$tag"
Write-Host "  $App, commit $commit -> image $image"

Write-Step 'Running the tests'
if ($App -eq 'starfold') {
    # Release, because a running `dotnet run` locks bin/Debug.
    Invoke-Checked 'dotnet' @('test', 'tests/Starfold.Tests', '-c', 'Release', '--nologo')
    $context = '.'
} else {
    Invoke-Checked 'npm' @('--prefix', 'paraclete', 'test')
    $context = 'paraclete'
}

Write-Step "Building $image"
Invoke-Checked 'docker' @('build', '--pull', '-t', $image, $context)

Confirm-Step "Push $image to Docker Hub?"
Write-Step 'Pushing'
Invoke-Checked 'docker' @('push', $image)
$digest = docker image inspect $image --format '{{index .RepoDigests 0}}'
Write-Host "  pushed $digest"

if ($App -eq 'paraclete') { Write-Host 'Only one bot may run: stop any local `npm run dev` or container first.' -ForegroundColor Yellow }
Confirm-Step "Deploy $tag to the droplet (renaiparagonic.live)?"
Write-Step 'Deploying on the droplet'
# Two copies and one run: ufw limits port 22 to about 6 new connections in 30s.
Invoke-Checked 'scp' @('-q', 'deploy-remote.sh', "${Droplet}:/root/starfold/deploy-remote.sh")
Invoke-Checked 'scp' @('-q', 'compose.yaml', "${Droplet}:/root/starfold/compose.new.yaml")
& ssh $Droplet "bash /root/starfold/deploy-remote.sh $App $tag"
if ($LASTEXITCODE -ne 0) { Stop-Deploy "The droplet did not take $tag (see above). The previous version should still be running." }

Write-Host "`nDeployed $tag ($digest)." -ForegroundColor Green
if ($App -eq 'starfold') { Write-Host 'Check https://renaiparagonic.live and /ezra in a browser.' }
else { Write-Host 'Check !ping in chat and the overlay in OBS.' }
