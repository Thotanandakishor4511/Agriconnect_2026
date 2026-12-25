<#
.SYNOPSIS
  Regenerates ALL Agri Connect brand assets from ONE source:
    packages/shared/src/brand.json (colors) + assets/brand/tree-sun-mark.template.svg (geometry)
  Usage: pnpm brand:generate
  Changes to colors or the template automatically update app UI, logos, app icon,
  splash, adaptive icon and admin icon so everything stays identical.
#>
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

Add-Type -AssemblyName System.Drawing

$brandPath   = Join-Path $Root 'packages\shared\src\brand.json'
$templatePath= Join-Path $Root 'assets\brand\tree-sun-mark.template.svg'
$b  = Get-Content $brandPath -Raw | ConvertFrom-Json
$c  = $b.colors
$tpl= Get-Content $templatePath -Raw

function C([string]$hex, [int]$alpha = 255) {
  $h = $hex.TrimStart('#')
  return [System.Drawing.Color]::FromArgb($alpha,
    [Convert]::ToInt32($h.Substring(0,2),16),
    [Convert]::ToInt32($h.Substring(2,2),16),
    [Convert]::ToInt32($h.Substring(4,2),16))
}

# ── 1. Substitute tokens into canonical SVG ────────────────────────────────
$markSvg = $tpl.Replace('{{name}}', $b.name)
foreach ($prop in $c.PSObject.Properties) {
  $markSvg = $markSvg.Replace("{{$($prop.Name)}}", $prop.Value)
}
if ($markSvg -match '\{\{([^}]+)\}\}') { throw "Missing brand token: $($matches[1])" }

$imgDir   = Join-Path $Root 'apps\mobile\assets\images'
$brandDir = Join-Path $Root 'assets\brand'
$adminPub = Join-Path $Root 'apps\admin\public'
New-Item -ItemType Directory -Force -Path $imgDir, $brandDir, $adminPub | Out-Null

Set-Content (Join-Path $brandDir 'tree-sun-mark.svg') $markSvg -NoNewline
Set-Content (Join-Path $adminPub 'icon.svg') $markSvg -NoNewline

# Horizontal lockup: same canonical mark + wordmark from brand.json
$inner = [regex]::Replace($markSvg, '(?s)^<svg[^>]*>|</svg>\s*$', '')
$lockupSvg = @"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 160" width="600" height="160" role="img" aria-label="$($b.name) - $($b.tagline)">
  <rect width="600" height="160" fill="$($c.cream)"/>
  <g transform="translate(15, 15) scale(1.3)">$inner</g>
  <text x="165" y="82" font-family="Segoe UI, Arial, sans-serif" font-size="42" font-weight="800" fill="$($c.deepGreen)" letter-spacing="-1">$($b.name)</text>
  <text x="167" y="115" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="$($c.muted)">$($b.tagline)</text>
</svg>
"@
Set-Content (Join-Path $brandDir 'tree-sun-lockup.svg') $lockupSvg -NoNewline
Set-Content (Join-Path $adminPub 'brand-lockup.svg') $lockupSvg -NoNewline

# ── 2. Small SVG path renderer (M, L, C, Q, Z) for PNG exports ─────────────
function New-Bmp([int]$w, [int]$h, [bool]$transparent = $true) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  if ($transparent) { $g.Clear([System.Drawing.Color]::Transparent) } else { $g.Clear((C $c.cream)) }
  return @{ Image = $bmp; Graphics = $g }
}

function Round-Rect($g, [float]$x, [float]$y, [float]$w, [float]$h, [float]$r, [System.Drawing.Brush]$brush) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  $g.FillPath($brush, $p)
  $p.Dispose()
}

function Draw-SvgPath($g, [string]$d, [float]$ox, [float]$oy, [float]$scale, [string]$fill, [string]$stroke, [float]$sw, [float]$opacity) {
  $tokens = [regex]::Matches($d, '[A-Za-z]|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?') | ForEach-Object { $_.Value }
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $cx = 0.0; $cy = 0.0; $cmd = ''
  $i = 0
  function N([float]$v) { return $v * $scale }
  while ($i -lt $tokens.Count) {
    if ($tokens[$i] -match '^[A-Za-z]$') { $cmd = $tokens[$i]; $i++ }
    $px = { param($v) $ox + [float]$v * $scale }
    $py = { param($v) $oy + [float]$v * $scale }
    switch ($cmd) {
      'M' {
        $nx = & $px $tokens[$i]; $ny = & $py $tokens[$i+1]; $i += 2
        $path.StartFigure(); $cx = $nx; $cy = $ny; $cmd = 'L'
      }
      'L' {
        $nx = & $px $tokens[$i]; $ny = & $py $tokens[$i+1]; $i += 2
        $path.AddLine([float]$cx, [float]$cy, [float]$nx, [float]$ny)
        $cx = $nx; $cy = $ny
      }
      'C' {
        $x1 = & $px $tokens[$i]; $y1 = & $py $tokens[$i+1]
        $x2 = & $px $tokens[$i+2]; $y2 = & $py $tokens[$i+3]
        $nx = & $px $tokens[$i+4]; $ny = & $py $tokens[$i+5]; $i += 6
        $path.AddBezier([float]$cx, [float]$cy, [float]$x1, [float]$y1, [float]$x2, [float]$y2, [float]$nx, [float]$ny)
        $cx = $nx; $cy = $ny
      }
      'Q' {
        $qx = & $px $tokens[$i]; $qy = & $py $tokens[$i+1]
        $nx = & $px $tokens[$i+2]; $ny = & $py $tokens[$i+3]; $i += 4
        $c1x = $cx + (2.0/3.0)*($qx - $cx); $c1y = $cy + (2.0/3.0)*($qy - $cy)
        $c2x = $nx + (2.0/3.0)*($qx - $nx); $c2y = $ny + (2.0/3.0)*($qy - $ny)
        $path.AddBezier([float]$cx, [float]$cy, [float]$c1x, [float]$c1y, [float]$c2x, [float]$c2y, [float]$nx, [float]$ny)
        $cx = $nx; $cy = $ny
      }
      'Z' { $path.CloseFigure(); $i++ }
      default { throw "Unsupported SVG command '$cmd'" }
    }
  }
  if ($fill -and $fill -ne 'none') {
    $br = New-Object System.Drawing.SolidBrush((C $fill ([int](255 * $opacity))))
    $g.FillPath($br, $path); $br.Dispose()
  }
  if ($stroke -and $stroke -ne 'none') {
    $pen = New-Object System.Drawing.Pen((C $stroke ([int](255 * $opacity))), ($sw * $scale))
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawPath($pen, $path); $pen.Dispose()
  }
  $path.Dispose()
}

# Render canonical mark SVG into a Graphics at box (x,y,size)
function Draw-Mark($g, [float]$x, [float]$y, [float]$s, [bool]$tile = $true, [bool]$mono = $false, $palette = $null) {
  if (-not $palette) { $palette = $c }
  $scale = $s / 100.0
  $col = @{}
  foreach ($p in $palette.PSObject.Properties) { $col[$p.Name] = $p.Value }
  if ($mono) { foreach ($k in @('sun','trunk','tree','treeHighlight','treeLight','fieldLine','fieldLineSoft')) { $col[$k] = $palette.deepGreen } }
  $rectFill = if ($mono) { $c.mintTile } else { $col['mintTile'] }
  if ($tile) {
    $tb = New-Object System.Drawing.SolidBrush((C $rectFill))
    Round-Rect $g $x $y $s $s ($s * 0.22) $tb
    $tb.Dispose()
  }
  # rect (sun)
  $g.FillEllipse((New-Object System.Drawing.SolidBrush((C $col['sun']))), ($x + 59*$scale), ($y + 11*$scale), (28*$scale), (28*$scale))
  # paths in exact SVG order
  $svgPaths = @(
    @{ d = "M47 81 C48 69 48 59 46 51 L34 40 L37 37 L49 48 L60 35 L63 38 L52 52 C52 62 53 71 54 81Z"; fill = $col['trunk']; stroke = 'none'; sw = 0; op = 1 },
    @{ d = "M48 12 C39 12 33 18 31 26 C23 24 16 32 18 41 C12 49 18 59 28 61 C31 69 41 71 49 66 C57 71 67 68 71 60 C81 61 87 52 82 43 C87 33 78 25 68 26 C65 17 57 12 48 12Z"; fill = $col['tree']; stroke = 'none'; sw = 0; op = 1 },
    @{ d = "M25 39 C26 31 34 28 41 31 C44 24 52 22 58 27 C66 23 74 29 74 37 C81 48 72 59 61 57 C54 65 42 62 39 55 C28 58 22 49 25 39Z"; fill = $col['treeHighlight']; stroke = 'none'; sw = 0; op = 1 },
    @{ d = "M29 39 C34 32 42 33 46 38 C51 31 60 31 64 38 C71 36 77 43 74 50 C70 57 61 57 57 53 C51 60 42 57 39 52 C32 55 26 48 29 39Z"; fill = $col['treeLight']; stroke = 'none'; sw = 0; op = 1 },
    @{ d = "M34 36 Q39 31 44 34"; fill = 'none'; stroke = $col['treeStroke']; sw = 1.2; op = 0.8 },
    @{ d = "M15 82 Q50 75 85 82"; fill = 'none'; stroke = $col['fieldLine']; sw = 2; op = 1 },
    @{ d = "M24 86 Q50 81 76 86"; fill = 'none'; stroke = $col['fieldLineSoft']; sw = 1.5; op = 1 }
  )
  foreach ($p in $svgPaths) {
    Draw-SvgPath $g $p.d $x $y $scale $p.fill $p.stroke $p.sw $p.op
  }
}

function Save-Png($bmp, [string]$path) {
  $dir = Split-Path $path -Parent
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Save-Scaled($bmp, [int]$w, [int]$h, [string]$path) {
  $out = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($bmp, 0, 0, $w, $h)
  $g.Dispose()
  Save-Png $out $path
  $out.Dispose()
}

# ── 3. PNG exports ──────────────────────────────────────────────────────────
$o = New-Bmp 2048 2048 $false
Draw-Mark $o.Graphics 300 300 1448 $true $false
$o.Graphics.Dispose()
Save-Scaled $o.Image 1024 1024 (Join-Path $imgDir 'icon.png')
Save-Scaled $o.Image 64 64 (Join-Path $imgDir 'favicon.png')
Save-Scaled $o.Image 512 512 (Join-Path $brandDir 'tree-sun-icon-512.png')
$o.Image.Dispose()

$o = New-Bmp 2048 2048 $true
Draw-Mark $o.Graphics 348 348 1352 $true $false
$o.Graphics.Dispose()
Save-Scaled $o.Image 1024 1024 (Join-Path $imgDir 'android-icon-foreground.png')
$o.Image.Dispose()

$o = New-Bmp 1024 1024 $false
Save-Png $o.Image (Join-Path $imgDir 'android-icon-background.png')
$o.Image.Dispose(); $o.Graphics.Dispose()

$o = New-Bmp 2048 2048 $true
Draw-Mark $o.Graphics 348 348 1352 $true $true
$o.Graphics.Dispose()
Save-Scaled $o.Image 1024 1024 (Join-Path $imgDir 'android-icon-monochrome.png')
$o.Image.Dispose()

# Splash mark: 60% of canvas with generous transparent padding so Android's
# splash icon container displays it at a natural, non-zoomed size.
$o = New-Bmp 2048 2048 $true
Draw-Mark $o.Graphics 410 410 1228 $true $false
$o.Graphics.Dispose()
Save-Scaled $o.Image 512 512 (Join-Path $imgDir 'splash-icon.png')
$o.Image.Dispose()

# Dark-mode splash mark (same 60% padding, dark palette from brand.json)
$dark = $b.dark
$o = New-Bmp 2048 2048 $true
Draw-Mark $o.Graphics 410 410 1228 $true $false $dark
$o.Graphics.Dispose()
Save-Scaled $o.Image 512 512 (Join-Path $imgDir 'splash-icon-dark.png')
$o.Image.Dispose()

$o = New-Bmp 2048 2048 $true
Draw-Mark $o.Graphics 100 100 1848 $true $false
$o.Graphics.Dispose()
Save-Scaled $o.Image 512 512 (Join-Path $brandDir 'tree-sun-mark.png')
$o.Image.Dispose()

$lock = New-Bmp 2400 640 $false
Draw-Mark $lock.Graphics 40 40 560 $true $false
$fontTitle = New-Object System.Drawing.Font('Segoe UI', 160, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fontSub   = New-Object System.Drawing.Font('Segoe UI', 68, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$tb = New-Object System.Drawing.SolidBrush((C $c.deepGreen))
$mb = New-Object System.Drawing.SolidBrush((C $c.muted))
$lock.Graphics.DrawString($b.name, $fontTitle, $tb, 680, 140)
$lock.Graphics.DrawString($b.tagline, $fontSub, $mb, 685, 350)
$fontTitle.Dispose(); $fontSub.Dispose(); $tb.Dispose(); $mb.Dispose()
$lock.Graphics.Dispose()
Save-Scaled $lock.Image 1200 320 (Join-Path $brandDir 'tree-sun-lockup.png')
$lock.Image.Dispose()

# ── 4. Android res replacements ─────────────────────────────────────────────
$res = Join-Path $Root 'apps\mobile\android\app\src\main\res'
$scales = @{ mdpi = 1; hdpi = 1.5; xhdpi = 2; xxhdpi = 3; xxxhdpi = 4 }
$iconSrc   = [System.Drawing.Image]::FromFile((Join-Path $imgDir 'icon.png'))
$fgSrc     = [System.Drawing.Image]::FromFile((Join-Path $imgDir 'android-icon-foreground.png'))
$bgSrc     = [System.Drawing.Image]::FromFile((Join-Path $imgDir 'android-icon-background.png'))
$monoSrc   = [System.Drawing.Image]::FromFile((Join-Path $imgDir 'android-icon-monochrome.png'))
$splashSrc = [System.Drawing.Image]::FromFile((Join-Path $imgDir 'splash-icon.png'))
$splashDarkSrc = [System.Drawing.Image]::FromFile((Join-Path $imgDir 'splash-icon-dark.png'))

foreach ($d in $scales.Keys) {
  $k = [double]$scales[$d]
  $dir = Join-Path $res "mipmap-$d"
  $sz = [int](48 * $k); $ad = [int](108 * $k)
  foreach ($name in @('ic_launcher','ic_launcher_round')) {
    $old = Join-Path $dir "$name.webp"
    if (Test-Path $old) { Remove-Item $old -Force }
    Save-Scaled $iconSrc $sz $sz (Join-Path $dir "$name.png")
  }
  foreach ($pair in @(@('ic_launcher_foreground',$fgSrc), @('ic_launcher_background',$bgSrc), @('ic_launcher_monochrome',$monoSrc))) {
    $old = Join-Path $dir "$($pair[0]).webp"
    if (Test-Path $old) { Remove-Item $old -Force }
    Save-Scaled $pair[1] $ad $ad (Join-Path $dir "$($pair[0]).png")
  }
  $sdir = Join-Path $res "drawable-$d"
  Save-Scaled $splashSrc ([int](288 * $k)) ([int](288 * $k)) (Join-Path $sdir 'splashscreen_logo.png')
  Save-Scaled $splashDarkSrc ([int](288 * $k)) ([int](288 * $k)) (Join-Path $sdir 'splashscreen_logo_dark.png')
}
$iconSrc.Dispose(); $fgSrc.Dispose(); $bgSrc.Dispose(); $monoSrc.Dispose(); $splashSrc.Dispose(); $splashDarkSrc.Dispose()

# ── 5. Native Android splash/status colors (from brand.json) ────────────────
# Theme.App.SplashScreen uses @color/splashscreen_background; without updating
# this generated file the launch screen stays the old dark green.
$colorsXml = @"
<resources>
  <color name="splashscreen_background">$($c.cream)</color>
  <color name="iconBackground">$($c.cream)</color>
  <color name="colorPrimary">$($c.olive)</color>
  <color name="navigationBarColor">$($c.cream)</color>
</resources>
"@
Set-Content (Join-Path $res 'values\colors.xml') $colorsXml -NoNewline

# Legacy splash background drawable: solid cream only (no oversized centered bitmap).
$bgDrawable = @"
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background"/>
</layer-list>
"@
Set-Content (Join-Path $res 'drawable\ic_launcher_background.xml') $bgDrawable -NoNewline

# Night-mode Android resources (device dark mode).
$nightDir = Join-Path $res 'values-night'
New-Item -ItemType Directory -Force -Path $nightDir | Out-Null
$nightColorsXml = @"
<resources>
  <color name="splashscreen_background">$($dark.cream)</color>
  <color name="iconBackground">$($dark.cream)</color>
  <color name="colorPrimary">$($dark.olive)</color>
  <color name="navigationBarColor">$($dark.cream)</color>
</resources>
"@
Set-Content (Join-Path $nightDir 'colors.xml') $nightColorsXml -NoNewline
$nightStylesXml = @"
<resources xmlns:tools="http://schemas.android.com/tools">
  <style name="Theme.App.SplashScreen" parent="Theme.SplashScreen">
    <item name="windowSplashScreenBackground">@color/splashscreen_background</item>
    <item name="windowSplashScreenAnimatedIcon">@drawable/splashscreen_logo_dark</item>
    <item name="postSplashScreenTheme">@style/AppTheme</item>
    <item name="android:windowSplashScreenBehavior">icon_preferred</item>
  </style>
</resources>
"@
Set-Content (Join-Path $nightDir 'styles.xml') $nightStylesXml -NoNewline

Write-Host "Brand assets regenerated from $brandPath + $templatePath"
