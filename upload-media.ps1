# Copy Paraclete's alert media (paraclete/media/) to the droplet's
# /srv/paraclete-media, which the bot mounts read-only at /media.
# Run it through upload-media.cmd (this machine blocks running .ps1 files directly).
#
# Copies every file the bot can use (a bare name ending in .gif .png .webp
# .apng .mp3 .ogg .wav), overwriting same-named files there. It never deletes
# anything on the droplet. New files work at once, with no restart; add their
# alerts with !setalert afterwards.
#
# Needs `ssh starfold-droplet` working (see ProjectPlans/ezra.md, step 8).
# Keep this file ASCII: Windows PowerShell 5.1 misreads UTF-8 without a BOM.

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot 'paraclete/media')

$Droplet = 'starfold-droplet'
$Remote = '/srv/paraclete-media'
# The bot's own rule (mediaKind in paraclete/src/core/alerts/alerts.ts).
$Usable = '^[A-Za-z0-9_][A-Za-z0-9_.-]*\.(gif|png|webp|apng|mp3|ogg|wav)$'

$files = @(Get-ChildItem -File | Where-Object { $_.Name -match $Usable })
Get-ChildItem | Where-Object { $_.Name -notmatch $Usable -or $_.PSIsContainer } |
    ForEach-Object { Write-Host "  skipped $($_.Name): the bot can't use this name or type" -ForegroundColor Yellow }
if ($files.Count -eq 0) {
    Write-Host 'Nothing to copy from paraclete/media.' -ForegroundColor Red
    exit 1
}

$files | ForEach-Object { Write-Host ('  {0,10:N0} bytes  {1}' -f $_.Length, $_.Name) }
Write-Host "Copying $($files.Count) file(s) to ${Droplet}:$Remote ..."
& scp -q @($files.Name) "${Droplet}:$Remote/"
if ($LASTEXITCODE -ne 0) {
    Write-Host "scp exited with $LASTEXITCODE. Nothing was deleted; some files may not have copied." -ForegroundColor Red
    exit 1
}

Write-Host "`nNow on the droplet:" -ForegroundColor Green
& ssh $Droplet "ls -l $Remote"
