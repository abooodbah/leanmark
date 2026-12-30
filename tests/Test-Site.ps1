[CmdletBinding()]
param(
    [string]$SitePath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$testsRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
$repoRoot = [System.IO.Path]::GetFullPath((Split-Path -Parent $testsRoot))
if ([string]::IsNullOrWhiteSpace($SitePath)) {
    $SitePath = Join-Path $repoRoot 'site'
}
$resolvedSite = [System.IO.Path]::GetFullPath($SitePath)
Import-Module (Join-Path $testsRoot 'TestSupport.psm1') -Force

function Get-PngDimensions {
    param([Parameter(Mandatory = $true)][string]$Path)

    $bytes = [System.IO.File]::ReadAllBytes($Path)
    Assert-True ($bytes.Length -ge 24) "PNG is too short: $Path"
    $signature = [byte[]](137, 80, 78, 71, 13, 10, 26, 10)
    for ($index = 0; $index -lt $signature.Length; $index++) {
        Assert-Equal $bytes[$index] $signature[$index] "Invalid PNG signature: $Path"
    }
    $width = [uint32][System.Net.IPAddress]::NetworkToHostOrder(
        [System.BitConverter]::ToInt32($bytes, 16))
    $height = [uint32][System.Net.IPAddress]::NetworkToHostOrder(
        [System.BitConverter]::ToInt32($bytes, 20))
    [pscustomobject]@{ Width = $width; Height = $height }
}

Assert-True (Test-Path -LiteralPath $resolvedSite -PathType Container) "Site directory is missing: $resolvedSite"

$requiredFiles = @(
    'index.html',
    'styles.css',
    'robots.txt',
    'sitemap.xml',
    'site.webmanifest',
    '.nojekyll',
    'assets/leanmark-icon.png',
    'assets/leanmark-window.png',
    'assets/leanmark-diagram-viewer.png',
    'assets/social-preview.png',
    'assets/fonts/ibm-plex-mono-latin-400-normal.woff2',
    'assets/fonts/ibm-plex-sans-latin-400-normal.woff2',
    'assets/fonts/ibm-plex-sans-latin-500-normal.woff2',
    'assets/fonts/ibm-plex-sans-latin-600-normal.woff2',
    'assets/fonts/ibm-plex-serif-latin-600-normal.woff2'
)
foreach ($relativePath in $requiredFiles) {
    $path = Join-Path $resolvedSite $relativePath
    Assert-True (Test-Path -LiteralPath $path -PathType Leaf) "Required site file is missing: $relativePath"
    if ($relativePath -ne '.nojekyll') {
        Assert-True ((Get-Item -LiteralPath $path).Length -gt 0) "Required site file is empty: $relativePath"
    }
}
Write-TestPass 'complete, self-contained GitHub Pages payload'

$html = Read-TextFile (Join-Path $resolvedSite 'index.html')
$css = Read-TextFile (Join-Path $resolvedSite 'styles.css')
$package = Get-Content -LiteralPath (Join-Path $repoRoot 'package.json') -Raw |
    ConvertFrom-Json
$version = [string]$package.version

Assert-Match $html '<html\s+lang="en">' 'The page language must remain explicit.'
Assert-Equal ([regex]::Matches($html, '(?is)<h1(?:\s|>)').Count) 1 'The landing page must have exactly one H1.'
Assert-Match $html '<a\s+class="skip-link"\s+href="#main-content">' 'A keyboard skip link must remain the first navigation aid.'
Assert-Match $html '<main\s+id="main-content">' 'The skip link target must remain a semantic main element.'
Assert-Match $html '<meta\s+name="viewport"' 'The responsive viewport meta element is missing.'
Assert-Match $html '<link\s+rel="canonical"\s+href="https://abooodbah\.github\.io/leanmark/"' 'The canonical Pages URL is missing or inconsistent.'
Assert-Match $html '<meta\s+property="og:image"\s+content="https://abooodbah\.github\.io/leanmark/assets/social-preview\.png"' 'The public social preview URL is missing.'
Assert-Match $html ([regex]::Escape(('v{0}' -f $version))) 'The landing-page version does not match package.json.'
Assert-Match $html 'https://github\.com/abooodbah/leanmark/releases/latest' 'The landing-page release CTA must resolve across platforms.'
Assert-Match $html '<a href="https://apps\.microsoft\.com/detail/9MSS4WKJ22ZV">Microsoft Store</a>' 'The install section must link the Microsoft Store listing.'
Assert-Match $html '<code>winget install --id 9MSS4WKJ22ZV --source msstore</code>' 'The install section must give the Microsoft Store winget command.'
foreach ($platform in @('Windows', 'Linux', 'macOS')) {
    Assert-Match $html $platform ("The landing page does not name the {0} release." -f $platform)
}
Assert-Match $html '"operatingSystem":\s*"[^"]*macOS 12 or later"' 'Structured platform metadata must match the macOS 12 deployment target.'
Assert-Match $html '(?i)macOS\s+(?:Universal 2\s+)?preview' 'The credential-free macOS artifact must remain visibly labeled as a preview.'
Assert-Match $html 'does not establish publisher\s+identity' 'Checksum copy must not imply publisher authentication.'
Assert-Match $html '<section class="section section-muted" id="privacy">' 'The privacy policy section must keep its #privacy anchor.'
Assert-Match $html '<h2>Privacy policy</h2>' 'The landing page must keep its privacy policy.'
Assert-Match $html '<a href="#privacy">Privacy policy</a>' 'The footer must link to the privacy policy.'
Assert-Match $html 'will not transfer any information to other networked\s+systems unless specifically requested by the user or the person\s+installing or operating it\.' 'The privacy statement is missing or changed.'
Assert-NotMatch $html '(?i)signpath' 'The SignPath Foundation application was declined; the page must not claim SignPath signing.'
Assert-Match $html '<img[^>]+leanmark-window\.png[^>]+alt="LeanMark displaying' 'The real product screenshot must retain meaningful alternative text.'
Assert-NotMatch $html '(?i)javascript\s*:' 'The static site must not contain javascript: URLs.'
Assert-NotMatch $html '(?is)<script[^>]+\bsrc\s*=' 'The static landing page must not execute external or bundled JavaScript.'
Assert-NotMatch $html ([char]0xFFFD) 'The page contains a Unicode replacement character.'
Assert-Match $html '<h1>[^<]*Markdown viewer[^<]*</h1>' 'The H1 must say what LeanMark is in search words.'
Assert-Match $html '<section class="section section-muted" id="faq" aria-labelledby="faq-heading">' 'The visible FAQ section is missing.'
Assert-Match $html 'href="https://abooodbah\.github\.io/"' 'The page must link the Lean Apps hub.'
Assert-Match $html 'href="https://abooodbah\.github\.io/leandoc/"' 'The page must link the LeanDoc site.'
Assert-Match $html 'href="https://abooodbah\.github\.io/leanrows/"' 'The page must link the LeanRows site.'
$jsonLd = [regex]::Match($html, '(?s)<script\s+type="application/ld\+json">\s*(.*?)\s*</script>')
Assert-True $jsonLd.Success 'SoftwareApplication JSON-LD is missing.'
$structured = $jsonLd.Groups[1].Value | ConvertFrom-Json
Assert-Equal ([string]$structured.'@type') 'SoftwareApplication' 'JSON-LD must describe a SoftwareApplication.'
Assert-Equal ([string]$structured.softwareVersion) $version 'JSON-LD softwareVersion must match package.json.'
Assert-Equal ([string]$structured.offers.price) '0' 'JSON-LD must offer LeanMark at price 0.'
Assert-Equal ([string]$structured.author.name) 'Abdulfatah Bahbouh' 'JSON-LD must name the author.'
function Get-JsonProperty {
    param($Object, [string]$Name)
    $property = $Object.PSObject.Properties[$Name]
    if ($null -eq $property) { return $null }
    $property.Value
}
Assert-Equal ([string](Get-JsonProperty $structured.author 'url')) 'https://abooodbah.github.io/' 'JSON-LD author must link the Lean Apps page.'
# codeRepository belongs to SoftwareSourceCode, not SoftwareApplication; the
# repository and the package listings go in sameAs instead.
Assert-True ($null -eq $structured.PSObject.Properties['codeRepository']) 'JSON-LD must not use codeRepository on a SoftwareApplication.'
# There are no real ratings or reviews; never claim any.
Assert-NotMatch $jsonLd.Groups[1].Value '(?i)aggregateRating|"review' 'JSON-LD must not carry ratings or reviews.'
$sameAs = @(Get-JsonProperty $structured 'sameAs' | ForEach-Object { [string]$_ })
foreach ($listing in @(
        'https://github.com/abooodbah/leanmark',
        'https://apps.microsoft.com/detail/9MSS4WKJ22ZV',
        'https://github.com/microsoft/winget-pkgs/tree/master/manifests/a/abooodbah/LeanMark',
        'https://community.chocolatey.org/packages/leanmark',
        'https://github.com/abooodbah/homebrew-tap')) {
    Assert-True ($sameAs -contains $listing) "JSON-LD sameAs is missing $listing"
}
Assert-Equal ([string](Get-JsonProperty $structured 'screenshot')) 'https://abooodbah.github.io/leanmark/assets/leanmark-window.png' 'JSON-LD screenshot must be the real product screenshot on the page.'
Assert-Equal ([string](Get-JsonProperty $structured 'image')) 'https://abooodbah.github.io/leanmark/assets/social-preview.png' 'JSON-LD image must be the social preview.'
Assert-Match $html '<link\s+rel="alternate"\s+type="application/atom\+xml"\s+title="LeanMark releases"\s+href="https://github\.com/abooodbah/leanmark/releases\.atom">' 'The page must point feed readers to the releases feed.'
Assert-Match $html '<code>scoop install lean/leanmark</code>' 'The install section must give the Scoop command.'
Assert-Match $html '<code>brew install --cask abooodbah/tap/leanmark</code>' 'The install section must give the Homebrew command.'
Assert-Match $html 'href="open-md-files-on-windows/"' 'The landing page must link the task page.'
Assert-Match $html 'href="view-mermaid-diagrams-offline/"' 'The landing page must link the Mermaid page.'
Assert-NotMatch $html '(?i)\bnative hosts\b' 'LeanMark uses the system web view; the hero must not call it native.'
Assert-Match $html 'href="for-it/"' 'The landing page must link the For IT page.'
# The download size of each package, beside both download button groups. The
# sizes are GitHub's byte counts for the v0.13.1 assets in decimal megabytes,
# rounded to one decimal place.
foreach ($sizeLabel in @(
        'Windows ZIP, 1.9 MB',
        'Linux .deb, 1.4 MB',
        'Linux AppImage, 2.6 MB',
        'macOS preview ZIP, 1.8 MB')) {
    Assert-Equal ([regex]::Matches($html, [regex]::Escape($sizeLabel)).Count) 2 ("Both download button groups must show '{0}'." -f $sizeLabel)
}
Write-TestPass 'semantic metadata, release CTA, and script-free markup'

# The task page: one plain-HTML page that answers "how do I open .md files on
# Windows" with every real option, LeanMark being one of them.
$taskRelative = 'open-md-files-on-windows/index.html'
$taskPath = Join-Path $resolvedSite $taskRelative
Assert-True (Test-Path -LiteralPath $taskPath -PathType Leaf) "Task page is missing: $taskRelative"
$taskHtml = Read-TextFile $taskPath
Assert-Match $taskHtml '<html\s+lang="en">' 'The task page language must be explicit.'
Assert-Equal ([regex]::Matches($taskHtml, '(?is)<h1(?:\s|>)').Count) 1 'The task page must have exactly one H1.'
Assert-Match $taskHtml '<title>[^<]*\.md files on Windows[^<]*</title>' 'The task page title must name the task.'
Assert-Match $taskHtml '<meta\s+name="description"\s+content="[^"]{50,}"' 'The task page needs its own description.'
Assert-Match $taskHtml '<link\s+rel="canonical"\s+href="https://abooodbah\.github\.io/leanmark/open-md-files-on-windows/"' 'The task page canonical URL is missing or inconsistent.'
Assert-Match $taskHtml '<link\s+rel="stylesheet"\s+href="\.\./styles\.css">' 'The task page must use the site stylesheet.'
Assert-Match $taskHtml '<a\s+class="skip-link"\s+href="#main-content">' 'The task page needs the skip link.'
Assert-Match $taskHtml '<main\s+id="main-content">' 'The task page needs a main landmark.'
Assert-Match $taskHtml 'href="\.\./"' 'The task page must link back to the LeanMark page.'
Assert-Match $taskHtml 'href="https://abooodbah\.github\.io/"' 'The task page must link the Lean Apps hub.'
Assert-Match $taskHtml '74\.15(?:\s|<span>)*ms' 'The task page must quote the measured window time as published.'
Assert-Match $taskHtml '96\.79(?:\s|<span>)*MiB' 'The task page must quote the measured memory as published.'
Assert-Match $taskHtml '0\.3\.0' 'Measured numbers must keep the version they were measured on.'
Assert-NotMatch $taskHtml '(?is)<script[^>]+\bsrc\s*=' 'The task page must not execute external or bundled JavaScript.'
Assert-NotMatch $taskHtml '(?i)javascript\s*:' 'The task page must not contain javascript: URLs.'
Assert-NotMatch $taskHtml '(?i)aggregateRating' 'The task page must not carry ratings.'
Write-TestPass 'task page metadata, landmarks, and sourced numbers'

# The Mermaid page: a fair, sourced comparison of programs that draw Mermaid.
$mermaidRelative = 'view-mermaid-diagrams-offline/index.html'
$mermaidPath = Join-Path $resolvedSite $mermaidRelative
Assert-True (Test-Path -LiteralPath $mermaidPath -PathType Leaf) "Mermaid page is missing: $mermaidRelative"
$mermaidHtml = Read-TextFile $mermaidPath
Assert-Match $mermaidHtml '<html\s+lang="en">' 'The Mermaid page language must be explicit.'
Assert-Equal ([regex]::Matches($mermaidHtml, '(?is)<h1(?:\s|>)').Count) 1 'The Mermaid page must have exactly one H1.'
Assert-Match $mermaidHtml '<title>[^<]*Mermaid diagrams offline[^<]*</title>' 'The Mermaid page title must name the task.'
Assert-Match $mermaidHtml '<meta\s+name="description"\s+content="[^"]{50,}"' 'The Mermaid page needs its own description.'
Assert-Match $mermaidHtml '<link\s+rel="canonical"\s+href="https://abooodbah\.github\.io/leanmark/view-mermaid-diagrams-offline/"' 'The Mermaid page canonical URL is missing or inconsistent.'
Assert-Match $mermaidHtml '<link\s+rel="stylesheet"\s+href="\.\./styles\.css">' 'The Mermaid page must use the site stylesheet.'
Assert-Match $mermaidHtml '<a\s+class="skip-link"\s+href="#main-content">' 'The Mermaid page needs the skip link.'
Assert-Match $mermaidHtml '<main\s+id="main-content">' 'The Mermaid page needs a main landmark.'
Assert-Match $mermaidHtml 'href="\.\./"' 'The Mermaid page must link back to the LeanMark page.'
Assert-Match $mermaidHtml 'href="https://abooodbah\.github\.io/"' 'The Mermaid page must link the Lean Apps hub.'
# Every competitor row cites the page its facts came from.
foreach ($source in @(
        'https://code\.visualstudio\.com/docs/languages/markdown',
        'https://support\.typora\.io/Draw-Diagrams-With-Markdown/',
        'https://obsidian\.md/help/advanced-syntax',
        'https://blogs\.windows\.com/windows-insider/2025/05/30/')) {
    Assert-Match $mermaidHtml $source "The Mermaid comparison must cite $source"
}
Assert-Match $mermaidHtml '<table\s+class="compare-table">' 'The Mermaid page must keep its comparison table.'
Assert-NotMatch $mermaidHtml '(?i)\bnative\b' 'LeanMark uses the system web view; the Mermaid page must not call it native.'
Assert-NotMatch $mermaidHtml '(?is)<script[^>]+\bsrc\s*=' 'The Mermaid page must not execute external or bundled JavaScript.'
Assert-NotMatch $mermaidHtml '(?i)javascript\s*:' 'The Mermaid page must not contain javascript: URLs.'
Assert-NotMatch $mermaidHtml '(?i)aggregateRating' 'The Mermaid page must not carry ratings.'
Write-TestPass 'Mermaid page metadata, landmarks, and cited comparison'

# The comparison page: why to read in LeanMark rather than in an editor. Prices
# and download sizes carry the date they were checked.
$compareRelative = 'leanmark-vs-typora-obsidian-vs-code/index.html'
$comparePath = Join-Path $resolvedSite $compareRelative
Assert-True (Test-Path -LiteralPath $comparePath -PathType Leaf) "Comparison page is missing: $compareRelative"
$compareHtml = Read-TextFile $comparePath
Assert-Match $html 'href="leanmark-vs-typora-obsidian-vs-code/"' 'The landing page must link the comparison page.'
Assert-Match $compareHtml '<html\s+lang="en">' 'The comparison page language must be explicit.'
Assert-Equal ([regex]::Matches($compareHtml, '(?is)<h1(?:\s|>)').Count) 1 'The comparison page must have exactly one H1.'
Assert-Match $compareHtml '<title>LeanMark vs Typora, Obsidian and VS Code[^<]*</title>' 'The comparison page title must name the programs.'
Assert-Match $compareHtml '<meta\s+name="description"\s+content="[^"]{50,}"' 'The comparison page needs its own description.'
Assert-Match $compareHtml '<link\s+rel="canonical"\s+href="https://abooodbah\.github\.io/leanmark/leanmark-vs-typora-obsidian-vs-code/"' 'The comparison page canonical URL is missing or inconsistent.'
Assert-Match $compareHtml '<link\s+rel="stylesheet"\s+href="\.\./styles\.css">' 'The comparison page must use the site stylesheet.'
Assert-Match $compareHtml '<a\s+class="skip-link"\s+href="#main-content">' 'The comparison page needs the skip link.'
Assert-Match $compareHtml '<main\s+id="main-content">' 'The comparison page needs a main landmark.'
Assert-Match $compareHtml '<caption>[^<]*checked on \d{1,2} [A-Z][a-z]+ \d{4}\.</caption>' 'Prices and sizes must carry the date they were checked.'
Assert-NotMatch $compareHtml '(?i)\bnative\b' 'LeanMark uses the system web view; the comparison page must not call it native.'
Assert-NotMatch $compareHtml '(?is)<script' 'The comparison page must not contain a script.'
Assert-NotMatch $compareHtml '(?i)aggregateRating' 'The comparison page must not carry ratings.'
Assert-NotMatch $compareHtml ([char]0x2014) 'The comparison page must not contain an em dash.'
Write-TestPass 'comparison page metadata, landmarks, and dated facts'

# The For IT page: deployment facts, each taken from the repository's code or
# docs. These are the facts an administrator acts on, so each one is pinned.
$itRelative = 'for-it/index.html'
$itPath = Join-Path $resolvedSite $itRelative
Assert-True (Test-Path -LiteralPath $itPath -PathType Leaf) "For IT page is missing: $itRelative"
$itHtml = Read-TextFile $itPath
Assert-Match $itHtml '<html\s+lang="en">' 'The For IT page language must be explicit.'
Assert-Equal ([regex]::Matches($itHtml, '(?is)<h1(?:\s|>)').Count) 1 'The For IT page must have exactly one H1.'
Assert-Match $itHtml '<title>[^<]*LeanMark[^<]*</title>' 'The For IT page title must name LeanMark.'
Assert-Match $itHtml '<meta\s+name="description"\s+content="[^"]{50,}"' 'The For IT page needs its own description.'
Assert-Match $itHtml '<link\s+rel="canonical"\s+href="https://abooodbah\.github\.io/leanmark/for-it/"' 'The For IT page canonical URL is missing or inconsistent.'
Assert-Match $itHtml '<link\s+rel="stylesheet"\s+href="\.\./styles\.css">' 'The For IT page must use the site stylesheet.'
Assert-Match $itHtml '<a\s+class="skip-link"\s+href="#main-content">' 'The For IT page needs the skip link.'
Assert-Match $itHtml '<main\s+id="main-content">' 'The For IT page needs a main landmark.'
Assert-Match $itHtml 'href="\.\./"' 'The For IT page must link back to the LeanMark page.'
Assert-Match $itHtml 'href="https://abooodbah\.github\.io/"' 'The For IT page must link the Lean Apps hub.'
# installer/install.ps1 and uninstall.ps1, src/App.cpp, docs/update-check.md,
# store/msix and the MSIX_IDENTITY_NAME repository variable.
Assert-Match $itHtml 'HKCU\\Software\\LeanMark' 'The For IT page must name the settings key.'
Assert-Match $itHtml '%LOCALAPPDATA%\\LeanMark\\WebView2' 'The For IT page must name the WebView2 data folder.'
Assert-Match $itHtml '%LOCALAPPDATA%\\LeanMark\\places\.txt' 'The For IT page must name the file with the reading positions.'
Assert-Match $itHtml '%LOCALAPPDATA%\\Programs\\LeanMark' 'The For IT page must name the install folder.'
Assert-Match $itHtml 'Microsoft Edge WebView2 Runtime' 'The For IT page must name the WebView2 prerequisite.'
Assert-Match $itHtml 'install\.ps1 -Quiet' 'The For IT page must give the quiet install command.'
Assert-Match $itHtml 'uninstall\.ps1" -Quiet' 'The For IT page must give the quiet uninstall command.'
Assert-Match $itHtml '<code>winget install abooodbah\.LeanMark</code>' 'The For IT page must give the winget id.'
Assert-Match $itHtml '<code>winget install --id 9MSS4WKJ22ZV --source msstore</code>' 'The For IT page must give the Store id.'
Assert-Match $itHtml 'GET https://api\.github\.com/repos/abooodbah/leanmark/releases/latest' 'The For IT page must name the one request the update check makes.'
Assert-Match $itHtml 'off by default' 'The For IT page must say the update check is off by default.'
Assert-Match $itHtml 'no telemetry' 'The For IT page must say there is no telemetry.'
Assert-Match $itHtml 'gh attestation verify &lt;file&gt; --repo abooodbah/leanmark' 'The For IT page must give the attestation command.'
Assert-Match $itHtml '\.sha256' 'The For IT page must point at the checksum files.'
Assert-Match $itHtml 'LeanAppsStudio\.LeanMark' 'The For IT page must give the Store package name for allow lists.'
Assert-NotMatch $itHtml '(?is)<script[^>]+\bsrc\s*=' 'The For IT page must not execute external or bundled JavaScript.'
Assert-NotMatch $itHtml '(?i)javascript\s*:' 'The For IT page must not contain javascript: URLs.'
Assert-NotMatch $itHtml ([char]0x2014) 'The For IT page must not contain an em dash.'
Write-TestPass 'For IT page metadata, landmarks, and sourced deployment facts'

Assert-Match $css ':focus-visible' 'Visible keyboard focus styling is required.'
Assert-Match $css '@media\s*\(prefers-reduced-motion:\s*reduce\)' 'Reduced-motion support is required.'
Assert-Match $css '@media\s*\(prefers-color-scheme:\s*dark\)' 'Dark color-scheme support is required.'
Assert-Match $css '@media\s*\(max-width:\s*34rem\)' 'A narrow mobile breakpoint is required.'
Assert-Match $css '(?s)@media\s*\(max-width:\s*34rem\).*?\.header-download\s*\{\s*display:\s*none;' 'The sticky-header CTA must collapse cleanly on narrow mobile screens.'
Assert-Match $css '\.button-small\s*\{[^}]*min-height:\s*2\.75rem' 'Small buttons must keep a 44 px minimum target height.'
Assert-Match $css '\.button-large\s*\{[^}]*min-height:\s*3rem' 'Large buttons must keep an accessible target height.'
Assert-NotMatch $css '(?i)url\(\s*["'']?https?://' 'Fonts and images must remain locally hosted.'
Write-TestPass 'responsive, motion-safe, keyboard-visible local styling'

$sitePrefix = $resolvedSite.TrimEnd([char[]]@('\', '/')) +
    [System.IO.Path]::DirectorySeparatorChar
foreach ($page in @(
        @{ Html = $html; Directory = $resolvedSite },
        @{ Html = $taskHtml; Directory = (Split-Path -Parent $taskPath) },
        @{ Html = $mermaidHtml; Directory = (Split-Path -Parent $mermaidPath) },
        @{ Html = $compareHtml; Directory = (Split-Path -Parent $comparePath) },
        @{ Html = $itHtml; Directory = (Split-Path -Parent $itPath) })) {
    $references = [regex]::Matches($page.Html, '(?is)(?:href|src)\s*=\s*"([^"]+)"')
    foreach ($reference in $references) {
        $value = $reference.Groups[1].Value
        if ($value.StartsWith('#') -or
            $value.StartsWith('https://') -or
            $value.StartsWith('http://') -or
            $value.StartsWith('mailto:') -or
            $value.StartsWith('data:')) {
            continue
        }
        $relativePath = ($value -split '[?#]', 2)[0]
        # A link to a folder is served as that folder's index.html.
        if ($relativePath.EndsWith('/')) {
            $relativePath += 'index.html'
        }
        $candidate = [System.IO.Path]::GetFullPath((Join-Path $page.Directory $relativePath))
        Assert-True ($candidate.StartsWith($sitePrefix, [StringComparison]::OrdinalIgnoreCase)) "A local site reference escapes the site root: $value"
        Assert-True (Test-Path -LiteralPath $candidate -PathType Leaf) "A local site reference is broken: $value"
    }
}
Write-TestPass 'all local page references resolve inside the deployable site'

$icon = Get-PngDimensions (Join-Path $resolvedSite 'assets/leanmark-icon.png')
$social = Get-PngDimensions (Join-Path $resolvedSite 'assets/social-preview.png')
$window = Get-PngDimensions (Join-Path $resolvedSite 'assets/leanmark-window.png')
Assert-Equal $icon.Width 256 'Brand icon width changed unexpectedly.'
Assert-Equal $icon.Height 256 'Brand icon height changed unexpectedly.'
Assert-Equal $social.Width 1280 'Social preview width must match GitHub recommendations.'
Assert-Equal $social.Height 640 'Social preview height must remain 2:1.'
Assert-Equal $window.Width 1226 'Product screenshot width changed without updating its markup.'
Assert-Equal $window.Height 853 'Product screenshot height changed without updating its markup.'
$viewer = Get-PngDimensions (Join-Path $resolvedSite 'assets/leanmark-diagram-viewer.png')
Assert-Equal $viewer.Width 1120 'Diagram viewer screenshot width changed without updating its markup.'
Assert-Equal $viewer.Height 820 'Diagram viewer screenshot height changed without updating its markup.'
Write-TestPass 'brand, social-preview, and real-product image dimensions'

try {
    $sitemap = [xml](Read-TextFile (Join-Path $resolvedSite 'sitemap.xml'))
} catch {
    throw "sitemap.xml is not well-formed XML: $($_.Exception.Message)"
}
$sitemapUrls = @($sitemap.urlset.url)
foreach ($entry in $sitemapUrls) {
    $lastmod = $entry['lastmod']
    $lastmodText = if ($null -eq $lastmod) { '' } else { [string]$lastmod.InnerText }
    Assert-Match $lastmodText '^\d{4}-\d{2}-\d{2}$' ("sitemap.xml must give a lastmod date for {0}." -f $entry.loc)
}
$sitemapLocs = @($sitemapUrls | ForEach-Object { [string]$_.loc })
foreach ($loc in @(
        'https://abooodbah.github.io/leanmark/',
        'https://abooodbah.github.io/leanmark/open-md-files-on-windows/',
        'https://abooodbah.github.io/leanmark/view-mermaid-diagrams-offline/',
        'https://abooodbah.github.io/leanmark/leanmark-vs-typora-obsidian-vs-code/',
        'https://abooodbah.github.io/leanmark/for-it/')) {
    Assert-True ($sitemapLocs -contains $loc) "sitemap.xml must list $loc"
}
$manifest = Get-Content -LiteralPath (Join-Path $resolvedSite 'site.webmanifest') -Raw |
    ConvertFrom-Json
Assert-Equal ([string]$manifest.name) 'LeanMark' 'Web app manifest name changed unexpectedly.'
Assert-Match (Read-TextFile (Join-Path $resolvedSite 'robots.txt')) 'Sitemap:\s+https://abooodbah\.github\.io/leanmark/sitemap\.xml' 'robots.txt must point crawlers to the public sitemap.'
Write-TestPass 'parseable manifest, sitemap, and crawler metadata'

Write-Host ''
Write-Host 'LeanMark site verification passed.' -ForegroundColor Green
