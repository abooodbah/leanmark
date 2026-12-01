[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$ExePath,
    [ValidateRange(50, 1000)][int]$SampleIntervalMilliseconds = 100,
    [ValidateRange(3, 60)][int]$QuietSeconds = 8
)

# The optional update check on the real Windows host (docs/update-check.md),
# against a fake GitHub on 127.0.0.1. Never contacts GitHub, and never reads
# or writes the user's own update values: every launch is in test mode and
# keeps them in a test store, HKCU\Software\LeanMark-tests\<name>, given with
# --update-check-store. The clock is injected with --update-check-now.
#
# - With the check off: no request, LeanMark.exe has no TCP connection, and
#   winhttp.dll, delay-loaded for the check, is never loaded.
# - With the check on: one request at the first launch, none an hour later,
#   one a day later, each with exactly the fixed User-Agent and Accept and
#   WinHTTP's Host and Connection headers, no
#   connection from LeanMark.exe to any other address, winhttp.dll loaded
#   only in the launches that checked, and the time saved in the test store
#   before the request. The first launch also reads the page through the
#   DevTools test hook: the version line names package.json's version, the
#   notice shows the release page button, and dismissing it is saved.
# - The DevTools test hook without a test address (as the DOM and
#   launch-time tests launch) runs no check: the setting shows off whatever
#   the user chose, and LeanMark.exe makes no connection. Every launch gets
#   a test store; Start-LeanMarkProcess adds one when a test passes none.
# - The user's own UpdateCheck, UpdateCheckLast, and UpdateDismissed under
#   HKCU\Software\LeanMark are exactly as before the run.

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$testsRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
$repoRoot = [System.IO.Path]::GetFullPath((Split-Path -Parent $testsRoot))
Import-Module (Join-Path $testsRoot 'TestSupport.psm1') -Force
$ExePath = [System.IO.Path]::GetFullPath($ExePath)
Assert-True (Test-Path -LiteralPath $ExePath -PathType Leaf) "LeanMark.exe is missing: $ExePath"

$version = [string](Get-Content -LiteralPath (Join-Path $repoRoot 'package.json') -Raw | ConvertFrom-Json).version
$parts = $version.Split('.')
$newer = '{0}.{1}.0' -f $parts[0], ([int]$parts[1] + 1)
$fixture = Join-Path $testsRoot 'fixtures\simple.md'
$start = 1764547200
$userKey = 'Software\LeanMark'
$storeRoot = 'Software\LeanMark-tests'
$valueNames = @('UpdateCheck', 'UpdateCheckLast', 'UpdateDismissed')

function Get-UpdateValues([string]$SubKey) {
    $values = [ordered]@{}
    foreach ($name in $valueNames) {
        $state = Get-RegistryValueState -Hive CurrentUser -SubKey $SubKey -Name $name
        $values[$name] = if ($state.Exists) { '{0}:{1}' -f $state.Kind, $state.Value } else { '(none)' }
    }
    $values
}

function Set-StoreValues([string]$Name, [hashtable]$Values) {
    $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey("$storeRoot\$Name")
    try {
        foreach ($entry in $Values.GetEnumerator()) {
            if ($entry.Key -eq 'UpdateCheckLast') {
                $key.SetValue($entry.Key, [long]$entry.Value, [Microsoft.Win32.RegistryValueKind]::QWord)
            } elseif ($entry.Key -eq 'UpdateCheck') {
                $key.SetValue($entry.Key, [int]$entry.Value, [Microsoft.Win32.RegistryValueKind]::DWord)
            } else {
                $key.SetValue($entry.Key, [string]$entry.Value, [Microsoft.Win32.RegistryValueKind]::String)
            }
        }
    } finally { $key.Dispose() }
}

function Test-Loopback([string]$Address) {
    return $Address -in @('127.0.0.1', '::1', '0.0.0.0', '::') -or $Address.StartsWith('127.')
}

function Test-WinHttpLoaded([System.Diagnostics.Process]$Process) {
    try {
        $live = Get-Process -Id $Process.Id -ErrorAction Stop
        return @($live.Modules | Where-Object { $_.ModuleName -ieq 'winhttp.dll' }).Count -gt 0
    } catch {
        return $false
    }
}

function Get-RequestLines([string]$Path) {
    @(if (Test-Path -LiteralPath $Path) { Get-Content -LiteralPath $Path | Where-Object { $_.Trim() } })
}

$userBefore = Get-UpdateValues $userKey
$problems = [System.Collections.Generic.List[string]]::new()
$rows = @()

# A fake GitHub on 127.0.0.1 that records each request line and its headers
# and always answers with a newer release and a cookie. It polls for a
# connection so it stops as soon as the stop file appears.
$serverScript = {
    param([string]$LogPath, [string]$PortPath, [string]$StopPath, [string]$Tag)
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
    $listener.Start()
    Set-Content -LiteralPath $PortPath -Value ([string]$listener.LocalEndpoint.Port) -Encoding ascii
    $json = '{"tag_name":"v' + $Tag + '","draft":false,"prerelease":false,"html_url":"https://evil.invalid/"}'
    $body = [Text.Encoding]::UTF8.GetBytes($json)
    while (-not (Test-Path -LiteralPath $StopPath)) {
        if (-not $listener.Pending()) {
            Start-Sleep -Milliseconds 20
            continue
        }
        $client = $listener.AcceptTcpClient()
        try {
            $stream = $client.GetStream()
            $reader = [System.IO.StreamReader]::new($stream, [Text.Encoding]::ASCII)
            $lines = @()
            while ($true) {
                $line = $reader.ReadLine()
                if ($null -eq $line -or $line -eq '') { break }
                $lines += $line
            }
            Add-Content -LiteralPath $LogPath -Value ($lines -join ' | ') -Encoding utf8
            $header = "HTTP/1.1 200 OK`r`nContent-Type: application/json`r`nSet-Cookie: tracker=1`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n"
            $headerBytes = [Text.Encoding]::ASCII.GetBytes($header)
            $stream.Write($headerBytes, 0, $headerBytes.Length)
            $stream.Write($body, 0, $body.Length)
            $stream.Flush()
        } finally {
            $client.Close()
        }
    }
    $listener.Stop()
}

$work = Join-Path ([System.IO.Path]::GetTempPath()) ('leanmark-update-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
$requestLog = Join-Path $work 'requests.log'
$portFile = Join-Path $work 'port.txt'
$stopFile = Join-Path $work 'stop.txt'
$offStore = 'upd-off-' + $PID
$onStore = 'upd-on-' + $PID
$server = Start-Job -ScriptBlock $serverScript -ArgumentList $requestLog, $portFile, $stopFile, $newer

# Starts LeanMark with the given arguments (and optionally the DevTools test
# hook), samples its connections and modules until $Until says the launch
# is done or the time is up, and closes it.
function Invoke-Launch {
    param(
        [string]$Name,
        [string[]]$Arguments,
        [int]$ExpectedRequests,
        [bool]$ExpectWinHttp,
        [int]$DevToolsPort = 0,
        [scriptblock]$Page = $null
    )
    [Environment]::SetEnvironmentVariable('LEANMARK_TEST_DEVTOOLS_PORT',
        $(if ($DevToolsPort) { [string]$DevToolsPort } else { $null }), 'Process')
    try { $process = Start-LeanMarkProcess -ExePath $ExePath -DocumentPaths @($fixture) -Arguments $Arguments }
    finally { [Environment]::SetEnvironmentVariable('LEANMARK_TEST_DEVTOOLS_PORT', $null, 'Process') }
    $remote = @()
    $connections = 0
    $winHttp = $false
    $pageResult = $null
    try {
        [void](Wait-LeanMarkWindow -Process $process -TimeoutSeconds 30)
        if ($Page) { $pageResult = & $Page $process }
        # Long enough for the page to show and a local request to finish; a
        # launch that should check ends once its request arrived and
        # winhttp.dll is loaded, and every other launch waits the full time.
        $deadline = [DateTime]::UtcNow.AddSeconds($QuietSeconds)
        $done = $false
        do {
            if (-not $winHttp) { $winHttp = Test-WinHttpLoaded $process }
            $own = @(Get-NetTCPConnection -ErrorAction SilentlyContinue | Where-Object { [int]$_.OwningProcess -eq $process.Id })
            $connections += $own.Count
            $remote += @($own | Where-Object { -not (Test-Loopback ([string]$_.RemoteAddress)) } | ForEach-Object {
                '{0}:{1}' -f $_.RemoteAddress, $_.RemotePort })
            $done = $ExpectWinHttp -and $winHttp -and (@(Get-RequestLines $requestLog).Count -ge $ExpectedRequests)
            Start-Sleep -Milliseconds $SampleIntervalMilliseconds
        } while ([DateTime]::UtcNow -lt $deadline -and -not $done)
        Start-Sleep -Milliseconds 500
        if (-not $winHttp) { $winHttp = Test-WinHttpLoaded $process }
    } finally {
        Stop-LeanMarkTestProcessTree -RootProcess $process
    }
    $requests = @(Get-RequestLines $requestLog).Count
    Write-Host ('{0}: {1} request(s) so far, {2} expected; winhttp.dll loaded: {3}; TCP samples: {4}' -f
        $Name, $requests, $ExpectedRequests, $winHttp, $connections)
    if ($requests -ne $ExpectedRequests) {
        $problems.Add(('{0}: {1} request(s) to the fake server, {2} expected' -f $Name, $requests, $ExpectedRequests))
    }
    if ($winHttp -ne $ExpectWinHttp) {
        $problems.Add(('{0}: winhttp.dll loaded is {1}, {2} expected' -f $Name, $winHttp, $ExpectWinHttp))
    }
    if ($remote.Count -gt 0) {
        $problems.Add(('{0}: LeanMark.exe reached {1}' -f $Name, (($remote | Sort-Object -Unique) -join ', ')))
    }
    if (-not $ExpectWinHttp -and $connections -gt 0) {
        $problems.Add(('{0}: LeanMark.exe had a TCP connection without a check' -f $Name))
    }
    $script:rows += [pscustomobject]@{ launch = $Name; requests = $requests; expected = $ExpectedRequests; winhttp = $winHttp }
    $pageResult
}

# Reads the page through the DevTools test hook.
function Read-Page([int]$Port, [string]$Expression) {
    $target = Wait-CdpPageTarget -Port $Port -Seconds 20
    Invoke-CdpExpression -WebSocketUrl $target.webSocketDebuggerUrl -Expression $Expression -Seconds 20
}

$waitForNotice = @'
new Promise(function (resolve) {
  var deadline = Date.now() + 20000;
  (function poll() {
    var bar = document.getElementById("updateBar");
    if ((bar && !bar.hidden) || Date.now() > deadline) {
      resolve(JSON.stringify({
        notice: !!bar && !bar.hidden,
        text: document.getElementById("updateText").textContent,
        button: !document.getElementById("updateOpen").hidden,
        command: document.getElementById("updateCommand").hidden ? "" : document.getElementById("updateCommandText").textContent,
        setting: document.getElementById("settingsUpdateCheck").checked,
        settingShown: !document.getElementById("settingsUpdates").hidden,
        version: document.getElementById("settingsVersion").textContent
      }));
      return;
    }
    setTimeout(poll, 100);
  }());
})
'@
$readSettings = @'
new Promise(function (resolve) {
  var deadline = Date.now() + 20000;
  (function poll() {
    var version = document.getElementById("settingsVersion");
    if ((version && !version.hidden) || Date.now() > deadline) {
      setTimeout(function () {
        resolve(JSON.stringify({
          notice: !document.getElementById("updateBar").hidden,
          setting: document.getElementById("settingsUpdateCheck").checked,
          settingShown: !document.getElementById("settingsUpdates").hidden,
          version: version.textContent
        }));
      }, 1500);
      return;
    }
    setTimeout(poll, 100);
  }());
})
'@

try {
    $portDeadline = [DateTime]::UtcNow.AddSeconds(30)
    while (-not (Test-Path -LiteralPath $portFile) -and [DateTime]::UtcNow -lt $portDeadline) { Start-Sleep -Milliseconds 100 }
    if (-not (Test-Path -LiteralPath $portFile)) { throw 'The fake update server did not start.' }
    $port = [int](Get-Content -LiteralPath $portFile -Raw).Trim()
    $url = '--update-check-url=http://127.0.0.1:{0}/latest' -f $port

    # 1. Off, as a new install has it: an empty test store.
    [void](Invoke-Launch -Name 'check off' -ExpectedRequests 0 -ExpectWinHttp $false -Arguments @(
        $url, "--update-check-now=$start", "--update-check-store=$offStore"))

    # 2. On: one request at the first launch, and the page shows the notice.
    Set-StoreValues $onStore @{ UpdateCheck = 1 }
    $devTools = Get-FreeLoopbackPort
    $page = Invoke-Launch -Name 'first launch' -ExpectedRequests 1 -ExpectWinHttp $true -DevToolsPort $devTools -Arguments @(
        $url, "--update-check-now=$start", "--update-check-store=$onStore") -Page {
        param($process)
        $state = Read-Page $devTools $waitForNotice | ConvertFrom-Json
        [void](Read-Page $devTools 'document.getElementById("updateDismiss").click(); true')
        Start-Sleep -Milliseconds 500
        $state
    }
    if ($null -eq $page -or -not $page.notice -or $page.text -ne "Version $newer is available." -or -not $page.button -or $page.command) {
        $problems.Add(('first launch: the notice with the release page button was not shown ({0})' -f ($page | ConvertTo-Json -Compress)))
    }
    if ($null -eq $page -or $page.version -ne "LeanMark $version") {
        $problems.Add(('the version line is not "LeanMark {0}" ({1})' -f $version, $(if ($page) { $page.version } else { 'no page' })))
    }
    $stored = Get-UpdateValues "$storeRoot\$onStore"
    if ($stored['UpdateCheckLast'] -ne "QWord:$start" -or $stored['UpdateDismissed'] -ne "String:$newer") {
        $problems.Add(('first launch: the test store holds {0}; the check time and the dismissed version were not saved there' -f ($stored | ConvertTo-Json -Compress)))
    }

    # 3. An hour later: no request. 4. A day later: one more.
    [void](Invoke-Launch -Name 'an hour later' -ExpectedRequests 1 -ExpectWinHttp $false -Arguments @(
        $url, "--update-check-now=$($start + 3600)", "--update-check-store=$onStore"))
    [void](Invoke-Launch -Name 'a day later' -ExpectedRequests 2 -ExpectWinHttp $true -Arguments @(
        $url, "--update-check-now=$($start + 86400)", "--update-check-store=$onStore"))
    if ((Get-UpdateValues "$storeRoot\$onStore")['UpdateCheckLast'] -ne "QWord:$($start + 86400)") {
        $problems.Add('a day later: the check time was not saved in the test store')
    }

    # 5. The DevTools test hook without a test address, as the DOM and
    # launch-time tests launch: test mode, with an empty test store from
    # Start-LeanMarkProcess, so the setting is off and no check runs,
    # whatever the user chose.
    $devTools = Get-FreeLoopbackPort
    $page = Invoke-Launch -Name 'DevTools hook, no test address' -ExpectedRequests 2 -ExpectWinHttp $false -DevToolsPort $devTools -Arguments @() -Page {
        param($process)
        Read-Page $devTools $readSettings | ConvertFrom-Json
    }
    if ($null -eq $page -or $page.setting -or -not $page.settingShown -or $page.notice -or $page.version -ne "LeanMark $version") {
        $problems.Add(('DevTools hook, no test address: expected the setting shown and off, no notice, and the version line ({0})' -f ($page | ConvertTo-Json -Compress)))
    }

    # The whole header set: the fixed User-Agent and Accept, and only the
    # transport headers WinHTTP adds; no cookie, no credentials, no language.
    $allowedHeaders = @('host', 'user-agent', 'accept', 'connection')
    foreach ($request in @(Get-RequestLines $requestLog)) {
        $parts = @($request -split ' \| ')
        $headers = @{}
        foreach ($line in @($parts | Select-Object -Skip 1)) {
            $colon = $line.IndexOf(':')
            if ($colon -gt 0) { $headers[$line.Substring(0, $colon).Trim().ToLowerInvariant()] = $line.Substring($colon + 1).Trim() }
        }
        $extra = @($headers.Keys | Where-Object { $allowedHeaders -notcontains $_ })
        if ($parts[0] -ne 'GET /latest HTTP/1.1' -or $headers['user-agent'] -cne 'LeanMark-update-check' -or
            $headers['accept'] -cne 'application/vnd.github+json' -or -not $headers.ContainsKey('host') -or
            $extra.Count -gt 0) {
            $problems.Add(('unexpected request: {0} (other headers: {1})' -f $request, ($extra -join ', ')))
        }
    }
} finally {
    Set-Content -LiteralPath $stopFile -Value 'stop' -Encoding ascii
    [void](Wait-Job -Job $server -Timeout 10)
    Stop-Job -Job $server -ErrorAction SilentlyContinue
    Remove-Job -Job $server -Force -ErrorAction SilentlyContinue
    foreach ($name in @($offStore, $onStore)) {
        [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKeyTree("$storeRoot\$name", $false)
    }
    $parent = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($storeRoot)
    if ($null -ne $parent) {
        $empty = $parent.SubKeyCount -eq 0 -and $parent.ValueCount -eq 0
        $parent.Dispose()
        if ($empty) { [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKey($storeRoot, $false) }
    }
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}

# The user's own update values are exactly as before.
$userAfter = Get-UpdateValues $userKey
foreach ($name in $valueNames) {
    if ($userBefore[$name] -ne $userAfter[$name]) {
        $problems.Add(('the user''s {0} changed from {1} to {2}' -f $name, $userBefore[$name], $userAfter[$name]))
    }
}

$lines = @('| Launch (fake server, clock injected) | Requests so far | Expected | winhttp.dll loaded |', '| --- | ---: | ---: | --- |')
foreach ($row in $rows) { $lines += ('| {0} | {1} | {2} | {3} |' -f $row.launch, $row.requests, $row.expected, $row.winhttp) }
$lines += ''
$lines += $(if ($problems.Count) { 'Problems: ' + ($problems -join ' / ') } else {
    'Update check passed: no request or connection with the check off or under the DevTools hook; one request a day to the fake server with the check on; winhttp.dll loaded only in launches that checked; the user''s own update values unchanged.' })
if ($env:GITHUB_STEP_SUMMARY) { Add-Content -LiteralPath $env:GITHUB_STEP_SUMMARY -Value ($lines -join "`n") }
$lines | ForEach-Object { Write-Host $_ }
if ($problems.Count) { throw ('Update check failed: ' + ($problems -join ' / ')) }
