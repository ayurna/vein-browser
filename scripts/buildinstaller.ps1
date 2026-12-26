param(
    [string]$Root = "c:\Users\THIS PC\vein"
)

$ErrorActionPreference = "Stop"

$stageDir = Join-Path $Root "release\stage"
$releaseDir = Join-Path $Root "release"
$payloadZip = Join-Path $releaseDir "vein-payload.zip"
$stubExe = Join-Path $Root "target\release\veinsetup.exe"
$outExe = Join-Path $releaseDir "Vein-Setup.exe"

New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
if (Test-Path $payloadZip) { Remove-Item -Force $payloadZip }
if (Test-Path $outExe) { Remove-Item -Force $outExe }
New-Item -ItemType Directory -Force -Path $stageDir | Out-Null

Copy-Item -Force (Join-Path $Root "target\release\vein.exe") (Join-Path $stageDir "vein.exe")
Copy-Item -Recurse -Force (Join-Path $Root "assets") (Join-Path $stageDir "assets")
Copy-Item -Recurse -Force (Join-Path $Root "extension") (Join-Path $stageDir "extension")
Copy-Item -Recurse -Force (Join-Path $Root "scripts") (Join-Path $stageDir "scripts")
Copy-Item -Recurse -Force (Join-Path $Root "runtime") (Join-Path $stageDir "runtime")

Write-Output "Packing standalone payload with tar.exe..."
Push-Location $stageDir
try {
    & tar.exe -a -cf $payloadZip vein.exe assets extension scripts runtime
    if ($LASTEXITCODE -ne 0) {
        throw "tar.exe failed with exit code $LASTEXITCODE"
    }
} finally {
    Pop-Location
}

Write-Output "Assembling Vein-Setup.exe..."
$outStream = [System.IO.File]::Create($outExe)
try {
    $stubBytes = [System.IO.File]::ReadAllBytes($stubExe)
    $outStream.Write($stubBytes, 0, $stubBytes.Length)

    $zipStream = [System.IO.File]::OpenRead($payloadZip)
    $zipLen = [UInt64]$zipStream.Length
    try {
        $zipStream.CopyTo($outStream)
    } finally {
        $zipStream.Dispose()
    }

    $lenBytes = [System.BitConverter]::GetBytes($zipLen)
    $magicBytes = [System.Text.Encoding]::ASCII.GetBytes("VEINSFX1")
    $outStream.Write($lenBytes, 0, 8)
    $outStream.Write($magicBytes, 0, 8)
} finally {
    $outStream.Dispose()
}

Remove-Item -Recurse -Force $stageDir
Remove-Item -Force $payloadZip

$mb = [Math]::Round(((Get-Item $outExe).Length / 1MB), 1)
Write-Output "Built standalone installer: $outExe ($mb MB)"
