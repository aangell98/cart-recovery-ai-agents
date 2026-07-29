[CmdletBinding()]
param(
  [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\exports'),
  [string[]]$StatePaths = @(),
  [switch]$Redact,
  [string]$EncryptionCertificateThumbprint
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$OutputDirectory = (New-Item -ItemType Directory -Force -Path $OutputDirectory).FullName
$version = "cart-recovery-preservation-v1-" + (Get-Date -Format 'yyyyMMddTHHmmssZ')
$stage = Join-Path $OutputDirectory $version
New-Item -ItemType Directory -Force -Path $stage | Out-Null
$stage = (Resolve-Path $stage).Path
New-Item -ItemType Directory -Force -Path (Join-Path $stage 'knowledge'), (Join-Path $stage 'fixtures'), (Join-Path $stage 'state') | Out-Null

Copy-Item (Join-Path $root 'backend\app\knowledge\knowledge_base.md') (Join-Path $stage 'knowledge\knowledge_base.md')
Copy-Item (Join-Path $root 'backend\app\data_carts.py') (Join-Path $stage 'fixtures\cart-fixtures.py')
Copy-Item (Join-Path $root 'frontend\src\live\offline.ts') (Join-Path $stage 'fixtures\offline-live-fixture.ts')

for ($stateIndex = 0; $stateIndex -lt $StatePaths.Count; $stateIndex++) {
  $path = $StatePaths[$stateIndex]
  if (-not (Test-Path $path)) { throw "State path not found: $path" }
  $leaf = Split-Path $path -Leaf
  $namespace = '{0:D3}-{1}' -f $stateIndex, ($leaf -replace '[^A-Za-z0-9._-]', '_')
  $destination = Join-Path $stage (Join-Path 'state' $namespace)
  New-Item -ItemType Directory -Force -Path $destination | Out-Null
  Copy-Item $path $destination -Recurse -Force
}

if ($Redact) {
  $sensitiveKey = '(?i)(token|secret|password|authorization|api[_-]?key|connection[_-]?string)'
  function Protect-Value([object]$Value) {
    if ($null -eq $Value) { return $null }
    if ($Value -is [System.Collections.IDictionary]) {
      foreach ($key in @($Value.Keys)) {
        if ($key -match $sensitiveKey) { $Value[$key] = '[REDACTED]' }
        else { $Value[$key] = Protect-Value $Value[$key] }
      }
      return $Value
    }
    if ($Value -is [pscustomobject]) {
      foreach ($property in $Value.PSObject.Properties) {
        if ($property.Name -match $sensitiveKey) { $property.Value = '[REDACTED]' }
        else { $property.Value = Protect-Value $property.Value }
      }
      return $Value
    }
    if ($Value -is [System.Collections.IEnumerable] -and -not ($Value -is [string])) {
      for ($index = 0; $index -lt $Value.Count; $index++) { $Value[$index] = Protect-Value $Value[$index] }
    }
    return $Value
  }
  function Protect-Text([string]$Content) {
    $result = $Content -replace '(?im)(authorization\s*:\s*(?:bearer|basic)\s+)[^\r\n]+', '$1[REDACTED]'
    return $result -replace "(?im)(\b(?:token|secret|password|api[_-]?key|connection[_-]?string)\b\s*[:=]\s*)(`"[^`"]*`"|'[^']*'|[^\s,;`r`n]+)", '$1[REDACTED]'
  }
  Get-ChildItem $stage -Recurse -File | ForEach-Object {
    $extension = $_.Extension.ToLowerInvariant()
    $isTerraformState = $_.Name -match '(?i)\.tfstate(?:\.backup)?$'
    if ($extension -eq '.json' -or $isTerraformState) {
      $parsed = Get-Content $_.FullName -Raw | ConvertFrom-Json
      Protect-Value $parsed | Out-Null
      [System.IO.File]::WriteAllText($_.FullName, ($parsed | ConvertTo-Json -Depth 100))
    } elseif ($extension -eq '.jsonl') {
      $lines = Get-Content $_.FullName
      $redacted = foreach ($line in $lines) {
        if ([string]::IsNullOrWhiteSpace($line)) { $line; continue }
        $parsed = $line | ConvertFrom-Json
        Protect-Value $parsed | Out-Null
        $parsed | ConvertTo-Json -Compress -Depth 100
      }
      [System.IO.File]::WriteAllLines($_.FullName, [string[]]$redacted)
    } elseif ($extension -in '.txt', '.log') {
      [System.IO.File]::WriteAllText($_.FullName, (Protect-Text ([System.IO.File]::ReadAllText($_.FullName))))
    }
  }
}

$files = Get-ChildItem $stage -Recurse -File | ForEach-Object {
  [ordered]@{
    path = $_.FullName.Substring($stage.Length + 1).Replace('\', '/')
    sha256 = (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    bytes = $_.Length
  }
}
$manifest = [ordered]@{
  format = 'cart-recovery-preservation'
  version = 1
  exportedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
  redacted = [bool]$Redact
  encryption = if ($EncryptionCertificateThumbprint) { 'CMS' } else { 'none' }
  files = @($files)
}
$manifest | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $stage 'manifest.json')

$archive = Join-Path $OutputDirectory "$version.zip"
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $archive -Force
if ($EncryptionCertificateThumbprint) {
  $encrypted = "$archive.p7m"
  $payload = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($archive))
  Protect-CmsMessage -Content $payload -To $EncryptionCertificateThumbprint -OutFile $encrypted
  Remove-Item $archive -Force
  $archive = $encrypted
}
Remove-Item $stage -Recurse -Force
Write-Output "Created $archive"
