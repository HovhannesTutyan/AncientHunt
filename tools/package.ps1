# =====================================================================
#  package.ps1 - builds one upload zip per game portal
#  ---------------------------------------------------------------------
#  Run from the game folder:   powershell -ExecutionPolicy Bypass -File tools\package.ps1
#  Output:  dist\stone-age-dash-crazygames.zip
#           dist\stone-age-dash-playgama.zip
#  Each zip has index.html at the top level and loads ONLY that portal's
#  SDK (the placeholder comment in index.html is replaced by the script tag).
#  Zips are made with tar.exe so folder paths use forward slashes - the
#  usual Compress-Archive writes backslashes that break on some servers.
# =====================================================================
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'

$portals = @{
  'crazygames' = @{
    sdk   = '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'
    extra = @()
  }
  'playgama' = @{
    sdk   = '<script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>'
    extra = @('playgama-bridge-config.json')   # Playgama requires this next to index.html
  }
}

if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }
New-Item -ItemType Directory -Path $dist | Out-Null

foreach ($name in $portals.Keys) {
  $p = $portals[$name]
  $out = Join-Path $dist $name
  New-Item -ItemType Directory -Path $out | Out-Null
  Copy-Item (Join-Path $root 'style.css') $out
  Copy-Item (Join-Path $root 'src') $out -Recurse
  Copy-Item (Join-Path $root 'audio') $out -Recurse
  Copy-Item (Join-Path $root 'fonts') $out -Recurse    # the font's licence (the font itself is embedded in src/font.js)
  # the character pictures the game loads (not art/source, the big sheets they were cut from)
  New-Item -ItemType Directory -Path (Join-Path $out 'art') | Out-Null
  Copy-Item (Join-Path $root 'art\*.png') (Join-Path $out 'art')
  foreach ($f in $p.extra) { Copy-Item (Join-Path $root $f) $out }

  # index.html with this portal's SDK script in place of the placeholder comment
  $html = [IO.File]::ReadAllText((Join-Path $root 'index.html'))
  $html = [regex]::Replace($html, '(?s)  <!-- PORTAL_SDK:.*?-->', "  $($p.sdk)")
  if ($html -notmatch [regex]::Escape($p.sdk)) { throw "SDK placeholder not found in index.html" }
  [IO.File]::WriteAllText((Join-Path $out 'index.html'), $html, (New-Object Text.UTF8Encoding($false)))

  $zip = Join-Path $dist "stone-age-dash-$name.zip"
  Push-Location $out
  $files = @('index.html', 'style.css', 'src', 'audio', 'fonts', 'art') + $p.extra
  # Windows' own tar (Git Bash puts a different tar first on the PATH, which can't make zips)
  & "$env:SystemRoot\System32\tar.exe" -a -c -f $zip @files
  Pop-Location
  "{0,-12} {1,6:N0} KB  {2}" -f $name, ((Get-Item $zip).Length / 1KB), $zip
}
