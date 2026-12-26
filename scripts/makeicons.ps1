param(
    [string]$SourceImage = "c:\Users\THIS PC\vein\assets\icon-source.jpg",
    [string]$AssetsDir = "c:\Users\THIS PC\vein\assets",
    [string]$ExtIconsDir = "c:\Users\THIS PC\vein\extension\icons"
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force -Path $AssetsDir, $ExtIconsDir | Out-Null

$src = [System.Drawing.Image]::FromFile($SourceImage)

$cropSide = [Math]::Min($src.Width, $src.Height)
$cropX = [Math]::Max(0, [int](($src.Width - $cropSide) / 2))
$cropY = [Math]::Max(0, [Math]::Min($src.Height - $cropSide, [int]($src.Height * 0.03)))
$srcRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $cropSide, $cropSide)

function Render-FlowerIconPng([int]$size, [bool]$circle) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)

    if ($circle) {
        $path = New-Object System.Drawing.Drawing2D.GraphicsPath
        $path.AddEllipse(0, 0, $size, $size)
        $g.SetClip($path)
    }

    $destRect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
    $g.DrawImage($src, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)

    if ($circle) {
        $g.ResetClip()
        $path.Dispose()
    }

    $g.Dispose()
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $bytes = $ms.ToArray()
    $ms.Dispose()
    $bmp.Dispose()
    return ,$bytes
}

function Write-IcoFile([string]$outPath, [int[]]$sizes, [bool]$circle) {
    $pngList = @()
    foreach ($s in $sizes) {
        $pngList += ,(Render-FlowerIconPng $s $circle)
    }
    $fs = [System.IO.File]::Create($outPath)
    $bw = New-Object System.IO.BinaryWriter($fs)
    $bw.Write([UInt16]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]$sizes.Length)
    $offset = 6 + (16 * $sizes.Length)
    for ($i = 0; $i -lt $sizes.Length; $i++) {
        $sz = $sizes[$i]
        $data = $pngList[$i]
        $bw.Write([byte]($(if ($sz -ge 256) { 0 } else { $sz })))
        $bw.Write([byte]($(if ($sz -ge 256) { 0 } else { $sz })))
        $bw.Write([byte]0)
        $bw.Write([byte]0)
        $bw.Write([UInt16]1)
        $bw.Write([UInt16]32)
        $bw.Write([UInt32]$data.Length)
        $bw.Write([UInt32]$offset)
        $offset += $data.Length
    }
    for ($i = 0; $i -lt $pngList.Length; $i++) {
        $bw.Write($pngList[$i])
    }
    $bw.Flush()
    $bw.Dispose()
    $fs.Dispose()
}

foreach ($s in @(16, 24, 32, 48, 64, 128, 256, 512)) {
    $bytes = Render-FlowerIconPng $s $true
    [System.IO.File]::WriteAllBytes((Join-Path $AssetsDir "icon-$s.png"), $bytes)
    if ($s -le 256) {
        [System.IO.File]::WriteAllBytes((Join-Path $ExtIconsDir "icon-$s.png"), $bytes)
    }
}

Write-IcoFile (Join-Path $AssetsDir "vein.ico") @(16, 24, 32, 48, 64, 128, 256) $true
Write-IcoFile (Join-Path $AssetsDir "vein-flower.ico") @(16, 24, 32, 48, 64, 128, 256) $true
Write-IcoFile (Join-Path $AssetsDir "vein-square.ico") @(16, 24, 32, 48, 64, 128, 256) $true
$src.Dispose()
Write-Output "Generated round borderless flower icons from $SourceImage (crop=${cropX},${cropY},${cropSide}x${cropSide})"
