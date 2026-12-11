# ============================================================
#  鲜花图片爬虫（第二步：裁剪 / 缩放 / 写入项目图片目录）
#
#  输入：tools\crawl_manifest.json（由 crawl_flower_images.js 生成）
#  输出：backend\litemall-all\src\main\resources\static\flower\
#          goods_001.jpg / goods_001_b.jpg / goods_001_c.jpg ...
#          banner_N.jpg / brand_N.jpg / topic_N.jpg
#
#  用法：
#    node tools\crawl_flower_images.js          # 先爬
#    powershell -ExecutionPolicy Bypass -File tools\fetch_flower_images.ps1
#
#  说明：图片按名字爬取，统一做"居中裁剪 + 高质量缩放 + JPEG 88"，
#        保证尺寸/比例和原图一致，不会把页面撑变形。
# ============================================================

$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$manifestPath = Join-Path $PSScriptRoot 'crawl_manifest.json'
$rawDir = Join-Path $PSScriptRoot 'crawl_raw'
$outDir = Join-Path $root 'backend\litemall-all\src\main\resources\static\flower'

if (-not (Test-Path $manifestPath)) {
  Write-Host "找不到 $manifestPath，请先运行 node tools\crawl_flower_images.js" -ForegroundColor Red
  exit 1
}
if (-not (Test-Path $outDir)) {
  Write-Host "找不到图片目录 $outDir" -ForegroundColor Red
  exit 1
}

# 各类图片的目标尺寸（与原图比例保持一致）
$sizeOf = @{
  'goods' = @(800, 800)
  'ad'    = @(1200, 640)
  'brand' = @(800, 800)
  'topic' = @(800, 1000)
}

$manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json

$encoder = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
  Where-Object { $_.MimeType -eq 'image/jpeg' }

function Save-CroppedJpeg($srcPath, $dstPath, $tw, $th) {
  $img = $null
  $bmp = $null
  $g = $null
  try {
    $img = [System.Drawing.Image]::FromFile($srcPath)
    $dstRatio = $tw / $th
    $srcRatio = $img.Width / $img.Height
    if ($srcRatio -gt $dstRatio) {
      $cropH = $img.Height
      $cropW = [int]($cropH * $dstRatio)
    } else {
      $cropW = $img.Width
      $cropH = [int]($cropW / $dstRatio)
    }
    $cropX = [int](($img.Width - $cropW) / 2)
    # 主体（花束）通常在画面上半部分，纵向稍微偏上裁剪
    $cropY = [int](($img.Height - $cropH) * 0.42)

    $bmp = New-Object System.Drawing.Bitmap($tw, $th)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.Clear([System.Drawing.Color]::White)

    $dstRect = New-Object System.Drawing.Rectangle(0, 0, $tw, $th)
    $srcRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $cropW, $cropH)
    $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)

    $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
    $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [int]88)
    $bmp.Save($dstPath, $encoder, $ep)
    $ep.Dispose()
    return $true
  } catch {
    Write-Host ("    x 处理失败 {0}: {1}" -f (Split-Path -Leaf $srcPath), $_.Exception.Message) -ForegroundColor Yellow
    return $false
  } finally {
    if ($g) { $g.Dispose() }
    if ($bmp) { $bmp.Dispose() }
    if ($img) { $img.Dispose() }
  }
}

$done = 0
$skipped = 0
$missing = @()

foreach ($t in $manifest) {
  $kind = $t.kind
  $size = $sizeOf[$kind]
  if (-not $size) { continue }
  $tw = $size[0]
  $th = $size[1]

  Write-Host ("[{0}#{1}] {2}" -f $kind, $t.id, $t.name) -ForegroundColor Cyan

  for ($i = 0; $i -lt $t.dests.Count; $i++) {
    $destName = $t.dests[$i]
    $destPath = Join-Path $outDir $destName

    if ($i -ge $t.files.Count) {
      $missing += ("{0} ({1})" -f $destName, $t.name)
      continue
    }

    $rawName = $t.files[$i].file
    $rawPath = Join-Path $rawDir $rawName
    if (-not (Test-Path $rawPath)) {
      $missing += ("{0} ({1})" -f $destName, $t.name)
      continue
    }

    if (Save-CroppedJpeg $rawPath $destPath $tw $th) {
      $done++
      Write-Host ("    ok {0}  <- {1} ({2}x{3} {4}KB)" -f $destName, $rawName, $t.files[$i].w, $t.files[$i].h, [math]::Round($t.files[$i].bytes / 1024)) -ForegroundColor Green
    } else {
      $skipped++
    }
  }
}

Write-Host ""
Write-Host ("完成：写入 {0} 张图片，失败 {1} 张，缺图 {2} 张" -f $done, $skipped, $missing.Count) -ForegroundColor Green
if ($missing.Count -gt 0) {
  Write-Host "以下图片没有爬到合适的结果（保留原有图片）：" -ForegroundColor Yellow
  $missing | ForEach-Object { Write-Host ("  - " + $_) -ForegroundColor Yellow }
}
