[CmdletBinding()]
param(
  [Parameter(Mandatory)] [string]$CapturedStateBundle
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path $CapturedStateBundle)) { throw "Captured state bundle not found: $CapturedStateBundle" }
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$work = Join-Path $root '_preservation-test'
$exports = Join-Path $work 'exports'
$restore = Join-Path $work 'restore'
try {
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
  & (Join-Path $PSScriptRoot 'export-preservation.ps1') -OutputDirectory $exports -StatePaths $CapturedStateBundle -Redact
  $bundle = Get-ChildItem $exports -Filter '*.zip' | Select-Object -First 1 -ExpandProperty FullName
  & (Join-Path $PSScriptRoot 'restore-preservation.ps1') -Bundle $bundle -Destination $restore
  $capturedName = Split-Path $CapturedStateBundle -Leaf
  if (-not (Get-ChildItem (Join-Path $restore 'state') -Recurse -File | Where-Object Name -eq $capturedName)) {
    throw 'Captured state bundle was not restored.'
  }
  Write-Output 'Captured state bundle export/restore test passed.'
} finally {
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
