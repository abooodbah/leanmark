[CmdletBinding()]
param(
    [string]$DistPath,
    [switch]$Runtime,
    [switch]$Dom,
    [switch]$Registry,
    [switch]$RequireDefaultAssociation,
    [ValidateRange(1, 100)][double]$MaxDistributionMiB = 15
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$testsRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
$repoRoot = [System.IO.Path]::GetFullPath((Split-Path -Parent $testsRoot))
if ([string]::IsNullOrWhiteSpace($DistPath)) { $DistPath = Join-Path $repoRoot 'dist' }
$resolvedDist = [System.IO.Path]::GetFullPath($DistPath)
Import-Module (Join-Path $testsRoot 'TestSupport.psm1') -Force

function Test-PeHeader {
    param([Parameter(Mandatory = $true)][string]$Path)
    $stream = [System.IO.File]::Open($Path, [System.IO.FileMode]::Open,
        [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
    try { return $stream.ReadByte() -eq 0x4D -and $stream.ReadByte() -eq 0x5A }
    finally { $stream.Dispose() }
}

function Test-StaticInvariants {
    $markdownPath = Join-Path $repoRoot 'src\Markdown.cpp'
    $markdownHeaderPath = Join-Path $repoRoot 'src\Markdown.h'
    $markdownCorePath = Join-Path $repoRoot 'src\core\MarkdownCore.cpp'
    $markdownCoreHeaderPath = Join-Path $repoRoot 'src\core\MarkdownCore.h'
    $appPath = Join-Path $repoRoot 'src\App.cpp'
    $mainPath = Join-Path $repoRoot 'src\main.cpp'
    $manifestPath = Join-Path $repoRoot 'src\LeanMark.manifest'
    $htmlPath = Join-Path $repoRoot 'assets\reader.html'
    $scriptPath = Join-Path $repoRoot 'assets\reader.js'
    $installerPath = Join-Path $repoRoot 'installer\install.ps1'
    $uninstallerPath = Join-Path $repoRoot 'installer\uninstall.ps1'

    $markdown = Read-TextFile $markdownPath
    $markdownHeader = Read-TextFile $markdownHeaderPath
    $markdownCore = Read-TextFile $markdownCorePath
    $markdownCoreHeader = Read-TextFile $markdownCoreHeaderPath
    $app = Read-TextFile $appPath
    $main = Read-TextFile $mainPath
    $manifestText = Read-TextFile $manifestPath
    $html = Read-TextFile $htmlPath
    $reader = Read-TextFile $scriptPath
    $installer = Read-TextFile $installerPath
    $uninstaller = Read-TextFile $uninstallerPath

    Assert-Match $markdown 'core::RenderMarkdownUtf8' 'The Windows file adapter must delegate to the shared parser core.'
    Assert-Match $markdownCore 'MD_DIALECT_GITHUB\s*\|\s*MD_FLAG_NOHTML' 'Markdown must use GFM with raw HTML disabled.'
    Assert-Match $markdownCoreHeader 'kMaximumDocumentBytes\s*=\s*32ull\s*\*\s*1024ull\s*\*\s*1024ull' 'The portable parser must retain its 32 MiB safety limit.'
    Assert-Match $markdownCore 'HasUtf8Bom' 'UTF-8 BOM handling must not regress.'
    Assert-Match $markdownCore 'MD_FLAG_LATEXMATHSPANS' 'Math between $ signs must reach the reader as <x-equation> elements.'
    Write-TestPass 'GFM, raw-HTML, encoding, and document-size parser guards'

    try { [void]([xml]$manifestText) }
    catch { throw "LeanMark.manifest is not well-formed XML: $($_.Exception.Message)" }
    Assert-Match $manifestText 'level\s*=\s*"asInvoker"' 'LeanMark must run as the current user without elevation.'
    Assert-Match $manifestText 'PerMonitorV2' 'The application manifest must retain per-monitor DPI awareness.'
    Assert-Match $manifestText '<longPathAware[^>]*>\s*true\s*</longPathAware>' 'Long Windows paths must remain enabled.'
    Write-TestPass 'well-formed, non-elevating, DPI-aware application manifest'

    $cspMatch = [regex]::Match($html, '(?is)http-equiv\s*=\s*"Content-Security-Policy"\s+content\s*=\s*"([^"]+)"')
    Assert-True $cspMatch.Success 'reader.html must contain a CSP meta element before runtime scripts.'
    $csp = $cspMatch.Groups[1].Value
    foreach ($directive in @(
        "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
        "font-src 'self'", "img-src 'self' https://*.doc.leanmark.invalid leanmark-doc: data:",
        "connect-src 'none'", "object-src 'none'", "frame-src 'none'",
        "form-action 'none'", "base-uri 'none'"
    )) {
        Assert-True $csp.Contains($directive) "CSP directive is missing or weakened: $directive"
    }
    Assert-NotMatch $csp "script-src[^;]*(?:'unsafe-inline'|'unsafe-eval')" 'Runtime scripts must never allow unsafe-inline or unsafe-eval.'
    Assert-Match $html '<script\s+src="/reader\.js"\s+defer' 'The renderer entry script must be a bundled local file.'
    Assert-Match $html '<link\s+rel="stylesheet"\s+href="/reader\.css"' 'The stylesheet must be a bundled local file.'
    Write-TestPass 'fail-closed renderer Content Security Policy and local entry assets'

    Assert-Match $reader 'securityLevel\s*:\s*["'']strict["'']' 'Mermaid must retain strict security mode.'
    Assert-True $reader.Contains('/^d[1-9][0-9]{0,9}\.doc\.leanmark\.invalid$/') 'Document image hosts must pass the fail-closed d<N> allowlist.'
    Assert-Match $reader 'if \(!documentAssetBase\)' 'Relative images must fail closed when the host names no document origin.'
    Assert-Match $reader '(?s)window\.webkit.*messageHandlers.*leanmark' 'The shared reader must retain its WebKit bridge.'
    Assert-Match $reader 'window\.LeanMarkHost\s*=' 'WebKit hosts need one bounded native-to-reader entry point.'
    Assert-Match $reader 'Remote image blocked' 'Remote image replacement must remain explicit.'
    Assert-True $reader.Contains('^data:image\/(png|jpeg|gif|webp);base64,') 'Only the intended raster data-image allowlist may bypass local mapping.'
    Assert-Match $reader 'source\.length\s*>\s*100000' 'Individual Mermaid sources must retain their 100 KB limit.'
    Assert-Match $reader 'index\s*>?=\s*50' 'Documents must retain the 50-diagram cap.'
    Assert-Match $reader 'dataset\.renderState\s*=\s*["'']ready["'']' 'DOM tests need the explicit ready state.'
    Write-TestPass 'strict, bounded, local-only Mermaid and image preparation'

    # The window paints the theme background before the page does, so the
    # shared table in the core must match each theme's --canvas token.
    $css = Read-TextFile (Join-Path $repoRoot 'assets\reader.css')
    $palette = @{}
    foreach ($match in [regex]::Matches($css, '(--[a-z]+-\d+):\s*(#[0-9a-fA-F]{6});')) {
        $palette[$match.Groups[1].Value] = $match.Groups[2].Value.ToLowerInvariant()
    }
    foreach ($theme in @('Light', 'Dark', 'Dim', 'Dusk')) {
        $block = if ($theme -eq 'Light') {
            [regex]::Match($css, '(?ms)^:root \{(.*?)^\}')
        } else {
            [regex]::Match($css, '(?s)\n:root\[data-theme="' + $theme.ToLowerInvariant() + '"\]\s*\{(.*?)\}')
        }
        Assert-True $block.Success "reader.css has no $theme theme block."
        $canvas = [regex]::Match($block.Groups[1].Value, '--canvas:\s*([^;]+);')
        Assert-True $canvas.Success "The $theme theme does not set --canvas."
        $value = $canvas.Groups[1].Value.Trim().ToLowerInvariant()
        $reference = [regex]::Match($value, '^var\((--[a-z]+-\d+)\)$')
        if ($reference.Success) { $value = $palette[$reference.Groups[1].Value] }
        $native = [regex]::Match($markdownCore, '(?s)case Theme::' + $theme + ':\s*return \{\s*0x([0-9a-f]{2}),\s*0x([0-9a-f]{2}),\s*0x([0-9a-f]{2})\s*\}')
        Assert-True $native.Success "The core has no window background for the $theme theme."
        $nativeHex = '#' + $native.Groups[1].Value + $native.Groups[2].Value + $native.Groups[3].Value
        Assert-Equal $nativeHex $value "The $theme window background differs from its --canvas token."
    }
    Assert-True ([regex]::Matches($app, 'leanmark::core::ParseTheme\(').Count -ge 2) 'Saved and requested themes must both go through the shared parser.'
    Assert-NotMatch $app 'RGB\(14, 13, 11\)|RGB\(250, 249, 247\)|FF0E0D0B|FFFAF9F7|\{255, 14, 13, 11\}' 'Window colours must come from the shared theme table, not literals.'
    Assert-Match $app '(?s)case WM_ERASEBKGND:.{0,800}?CanvasColor\(\)' 'The window must paint the theme background before the page draws.'
    Assert-Match $app '(?s)WEBVIEW2_DEFAULT_BACKGROUND_COLOR.{0,200}?CanvasColor\(\)' 'WebView2 must start with the theme background.'
    Assert-Match $app 'leanmark::core::IsDarkTheme\(' 'The title bar must follow the shared dark-theme rule.'
    Write-TestPass 'theme window colours match the reader tokens, and settings use the shared parser'

    # Zoom is applied inside the page so the toolbar keeps its size: the
    # WebView2 zoom factor stays at 1.0 and only the saved level travels.
    $zoomCalls = [regex]::Matches($app, 'put_ZoomFactor\(([^)]*)\)')
    Assert-True ($zoomCalls.Count -ge 1) 'WebView2 must be pinned to a zoom factor of 1.0.'
    foreach ($call in $zoomCalls) {
        Assert-Equal $call.Groups[1].Value.Trim() '1.0' 'WebView2 must stay at 100%; the reader zooms the document itself.'
    }
    Assert-True $app.Contains('\"zoom\":') 'The saved zoom level must be sent to the reader.'
    # The text width is saved like the theme: read through the shared parser
    # (unknown or missing gives Narrow), written by name, and sent to the page.
    Assert-True ([regex]::Matches($app, 'L"TextWidth"').Count -ge 2) 'The text width must be both read and saved.'
    Assert-Match $app 'leanmark::core::ParseTextWidth\(' 'The saved text width must go through the shared parser.'
    Assert-Match $app 'leanmark::core::TextWidthName\(' 'The text width must be saved by its shared name.'
    Assert-True $app.Contains('\"width\":\"') 'The saved text width must be sent to the reader.'
    Assert-Match $app 'L"width\|"' 'The reader must be able to ask the host to save a width.'
    Write-TestPass 'the web view stays at 100% and the text width is saved and restored'

    # WebView2 takes file drops before the window does; the page hands the
    # dropped File objects to the host, which reads their paths.
    Assert-Match $reader '(?s)addEventListener\("drop".{0,300}?postMessageWithAdditionalObjects\(\s*"open-dropped"' 'The reader must hand dropped files to the host.'
    # Drags without files, such as a link dragged inside the page, keep the
    # browser's own handling and never reach the host.
    Assert-Match $reader '(?s)var acceptFileDrag = function \(event\) \{.{0,200}?indexOf\.call\(types, "Files"\) < 0\) \{\s*return false;\s*\}\s*event\.preventDefault\(\);' 'Only drags that carry files may be taken and handed to the host.'
    Assert-Match $reader '(?s)addEventListener\("drop", function \(event\) \{\s*if \(acceptFileDrag\(event\) &&' 'A drop must pass the file check before it reaches the host.'
    Assert-Match $app 'L"open-dropped"' 'The host must open files dropped on the window.'
    Assert-Match $app '(?s)ICoreWebView2File.{0,300}?get_Path' 'Dropped files must be opened by their full paths.'
    Assert-Match $app '(?s)DroppedPaths.{0,800}?kMaximumForwardedPaths' 'A drop must open no more files than a second launch forwards.'
    Write-TestPass 'files dropped on the window open in tabs'

    Assert-Match $app 'kAppOrigin\[\].*https://app\.leanmark\.invalid/' 'The trusted application origin changed unexpectedly.'
    Assert-Match $app 'kDocumentHostSuffix\[\].*\.doc\.leanmark\.invalid' 'The document asset origin changed unexpectedly.'
    Assert-Match $app 'COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY_CORS' 'The application virtual-host mapping must deny CORS.'
    foreach ($guard in @(
        'AddWebResourceRequestedFilter\(\s*kDocumentRequestFilter',
        'leanmark::core::IsPathWithin\(directory, candidate\)',
        'ImageContentType\(candidate\)',
        'kMaximumImageBytes',
        'X-Content-Type-Options: nosniff'
    )) { Assert-Match $app $guard "Document image requests lost a guard: $guard" }
    foreach ($guard in @(
        'put_AreDevToolsEnabled\(FALSE\)',
        'put_AreDefaultScriptDialogsEnabled\(FALSE\)',
        'add_NavigationStarting',
        'add_NewWindowRequested',
        'put_Handled\(TRUE\)',
        'add_PermissionRequested',
        'COREWEBVIEW2_PERMISSION_STATE_DENY',
        'add_DownloadStarting'
    )) { Assert-Match $app $guard "WebView2 guard is missing: $guard" }
    Assert-Match $app '(?s)add_DownloadStarting.*?put_Cancel\(TRUE\)' 'WebView2 downloads must be cancelled.'
    Assert-Match $app 'SetCurrentProcessExplicitAppUserModelID\(L"LeanMark\.Reader"\)' 'The explicit AppUserModelID must remain stable.'
    Assert-Match $app 'ShellExecuteW\(window_,\s*L"open",\s*href\.c_str\(\),\s*nullptr' 'External links must use ShellExecuteW directly, never a command shell.'
    Assert-Match $app 'Absolute local links are blocked for safety' 'Absolute local links must remain blocked.'
    Write-TestPass 'native WebView2 origin, navigation, permission, download, and link guards'

    # The optional update check (docs/update-check.md): WinHTTP delay-loaded,
    # one request with no cookie and no redirect, read up to 1 MiB, the time
    # saved before the request, no check or user values in test mode, none
    # at all in a Store install, a late answer dropped, and the version line
    # read from the executable's own version resource.
    $project = Read-TextFile (Join-Path $repoRoot 'src\LeanMark.vcxproj')
    Assert-Equal ([regex]::Matches($project, '<DelayLoadDLLs>winhttp\.dll;%\(DelayLoadDLLs\)</DelayLoadDLLs>').Count) 2 'winhttp.dll must be delay-loaded in both configurations.'
    Assert-Equal ([regex]::Matches($project, 'winhttp\.lib;delayimp\.lib;').Count) 2 'WinHTTP must link through the delay-load helper in both configurations.'
    foreach ($guard in @(
        'WINHTTP_DISABLE_COOKIES \| WINHTTP_DISABLE_REDIRECTS',
        'WinHttpOpen\(userAgent\.c_str\(\)',
        'update::kMaximumResponseBytes',
        'status == HTTP_STATUS_OK',
        'std::thread\(\[result, window, endpoint\]',
        'WINHTTP_OPTION_AUTOLOGON_POLICY, &logon',
        'GetTickCount64\(\) \+ update::kTimeoutSeconds \* 1000ull',
        'PostMessageW\(window, kUpdateFinishedMessage, 0, 0\)',
        'RulesForLaunch\(\s*false, testHook',
        'LEANMARK_TEST_DEVTOOLS_PORT"\)\.empty\(\) \|\| updateOptions\.testHook',
        'kUpdateTestStoreRoot\[\] = L"Software\\\\LeanMark-tests"',
        'leanmark::update::KeepsAnswer\(updateEnabled_, updateStartedGeneration_,',
        '\+\+updateGeneration_;',
        'leanmark::update::ShowsNotice\(updateEnabled_, updateFound_, updateDismissed_\)',
        'FindResourceW\(nullptr, MAKEINTRESOURCEW\(1\), RT_VERSION\)',
        'GetCurrentPackageFullName\(&packageNameLength, nullptr\)',
        'leanmark::update::ReleaseUrl\(\*updateFound_\)'
    )) { Assert-Match $app $guard "Update check guard is missing: $guard" }
    Assert-NotMatch $app 'GetFileVersionInfo|VerQueryValue' 'The version line must not load version.dll.'
    Assert-Match $app '(?s)ReadUpdateValues\(false\);.{0,600}?updateLastCheck_ = now;\s*if \(!SaveUpdateCheckTime\(\)\) \{\s*return;\s*\}.{0,700}?std::thread\(\[result, window, endpoint\]' 'The choice and time must be read again, and the time saved, before a request starts; no check when it cannot be saved.'
    $saveSettings = [regex]::Match($app, '(?s)void LeanMarkApp::SaveSettings\(\) \{.*?\r?\n\}').Value
    Assert-NotMatch $saveSettings 'UpdateCheck|UpdateDismissed|WriteUpdateValue' 'The general settings save must not write the update values.'
    Assert-NotMatch $app 'reinterpret_cast<std::string\*>\(lParam\)' 'A window message must not carry a heap pointer.'
    $run = [regex]::Match($app, '(?s)int LeanMarkApp::Run\(HINSTANCE instance, int showCommand\) \{.*?\r?\n\}').Value
    Assert-NotMatch $run 'DetectInstallSource|EnvironmentValue' 'Start-up asks only for the package identity.'
    Assert-Match $app '(?s)void LeanMarkApp::SendUpdate\(\) \{.{0,200}?DetectInstallSource\(\);' 'Install sources are probed when a notice is about to show.'
    Assert-Match $app '(?s)if \(leanmark::update::CheckAvailable\(installSource_\)\) \{\s*host \+= ",\\"updateCheck' 'A Store install must not be offered the update check.'
    Assert-Match $app '(?s)bool LeanMarkApp::WriteUpdateValue\(\s*const wchar_t\* name, DWORD type, const void\* data, DWORD bytes\) \{\s*if \(!leanmark::update::CheckAvailable\(installSource_\)\)' 'A Store install must not save update values.'
    Assert-Match $main 'rfind\(L"--update-check-", 0\) == 0\) \{\s*update\.testHook = true;' 'Every --update-check-* argument must put the launch in test mode.'
    Assert-Match $app '(?s)void LeanMarkApp::MaybeCheckForUpdate\(\) \{\s*if \([^{]*!firstPageShown_' 'No check may start before the first page is shown, even when the box is ticked earlier.'
    # winhttp.dll is delay-loaded by name: the request loads it from System32
    # and looks up every WinHTTP function it calls before the first call, so
    # a copy beside the executable is never loaded and a missing module or
    # function means no answer rather than an exception on the worker thread.
    $request = [regex]::Match($app, '(?s)std::optional<std::string> RequestLatestRelease\(.*?\r?\n\}').Value
    $guard = $request.IndexOf('if (!WinHttpAvailable())')
    $firstCall = $request.IndexOf('WinHttpOpen(')
    Assert-True ($guard -ge 0 -and $firstCall -gt $guard) 'The request must check WinHttpAvailable() before its first WinHTTP call.'
    $loader = [regex]::Match($app, '(?s)bool WinHttpAvailable\(\) \{.*?\r?\n\}').Value
    Assert-Match $loader 'LoadLibraryExW\(L"winhttp\.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32\)' 'winhttp.dll must be loaded from System32 only.'
    Assert-Match $loader 'GetProcAddress\(' 'The WinHTTP functions must be looked up before the first call.'
    foreach ($called in @([regex]::Matches($app, '\b(WinHttp[A-Za-z]+)\(') | ForEach-Object { $_.Groups[1].Value } | Where-Object { $_ -ne 'WinHttpAvailable' } | Sort-Object -Unique)) {
        Assert-True ($app.Contains('"' + $called + '"')) "$called must be looked up with GetProcAddress before the first WinHTTP call."
    }
    Assert-Match $app '(?s)void LeanMarkApp::SetUpdateCheck\(bool enabled\) \{.{0,700}?if \(!SaveUpdateCheck\(\)\) \{.{0,200}?ReadUpdateValues\(false\);.{0,300}?PostJson\(' 'When the choice cannot be saved, the stored choice must be read back and sent to the page.'
    Write-TestPass 'optional update check: delay-loaded WinHTTP, one bounded request, test mode, no Store check'

    Assert-Match $main 'CommandLineToArgvW' 'Windows command lines must use the system parser.'
    Assert-Match $main 'argument\s*==\s*L"--"' 'The option terminator must be supported for dash-prefixed file names.'
    # The one other process a launch may start is its own detached copy, for
    # a caller that would wait, and that copy holds none of the caller's handles.
    Assert-Equal ([regex]::Matches($main, 'CreateProcessW\(').Count) 1 'Extra documents must open as tabs, not as more reader processes.'
    Assert-Match $main 'CreateProcessW\(executable\.c_str\(\), commandLine\.data\(\), nullptr, nullptr,\s*FALSE,' 'The detached copy must not inherit the caller''s handles.'
    Assert-Match $main 'CreateMutexW' 'A second launch must find the running reader through its mutex.'
    Assert-Match $main 'QueryFullProcessImageNameW' 'Forwarding must stay within the same executable path.'
    Assert-Match $main 'AllowSetForegroundWindow' 'The forwarding launch must pass on its right to take the foreground.'
    Assert-Match $main 'WM_COPYDATA' 'Documents must be forwarded with WM_COPYDATA.'
    Assert-Match $app 'data->dwData != kOpenDocumentsCopyData' 'Forwarded requests must carry the LeanMark marker.'
    Assert-Match $app 'kMaximumForwardedPaths' 'Forwarded requests must be bounded.'
    Write-TestPass 'command-line parsing and single-window forwarding of later launches'

    Assert-Match $app '--disable-gpu --disable-software-rasterizer' 'GPU rasterization must stay off; the GPU process is the largest avoidable memory cost.'
    Assert-Match $app '--enable-features=NetworkServiceInProcess2' 'The network service must stay in the browser process; the CSP leaves it no web traffic.'
    Assert-Match $app 'put_EnableTrackingPrevention\(FALSE\)' 'Tracking prevention must stay off; the reader loads no third-party content.'
    Assert-Match $app 'put_IsReputationCheckingRequired\(FALSE\)' 'SmartScreen checks must stay off; the reader blocks downloads and web navigation.'
    Assert-Match $app 'bool stale = !SameStamp\(current, tab->loaded\)' 'Section copy must refuse a file that changed after it was shown.'
    Assert-Match $app 'section\.headingCount != static_cast<std::size_t>\(headingCount\)' 'Section copy must refuse when the page and the file disagree on headings.'
    Assert-Match $app 'put_MemoryUsageTargetLevel' 'A minimized reader must ask WebView2 to trim memory.'
    Assert-Match $app 'TrySuspend' 'A minimized reader must suspend its renderer.'
    Assert-Match $app 'ExtractSection\(bytes, headingIndex\)' 'Section copy must come from the file through the shared parser.'
    Assert-Match $app 'SetClipboardData\(CF_UNICODETEXT' 'Section copy must write Unicode text to the clipboard.'
    Assert-Match $app '\\"copyText\\":true' 'The host must offer code copy to the page.'
    Assert-Match $app 'copy-text\|' 'The host must handle code copy requests.'
    Write-TestPass 'memory limits, minimized suspension, and source-accurate section copy'

    Assert-Match $installer '\$ProgId\s*=\s*''LeanMark\.Markdown''' 'Installer ProgID is missing or inconsistent.'
    Assert-Match $installer '\$Capabilities\s*=\s*''Software\\LeanMark\\Capabilities''' 'Installer capabilities path is missing.'
    Assert-Match $installer "LocalApplicationData" 'Installation must target the current user LocalAppData.'
    Assert-Match $installer "'\.md',\s*'\.markdown',\s*'\.mdown',\s*'\.mkd'" 'Installer extension coverage differs from the reader.'
    Assert-Match $installer 'OpenWithProgids' 'Installer must register Open With candidacy.'
    Assert-Match $installer 'RegisteredApplications' 'Installer must register Default Apps capabilities.'
    Assert-Match $installer 'MultiSelectModel' 'Installer must declare an explicit Shell multi-select model.'
    Assert-Match $installer 'Document' 'The v1 Shell multi-select model must be Document.'
    Assert-Match $installer 'SHChangeNotify|SHCNE_ASSOCCHANGED' 'Installer must notify Explorer after association changes.'
    Assert-Match $installer 'registeredAppUser=LeanMark' 'Installer must deep-link to the per-user Default Apps page.'
    Assert-Match $installer '\$OpenCommand\s*=.*'' -- ''' 'File associations must preserve the option terminator.'
    Assert-Match $installer 'function\s+Ensure-RegKey' 'Installer must preserve existing registry keys and values.'
    Assert-Match $installer '(?s)\$OpenWith\s*=.*?Ensure-RegKey\s+\$OpenWith' 'Shared Open With keys must be opened without recreating them.'
    Assert-Match $installer '(?s)\$State\s*=.*?Ensure-RegKey\s+\$State' 'Rollback state must survive registration of every extension.'
    Assert-True (
        $installer.IndexOf('function Set-RegString', [StringComparison]::Ordinal) -lt
        $installer.IndexOf('Set-RegString $AppKey', [StringComparison]::Ordinal)
    ) 'Set-RegString must be defined before top-level registration begins.'
    Assert-NotMatch $installer '(?i)HKLM:|HKEY_LOCAL_MACHINE|SetUserFTA|\bDISM\b|\bftype\b|\bassoc(?:\.exe)?\b' 'The per-user installer contains a machine-wide or unsupported association mechanism.'

    # UserChoice is protected by Windows. Allow only its declaration and a
    # read-only Test-Path consent check anywhere in the installer.
    $userChoiceLines = @($installer -split "`r?`n" | Where-Object {
        $_ -match '\$UserChoice' -and $_.TrimStart() -notmatch '^#'
    })
    Assert-True ($userChoiceLines.Count -gt 0) 'Installer must explicitly document/check the protected UserChoice boundary.'
    foreach ($line in $userChoiceLines) {
        Assert-Match $line '^\s*\$UserChoice\s*=|Test-Path\s+-LiteralPath\s+\$UserChoice' "UserChoice may only be declared or queried, never mutated: $line"
    }
    Assert-NotMatch $uninstaller '(?i)HKLM:|HKEY_LOCAL_MACHINE|SetUserFTA|Explorer\\FileExts\\[^\r\n]*UserChoice' 'The uninstaller contains a machine-wide or protected UserChoice operation.'
    Assert-Match $uninstaller 'Remove only LeanMark''s value from the shared OpenWithProgids key' 'Shared OpenWith cleanup must remain value-scoped.'
    Assert-Match $uninstaller 'Resolve-OwnedFile' 'Uninstall file deletion must pass through the owned-path resolver.'
    Assert-Match $uninstaller 'ReparsePoint' 'Uninstall must reject reparse-point traversal.'
    Assert-Match $uninstaller '(?s)schemaVersion.*applicationId.*InstallDir' 'The uninstall manifest must be identity and location checked.'
    Assert-NotMatch $uninstaller '(?im)^\s*Remove-Item[^\r\n]*\$InstallDir[^\r\n]*-Recurse|^\s*Remove-Item[^\r\n]*-Recurse[^\r\n]*\$InstallDir' 'Uninstall must never recursively delete the install directory.'

    # PowerShell's parser treats Add-Type source as an opaque string. Compile each
    # embedded C# block so malformed DllImport declarations fail before install.
    foreach ($scriptCase in @(
        [pscustomobject]@{ Name = 'installer'; Text = $installer },
        [pscustomobject]@{ Name = 'uninstaller'; Text = $uninstaller }
    )) {
        $blocks = [regex]::Matches($scriptCase.Text, "(?s)Add-Type\s+-TypeDefinition\s+@'\s*(.*?)\s*'@")
        Assert-True ($blocks.Count -ge 1) "$($scriptCase.Name) must contain its Shell notification Add-Type block."
        foreach ($block in $blocks) {
            try { Add-Type -TypeDefinition $block.Groups[1].Value -ErrorAction Stop }
            catch { throw ("Embedded C# in {0} does not compile: {1}" -f $scriptCase.Name, $_.Exception.Message) }
        }
    }
    foreach ($script in @($installer, $uninstaller)) {
        Assert-Match $script '(?s)function Stop-InstalledLeanMark.*CloseMainWindow.*WaitForExit' 'Setup must close a running LeanMark before replacing or removing it.'
    }
    Assert-Match $installer 'Stop-InstalledLeanMark\r?\n\$Payload' 'The installer must close LeanMark before copying files.'
    Assert-True ($uninstaller.IndexOf('Stop-InstalledLeanMark', $uninstaller.IndexOf('function Stop-InstalledLeanMark') + 30) -lt
        $uninstaller.IndexOf('Remove-ItemProperty')) 'The uninstaller must close LeanMark before changing anything.'
    Assert-Match $installer '(?s)foreach \(\$Name in \$OwnedFiles\) \{\s*Unblock-File' 'The installed copy must not keep the internet zone mark of a downloaded package.'
    Write-TestPass 'per-user installer and bounded, consent-preserving uninstaller invariants'
}

function Test-Distribution {
    Assert-True (Test-Path -LiteralPath $resolvedDist -PathType Container) "Distribution is missing: $resolvedDist. Run scripts\build.ps1 first."
    $required = @(
        'LeanMark.exe', 'WebView2Loader.dll',
        'assets\reader.html', 'assets\reader.css', 'assets\reader.js',
        'assets\vendor\mermaid.min.js',
        'assets\vendor\katex\katex.min.js', 'assets\vendor\katex\katex.min.css',
        'assets\vendor\highlight\highlight.min.js',
        'assets\fonts\ibm-plex-sans-latin-400-normal.woff2',
        'assets\fonts\ibm-plex-sans-latin-500-normal.woff2',
        'assets\fonts\ibm-plex-sans-latin-600-normal.woff2',
        'assets\fonts\ibm-plex-serif-latin-600-normal.woff2',
        'assets\fonts\ibm-plex-mono-latin-400-normal.woff2',
        'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md'
    )
    foreach ($relative in $required) {
        $path = Join-Path $resolvedDist $relative
        Assert-True (Test-Path -LiteralPath $path -PathType Leaf) "Required distribution file is missing: $relative"
        Assert-True ((Get-Item -LiteralPath $path).Length -gt 0) "Distribution file is empty: $relative"
    }
    # The KaTeX and highlight.js files staged here must be exactly the list the
    # Linux and macOS hosts allow, or math and code colours would load on
    # Windows and fail on those hosts.
    $core = Read-TextFile (Join-Path $repoRoot 'src\core\MarkdownCore.cpp')
    $allowed = @([regex]::Matches($core, '"(vendor/(?:katex|highlight)/[^"]+)"') | ForEach-Object { $_.Groups[1].Value } | Sort-Object)
    $assetsRoot = Join-Path $resolvedDist 'assets'
    $staged = @(foreach ($folder in 'vendor\katex', 'vendor\highlight') {
        Get-ChildItem -LiteralPath (Join-Path $assetsRoot $folder) -Recurse -File | ForEach-Object {
            $_.FullName.Substring($assetsRoot.Length + 1).Replace('\', '/')
        }
    }) | Sort-Object
    Assert-Equal $allowed.Count 23 'MarkdownCore.cpp should list the KaTeX script, stylesheet and 20 fonts, and highlight.js.'
    Assert-Equal ($staged -join ',') ($allowed -join ',') 'Staged KaTeX and highlight.js files must match LazyAssetPaths() in MarkdownCore.cpp.'
    Assert-True (Test-PeHeader (Join-Path $resolvedDist 'LeanMark.exe')) 'LeanMark.exe does not have a PE MZ header.'
    Assert-True (Test-PeHeader (Join-Path $resolvedDist 'WebView2Loader.dll')) 'WebView2Loader.dll does not have a PE MZ header.'

    $files = @(Get-ChildItem -LiteralPath $resolvedDist -Recurse -File)
    $bytes = [int64](($files | Measure-Object -Property Length -Sum).Sum)
    Assert-True ($bytes -le $MaxDistributionMiB * 1MB) ("Distribution is {0:N2} MiB, over the {1:N2} MiB gate." -f ($bytes / 1MB), $MaxDistributionMiB)
    $forbidden = @($files | Where-Object {
        $_.Extension -in @('.pdb', '.obj', '.lib', '.exp', '.ilk', '.map') -or
        $_.FullName -match '[\\/]node_modules[\\/]'
    })
    $forbiddenNames = @($forbidden | ForEach-Object { $_.FullName }) -join ', '
    Assert-Equal $forbidden.Count 0 ('Developer/build artifacts leaked into dist: ' + $forbiddenNames)

    foreach ($entryAsset in @('reader.html', 'reader.css', 'reader.js')) {
        $source = Join-Path (Join-Path $repoRoot 'assets') $entryAsset
        $staged = Join-Path (Join-Path $resolvedDist 'assets') $entryAsset
        Assert-Equal (Read-TextFile $staged) (Read-TextFile $source) "Staged $entryAsset differs from its audited source."
    }
    $css = Read-TextFile (Join-Path $resolvedDist 'assets\reader.css')
    foreach ($match in [regex]::Matches($css, 'url\(\s*["'']?([^\)"'']+)["'']?\s*\)')) {
        $reference = $match.Groups[1].Value.Trim()
        if ($reference -match '^(?:data:|https?:|/)') { continue }
        Assert-True (Test-Path -LiteralPath (Join-Path (Join-Path $resolvedDist 'assets') $reference) -PathType Leaf) "CSS asset reference is missing from dist: $reference"
    }
    Write-TestPass ("complete, clean distribution ({0} files, {1:N2} MiB)" -f $files.Count, ($bytes / 1MB))
}

function Assert-RegistryString {
    param([string]$SubKey, [string]$Name, [string]$Expected)
    $state = Get-RegistryValueState -Hive CurrentUser -SubKey $SubKey -Name $Name
    $displayName = if ($Name) { $Name } else { '(Default)' }
    Assert-True $state.Exists "Registry value is missing: HKCU\$SubKey [$displayName]"
    Assert-Equal ([string]$state.Value) $Expected "Registry value differs: HKCU\$SubKey [$displayName]."
}

function Test-InstalledRegistry {
    $localData = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
    $installedExe = [System.IO.Path]::GetFullPath((Join-Path $localData 'Programs\LeanMark\LeanMark.exe'))
    Assert-True (Test-Path -LiteralPath $installedExe -PathType Leaf) "Installed executable is missing: $installedExe"

    $progId = 'LeanMark.Markdown'
    $progKey = 'Software\Classes\LeanMark.Markdown'
    Assert-RegistryString $progKey '' 'Markdown Document'
    Assert-RegistryString ($progKey + '\shell\open') 'MultiSelectModel' 'Document'
    Assert-RegistryString ($progKey + '\shell\open\command') '' ('"{0}" -- "%1"' -f $installedExe)
    $icon = Get-RegistryValueState -Hive CurrentUser -SubKey ($progKey + '\DefaultIcon') -Name ''
    Assert-True $icon.Exists 'LeanMark DefaultIcon is not registered.'
    Assert-True ([string]$icon.Value).Contains($installedExe) 'LeanMark DefaultIcon does not point at the installed executable.'

    Assert-RegistryString 'Software\RegisteredApplications' 'LeanMark' 'Software\LeanMark\Capabilities'
    Assert-RegistryString 'Software\LeanMark\Capabilities' 'ApplicationName' 'LeanMark'
    $description = Get-RegistryValueState -Hive CurrentUser -SubKey 'Software\LeanMark\Capabilities' -Name 'ApplicationDescription'
    Assert-True ($description.Exists -and -not [string]::IsNullOrWhiteSpace([string]$description.Value)) 'Default Apps registration needs a non-empty description.'

    foreach ($extension in @('.md', '.markdown', '.mdown', '.mkd')) {
        Assert-RegistryString 'Software\LeanMark\Capabilities\FileAssociations' $extension $progId
        $openWith = Get-RegistryValueState -Hive CurrentUser -SubKey ("Software\Classes\{0}\OpenWithProgids" -f $extension) -Name $progId
        Assert-True $openWith.Exists "Open With registration is missing for $extension."
        $supported = Get-RegistryValueState -Hive CurrentUser -SubKey 'Software\Classes\Applications\LeanMark.exe\SupportedTypes' -Name $extension
        Assert-True $supported.Exists "Applications\LeanMark.exe SupportedTypes is missing $extension."
    }
    Assert-RegistryString 'Software\Classes\Applications\LeanMark.exe\shell\open\command' '' ('"{0}" -- "%1"' -f $installedExe)

    foreach ($machineKey in @('Software\LeanMark', 'Software\Classes\LeanMark.Markdown')) {
        $state = Get-RegistryValueState -Hive LocalMachine -SubKey $machineKey -Name ''
        Assert-True (-not $state.KeyExists) "Per-user install unexpectedly created HKLM\$machineKey."
    }

    $choice = Get-RegistryValueState -Hive CurrentUser -SubKey 'Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.md\UserChoice' -Name 'ProgId'
    if ($choice.Exists) { Write-TestNote ("Windows .md UserChoice is {0}; this test never changes it." -f $choice.Value) }
    else { Write-TestNote 'Windows has no explicit .md UserChoice; this test never creates one.' }

    if ($RequireDefaultAssociation) {
        $effective = Resolve-EffectiveAssociationExecutable -Extension '.md'
        Assert-True (-not [string]::IsNullOrWhiteSpace($effective)) 'Windows did not resolve an effective executable for .md.'
        Assert-Equal ([System.IO.Path]::GetFullPath($effective)) $installedExe 'LeanMark is registered but is not the effective .md default.'
        Write-TestPass 'user-consented effective .md association resolves to LeanMark'
    }
    Write-TestPass 'per-user installed registry state (read-only verification)'
}

function Test-RuntimeWindow {
    $exe = Join-Path $resolvedDist 'LeanMark.exe'
    $showcase = Join-Path $testsRoot 'fixtures\showcase.md'
    $linked = Join-Path $testsRoot 'fixtures\linked-document.md'

    $single = Start-LeanMarkProcess -ExePath $exe -DocumentPaths @($showcase)
    try {
        $window = Wait-LeanMarkWindow -Process $single
        Assert-Equal (Get-LeanMarkWindowClass $window) 'LeanMark.Reader.Window' 'Unexpected main-window class.'
        $single.Refresh()
        Assert-Match $single.MainWindowTitle 'showcase\.md.*LeanMark' 'The document window title does not identify the opened file.'
        Start-Sleep -Milliseconds 750
        $descendants = @(Get-LeanMarkProcessTreeIds -RootProcessId $single.Id)
        Assert-True ($descendants.Count -ge 2) 'No WebView2 descendant process appeared for the document window.'
        Write-TestPass 'built executable launch, visible native window, title, and WebView2 process tree'
    } finally {
        Stop-LeanMarkTestProcessTree -RootProcess $single
    }

    $multi = Start-LeanMarkProcess -ExePath $exe -DocumentPaths @($showcase, $linked)
    try {
        [void](Wait-LeanMarkWindow -Process $multi)
        # Both files open as tabs of one window, and the last one is shown.
        Wait-LeanMarkTitle -Process $multi -Pattern 'linked-document\.md.*LeanMark'
        Assert-Equal @(Get-LeanMarkHosts -ExePath $exe).Count 1 'A two-path launch must open one window, not one process per file.'

        # A later launch hands its file to that window and exits. The file is
        # already open, so its existing tab comes forward instead of a copy.
        $forwarder = Start-LeanMarkProcess -ExePath $exe -DocumentPaths @($showcase)
        Assert-True ($forwarder.WaitForExit(15000)) 'A later launch did not exit after handing over its file.'
        Assert-Equal $forwarder.ExitCode 0 'A forwarding launch must exit cleanly.'
        Wait-LeanMarkTitle -Process $multi -Pattern 'showcase\.md.*LeanMark'
        Assert-Equal @(Get-LeanMarkHosts -ExePath $exe).Count 1 'A later launch must not leave a second reader running.'
        Write-TestPass 'multi-file and later launches share one window as tabs'
    } finally {
        Stop-LeanMarkTestProcessTree -RootProcess $multi
    }

    # `leanmark FILE` from Git Bash, a script or an AI agent: the caller hands
    # over its standard handles, waits for the process and reads its output
    # to the end. It must get both back at once while the reader keeps
    # running, and a second call must reach the same window as a tab.
    $readers = @()
    try {
        foreach ($document in @($showcase, $linked)) {
            $start = [System.Diagnostics.ProcessStartInfo]::new($exe)
            $start.Arguments = ('--update-check-store=launch-{0} -- "{1}"' -f $PID, $document)
            $start.UseShellExecute = $false
            $start.RedirectStandardOutput = $true
            $start.RedirectStandardError = $true
            $clock = [System.Diagnostics.Stopwatch]::StartNew()
            $caller = [System.Diagnostics.Process]::Start($start)
            $output = $caller.StandardOutput.ReadToEndAsync()
            $errors = $caller.StandardError.ReadToEndAsync()
            Assert-True ($caller.WaitForExit(5000)) 'A launch from a caller that waits must return at once.'
            Assert-True ($output.Wait(5000) -and $errors.Wait(5000)) 'A launch must not keep the caller''s output pipe open.'
            Assert-Equal $caller.ExitCode 0 'A launch from a caller that waits must exit cleanly.'
            Write-TestNote ('the caller got its prompt back after {0} ms' -f $clock.ElapsedMilliseconds)
            $deadline = [DateTime]::UtcNow.AddSeconds(15)
            do {
                $readers = @(Get-LeanMarkHosts -ExePath $exe)
                if ($readers.Count -ge 1) { break }
                Start-Sleep -Milliseconds 100
            } while ([DateTime]::UtcNow -lt $deadline)
            Assert-Equal $readers.Count 1 'One reader must keep running after the caller has its prompt back.'
            $pattern = [regex]::Escape([System.IO.Path]::GetFileName($document)) + '.*LeanMark'
            Wait-LeanMarkTitle -Process $readers[0] -Pattern $pattern
        }
        Write-TestPass 'a launch from a waiting caller returns at once and later launches reach the same window'
    } finally {
        # After a failure the reader may be the caller itself, still holding
        # this script's pipes, so every reader of this build is stopped.
        foreach ($reader in @(Get-LeanMarkHosts -ExePath $exe)) { Stop-LeanMarkTestProcessTree -RootProcess $reader }
    }

    # A Scoop shim waits for the program it starts and, run from PowerShell or
    # cmd, hands over no handles. The shim is told by the <name>.shim file
    # beside it. Here a copy of cmd.exe with such a file stands in for the
    # shim; `start /wait` waits for LeanMark as the shim does.
    $shimFolder = Join-Path ([System.IO.Path]::GetTempPath()) ('leanmark-shim-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $shimFolder | Out-Null
    $readers = @()
    try {
        $shim = Join-Path $shimFolder 'leanmark.exe'
        Copy-Item -LiteralPath (Join-Path $env:SystemRoot 'System32\cmd.exe') -Destination $shim
        [System.IO.File]::WriteAllText((Join-Path $shimFolder 'leanmark.shim'), ('path = "{0}"' -f $exe))
        $start = [System.Diagnostics.ProcessStartInfo]::new($shim)
        $start.Arguments = ('/d /c start "" /wait "{0}" --update-check-store=launch-{1} -- "{2}"' -f $exe, $PID, $showcase)
        $start.UseShellExecute = $false
        $start.CreateNoWindow = $true
        $caller = [System.Diagnostics.Process]::Start($start)
        Assert-True ($caller.WaitForExit(5000)) 'A launch through a Scoop shim must return at once.'
        $deadline = [DateTime]::UtcNow.AddSeconds(15)
        do {
            $readers = @(Get-LeanMarkHosts -ExePath $exe)
            if ($readers.Count -ge 1) { break }
            Start-Sleep -Milliseconds 100
        } while ([DateTime]::UtcNow -lt $deadline)
        Assert-Equal $readers.Count 1 'The reader must keep running after the shim returns.'
        Write-TestPass 'a launch through a Scoop shim returns at once'
    } finally {
        if ($caller -and -not $caller.HasExited) { $caller.Kill() }
        foreach ($reader in @(Get-LeanMarkHosts -ExePath $exe)) { Stop-LeanMarkTestProcessTree -RootProcess $reader }
        Remove-Item -LiteralPath $shimFolder -Recurse -Force -ErrorAction SilentlyContinue
    }
}

function Get-LeanMarkHosts {
    param([Parameter(Mandatory = $true)][string]$ExePath)
    $resolved = [System.IO.Path]::GetFullPath($ExePath)
    @(Get-Process LeanMark -ErrorAction SilentlyContinue | Where-Object {
        try { $_.MainModule.FileName -ieq $resolved } catch { $false }
    })
}

function Wait-LeanMarkTitle {
    param(
        [Parameter(Mandatory = $true)][System.Diagnostics.Process]$Process,
        [Parameter(Mandatory = $true)][string]$Pattern,
        [int]$TimeoutSeconds = 15
    )
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    do {
        $Process.Refresh()
        if ($Process.MainWindowTitle -match $Pattern) { return }
        Start-Sleep -Milliseconds 100
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "The LeanMark window title did not match '$Pattern'; it is '$($Process.MainWindowTitle)'."
}

try {
    Write-TestNote "Repository: $repoRoot"
    Write-TestNote "Distribution: $resolvedDist"
    Test-StaticInvariants
    Test-Distribution

    if ($RequireDefaultAssociation -and -not $Registry) {
        throw '-RequireDefaultAssociation requires -Registry.'
    }
    if ($Registry) { Test-InstalledRegistry }
    else { Write-TestNote 'Registry checks skipped. Add -Registry after running the per-user installer.' }

    if ($Runtime -or $Dom) { Test-RuntimeWindow }
    else { Write-TestNote 'Window launch checks skipped. Add -Runtime to opt in.' }

    if ($Dom) {
        & (Join-Path $testsRoot 'Invoke-DomSmoke.ps1') -ExePath (Join-Path $resolvedDist 'LeanMark.exe')
    } else {
        Write-TestNote 'WebView/CDP DOM checks skipped. Add -Dom to opt in.'
    }
    Write-Host 'LeanMark verification completed successfully.' -ForegroundColor Green
} catch {
    Write-Error ("LeanMark verification failed: {0}" -f $_.Exception.Message)
    exit 1
}
