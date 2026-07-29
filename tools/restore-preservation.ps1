[CmdletBinding()]
param(
  [Parameter(Mandatory)] [string]$Bundle,
  [Parameter(Mandatory)] [string]$Destination
)

$ErrorActionPreference = 'Stop'
$Destination = (New-Item -ItemType Directory -Force -Path $Destination).FullName
$archive = (Resolve-Path $Bundle).Path
if ($archive.EndsWith('.p7m')) {
  $archive = Join-Path $Destination 'decrypted-preservation.zip'
  $payload = Unprotect-CmsMessage -Path $Bundle
  [System.IO.File]::WriteAllBytes($archive, [Convert]::FromBase64String($payload.Trim()))
}
Expand-Archive -Path $archive -DestinationPath $Destination -Force
$manifest = Get-Content (Join-Path $Destination 'manifest.json') -Raw | ConvertFrom-Json
if ($manifest.format -ne 'cart-recovery-preservation' -or $manifest.version -ne 1) { throw 'Unsupported preservation bundle.' }
foreach ($file in $manifest.files) {
  $path = Join-Path $Destination $file.path
  if (-not (Test-Path $path)) { throw "Missing bundle file: $($file.path)" }
  if ((Get-FileHash $path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $file.sha256) { throw "Checksum mismatch: $($file.path)" }
}
Write-Output "Restored and verified $($manifest.files.Count) files at $Destination"
