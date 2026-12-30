[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$ExePath)

# The remembered reading positions on the real Windows host
# (docs/reading-positions.md). LEANMARK_TEST_PLACES names the file they go to,
# so nothing is read from or written to the user's own.

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'TestSupport.psm1') -Force

$ExePath = [System.IO.Path]::GetFullPath($ExePath)
$work = Join-Path ([System.IO.Path]::GetTempPath()) ('leanmark-places-' + [Guid]::NewGuid().ToString('N'))
$store = Join-Path $work 'places\places.txt'
$notes = Join-Path $work 'Notes.md'
$other = Join-Path $work 'other.md'
$userStore = Join-Path $env:LOCALAPPDATA 'LeanMark\places.txt'
$problems = [System.Collections.Generic.List[string]]::new()

function Test-That([bool]$Condition, [string]$Message) {
    if ($Condition) { Write-Host "PASS $Message" } else { Write-Host "FAIL $Message"; $problems.Add($Message) }
}

function Get-LongMarkdown([string]$Before = '') {
    $parts = @('# Private title of the notes', $Before)
    foreach ($section in 1..40) {
        $parts += "## Section $section"
        foreach ($paragraph in 1..4) {
            $parts += "Section $section paragraph $paragraph speaks about the tide and the harbour. " +
                ('It goes on for some lines so that the page is long enough to scroll. ' * 4)
        }
    }
    ($parts -join "`n`n") + "`n"
}

$helpers = @'
var lineNow = function () { return document.querySelector(".chrome").getBoundingClientRect().bottom; };
var top = function () {
  var line = lineNow();
  var node = Array.from(document.querySelectorAll("#article h1, #article h2, #article p")).filter(
    function (item) { return item.getBoundingClientRect().bottom > line + 2; })[0];
  return JSON.stringify({ text: node ? node.textContent.trim().slice(0, 30) : "",
    offset: node ? Math.round(node.getBoundingClientRect().top - line) : 0,
    scroll: Math.round(window.scrollY), file: document.getElementById("fileName").textContent });
};
var ready = function (file) {
  return new Promise(function (resolve) {
    var end = Date.now() + 20000;
    (function poll() {
      if ((document.documentElement.dataset.renderState === "ready" &&
           document.getElementById("fileName").textContent.toLowerCase() === file) || Date.now() > end) {
        setTimeout(resolve, 300);
        return;
      }
      setTimeout(poll, 50);
    }());
  });
};
'@

# Opens the documents, runs the script in the page, and ends the process at
# once when it is done.
function Invoke-Reader {
    param([string[]]$Documents, [string]$File = 'notes.md', [string]$Script = 'return top();',
        [string]$Store = $script:store)
    $port = Get-FreeLoopbackPort
    [Environment]::SetEnvironmentVariable('LEANMARK_TEST_DEVTOOLS_PORT', [string]$port, 'Process')
    [Environment]::SetEnvironmentVariable('LEANMARK_TEST_PLACES', $(if ($Store) { $Store } else { $null }), 'Process')
    try { $process = Start-LeanMarkProcess -ExePath $ExePath -DocumentPaths $Documents }
    finally {
        [Environment]::SetEnvironmentVariable('LEANMARK_TEST_DEVTOOLS_PORT', $null, 'Process')
        [Environment]::SetEnvironmentVariable('LEANMARK_TEST_PLACES', $null, 'Process')
    }
    try {
        [void](Wait-LeanMarkWindow -Process $process -TimeoutSeconds 30)
        $page = Wait-CdpPageTarget -Port $port -Seconds 30
        $expression = '(async function () { ' + $helpers + ' await ready("' + $File + '"); ' + $Script + ' }())'
        Invoke-CdpExpression -WebSocketUrl $page.webSocketDebuggerUrl -Expression $expression -Seconds 40 |
            ConvertFrom-Json
    } finally {
        Stop-LeanMarkTestProcessTree -RootProcess $process
        Start-Sleep -Milliseconds 1200
    }
}

# Scrolls to a paragraph and waits a second, as long as a kill may come after.
function Get-LeaveScript([string]$Text) {
    'window.dispatchEvent(new WheelEvent("wheel", { deltaY: 1 }));' +
    'var node = Array.from(document.querySelectorAll("#article p")).filter(function (item) {' +
    ' return item.textContent.indexOf("' + $Text + '") === 0; })[0];' +
    'window.scrollBy(0, node.getBoundingClientRect().top - lineNow() + 5);' +
    'await new Promise(function (done) { setTimeout(done, 1000); }); return top();'
}

try {
    New-Item -ItemType Directory -Path $work | Out-Null
    [System.IO.File]::WriteAllText($notes, (Get-LongMarkdown))
    [System.IO.File]::WriteAllText($other, (Get-LongMarkdown))
    $userBefore = if (Test-Path -LiteralPath $userStore) { (Get-Item -LiteralPath $userStore).LastWriteTimeUtc.Ticks } else { 0 }

    $first = Invoke-Reader @($notes)
    Test-That ($first.scroll -eq 0 -and -not (Test-Path -LiteralPath $store)) "a file opened for the first time shows its top and writes nothing ($($first | ConvertTo-Json -Compress))"

    $left = Invoke-Reader @($notes) -Script (Get-LeaveScript 'Section 21 paragraph 3')
    Test-That (Test-Path -LiteralPath $store) 'a second after the last scroll the place is on disk'
    $again = Invoke-Reader @($notes)
    Test-That ($left.text -like 'Section 21 paragraph 3*' -and $again.text -eq $left.text -and
        [Math]::Abs($again.offset - $left.offset) -le 3) "after a kill the file opens where it was left ($($left | ConvertTo-Json -Compress) $($again | ConvertTo-Json -Compress))"
    if (Test-Path -LiteralPath $store) {
        Test-That ([System.IO.File]::ReadAllText($store) -cmatch '^([0-9a-f]{16}\tv1[;0-9a-f]+\t[0-9]+\n)+$') 'the store holds a key, a place and a time per line'
        Test-That (@(Get-ChildItem -LiteralPath (Split-Path -Parent $store)).Count -eq 1) 'saving leaves no other file behind'
    }

    foreach ($spelling in @($notes.ToUpperInvariant(), $notes.Replace('\', '/'), (Join-Path $work 'places\..\notes.md'))) {
        $seen = Invoke-Reader @($spelling)
        Test-That ($seen.text -eq $left.text) "another spelling of the path finds the place: $(Split-Path -Leaf $spelling) ($($seen | ConvertTo-Json -Compress))"
    }

    [System.IO.File]::WriteAllText($notes, (Get-LongMarkdown ((1..60 | ForEach-Object { "A new line $_ in the introduction." }) -join "`n`n")))
    $seen = Invoke-Reader @($notes)
    Test-That ($seen.text -eq $left.text) "an edited file opens at the same text ($($seen | ConvertTo-Json -Compress))"

    # Two tabs: each keeps its own position, and closing one and opening it
    # again uses the remembered place.
    $seen = Invoke-Reader @($other, $notes) -Script (Get-LeaveScript 'Section 12 paragraph 2')
    Test-That ($seen.text -like 'Section 12 paragraph 2*') 'a file in a second tab scrolls'
    $seen = Invoke-Reader @($other) -File 'other.md'
    Test-That ($seen.scroll -eq 0) "the other tab's file has no place of its own ($($seen | ConvertTo-Json -Compress))"
    $seen = Invoke-Reader @($notes)
    Test-That ($seen.text -like 'Section 12 paragraph 2*') "the place belongs to the tab that scrolled ($($seen | ConvertTo-Json -Compress))"

    $seen = Invoke-Reader @($notes) -Script ('document.getElementById("clearPlaces").click();' +
        'await new Promise(function (done) { setTimeout(done, 800); });' +
        'return JSON.stringify({ text: document.getElementById("statusToast").textContent });')
    Test-That ($seen.text -eq 'LeanMark forgot all reading positions.' -and -not (Test-Path -LiteralPath $store)) "the settings button removes the store ($($seen | ConvertTo-Json -Compress))"
    $seen = Invoke-Reader @($notes)
    Test-That ($seen.scroll -eq 0) 'after that a file opens at its top'

    New-Item -ItemType Directory -Path (Split-Path -Parent $store) -Force | Out-Null
    [System.IO.File]::WriteAllBytes($store, [byte[]](1..5000 | ForEach-Object { $_ % 256 }))
    $seen = Invoke-Reader @($notes)
    Test-That ($seen.scroll -eq 0 -and $seen.file -eq 'Notes.md') 'a damaged store does not stop a file opening'
    [void](Invoke-Reader @($notes) -Script (Get-LeaveScript 'Section 5 paragraph 2'))
    $seen = Invoke-Reader @($notes)
    Test-That ($seen.text -like 'Section 5 paragraph 2*') 'the next save replaces a damaged store'

    # A test launch without a store of its own keeps no places at all.
    [void](Invoke-Reader @($notes) -Store '' -Script (Get-LeaveScript 'Section 6 paragraph 2'))
    $userAfter = if (Test-Path -LiteralPath $userStore) { (Get-Item -LiteralPath $userStore).LastWriteTimeUtc.Ticks } else { 0 }
    Test-That ($userAfter -eq $userBefore) 'a test launch leaves the user''s places alone'
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}

if ($problems.Count -gt 0) { throw ('{0} reading position check(s) failed.' -f $problems.Count) }
Write-Host 'LeanMark reading position checks passed.'
