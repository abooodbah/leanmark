[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$ExePath,
    [Parameter(Mandatory = $true)][string]$OutputDirectory,
    # Also capture the 1920x1080 Microsoft Store screenshots. They need a
    # screen at least that large; see -ScreenWidth and -ScreenHeight.
    [switch]$Store,
    # Capture only the reading positions, light and dark: a document opened
    # again after it was left half way, and the setting that forgets them.
    [switch]$Positions,
    # When set, the primary display is switched to this size first. A GitHub
    # Windows runner starts at 1024x768.
    [int]$ScreenWidth = 0,
    [int]$ScreenHeight = 0,
    [ValidateRange(5, 120)][int]$TimeoutSeconds = 40
)

# Captures the README, website and Store screenshots from a real LeanMark
# window on Windows. Each shot starts LeanMark with a theme written to its
# settings, sizes the window, waits for the page to finish rendering, drives
# the page over the test DevTools port (scroll, open the settings panel or a
# figure) and copies the window with PrintWindow, which includes the WebView2
# content. Documents come only from this repository: tests/fixtures, this
# folder's sample files, and docs/architecture.
#
#   .\scripts\build.ps1 -Configuration Release -Platform x64
#   .\docs\images\screenshot-source\capture-windows.ps1 -ExePath .\dist\LeanMark.exe -OutputDirectory .\screenshots
#
# The Capture screenshots workflow runs it on windows-latest. It changes the
# current user's LeanMark settings (theme, zoom, text width) and restores them
# at the end.

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$sourceRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $sourceRoot '..\..\..'))
Import-Module (Join-Path $repoRoot 'tests\TestSupport.psm1') -Force

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
namespace LeanMark.Screenshots
{
    public static class Native
    {
        [StructLayout(LayoutKind.Sequential)]
        public struct RECT { public int Left, Top, Right, Bottom; }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct DEVMODE
        {
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
            public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
            public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
            public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
            public short dmLogPixels;
            public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
            public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2;
            public int dmPanningWidth, dmPanningHeight;
        }

        [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int cx, int cy, uint flags);
        [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out RECT rect);
        [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window, IntPtr dc, uint flags);
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int command);
        [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
        [DllImport("user32.dll")] public static extern int GetSystemMetrics(int index);
        [DllImport("dwmapi.dll")]
        public static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out RECT value, int size);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern bool EnumDisplaySettingsW(string device, int mode, ref DEVMODE devMode);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int ChangeDisplaySettingsW(ref DEVMODE devMode, int flags);
    }
}
"@
[void][LeanMark.Screenshots.Native]::SetProcessDPIAware()

$settingsKey = 'HKCU:\Software\LeanMark'
$settingNames = @('Theme', 'ZoomPercent', 'TextWidth')

function Get-ScreenSize {
    [pscustomobject]@{
        Width = [LeanMark.Screenshots.Native]::GetSystemMetrics(0)
        Height = [LeanMark.Screenshots.Native]::GetSystemMetrics(1)
    }
}

function Set-ScreenSize([int]$Width, [int]$Height) {
    $mode = New-Object LeanMark.Screenshots.Native+DEVMODE
    $mode.dmSize = [int16][System.Runtime.InteropServices.Marshal]::SizeOf($mode)
    [void][LeanMark.Screenshots.Native]::EnumDisplaySettingsW($null, -1, [ref]$mode)
    $mode.dmPelsWidth = $Width
    $mode.dmPelsHeight = $Height
    $mode.dmFields = 0x00080000 -bor 0x00100000
    $result = [LeanMark.Screenshots.Native]::ChangeDisplaySettingsW([ref]$mode, 0)
    Write-Host ("ChangeDisplaySettings {0}x{1} returned {2}" -f $Width, $Height, $result)
    Start-Sleep -Seconds 2
}

function Get-FrameInsets([IntPtr]$Window) {
    # The window rectangle includes invisible resize borders; DWM's extended
    # frame bounds are what the user sees. The capture keeps only the latter.
    $outer = New-Object LeanMark.Screenshots.Native+RECT
    $frame = New-Object LeanMark.Screenshots.Native+RECT
    [void][LeanMark.Screenshots.Native]::GetWindowRect($Window, [ref]$outer)
    $size = [System.Runtime.InteropServices.Marshal]::SizeOf($frame)
    if ([LeanMark.Screenshots.Native]::DwmGetWindowAttribute($Window, 9, [ref]$frame, $size) -ne 0) {
        $frame = $outer
    }
    [pscustomobject]@{
        Outer = $outer; Frame = $frame
        Left = $frame.Left - $outer.Left; Top = $frame.Top - $outer.Top
        Right = $outer.Right - $frame.Right; Bottom = $outer.Bottom - $frame.Bottom
    }
}

function Set-VisibleWindowSize([IntPtr]$Window, [int]$Width, [int]$Height) {
    [void][LeanMark.Screenshots.Native]::ShowWindow($Window, 9)
    $flags = 0x0004 -bor 0x0010 # SWP_NOZORDER | SWP_NOACTIVATE
    [void][LeanMark.Screenshots.Native]::SetWindowPos($Window, [IntPtr]::Zero, 0, 0, $Width, $Height, $flags)
    Start-Sleep -Milliseconds 300
    $insets = Get-FrameInsets $Window
    [void][LeanMark.Screenshots.Native]::SetWindowPos($Window, [IntPtr]::Zero, - $insets.Left, 0,
        $Width + $insets.Left + $insets.Right, $Height + $insets.Top + $insets.Bottom, $flags)
    Start-Sleep -Milliseconds 300
    $insets = Get-FrameInsets $Window
    $actualWidth = $insets.Frame.Right - $insets.Frame.Left
    $actualHeight = $insets.Frame.Bottom - $insets.Frame.Top
    if ($actualWidth -ne $Width -or $actualHeight -ne $Height) {
        throw ("The window is {0}x{1}, not {2}x{3}. Is the screen large enough?" -f $actualWidth, $actualHeight, $Width, $Height)
    }
}

function Save-WindowImage([IntPtr]$Window, [string]$Path) {
    $insets = Get-FrameInsets $Window
    $outerWidth = $insets.Outer.Right - $insets.Outer.Left
    $outerHeight = $insets.Outer.Bottom - $insets.Outer.Top
    $whole = [System.Drawing.Bitmap]::new($outerWidth, $outerHeight, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
        $graphics = [System.Drawing.Graphics]::FromImage($whole)
        try {
            $dc = $graphics.GetHdc()
            try {
                # PW_RENDERFULLCONTENT: include DirectComposition content such
                # as the WebView2 page.
                if (-not [LeanMark.Screenshots.Native]::PrintWindow($Window, $dc, 2)) {
                    throw 'PrintWindow failed.'
                }
            } finally { $graphics.ReleaseHdc($dc) }
        } finally { $graphics.Dispose() }
        $width = $outerWidth - $insets.Left - $insets.Right
        $height = $outerHeight - $insets.Top - $insets.Bottom
        $crop = [System.Drawing.Rectangle]::new($insets.Left, $insets.Top, $width, $height)
        $visible = $whole.Clone($crop, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
        try { $visible.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png) }
        finally { $visible.Dispose() }
    } finally { $whole.Dispose() }
    $item = Get-Item -LiteralPath $Path
    Write-Host ("Saved {0} ({1}x{2}, {3:N0} bytes)" -f $item.Name, $width, $height, $item.Length)
}

function Set-ReaderSettings([string]$Theme) {
    New-Item -Path $settingsKey -Force | Out-Null
    Set-ItemProperty -Path $settingsKey -Name Theme -Value $Theme -Type String
    Set-ItemProperty -Path $settingsKey -Name ZoomPercent -Value 100 -Type DWord
    Remove-ItemProperty -Path $settingsKey -Name TextWidth -ErrorAction SilentlyContinue
}

function Stop-LeanMark([System.Diagnostics.Process]$Process) {
    if ($null -eq $Process) { return }
    $tree = @()
    try { $tree = Get-LeanMarkProcessTreeIds -RootProcessId $Process.Id } catch { }
    foreach ($id in $tree) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
    try { [void]$Process.WaitForExit(10000) } catch { }
    Start-Sleep -Milliseconds 800
}

function Invoke-Page([string]$Socket, [string]$Expression) {
    Invoke-CdpExpression -WebSocketUrl $Socket -Expression $Expression -Seconds 20
}

function Wait-Page([string]$Socket, [string]$Condition, [string]$What) {
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    $last = ''
    do {
        # The page can still be loading when DevTools first lists it.
        try {
            if ((Invoke-Page $Socket ('Boolean(' + $Condition + ')')) -eq $true) { return }
        } catch { $last = $_.Exception.Message }
        Start-Sleep -Milliseconds 150
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "Timed out waiting for $What. $last"
}

# Script snippets run in the page.
$diagramsDrawn = '(function(){var f=document.querySelectorAll("#article figure.diagram");' +
    'var s=document.querySelectorAll("#article figure.diagram svg");return f.length===0||s.length===f.length;})()'
$mathDrawn = '(function(){return document.querySelectorAll("#article .katex").length>0;})()'

function Get-ScrollExpression([string]$HeadingText, [int]$Offset) {
    $text = $HeadingText.Replace('\', '\\').Replace('"', '\"')
    @"
(function () {
  var heading = Array.from(document.querySelectorAll("#article h1,#article h2,#article h3"))
    .find(function (node) { return node.textContent.trim().indexOf("$text") === 0; });
  if (!heading) { return false; }
  heading.scrollIntoView({ block: "start" });
  var scroller = document.scrollingElement;
  for (var node = heading.parentElement; node && node !== document.body; node = node.parentElement) {
    var style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) { scroller = node; break; }
  }
  scroller.scrollTop = Math.max(0, scroller.scrollTop - $Offset);
  return true;
})()
"@
}

function Invoke-Shot {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string[]]$Documents,
        [Parameter(Mandatory = $true)][string]$Theme,
        [Parameter(Mandatory = $true)][int]$Width,
        [Parameter(Mandatory = $true)][int]$Height,
        [string]$ScrollTo,
        [int]$ScrollOffset = 0,
        [ValidateSet('None', 'Settings', 'Figure')][string]$Action = 'None',
        [switch]$Math,
        # The reading positions go to this file, not to the user's own.
        [string]$Places
    )
    Write-Host "== $Name"
    Set-ReaderSettings $Theme
    $port = Get-FreeLoopbackPort
    [Environment]::SetEnvironmentVariable('LEANMARK_TEST_DEVTOOLS_PORT', [string]$port, 'Process')
    [Environment]::SetEnvironmentVariable('LEANMARK_TEST_PLACES', $(if ($Places) { $Places } else { $null }), 'Process')
    $process = $null
    try {
        $process = Start-LeanMarkProcess -ExePath $ExePath -DocumentPaths $Documents
        [Environment]::SetEnvironmentVariable('LEANMARK_TEST_DEVTOOLS_PORT', $null, 'Process')
        [Environment]::SetEnvironmentVariable('LEANMARK_TEST_PLACES', $null, 'Process')
        $window = Wait-LeanMarkWindow -Process $process -TimeoutSeconds $TimeoutSeconds
        Set-VisibleWindowSize $window $Width $Height
        $target = Wait-CdpPageTarget -Port $port -Seconds $TimeoutSeconds
        $socket = $target.webSocketDebuggerUrl
        Wait-Page $socket 'document.documentElement && document.documentElement.dataset.renderState === "ready"' 'the document to render'
        if ($ScrollTo) {
            if ((Invoke-Page $socket (Get-ScrollExpression $ScrollTo $ScrollOffset)) -ne $true) {
                throw "Heading not found: $ScrollTo"
            }
            Start-Sleep -Milliseconds 400
        }
        Wait-Page $socket $diagramsDrawn 'Mermaid diagrams'
        if ($Math) { Wait-Page $socket $mathDrawn 'math' }
        switch ($Action) {
            'Settings' {
                [void](Invoke-Page $socket 'document.getElementById("settingsButton").click(), true')
                Wait-Page $socket '!document.getElementById("settingsPanel").hidden' 'the settings panel'
                if ($Places) {
                    [void](Invoke-Page $socket '(function(){var b=document.getElementById("clearPlaces");if(b){b.scrollIntoView({block:"end"});}return true;})()')
                }
                # Leave the panel without a focus ring on its first control.
                [void](Invoke-Page $socket 'document.activeElement && document.activeElement.blur(), true')
            }
            'Figure' {
                [void](Invoke-Page $socket 'document.querySelector("#article .expand-figure").click(), true')
                Wait-Page $socket '!document.getElementById("figureViewer").hidden' 'the figure viewer'
                [void](Invoke-Page $socket 'document.activeElement && document.activeElement.blur(), true')
            }
        }
        # Keep the pointer off the window so no hover state shows, then let
        # transitions and the scroll position settle.
        $screen = Get-ScreenSize
        [void][LeanMark.Screenshots.Native]::SetCursorPos($screen.Width - 1, $screen.Height - 1)
        Start-Sleep -Milliseconds 1500
        Save-WindowImage $window (Join-Path $resolvedOutput $Name)
    } finally {
        [Environment]::SetEnvironmentVariable('LEANMARK_TEST_DEVTOOLS_PORT', $null, 'Process')
        Stop-LeanMark $process
    }
}

$resolvedOutput = [System.IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Path $resolvedOutput -Force | Out-Null
$ExePath = [System.IO.Path]::GetFullPath($ExePath)

if ($ScreenWidth -gt 0 -and $ScreenHeight -gt 0) { Set-ScreenSize $ScreenWidth $ScreenHeight }
$screen = Get-ScreenSize
Write-Host ("Screen: {0}x{1}" -f $screen.Width, $screen.Height)

$fixtures = Join-Path $repoRoot 'tests\fixtures'
$showcase = Join-Path $fixtures 'showcase.md'
$security = Join-Path $fixtures 'security.md'
$math = Join-Path $fixtures 'math.md'
$runbook = Join-Path $sourceRoot 'release-runbook.md'
$notes = Join-Path $sourceRoot 'service-notes.md'
$architecture = Join-Path $repoRoot 'docs\architecture\cross-platform-port.md'

$saved = Get-ItemProperty -Path $settingsKey -ErrorAction SilentlyContinue
try {
    if ($Positions) {
        $places = Join-Path ([IO.Path]::GetTempPath()) ('leanmark-shots-{0}.txt' -f $PID)
        foreach ($theme in @('light', 'dark')) {
            Remove-Item -LiteralPath $places -Force -ErrorAction SilentlyContinue
            Invoke-Shot -Name "left-$theme.png" -Documents @($architecture) -Theme $theme -Width 1200 -Height 820 `
                -ScrollTo 'Boundaries' -ScrollOffset -40 -Places $places
            Invoke-Shot -Name "opened-again-$theme.png" -Documents @($architecture) -Theme $theme -Width 1200 -Height 820 `
                -Places $places
            Invoke-Shot -Name "settings-$theme.png" -Documents @($architecture) -Theme $theme -Width 1200 -Height 820 `
                -Action Settings -Places $places
        }
        Remove-Item -LiteralPath $places -Force -ErrorAction SilentlyContinue
        return
    }

    # Website hero, also the inner image of the social preview.
    Invoke-Shot -Name 'leanmark-window.png' -Documents @($showcase) -Theme light -Width 1226 -Height 853 `
        -ScrollTo 'Diagrams' -ScrollOffset 200
    # README: two files as tabs, a Mermaid flowchart and a table.
    Invoke-Shot -Name 'leanmark-mermaid.png' -Documents @($notes, $runbook) -Theme dark -Width 1200 -Height 920
    # README and website: the figure viewer.
    Invoke-Shot -Name 'leanmark-diagram-viewer.png' -Documents @($runbook) -Theme dark -Width 1120 -Height 820 `
        -Action Figure
    # README: math and the settings panel.
    Invoke-Shot -Name 'leanmark-settings.png' -Documents @($math) -Theme dusk -Width 1200 -Height 760 `
        -Action Settings -Math

    if ($Store) {
        Invoke-Shot -Name '01-showcase-dark.png' -Documents @($showcase) -Theme dark -Width 1920 -Height 1080
        Invoke-Shot -Name '02-document-light.png' -Documents @($architecture) -Theme light -Width 1920 -Height 1080
        Invoke-Shot -Name '03-diagram-light.png' -Documents @($runbook) -Theme light -Width 1920 -Height 1080
        Invoke-Shot -Name '04-tabs-light.png' -Documents @($security, $notes, $showcase) -Theme light -Width 1920 -Height 1080
        Invoke-Shot -Name '05-diagram-dark.png' -Documents @($runbook) -Theme dark -Width 1920 -Height 1080
    }
} finally {
    if ($null -ne $saved) {
        foreach ($name in $settingNames) {
            $property = $saved.PSObject.Properties[$name]
            if ($null -ne $property) { Set-ItemProperty -Path $settingsKey -Name $name -Value $property.Value }
            else { Remove-ItemProperty -Path $settingsKey -Name $name -ErrorAction SilentlyContinue }
        }
    } else {
        Remove-Item -Path $settingsKey -Recurse -Force -ErrorAction SilentlyContinue
    }
}
