# Changelog

All notable LeanMark changes are recorded here. The project follows semantic
versioning.

## Unreleased

## [0.14.0] - 2026-12-30

### Added

- A file opens where you stopped reading it, also after it was edited and in
  a window of another size. Only hashes and numbers are saved, on this device,
  for the last 1,000 files. "Forget all reading positions" in the settings
  panel removes them. The rules are in `docs/reading-positions.md`.

### Changed

- Documents with many Mermaid diagrams finish drawing sooner. A diagram is
  now measured apart from the document, so the document is not laid out again
  for each label. A long document with many diagrams also needs less memory.
- Every document needs less style work when it opens. The colours of search
  matches are set only on the elements that hold a match, not on every element.

## [0.13.1] - 2026-12-23

### Changed

- Find is faster in long documents (#81). It no longer makes slow calls for
  every piece of text. The matches it finds are the same.
- Documents with thousands of footnotes open faster and use less memory (#82).
- The Linux `.deb` download is about a fifth smaller, 1.4 MB instead of
  1.7 MB (#83). The installed files are the same.

## [0.13.0] - 2026-12-21

### Added

- Russian interface. Windows shows it when the display language is Russian,
  and the Language choice in the settings panel now lists Русский. The reader
  page, the messages the Windows host sends, the start-up errors and the file
  dialog are translated. Ukrainian and Belarusian systems keep English. On
  Linux and macOS the page follows the browser language, so a Russian system
  shows Russian there too. The bundled fonts are Latin only, so the Russian
  text is drawn with the system font, as Chinese and Japanese already are.
  The README has a short Русский section.

## [0.12.0] - 2026-12-11

### Added

- GitHub callouts. A quote that starts with `[!NOTE]`, `[!TIP]`,
  `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` on a line of its own shows as
  GitHub shows it: a title with an icon and a coloured rule, in every theme.
  GitHub's rules decide what counts: the marker in any case, at the top level
  of the document, with text after it. Anything else stays a quote.
- Footnotes. `[^1]` links to a numbered list of notes at the end of the
  document, with links back to each reference, as on GitHub.
- Front matter. A YAML block between `---` lines at the top of a file shows as
  a small table of its keys and values, or as YAML code when it is nested.
  Before, it showed as a rule and a heading made of its lines, and that
  heading moved section copy off by one section.
- Syntax colours in fenced code blocks that name a language, in all five
  themes, with the bundled highlight.js and its 36 common languages. It loads
  only when a document has such a block, like KaTeX for math. A block over
  100,000 characters, or past 2,000,000 characters of code in one document,
  stays plain.
- A copy button on every code block. It shows when you point at the block or
  reach it with Tab, copies the code exactly as written, and says "Copied"
  for a moment. It is translated into Chinese and Japanese.
- `leanmark FILE` from a terminal, a script or an AI agent returns at once.
  On Windows, a launch from Git Bash, a script's pipe or a Scoop shim hands
  the file to a detached copy (or to the open window, as a tab); on Linux the
  reader moves to a session of its own. The macOS app carries a `leanmark`
  command for the Homebrew cask. The README has a section with aliases and
  lines for CLAUDE.md and AGENTS.md.

## [0.11.0] - 2026-12-04

### Added

- Markdown files dragged onto an open LeanMark window now open: in new tabs
  on Windows, in windows of their own on macOS, and on Linux the first in the
  window and the rest in windows of their own. Before, the drop did nothing.
  One drop opens at most 64 files, as many as a second launch passes on in
  Windows.

- A Linux AppImage, `LeanMark-vX-linux-x86_64.AppImage`, with a `.sha256`
  and a build provenance attestation, made from the same build as the
  `.deb`. It holds LeanMark only and uses the system's GTK 4 and WebKitGTK
  6.0; when they are missing it exits with a message that names the
  packages to install. It needs glibc 2.34 and the C++ library of GCC 13
  or newer, so not Debian 12 or Ubuntu 22.04. CI runs it in clean
  Ubuntu 24.04, Fedora 45 and Arch Linux containers. The `.deb` is built
  and packaged as before.

## [0.10.0] - 2026-12-01

### Added

- Settings name the version that is running, as "LeanMark X.Y.Z".
- An optional update check, off unless you turn it on in Settings. When it
  is on, LeanMark asks GitHub at most once a day, after the first page is
  shown, for the number of its latest release, with a fixed User-Agent, no
  cookie, and nothing about you or your documents. If a newer version
  exists, a quiet line under the toolbar says so, with a button that opens
  its release page or, for a winget, Scoop, or Chocolatey install, the
  command that updates it. Being offline or rate limited shows nothing.
  Nothing is downloaded or installed. A LeanMark left open does not check
  again until it is started again. The Microsoft Store edition has no
  update check. [docs/update-check.md](docs/update-check.md) describes it.

### Changed

- The README, the website's questions, SECURITY.md, and the Store listing now
  describe the optional update check instead of saying that LeanMark's code
  makes no network requests. The privacy policy is unchanged.
- On Linux, saving the settings keeps any group of `settings.ini` that it
  does not write itself.

## [0.9.0] - 2026-11-24

### Added

- Math: TeX between `$...$` and `$$...$$` is typeset offline with bundled
  KaTeX 0.19.1 on Windows, Linux and macOS. KaTeX loads only for a document
  that has math, so other documents start and use memory as before. A price
  such as "$5 to $10" stays text, a formula KaTeX cannot read keeps its source
  in the theme's danger colour, and Find counts a word in a formula once.
- Japanese interface. Windows shows it when the display language is
  Japanese, and the Language choice in the settings panel now lists 日本語
  next to System, English and 简体中文. Everything the Simplified Chinese
  interface covers is translated, and the page marks itself as Japanese so
  Windows draws the text with a Japanese font. The README has a short 日本語
  section.

## [0.8.0] - 2026-11-16

### Added

- Simplified Chinese interface. Windows shows it when the display language
  is Simplified Chinese (zh-CN, zh-SG, zh-Hans), and the settings panel has a
  Language choice: System, English, or 简体中文, saved like the theme. The
  toolbar, settings panel, shortcut list, start page, diagram and image
  messages, the host's status and error messages, the file dialog, and the
  start-up error boxes are translated. English stays the fallback for any
  string without a translation. The README has a short 简体中文 section.

### Changed

- The Microsoft Store now lists the app as LeanMark Markdown Viewer.

## [0.7.1] - 2026-11-06

### Fixed

- A document with fewer than two H2 or H3 headings, so no "On this page"
  outline, was shown in a 220 px column in windows 1180 px wide or wider,
  whatever the text width setting. The wide layout kept its outline columns
  and put the text in the first one. The side columns now apply only when
  there is an outline. Present since 0.1.0.

## [0.7.0] - 2026-11-06

### Added

- The "On this page" outline marks the section you are reading as you
  scroll, and keeps that entry in view when the outline is taller than the
  window. The entry gets the theme's muted background, a bar in the link
  colour and the main text colour, in all five themes; with Windows high
  contrast it is underlined. Screen readers hear it as the current location.
  A clicked entry stays marked until you scroll on, and the mark follows
  find, zoom, text width and pictures that finish loading.

### Fixed

- A resize into or out of the narrow (compact) layout laid the page out
  twice since 0.6.0. On a 1 MiB file in Chrome, resizing from 1000 to 700 px
  went from 1,375 to 962 ms.
- On Linux each theme change drew every Mermaid diagram twice, because the
  host sent the theme back to the page.

### Changed

- Opening a document with many repeated headings is faster: on an 8 MiB
  file with 326 copies of each heading, the reader's open script went from
  1,001 to 493 ms. Heading ids stay the same.
- A theme change no longer redraws diagrams when their colours stay the
  same, for example System to Light on a light system.
- The Compare launch time workflow can time v0.4.2 and later, and also
  measures memory with an 8 MiB file and the size of each build.

## [0.6.0] - 2026-10-31

### Added

- A text width setting: Narrow (the 720 px column of 0.5.0, the default),
  Wide (960 px), and Full (the window less its margins). Ctrl+Shift+L steps
  through them, and LeanMark remembers the choice. Settings from 0.5.0 have no
  width and open in Narrow. Code blocks, tables, diagrams, and images stay
  inside the window at every width.
- A settings button in the toolbar. It opens a panel beside the document to
  change the theme, text width, and zoom, and lists every keyboard shortcut.
  Ctrl+/ or F1 opens it, and Escape closes it. The list is built from the same
  tables the key handlers use; on macOS it adds the menu shortcuts.
- A dot on the theme button with one colour per theme: white for Light,
  black for Dark, grey blue for Dim, amber for Dusk, and half white, half
  black for System. The button's tooltip and accessible name include the
  theme, for example "Theme: Dusk (Ctrl+Shift+T)", and System says which
  theme it resolves to. The panel shows the same dot next to each theme.

### Fixed

- Zooming also enlarged the toolbar and tab strip. Each host now keeps its
  web view at 100% and the reader zooms only the document. A zoom level saved
  by 0.5.0 loads at the same text size.
- The note shown in place of an image that cannot load was a light cream box
  in every theme. It now uses the theme's own surface and text colours, with
  text contrast of 5.1 to 1 or more in all four themes.

## [0.5.0] - 2026-10-29

### Added

- Two softer dark themes, Dim (neutral grey) and Dusk (warm), with less
  contrast than Dark for long reading (issue #6). The theme button and
  Ctrl+Shift+T step through System, Light, Dark, Dim and Dusk. Body text
  contrast is 10.1 to 1 in Dim and 10.0 to 1 in Dusk, against 18.5 to 1 in
  Dark, and every text colour meets WCAG AA. Mermaid diagrams follow the
  theme, and on Windows the window opens in the theme's background without a
  white flash.

## [0.4.2] - 2026-10-20

### Fixed

- On Windows, LeanMark showed a white window for about a quarter second when
  it opened with the dark theme, before the reader appeared. The window now
  paints the reader background straight away, and WebView2 starts with the
  theme background instead of white. In five timed launches of each build,
  0.4.1 showed a fully white window in all five, for 0.2 to 0.5 seconds; 0.4.2
  showed none.

## [0.4.1] - 2026-10-20

### Fixed

- An installed LeanMark was slow to start from a file association or the Start
  menu when it was installed from a downloaded ZIP. Explorer marks files
  extracted from a download as coming from the internet, the installer copied
  that mark onto the installed files, and Windows then checked the unsigned
  executable before every launch. The installer now clears the mark on the
  installed copy. Running the 0.4.1 installer over an existing installation
  fixes it. Launches without the mark measure the same in 0.3.0, 0.4.0, and
  0.4.1.
- Installing over, or uninstalling, a LeanMark that is open from the install
  directory stopped with a file-in-use error. Both now ask it to close first,
  wait up to ten seconds, and otherwise stop with a clear message before
  changing anything.

### Added

- `tests/Compare-LaunchTime.ps1` and a Compare launch time workflow that time
  releases and the current branch to a rendered document on Windows.
- `tests/Test-DownloadedInstall.ps1`, run in CI, installs a package marked as
  downloaded and starts the installed copy through the shell.
- The README and the package's INSTALL.txt explain how to clear the mark on a
  portable copy.

## [0.4.0] - 2026-10-20

### Added

- An expand button in the bottom-right corner of every rendered Mermaid
  diagram and every standalone image. It is semi-transparent until hovered or
  focused. It opens the figure in a full-window viewer that follows the reader
  theme and fits the figure to the window. The viewer zooms from 10% to 800%
  with + and -, fits with 0, shows actual size with 1, pans with the arrow keys
  or a drag, zooms at the pointer with Ctrl+wheel, and closes with Escape or a
  click on the background. Inline images such as badges, and images smaller
  than 48 by 24 pixels, get no button.
- Page zoom steps through fixed levels (50% to 300%, the familiar browser
  steps) on all three hosts instead of adding or removing 10% at a time. The
  new level shows briefly at the bottom of the window and is remembered for
  the next launch. Ctrl+= now zooms in as well as Ctrl++.
- On macOS the View menu's zoom commands zoom an expanded figure when one is
  open.
- A browser test for the reader page (`tests/Invoke-ReaderBrowserSmoke.mjs`),
  run in CI with Chrome on Linux and Edge on Windows. The Linux and macOS
  WebKit smoke tests now also expand and restore a figure.
- `packaging/winget/README.md` and a release job that submits each new
  version to winget when a `WINGET_TOKEN` secret is configured.

### Changed

- Faster parser core: UTF-8 validation and JSON escaping test eight bytes at
  a time, and rendered HTML is reserved up front instead of grown by doubling.
  On a 22.8 MiB document, rendering went from 177.7 to 135.4 ms, escaping from
  88.3 to 38.8 ms, and the HTML buffer from 53.0 to 34.3 MiB.
- Copying the whole document no longer parses it for headings first (105.2 to
  3.7 ms on the same document).
- The Linux and macOS hosts release their copy of the rendered HTML once the
  reader has it, and render the file again if the page reloads. The Linux host
  builds its reader message in place instead of copying it.
- The Windows host releases the HTML and the UTF-8 message before WebView2
  copies the UTF-16 one, so one fewer document-sized buffer is alive at once.
- The reader measures reading progress at most once per frame, runs a search
  after a short pause in typing (Enter and F3 run it at once), and builds the
  outline and section-copy buttons in one pass over the headings.

### Fixed

- With "show animations" turned off in the operating system, Mermaid could
  lay a diagram out at the wrong size (a five-box flowchart came out square),
  because the reduced-motion style made every property of every element
  transition. Reduced motion now turns transitions off instead. The website
  had the same rule and is fixed too.
- Mermaid diagrams after the fiftieth showed the "Diagram limit reached"
  message but were still rendered behind it. They are now left unrendered.

## [0.3.0] - 2026-09-23

### Added

- A copy button on every heading. It copies that section, from the heading to
  the next heading of the same or a higher level, subsections included. The
  toolbar Copy button (Ctrl+Shift+C) copies the whole document. On all three
  hosts the copy is the Markdown source read from the file, found with the same
  parser that drew the page, so fenced code that looks like a heading is not
  mistaken for one.
- Tabs on Windows. Opening a Markdown file while LeanMark is running adds a tab
  to the open window instead of starting another reader. Ctrl+Tab and
  Ctrl+Shift+Tab switch tabs, Ctrl+1 to Ctrl+9 select one, Ctrl+W closes one,
  and Ctrl+click or middle-click opens a linked document in a new tab. The open
  dialog accepts several files. A file that is already open is brought forward
  rather than opened twice.
- The Windows host reloads the reader from disk if its renderer process exits,
  instead of leaving a blank window.

### Changed

- Windows runs one reader per executable path. A later launch hands its files
  to the running window through WM_COPYDATA and exits.
- Lower memory on Windows. Median peak private memory for the whole process
  tree fell from 163.91 to 96.79 MiB for the simple fixture, from 205.70 to
  125.31 MiB for the Mermaid showcase, and from 447.66 to 120.56 MiB with five
  documents open (see the README for the method).
- WebView2 now starts with GPU rasterization off, which static text does not
  need. Tracking prevention, SmartScreen checks, and autofill are off and the
  network service runs inside the browser process, because the reader's CSP
  blocks every web request and leaves them nothing to do.
- A background tab keeps no HTML or DOM. Selecting it reads the file again, so
  it never shows stale text, and only the visible tab's file is watched.
- A minimized window stops watching its file, hides and suspends its web view,
  and asks WebView2 to use less memory until it is restored.
- Document images on Windows now load from one origin per open folder,
  `d<N>.doc.leanmark.invalid`, answered by the host with the same path checks
  and image types as the Linux host. A WebView2 folder mapping only applies
  after a page reload, which tabs from new folders cannot wait for.
- The Windows and Linux hosts build each message to the reader in one buffer.
  The Windows host no longer keeps the rendered HTML after sending it, and no
  longer copies each file into a second buffer before parsing it.
- `tests/Measure-Performance.ps1` accepts several documents for one launch.

## [0.2.0] - 2026-08-08

### Added

- Native Linux x86-64 host using GTK 4 and WebKitGTK 6.0, packaged for
  Ubuntu 24.04 and compatible Debian-based systems.
- Native Universal 2 macOS host using AppKit and WKWebView for Intel and Apple
  silicon.
- Shared portable C++ Markdown core and one platform-neutral reader bridge.
- Cross-platform asset staging, package verification, and release aggregation.
- Native Markdown document declarations for Linux desktop environments and
  macOS Finder.
- Architecture and security documentation for the three host implementations.

### Changed

- Public documentation now describes the project and its platform support in
  neutral language instead of assuming a Windows machine.
- Reader assets use a confined document-resource scheme on WebKit hosts while
  preserving the existing WebView2 virtual host.
- Community issue and review templates collect operating-system and system
  web-runtime evidence.

### Known limitations

- Windows binaries remain unsigned.
- The macOS bundle is ad-hoc signed and is not notarized; a Developer ID
  release requires Apple Developer Program credentials.
- The Linux package targets Ubuntu 24.04 / Debian-compatible x86-64 systems;
  it is not a distro-independent package.
- Platform-specific performance figures are not interchangeable. The published
  baseline remains explicitly scoped to the verified Windows configuration.

## [0.1.0] - 2026-08-08

### Added

- Focused, read-only CommonMark and GFM viewing on Windows x64.
- Offline Mermaid 11.16.1 rendering with lazy bundle loading.
- Local images, relative Markdown links, outline, find, zoom, print, themes,
  reading progress, and safe live refresh.
- Native C++17 host with MD4C and a hardened WebView2 reader.
- Per-user Open With and Default Apps integration with owned-file uninstall.
- Hostile-input, DOM, runtime, installer, and performance verification.
- Reproducible Windows ZIP packaging with a SHA-256 sidecar.
- MIT license, contributor guidance, security policy, roadmap, and issue forms.
- Branded application icon and the public LeanMark product site.

### Known limitations

- The Windows executable is not yet code signed.
- Windows x64 is the only shipped platform.
- WebView2 keeps the package small but uses a browser-process memory footprint.
- LeanMark reads Markdown; it does not edit or manage a document vault.

[0.14.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.14.0
[0.13.1]: https://github.com/abooodbah/leanmark/releases/tag/v0.13.1
[0.13.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.13.0
[0.12.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.12.0
[0.11.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.11.0
[0.10.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.10.0
[0.9.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.9.0
[0.8.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.8.0
[0.7.1]: https://github.com/abooodbah/leanmark/releases/tag/v0.7.1
[0.7.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.7.0
[0.6.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.6.0
[0.5.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.5.0
[0.4.2]: https://github.com/abooodbah/leanmark/releases/tag/v0.4.2
[0.4.1]: https://github.com/abooodbah/leanmark/releases/tag/v0.4.1
[0.4.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.4.0
[0.3.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.3.0
[0.2.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.2.0
[0.1.0]: https://github.com/abooodbah/leanmark/releases/tag/v0.1.0
