# Sportify live ingest without Docker. Downloads MediaMTX once, then runs it.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$tools = Join-Path $root "tools"
$exe = Join-Path $tools "mediamtx.exe"
$config = Join-Path $root "mediamtx.yml"
$version = "v1.20.1"
$zipName = "mediamtx_${version}_windows_amd64.zip"
$url = "https://github.com/bluenviron/mediamtx/releases/download/$version/$zipName"
$zip = Join-Path $tools $zipName

New-Item -ItemType Directory -Force -Path $tools | Out-Null

if (-not (Test-Path $exe)) {
  Write-Host "Downloading MediaMTX $version (no Docker needed)..."
  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath $tools -Force
  Remove-Item $zip -Force -ErrorAction SilentlyContinue
  $found = Get-ChildItem -Path $tools -Filter "mediamtx.exe" -Recurse | Select-Object -First 1
  if ($found -and $found.FullName -ne $exe) {
    Copy-Item $found.FullName $exe -Force
  }
}

if (-not (Test-Path $exe)) {
  throw "mediamtx.exe not found after download. Check $tools"
}

Write-Host "MediaMTX starting. OBS: rtmp://localhost:1935/live"
Write-Host "HLS: http://localhost:8888  (Ctrl+C to stop)"
Set-Location $root
& $exe $config
