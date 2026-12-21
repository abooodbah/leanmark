# Update check

LeanMark can check once a day whether a newer release exists. The check is
off unless the user turns it on, and a Microsoft Store install has no check
at all. This page describes what the check does, what it sends, when, and
how it is tested. The design is LeanDoc's (its `docs/update-check.md`); the
places where LeanMark differs are listed at the end.

## What the user sees

- Settings shows the version as "LeanMark X.Y.Z", from the build's version:
  on Windows the product version of `LeanMark.exe`'s own version resource
  (`src/LeanMark.rc`, which CI checks against `package.json`), on Linux
  `LEANMARK_VERSION`, and on macOS the bundle's `CFBundleShortVersionString`,
  both of which CMake takes from `package.json`. There is no second
  hand-kept version. The line is there in every install, the Store one
  included.
- Settings has an Updates group with one tick box, "Check for a new version
  once a day", unticked by default, and a note: "LeanMark asks GitHub
  (api.github.com) for the number of its latest release. GitHub sees your IP
  address. Off unless you turn it on." The group is not there in a Store
  install.
- When the check finds a newer release, a quiet line under the toolbar says
  "Version X is available." with a button, "Open the release page", and a
  dismiss button. The line takes no focus and is announced once through the
  polite live region. Nothing is downloaded or installed.
- A copy installed by winget, Scoop or Chocolatey shows the command that
  updates it instead of the button, when the host can tell the source for
  certain (see below), as "To update, run:" and the command, with the note
  "The package manager may not have the new version yet." under it: the
  notice follows GitHub, and a package manager can get a release later
  (Chocolatey only once its moderators approve it). Otherwise it shows the
  button.
- Dismissing hides that version for good; a later version shows again. On
  Linux and macOS, where each document has its own window, dismissing in one
  window hides the line in every window.
- Turning the check off hides the line. A check still in flight when the
  user turns it off shows nothing and keeps nothing, even when the user
  turns the check on again before the answer comes, and turning the check
  on again in the same session does not bring that answer back.
- Being offline, rate limited, or given an answer that is not a newer
  release shows nothing and never blocks the app.

All strings exist in English, Simplified Chinese, Japanese and Russian, with
LeanDoc's wording (`assets/reader.js`, checked by
`tests/Test-Localization.mjs`).

## When the request is made

- Only when the setting is on (`UpdateCheck` = 1 under
  `HKCU\Software\LeanMark` on Windows; `Check=true` in the `[Updates]` group
  of `$XDG_CONFIG_HOME/leanmark/settings.ini` on Linux;
  `LeanMarkUpdateCheck` in the app's defaults on macOS). On Linux, saving the
  settings loads `settings.ini` first and sets only LeanMark's own keys, so a
  group a launch does not write (the `[Updates]` group in test mode) stays as
  it was.
- After the first page is shown: the reader posts `page-shown` once per page
  load, after the first document, error, or empty page has been painted.
  Turning the setting on later checks at once if a check is due.
- At most once a day: the host saves the time a check starts
  (`UpdateCheckLast`, `LastCheck`, `LeanMarkUpdateCheckLast`, seconds since
  1970) before it sends the request, and starts another only 24 hours later.
  When the time cannot be saved (a read-only store, a full disk, a denied
  registry write), there is no check. A clock set back by more than a day
  makes a check due again, so a wrong date cannot stop the check for good.
- Each process checks at most once: a LeanMark left open for days does not
  check again; the next launch does.
- Just before deciding, the host reads the choice and the time again from
  the store, so another LeanMark process that turned the check off or
  checked today is heeded. Each value is written alone, when it changes
  (the choice when the box is ticked or unticked, the time when a check
  starts, the version when it is dismissed), and the general settings save
  never writes them, so a process cannot put back a value another process
  changed. A store that is gone or cannot be read reads as off (on Linux
  too, as a missing value does on Windows), even in a process that read
  "on" at start-up.
- When the choice cannot be saved, the host reads the stored choice back
  and the box shows it, so the box always shows what the next launch will
  do.
- Never in a smoke test (`--smoke-test` on Linux and macOS), and never in a
  Store install.
- Never in test mode (below) unless `--update-check-url` points the launch
  at a test server on 127.0.0.1.

The rules are `update::CheckIsDue` and `update::RulesForLaunch` in
`src/core/UpdateCheck.h`, shared by the three hosts.

## Test mode

A launch is in test mode when it is a smoke test or has any test hook:
`LEANMARK_TEST_DEVTOOLS_PORT` (Windows, used by the DOM and launch-time
tests), `LEANMARK_TEST_SCRIPT` (Linux), or any `--update-check-*` flag, even
one that is not valid. In test mode:

- the update values (the setting, the time of the last check, the
  dismissed version) are never read from or written to the user's own
  settings. They come from and go to the test store named by
  `--update-check-store`, or stay in memory, starting with the check off,
  when no store is given. Every Windows test launch passes a store:
  `Start-LeanMarkProcess` adds one when a test gives none, and
  `Test-DownloadedInstall.ps1` passes its own;
- a check runs only when `--update-check-url` names
  `http://127.0.0.1:PORT/PATH`; a smoke test never checks.

So a test harness never reaches GitHub and never changes a user's saved
check time or dismissed version, even on the machine of a user who turned
the check on. `update::RulesForLaunch(smokeTest, testHook, testAddress,
testStore)` decides both, and `tests/linux/CoreTests.cpp` tests it.

## What is sent

One HTTPS request:

```text
GET https://api.github.com/repos/abooodbah/leanmark/releases/latest
User-Agent: LeanMark-update-check
Accept: application/vnd.github+json
```

GitHub requires a User-Agent; this one is fixed and names no version, user,
machine or document. No cookie is sent or kept, nothing is cached, and a
redirect is not followed, so the check is one request and never a second.
The platform's HTTP stack may add its own transport headers (`Host`,
`Connection`, `Accept-Encoding`). Nothing about the documents the user opens
is sent.

The reader page makes no request: it only shows what the host found and posts
the user's choices. Its Content Security Policy is unchanged
(`connect-src 'none'`).

## How each host makes the request

| Host | HTTP stack | Loaded |
| --- | --- | --- |
| Windows | WinHTTP, on a worker thread | `winhttp.dll` is delay-loaded (`DelayLoadDLLs` in `src/LeanMark.vcxproj`): a launch that does not check never loads it, which `tests/Test-UpdateCheck.ps1` checks. Before its first WinHTTP call the request loads it from System32 (`LOAD_LIBRARY_SEARCH_SYSTEM32`) and looks up every function it calls, so a copy beside the executable is never loaded, and a missing module or function means no answer rather than an exception on the worker thread |
| Linux | libsoup 3, in a `GTask` worker thread | WebKitGTK already links and loads libsoup 3 in every launch (it was loaded by `leanmark` before the check existed), so the check adds no library; its `SoupSession` is created only when a check runs |
| macOS | `NSURLSession` (Foundation, always loaded) with an ephemeral configuration, off the main thread | The session is created only when a check runs |

All three:

- send only the fixed `User-Agent` and `Accept` headers, plus the transport
  headers their stack adds;
- keep no cookie jar and send no cookie (`WINHTTP_DISABLE_COOKIES`; a
  `SoupSession` without a cookie jar; no cookie storage and
  `HTTPShouldHandleCookies = NO`), and use no cache;
- follow no redirect (`WINHTTP_DISABLE_REDIRECTS`;
  `SOUP_MESSAGE_NO_REDIRECT`; the session delegate answers a redirect with
  `nil`), so a check is one request and never a second;
- use no answer that comes more than 30 seconds after the request started
  (`update::kTimeoutSeconds`), whatever the stage: on Linux a timer cancels
  the request at 30 seconds, and on macOS `timeoutIntervalForResource` ends
  it. On Windows, WinHTTP's time-outs are set to what is left of the 30
  seconds before each blocking step; inside `WinHttpSendRequest`, resolving,
  connecting and sending each get the time left at that point, so the
  request's thread can run past 30 seconds, but no answer is read or used
  after the deadline;
- never log on with the user's credentials
  (`WINHTTP_AUTOLOGON_SECURITY_LEVEL_HIGH`), and send a fixed
  `Accept-Language: en` on macOS, whose stack would otherwise send the
  user's preferred languages;
- read only a 200 answer, and stop reading once it passes 1 MiB
  (`update::kMaximumResponseBytes`), dropping it; `update::NewerRelease`
  drops an answer over the limit too.

Windows uses the system's proxy settings; where a PAC or WPAD proxy setup is
in use, Windows may fetch the proxy script for that request.

## Reading the answer

`update::NewerRelease` parses the JSON (`src/core/HostJson.h`) and returns a
version only when:

- the answer is a JSON object with `"draft": false` and `"prerelease": false`
  (GitHub's latest release excludes both already; the check does not rely on
  it);
- `tag_name` is a version of exactly three whole numbers, with or without a
  leading `v` (`v0.10.2`); a pre-release tag such as `v0.10.0-rc.1` is not
  one;
- that version is newer than the running one, compared as numbers part by
  part: 0.10.0 is newer than 0.9.0.

Any other answer, an error status, or no answer shows nothing.

The release page is built from the parsed numbers:
`https://github.com/abooodbah/leanmark/releases/tag/v<major>.<minor>.<patch>`.
No URL from the answer is ever opened. The reader page names only the
version (`open-release|X.Y.Z`), and the host opens the page only for the
version it found itself.

## Install sources

Only the Windows host tells install sources apart (`update::ClassifyWindowsInstall`):

At start-up the host asks only for the package identity, to know whether
this is a Store install. The other sources are probed (environment
variables and the package managers' own files) only when a notice is about
to be shown.

| Source | How it is told | Shown |
| --- | --- | --- |
| Microsoft Store (MSIX) | The process has a package identity (`GetCurrentPackageFullName` answers 0 or `ERROR_INSUFFICIENT_BUFFER`) | No check at all: no setting, no request, and no update values read or saved; the version line stays |
| winget | The executable is under `%LOCALAPPDATA%\Microsoft\WinGet\Packages\abooodbah.LeanMark_<source>\` or `%ProgramFiles%\WinGet\Packages\abooodbah.LeanMark_<source>\`; the folder name elsewhere does not count | `winget upgrade abooodbah.LeanMark` |
| Scoop | The executable is under `<scoop root>\apps\leanmark\` (`%SCOOP%` or `%USERPROFILE%\scoop`) and Scoop's `manifest.json` sits beside it (the bucket's manifest extracts the ZIP's folder, so it does) | `scoop update leanmark` |
| Scoop, global | The same under `%SCOOP_GLOBAL%` or `%ProgramData%\scoop` | `scoop update leanmark --global` (Scoop's `-g, --global`, from an administrator prompt) |
| Chocolatey | The executable is under `%ChocolateyInstall%\lib\leanmark\` and `leanmark.nupkg` is there | `choco upgrade leanmark -y` |
| Anything else (the ZIP, `install.ps1`) | | The release page button |

Linux (`.deb`) and macOS (ZIP, Homebrew) always show the button.

## Messages between the host and the reader

LeanMark's reader posts plain strings to the host and receives JSON.

| Direction | Message |
| --- | --- |
| Host to reader | `host` gains `version: "X.Y.Z"` and `updateCheck: {available: true, enabled: bool}`; a Store host leaves `updateCheck` out |
| Host to reader | `update {version, command?}` when the check found a newer release that the user has not dismissed; `update {version: ""}` takes a shown line away (another window dismissed it) |
| Host to reader | `updateCheck {available, enabled}` when the choice changed in another window (Linux, macOS) |
| Reader to host | `page-shown`, `update-check\|on`, `update-check\|off`, `open-release\|X.Y.Z`, `dismiss-update\|X.Y.Z` |

## Test hooks

Every host accepts three flags, inert unless given; each puts the launch in
test mode:

- `--update-check-url=http://127.0.0.1:PORT/PATH` asks a local address
  instead of GitHub. The Linux host refuses to start with any other address;
  the Windows and macOS hosts ignore it.
- `--update-check-now=SECONDS` reads the clock as this time.
- `--update-check-store=VALUE` keeps the update values in a test store:
  on Windows the key `HKCU\Software\LeanMark-tests\VALUE`, and on macOS the
  defaults suite `VALUE`, where VALUE is 1 to 64 characters from
  `A-Z a-z 0-9 . _ -` (on macOS never the app's own bundle identifier); on
  Linux an absolute path to a key file with an `[Updates]` group (`Check`,
  `LastCheck`, `Dismissed`). The values have the same names as in the
  user's settings. The Linux host refuses to start with another value, with
  the user's own `settings.ini`, or with an existing file that is not a key
  file; the Windows and macOS hosts ignore a value that is not a name, and
  the launch keeps the values in memory.

Any `--update-check-*` argument, valid or not, puts the launch in test mode;
on macOS so does a `--smoke-test` without a document. The Linux host refuses
to start with a mistyped hook. On macOS the values are read from the app's
own persistent domain (or the test suite's), never from launch arguments
such as `-LeanMarkUpdateCheck YES`.

On Windows the request's worker thread never touches the window object: it
puts the answer in a result shared with the window, guarded by a mutex,
and the message it posts only signals.

On Linux, `LEANMARK_TEST_SCRIPT=FILE` runs the script in FILE in each page
after it is ready, and prints the page's `test|...` messages as
`LEANMARK_TEST ...` lines. Under any test hook the Linux host prints
`LEANMARK_UPDATE page-shown`, `LEANMARK_UPDATE started`, and
`LEANMARK_UPDATE finished found=<version|none>`.

## How it is tested

No test contacts GitHub.

- `tests/linux/CoreTests.cpp` (Linux CI): version parsing and comparison,
  drafts, pre-releases, bad JSON and error answers, the release page, one
  request a day over three days of hourly launches with the clock injected,
  the Windows version resource, test mode (`RulesForLaunch`), the test store
  values, when a notice shows (`ShowsNotice`), install sources and their
  commands, the package identity result, and the test hooks.
- `tests/linux/linux_update_check.py` (Linux CI, the real host and
  WebKitGTK, against a fake server on 127.0.0.1, every launch with a test
  store): off by default with no request and the version line from
  `package.json`; on, one request after the first page with only the fixed
  headers and no cookie; the time saved in the test store before the
  request; none the same day; one a day later; a dismissed version stays
  dismissed; the same or an older version, a draft, a pre-release, bad JSON,
  403, 429, an answer over 1 MiB, a redirect and no server show nothing and
  leave the document shown; a 64 MiB answer is not read past the first MiB
  or so; a check turned off while its answer is on the way shows nothing,
  and turning it on again brings nothing back, also when it is turned off
  and on again before the answer comes; a launch without a document
  checks after its empty page; the release page button opens only the
  address the host built; two windows make one request, both show the line,
  and dismissing in one clears the other; a smoke test never checks; a
  launch with test hooks but no test address does not check, and without a
  store starts with the check off whatever the user's settings say; the
  user's `settings.ini` and a file that is not a key file are refused as
  test stores; dismissing keeps a choice another process saved meanwhile;
  the time another process saved is read again before deciding; a store
  whose time cannot be saved makes no request; and at the end the user's
  own `[Updates]` values in `settings.ini` are exactly as they were. CTest
  runs it as `leanmark-linux-update-check`.
- `tests/Test-UpdateCheck.ps1` (Windows CI): with an empty test store the
  check is off, no request is made, LeanMark.exe has no TCP connection, and
  `winhttp.dll` is never loaded; then a test store with the check on,
  against a fake server on 127.0.0.1, with the clock injected: one request
  at the first launch, where the page (read through the DevTools test hook)
  names the version and shows the line with the release page button, and
  dismissing it is saved in the test store; none an hour later; one a day
  later; exactly the fixed User-Agent and Accept header plus WinHTTP's Host
  and Connection, and nothing else; no
  connection from LeanMark.exe to any other address; `winhttp.dll` loaded
  only in the two launches that checked; the DevTools hook without a test
  address runs no check and shows the setting off; and the user's own
  update values under
  `HKCU\Software\LeanMark` are exactly as before the run.
- `tests/Test-LeanMark.ps1` (Windows CI, static): WinHTTP delay-loaded in
  both configurations, no cookie and no redirect, the 1 MiB limit, the time
  saved before the request, test mode, the Store install offered no setting
  and saving no values, and the version line read without `version.dll`.
  The build job also checks that the executable's fixed product version
  matches `package.json`.
- `tests/Invoke-ReaderBrowserSmoke.mjs` (Edge on Windows, Chrome on Linux):
  `page-shown` once per load and only once a page is on screen, the version
  line, the setting (off by default, posts the choice), no setting and no
  line without `updateCheck` while the version line stays, the line and its
  button (posts a version, never a URL) with the panels below it, the
  command instead of the button, dismissing, turning the check off hides the
  line and ignores a late answer, the four languages, and WCAG AA contrast
  of the line and the version in every theme.
- `tests/Test-Localization.mjs`: the update strings in English, Simplified
  Chinese, Japanese, and Russian are LeanDoc's wording.
- `tests/linux/Test-LinuxSource.mjs` and `macos/tests/test_static.py`: the
  source guards of the Linux and macOS requests.

The macOS host shares the logic tests through the static checks and
compiles in CI; its request itself has no test on the CI runner yet and
needs a check on a Mac. A real Microsoft Store install, and real winget,
Scoop, and Chocolatey installs, need a check on a Windows machine.

## Differences from LeanDoc

- The Windows version line comes from `LeanMark.exe`'s version resource,
  read with `FindResource` (no `version.dll`), not from a CMake-generated
  header: LeanMark's Windows build is an MSBuild project, and the resource
  is the version CI already checks against `package.json`. macOS uses the
  bundle's `CFBundleShortVersionString`.
- The check starts on the reader's `page-shown` message: LeanMark's reader
  had no `rendered` message.
- Messages from the reader are LeanMark's plain strings (`update-check|on`,
  `open-release|X.Y.Z`), not JSON objects.
- The Content Security Policy stays `connect-src 'none'`.
- On Linux one process has a window per document, so the check is once per
  process and its line goes to every window; dismissing or turning the
  check off in one window updates the others (`updateCheck` and an empty
  `update` message).
- Test mode's other hooks are `LEANMARK_TEST_DEVTOOLS_PORT` (Windows) and
  `LEANMARK_TEST_SCRIPT` (Linux). The Windows host has no smoke test.
- On Linux a smoke test still saves the reader settings it changes, as
  before (`tests/linux/Test-LinuxSettings.sh` relies on it), but never the
  update values.

## Copying this design

- Keep the decision logic in one header without platform calls, and test it
  everywhere the tests run.
- Let the native host make the request; keep the page without network
  access.
- Save the time before the request, not after.
- Treat a smoke test and every test hook as test mode: keep the update
  values out of the user's settings (a test store or memory), and check
  only against a local test server.
- Drop an answer that arrives after the user turned the check off.
- Build the page you open from validated numbers, never from the answer.
- Treat a store install as having no check at all.
