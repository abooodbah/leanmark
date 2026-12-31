# LeanMark: a free Markdown viewer for Windows, Linux and macOS

Read Markdown files without opening an editor, including the .md files your AI tools write.

LeanMark reloads the page when the file changes on disk and keeps your place, so you can leave a plan or report open and watch it update as it is written. Raw HTML is off and remote content is blocked, so a file cannot run its own scripts or load anything from the internet.

Mermaid diagrams and math formulas render offline too. LeanMark uses the system web view, with no bundled browser, no Electron, and no telemetry. About 74 ms to a visible window and 97 MiB peak private memory on Windows 11 (measured with 0.3.0).

[简体中文](#简体中文) · [日本語](#日本語) · [Русский](#русский) · [Website](https://abooodbah.github.io/leanmark/) · [Microsoft Store](https://apps.microsoft.com/detail/9MSS4WKJ22ZV) · `winget install abooodbah.LeanMark` · `choco install leanmark` · [All Lean apps](https://abooodbah.github.io/)

[![Android: join the test](https://img.shields.io/badge/Android-join%20the%20test-1a7f37?logo=android&logoColor=white)](#android-closed-test) [![winget version](https://img.shields.io/winget/v/abooodbah.LeanMark?label=winget)](https://github.com/microsoft/winget-pkgs/tree/master/manifests/a/abooodbah/LeanMark) [![Microsoft Store](https://img.shields.io/badge/Microsoft%20Store-9MSS4WKJ22ZV-0078d4)](https://apps.microsoft.com/detail/9MSS4WKJ22ZV) [![License: MIT](https://img.shields.io/github/license/abooodbah/leanmark)](LICENSE) [![GitHub release downloads](https://img.shields.io/github/downloads/abooodbah/leanmark/total)](https://github.com/abooodbah/leanmark/releases)

<a href="https://apps.microsoft.com/detail/9MSS4WKJ22ZV"><img src="site/assets/microsoft-store-badge.svg" width="201" height="55" alt="Download LeanMark from the Microsoft Store"></a> <a href="https://alternativeto.net/software/leanmark/about/?utm_source=badge&utm_medium=referral"><img src="site/assets/alternativeto-badge.svg" width="171" height="55" alt="LeanMark is listed on AlternativeTo"></a>

Reviewed by [Softonic](https://en.softonic.com/downloads/free-markdown-editor-for-windows#leanmark) · Listed in [awesome-mac](https://github.com/jaywcjlove/awesome-mac), [open-source-mac-os-apps](https://github.com/serhii-londar/open-source-mac-os-apps) and [awesome-linux-apps](https://github.com/cuongtk8/awesome-linux-apps)

![Claude Code in a terminal writing PLAN.md on the left, and LeanMark reloading the file on the right](docs/images/leanmark-live-update.gif)

*Claude Code writes PLAN.md on the left and ticks each box as it finishes a step. LeanMark reloads the file on the right. Pauses are shortened. The edits play at the speed they happened.*

<a href="https://www.youtube.com/watch?v=VV7cqv7ZTYg"><img src="site/assets/leanmark-video.jpg" width="480" alt="Watch the one-minute video: read the Markdown files Claude and ChatGPT write"></a>

[Watch the one-minute video: read the Markdown files Claude and ChatGPT write](https://www.youtube.com/watch?v=VV7cqv7ZTYg)

![LeanMark showing a Mermaid flowchart and a table, with two documents open as tabs](docs/images/leanmark-mermaid.png)

*A Mermaid flowchart and a GFM table rendered offline, with a second document
open in a tab.*

![LeanMark's diagram viewer showing a Mermaid flowchart enlarged to fit the window, with zoom controls](docs/images/leanmark-diagram-viewer.png)

*The expand button in a diagram's corner opens it full-window, fitted and
zoomable.*

![LeanMark showing inline and display math in the Dusk theme, with the settings panel open beside the document](docs/images/leanmark-settings.png)

*Math typeset offline with the bundled KaTeX, beside the settings panel for
theme, text width, zoom and language.*

Most Markdown tools are editors. VS Code, Typora, Obsidian, and MarkText are
built for writing, and most of them run on Electron. LeanMark is for reading.

It renders GitHub-flavored Markdown, local images, and Mermaid diagrams entirely
offline, using the system web runtime rather than a bundled Chromium. Raw HTML is
disabled, a strict CSP is enforced, and remote images and navigation are blocked,
which makes it usable in environments where outbound network calls are not
permitted.

## 简体中文

LeanMark 是一款免费的 Markdown 阅读器，支持 Windows、Linux 和 macOS。无需打开编辑器即可阅读 Markdown 文件，包括 AI 工具生成的 .md 文件。

![左侧终端中的 Claude Code 编写 PLAN.md，右侧的 LeanMark 随之重新加载](docs/images/leanmark-live-update.gif)

*左侧的 Claude Code 编写 PLAN.md，每完成一步就勾选一项。右侧的 LeanMark 随之重新加载。等待的部分已缩短，编辑过程按实际速度播放。*

- **实时刷新**：文件在磁盘上被修改时，LeanMark 会重新加载页面，并保持当前的阅读位置。可以把计划或报告一直开着，看着它边写边更新。
- **安全**：原始 HTML 处于关闭状态，远程内容会被阻止，因此文件无法运行自己的脚本，也无法从互联网加载任何内容。
- **Mermaid 离线渲染**：Mermaid 图表在本机渲染，不需要联网。
- **数学公式**：`$...$` 和 `$$...$$` 之间的 TeX 公式用内置的 KaTeX 在本机排版。
- **轻量**：使用系统自带的 Web 视图（Windows 上是 WebView2），不捆绑浏览器，不使用 Electron，没有遥测。

从 0.8.0 版起，Windows 版的界面支持简体中文：系统显示语言为简体中文时自动使用中文，也可以在“设置”的“语言”中选择“跟随系统”、English 或“简体中文”。

在 Windows 上安装：

```powershell
winget install abooodbah.LeanMark
```

也可以从 [Microsoft Store](https://apps.microsoft.com/detail/9MSS4WKJ22ZV) 安装，或使用 Scoop：

```powershell
scoop bucket add lean https://github.com/abooodbah/scoop-bucket
scoop install lean/leanmark
```

或在管理员 PowerShell 中使用 Chocolatey：

```powershell
choco install leanmark -y
```

Linux（.deb）和 macOS 版本见 [Releases](https://github.com/abooodbah/leanmark/releases) 页面。其余说明见下方的英文文档。

## 日本語

LeanMark は Windows、Linux、macOS 向けの無料の Markdown リーダーです。エディターを開かずに Markdown ファイルを読めます。AI ツールが書き出す .md ファイルも読めます。

![左のターミナルで Claude Code が PLAN.md を書き、右の LeanMark がそのファイルを再読み込みする様子](docs/images/leanmark-live-update.gif)

*左の Claude Code が PLAN.md を書き、手順を終えるたびにチェックを入れます。右の LeanMark はそのたびに再読み込みします。待ち時間は短縮し、編集の部分は実際の速さで再生しています。*

- **自動再読み込み**：ファイルがディスク上で変更されると、LeanMark はページを再読み込みし、読んでいた位置を保ちます。計画やレポートを開いたままにして、書き進められる様子を見ることができます。
- **安全**：生の HTML は無効で、外部のコンテンツはブロックされます。そのため、ファイルが独自のスクリプトを実行したり、インターネットから何かを読み込んだりすることはできません。
- **Mermaid をオフラインで描画**：Mermaid の図はこのコンピューター上で描画され、インターネット接続は必要ありません。
- **数式**：`$...$` と `$$...$$` で囲んだ TeX の数式は、内蔵の KaTeX でこのコンピューター上で組版されます。
- **軽量**：システムの Web ビュー（Windows では WebView2）を使います。ブラウザーは同梱せず、Electron も使わず、テレメトリもありません。

0.9.0 から、Windows 版の画面は日本語に対応しています。Windows の表示言語が日本語のときは自動で日本語になります。「設定」の「言語」で、「システム」、English、简体中文、日本語から選ぶこともできます。

Windows では次のコマンドでインストールできます。

```powershell
winget install abooodbah.LeanMark
```

[Microsoft Store](https://apps.microsoft.com/detail/9MSS4WKJ22ZV) からもインストールできます。Scoop を使う場合：

```powershell
scoop bucket add lean https://github.com/abooodbah/scoop-bucket
scoop install lean/leanmark
```

管理者の PowerShell で Chocolatey を使う場合：

```powershell
choco install leanmark -y
```

Linux（.deb）版と macOS 版は [Releases](https://github.com/abooodbah/leanmark/releases) ページにあります。そのほかの説明は、下の英語のドキュメントをご覧ください。

## Русский

LeanMark: бесплатная программа для чтения файлов Markdown на Windows, Linux и macOS. Она позволяет читать файлы .md, не открывая редактор, в том числе файлы, которые пишут ИИ-инструменты. Страница обновляется при изменении файла на диске, диаграммы Mermaid и формулы строятся без интернета, а исходный HTML в файле отключён.

Интерфейс есть на русском языке. В Windows он включается сам, если язык системы русский. Язык можно выбрать и вручную: в «Настройках» (Ctrl+/) в разделе «Язык» выберите «Как в системе», English, 简体中文, 日本語 или Русский. Украинский и белорусский системные языки по-прежнему дают английский интерфейс.

Установка в Windows:

```powershell
winget install abooodbah.LeanMark
```

Программу можно также установить из [Microsoft Store](https://apps.microsoft.com/detail/9MSS4WKJ22ZV). Версии для Linux (.deb) и macOS есть на странице [Releases](https://github.com/abooodbah/leanmark/releases). Остальное описание приведено ниже, на английском.

## Install

On Windows:

```powershell
winget install abooodbah.LeanMark
```

This installs the portable Windows build. The optional installer inside the ZIP
adds Start menu and Open With entries; see [Windows x64](#windows-x64). To move
an existing winget installation to the newest release:

```powershell
winget upgrade abooodbah.LeanMark
```

A new version reaches winget once the community repository has accepted its
manifest, which can take a few days after the GitHub release.

### Microsoft Store

<a href="https://apps.microsoft.com/detail/9MSS4WKJ22ZV"><img src="https://get.microsoft.com/images/en-us%20dark.svg" width="200" alt="Download from the Microsoft Store"></a>

LeanMark is also in the [Microsoft Store](https://apps.microsoft.com/detail/9MSS4WKJ22ZV).
The Store build is signed by Microsoft, so Windows installs it without the
SmartScreen warning that the unsigned GitHub ZIP can show. It can also be
installed from the Store with winget:

```powershell
winget install --id 9MSS4WKJ22ZV --source msstore
```

### Scoop

```powershell
scoop bucket add lean https://github.com/abooodbah/scoop-bucket
scoop install lean/leanmark
```

### Chocolatey

From an administrator PowerShell:

```powershell
choco install leanmark -y
```

The [LeanMark package](https://community.chocolatey.org/packages/leanmark) installs
the portable Windows ZIP from the GitHub release, checks its SHA-256, and adds a
Start menu shortcut and a command-line shim. To move an existing Chocolatey
installation to the newest release:

```powershell
choco upgrade leanmark -y
```

A new version reaches Chocolatey once its moderators have approved the package,
which can take a few days after the GitHub release.

### Homebrew (macOS)

```bash
brew install --cask abooodbah/tap/leanmark
```

The macOS build is not notarized by Apple, so macOS blocks the first launch.
Open LeanMark once, then choose **Open Anyway** under System Settings > Privacy &
Security. Later launches open normally.

### GitHub Releases

Windows, Linux (.deb), and macOS builds are also on the
[Releases](https://github.com/abooodbah/leanmark/releases) page. To hear about
new versions, follow the [releases feed](https://github.com/abooodbah/leanmark/releases.atom)
in a feed reader.

### Android (closed test)

LeanMark for Android is in a closed test on Google Play before its public release.
Google requires at least 12 testers for 14 days in a row before the app can be
released, so every tester helps. To join:

1. Join the [Lean Apps testers group](https://groups.google.com/g/lean-apps-testers) with the Google account you use
   on your phone.
2. On your phone, open the [LeanMark tester page](https://play.google.com/apps/testing/io.github.abooodbah.leanmark), tap
   **Become a tester**, then install LeanMark from Google Play.

If the tester page says the app is not available yet, Google is still reviewing
the test; try again a day later. Google asks testers to keep the app installed
for 14 days. The APK is also attached to each
[Android release](https://github.com/abooodbah/leanmark-android/releases).

## Use it from a terminal or an AI agent

`leanmark plan.md` opens the file and gives the prompt back at once, so a script
or an AI agent is never left waiting. On Windows the file opens as a new tab in
the LeanMark window that is already open; on Linux and macOS it opens in a new
window. LeanMark reloads the file whenever it changes on disk.

The `leanmark` command comes with the winget, Scoop, Chocolatey and Microsoft
Store installs, the .deb (`/usr/bin/leanmark`), and the Homebrew cask. For the
per-user installer in the ZIP, or an AppImage, add an alias.

PowerShell, in your `$PROFILE`:

```powershell
Set-Alias leanmark "$env:LOCALAPPDATA\Programs\LeanMark\LeanMark.exe"
```

Git Bash on Windows, in `~/.bashrc`:

```bash
alias leanmark='"$LOCALAPPDATA/Programs/LeanMark/LeanMark.exe"'
```

bash on Linux with the AppImage, in `~/.bashrc` (use the path where you keep
the AppImage):

```bash
leanmark() { setsid -f ~/Applications/LeanMark.AppImage "$@" >/dev/null 2>&1; }
```

To have an AI agent show you what it writes, add one line to its instructions.

In `CLAUDE.md`:

```markdown
After writing a plan or report in Markdown, run `leanmark <file>` so I can read it; LeanMark reloads it as you edit.
```

In `AGENTS.md`:

```markdown
When you write a plan, review or report as a Markdown file, run `leanmark <file>` once; it returns at once, and LeanMark shows each later change.
```

## Platform releases

| Operating system | Architecture | v0.14.0 artifact | Runtime and verification |
| --- | --- | --- | --- |
| Windows 10 / 11 | x64 | [ZIP](https://github.com/abooodbah/leanmark/releases/download/v0.14.0/LeanMark-v0.14.0-windows-x64.zip), 1.9 MB | Evergreen WebView2; CI-built, with source checks and the reader page tested in Edge |
| Ubuntu 24.04 / compatible Debian-based systems | x86-64 | [DEB](https://github.com/abooodbah/leanmark/releases/download/v0.14.0/LeanMark-v0.14.0-linux-x86_64.deb), 1.4 MB | GTK 4 + WebKitGTK 6.0; package and WebKit smoke-verified in CI |
| Other x86-64 distributions with glibc 2.34+ and GCC 13's C++ library | x86-64 | [AppImage](https://github.com/abooodbah/leanmark/releases/download/v0.14.0/LeanMark-v0.14.0-linux-x86_64.AppImage), 2.6 MB | System GTK 4 + WebKitGTK 6.0; run in clean Ubuntu 24.04, Fedora 45 and Arch Linux containers in CI |
| macOS 12 or later | Intel + Apple silicon | [Universal app preview ZIP](https://github.com/abooodbah/leanmark/releases/download/v0.14.0/LeanMark-v0.14.0-macos-universal-preview.zip), 1.9 MB | Preview: system WKWebView; CI verifies both Mach-O slices and a real WebKit smoke test |

Each artifact has an adjacent <code>.sha256</code> sidecar on the
[v0.14.0 release](https://github.com/abooodbah/leanmark/releases/tag/v0.14.0).
The verification column records tested coverage; it does not imply publisher
signing. The Windows column reflects CI; the WebView2 window itself was
runtime-verified on Windows 11 for 0.6.0, from a CI build of the same source.
0.7.0 was tested in CI only. The 0.7.1 column fix was also checked in the
WebView2 window on Windows 11, from a CI build of the fix branch. 0.8.0
was tested in CI only. 0.9.0 also passed the runtime and DOM suites on
Windows 11 against a local build of the same source.
0.10.0 passed the Windows, Linux and macOS suites in CI, and its update check
was also tried on a Windows 11 laptop. 0.11.0 passed the same suites in CI;
its contributor tried the file drop on Windows 11, and no drop was tried on a
Linux or macOS desktop.
0.12.0 passed the Windows suites and the reader page checks on Windows 11 and
the Linux suites under WSL against local builds; macOS was tested in CI only.
0.13.0 passed the Windows, Linux and macOS suites in CI; the Russian interface
was checked in a headless browser, and not yet in a Windows window or on a
Russian-language macOS or Linux desktop.
0.13.1 passed the same suites in CI; its speed was measured on Linux only.
0.14.0 passed the same suites in CI; it was not tried by hand.
Windows ARM64 and Linux ARM64 are not part of this release.

> [!IMPORTANT]
> The Windows executable on GitHub Releases is unsigned; the
> [Microsoft Store](https://apps.microsoft.com/detail/9MSS4WKJ22ZV) build is signed by
> Microsoft. The macOS preview bundle is ad-hoc signed with
> the hardened-runtime flag but is not Developer ID signed or notarized.
> Windows SmartScreen or macOS Gatekeeper may therefore require an explicit
> trust decision. Official project binaries are limited to assets attached to
> this repository's GitHub Releases. The published checksum proves byte
> identity with the release asset; it does not replace platform code signing.

Releases after 0.8.0 also carry a build provenance attestation: a record,
signed through GitHub, that the file was built by this repository's release
workflow from the tagged source. To check one with the GitHub CLI:

```sh
gh attestation verify <downloaded file> --repo abooodbah/leanmark
```

This shows where a file was built. It is not code signing and does not change
the SmartScreen or Gatekeeper prompt.

## Package use

### Windows x64

The extracted ZIP is portable. <code>LeanMark.exe</code>,
<code>WebView2Loader.dll</code>, and the <code>assets</code> directory must
remain together. Markdown paths may be opened from the application or passed
as command-line arguments.

Windows marks files extracted from a downloaded ZIP as coming from the
internet and, because the executable is unsigned, checks
<code>LeanMark.exe</code> before every launch started from Explorer or a file
association, which makes each one slower. The installer below clears that mark
on the installed copy. For a portable copy, clear it once from the extracted
folder:

~~~powershell
Get-ChildItem -Recurse | Unblock-File
~~~

The optional current-user integration entry point is:

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\installer\install.ps1 -OpenDefaultAppsSettings
~~~

It copies LeanMark to <code>%LOCALAPPDATA%\Programs\LeanMark</code>, creates
Start menu and Open With entries, and registers Default Apps capabilities. It
does not write or delete Windows' protected <code>UserChoice</code> value.
Removal is available through Windows Settings or the installed uninstaller:

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\LeanMark\uninstall.ps1"
~~~

### Linux x86-64

The Debian package declares its GTK 4 and WebKitGTK 6.0 dependencies. A local
download can be installed through APT:

~~~sh
sudo apt install ./LeanMark-v0.14.0-linux-x86_64.deb
~~~

The package installs <code>/usr/bin/leanmark</code>, desktop and AppStream
metadata, the application icon, and the offline reader assets. It advertises
Markdown support to the desktop without forcibly replacing an existing default
application.

From 0.11.0 each release also carries `LeanMark-vX-linux-x86_64.AppImage` for other
x86-64 distributions. It holds LeanMark only and uses the system's GTK 4 and
WebKitGTK 6.0, so install those first (Fedora: `sudo dnf install gtk4
webkitgtk6.0`; Arch Linux: `sudo pacman -S gtk4 webkitgtk-6.0`), then:

~~~sh
chmod +x LeanMark-vX-linux-x86_64.AppImage
./LeanMark-vX-linux-x86_64.AppImage notes.md
~~~

It needs glibc 2.34 or newer, the C++ library of GCC 13 or newer
(`GLIBCXX_3.4.32`), and a distribution that packages WebKitGTK 6.0. Debian 12
and Ubuntu 22.04 ship the older one of GCC 12, so it is not for them. If GTK
4 or WebKitGTK 6.0 is missing it exits with a message that names the package to
install. It does not add a menu entry or file association; a tool such as
Gear Lever or AppImageLauncher can do that. CI runs it in clean Ubuntu 24.04,
Fedora 45 and Arch Linux containers.

### macOS universal preview

The ZIP contains <code>LeanMark.app</code> with native Intel and Apple-silicon
slices. The application bundle may be placed in <code>/Applications</code> or
another application directory. Finder recognizes the four supported Markdown
extensions and offers LeanMark as a viewer.

Because the v0.14.0 preview is not notarized, Gatekeeper may block the first launch.
macOS records any explicit approval under **System Settings > Privacy &
Security**. Environments that require a Developer ID/notarized application are
not supported by this release.

## Use cases and scope

LeanMark is designed for:

- opening a local README or generated report without loading an editor;
- offline GFM tables, task lists, local images, Mermaid diagrams, and math;
- focused reading without vault, workspace, or authoring features; and
- inspectable, MIT-licensed source with reproducible package checks.

LeanMark is not a Markdown editor, an Obsidian-style knowledge base, a
browser-free renderer, or a claim to the lowest possible RAM use.

## Reader features

- CommonMark plus GFM tables, task lists, autolinks, and strikethrough.
- GitHub callouts (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, and
  `[!CAUTION]`) with their title, icon, and colour, by GitHub's rules.
- Footnotes (`[^1]`) with a numbered list and back links, and YAML front
  matter shown as a table of keys and values, as on GitHub.
- Syntax colours for fenced code that names a language (36 common languages,
  with bundled highlight.js), in every theme. highlight.js loads only when a
  document has such a block.
- A copy button on each code block, shown on hover or keyboard focus, that
  copies the code exactly as written.
- Lazy, offline Mermaid rendering with strict mode and bounded diagram input.
- Math between `$...$` (inline) and `$$...$$` (display), typeset offline with
  bundled KaTeX. KaTeX loads only when a document has math. A price such as
  "$5 to $10" stays text, and a formula KaTeX cannot read keeps its source.
- Relative local images and relative Markdown document links.
- Automatic outline, find, reading progress, and printing.
- The "On this page" outline marks the section you are reading and keeps
  that entry in view as you scroll.
- Five reader themes: System, Light, Dark, and two softer dark themes, Dim
  (neutral grey) and Dusk (warm), with less contrast than Dark for long
  reading. The theme button in the toolbar, or Ctrl+Shift+T, steps through
  them, and LeanMark remembers the choice. A small dot on the button shows the
  theme's page and text colours, and the button's tooltip names it.
- Document zoom in fixed steps (50, 67, 75, 80, 90, 100, 110, 125, 150, 175,
  200, 250, and 300%). Only the document grows; the toolbar and tabs keep
  their size. The new level shows briefly, and LeanMark remembers it for the
  next launch.
- Three text widths: Narrow (a 720 px column, the default), Wide (960 px),
  and Full (the window less its margins). Ctrl+Shift+L steps through them, and
  LeanMark remembers the choice.
- A settings button in the toolbar opens a panel beside the document to change
  the theme, text width, and zoom. It also lists every keyboard shortcut,
  names LeanMark's version, and holds the update check, which is off unless
  you turn it on ([Privacy and security](#privacy-and-security)).
  Ctrl+/ or F1 opens it, and Escape closes it.
- An expand button in the bottom-right corner of every Mermaid diagram and
  standalone image. It opens the figure full-window, fitted to the window,
  with its own zoom from 10% to 800%, panning, and keyboard control. Inline
  images such as badges and very small images get no button.
- A copy button on every heading that copies that section's Markdown, and a
  toolbar button that copies the whole file. The copy comes from the file, not
  the rendered page.
- On Windows, every Markdown file you open joins the running window as a tab.
  Background tabs keep no rendered page and are read again when selected.
- A file opens where you stopped reading it, also after it was edited
  ([how the place is found](docs/reading-positions.md)). Only this device
  knows the place, and one button in Settings forgets them all.
- Live refresh after a save while retaining the last complete render and
  approximate reading position.
- Support for <code>.md</code>, <code>.markdown</code>, <code>.mdown</code>,
  and <code>.mkd</code>.
- UTF-8 validation and a 32 MiB document safety limit.

| Action | Windows / Linux | macOS |
| --- | --- | --- |
| Open a Markdown file | Ctrl+O | Command+O |
| Find | Ctrl+F | Command+F |
| Next / previous match | Enter / Shift+Enter or F3 / Shift+F3 | Enter / Shift+Enter |
| Reload from disk | Ctrl+R | Command+R |
| Zoom in / out / reset | Ctrl++ (or Ctrl+=) / Ctrl+- / Ctrl+0 | Command++ / Command+- / Command+0 |
| Cycle reader theme | Ctrl+Shift+T | Command+Shift+T |
| Cycle text width | Ctrl+Shift+L | Command+Shift+L |
| Settings and shortcuts | Ctrl+/ or F1 | Command+/, Command+, or F1 |
| Copy the whole document | Ctrl+Shift+C | Command+Shift+C |
| Next / previous tab (Windows) | Ctrl+Tab / Ctrl+Shift+Tab | Window menu |
| Go to tab 1 to 8 / last tab (Windows) | Ctrl+1 to Ctrl+8 / Ctrl+9 | Window menu |
| Close tab (Windows) | Ctrl+W | Window menu |
| Open a link in a new tab (Windows) | Ctrl+click or middle-click | Not available |
| Print | Ctrl+P | Command+P |
| Leave find | Escape | Escape |
| Close the settings panel | Escape | Escape |

The settings panel lists these keys as this window handles them, including
the find box, tab strip, and figure viewer keys.

LeanMark saves the theme, zoom, and text width per user: on Windows under
`HKEY_CURRENT_USER\Software\LeanMark` (`Theme`, `ZoomPercent`, `TextWidth`),
on Linux in `~/.config/leanmark/settings.ini` (`[Reader]` `Theme`, `Zoom`,
`Width`), and on macOS in the app's defaults (`LeanMarkTheme`, `LeanMarkZoom`,
`LeanMarkTextWidth`). Settings saved by 0.5.0 have no width and open in
Narrow. The update check's choice, the time of its last check, and a version
you dismissed are saved beside them (`UpdateCheck`, `UpdateCheckLast`,
`UpdateDismissed`; `[Updates]` `Check`, `LastCheck`, `Dismissed`;
`LeanMarkUpdateCheck`, `LeanMarkUpdateCheckLast`, `LeanMarkUpdateDismissed`).

The reading positions are in one small file, `places.txt`: in
`%LOCALAPPDATA%\LeanMark` on Windows, `~/.local/state/leanmark` on Linux, and
`~/Library/Application Support/LeanMark` on macOS. It holds a hash of each
file's path and a place made of numbers and hashes, for the last 1,000 files.
It holds no names and no text. **Forget all reading positions** in the
settings panel removes it.

In the figure viewer, opened with a figure's expand button:

| Action | Keys and pointer |
| --- | --- |
| Zoom in / out | + or = / - (with or without Ctrl or Command), or Ctrl+wheel at the pointer |
| Fit to the window / actual size | 0 / 1, or double-click to switch between them |
| Pan | Arrow keys (Shift for larger steps), drag, or the scroll wheel |
| Close | Escape, the close button, or a click on the empty background |

Mermaid uses its familiar fenced syntax:

~~~~text
~~~mermaid
flowchart LR
    File[Markdown file] --> Parse[Portable MD4C core]
    Parse --> Host[Native desktop host]
    Host --> Read[LeanMark reader]
~~~
~~~~

## Architecture

~~~mermaid
flowchart LR
    File[Local Markdown file] --> Core[Portable C++ / MD4C core]
    Core --> Host{Native host}
    Host -->|Win32| W[WebView2]
    Host -->|GTK 4| L[WebKitGTK]
    Host -->|AppKit| M[WKWebView]
    W --> Reader[Shared offline reader]
    L --> Reader
    M --> Reader
~~~

The parser owns UTF-8 validation, the 32 MiB limit, GFM rendering, raw-HTML
disablement, and Mermaid detection. Native hosts own file dialogs, file
watching, appearance, printing, external links, and web-runtime policy. The
reader HTML, CSS, JavaScript, Mermaid bundle, and fonts are identical across
packages.

The rationale and security contract are documented in
[the cross-platform architecture decision](https://github.com/abooodbah/leanmark/blob/main/docs/architecture/cross-platform-port.md).

## Measured Windows footprint

A small package does not imply a tiny in-memory process tree. The figures below
compare the 0.2.0 and 0.3.0 releases on the same machine and day.
Each is the median of ten warm launches from
<code>tests/Measure-Performance.ps1</code> with a three-second observation
window, and covers LeanMark plus every WebView2 process it starts. No Linux or
macOS values are inferred from them.

| Measurement | Simple, 0.2.0 | Simple, 0.3.0 | Showcase, 0.2.0 | Showcase, 0.3.0 |
| --- | ---: | ---: | ---: | ---: |
| Native window visible | 70.39 ms | 74.15 ms | 93.43 ms | 88.62 ms |
| Peak private memory, full process tree | 163.91 MiB | 96.79 MiB | 205.70 MiB | 125.31 MiB |
| Peak working set, full process tree | 335.57 MiB | 294.71 MiB | 372.25 MiB | 339.08 MiB |
| Observed process count | 7 | 6 | 7 | 6 |

Opening five documents in one launch (the four test fixtures and this README)
peaked at 447.66 MiB private and 15 processes in 0.2.0, which started a reader
per document. 0.3.0 opens them as tabs of one reader and peaked at
120.56 MiB and 6 processes, because only the visible tab is rendered. Two of the
ten 0.2.0 launches joined the previous launch's still-running browser, so their
trees were incomplete; that median uses the other eight.

Environment: Windows 11 Pro build 26200, Intel Core i7-13620H, 16 logical
processors, 15.6 GiB RAM, and WebView2 Runtime 153.0.4234.48. Hardware, system
state, runtime version, and document complexity affect results.

The Windows process-tree figures have not been re-measured for 0.4.0. Its
efficiency work is in the shared parser core, which every host uses, and in
how each host hands a document to its reader. The core was timed on a 22.8 MiB
generated document (this README and the showcase fixture repeated), best of
five runs, on Linux x86-64 with GCC 13 at -O2:

| Core step, 22.8 MiB document | 0.3.0 | 0.4.0 |
| --- | ---: | ---: |
| Validate and render to HTML | 177.7 ms | 135.4 ms |
| Escape the HTML for the reader message | 88.3 ms | 38.8 ms |
| Copy the whole document as Markdown | 105.2 ms | 3.7 ms |
| Memory held by the rendered HTML (27.9 MiB of text) | 53.0 MiB | 34.3 MiB |

In 0.3.0 the Linux and macOS hosts kept that HTML for as long as the window was
open; 0.4.0 releases it once the reader has the page. Windows already released
it, and now does so before the message is converted for WebView2, so one fewer
document-sized buffer is alive at the peak.

The measurement helper and method are documented in
[tests/README.md](https://github.com/abooodbah/leanmark/blob/main/tests/README.md).
No unmeasured comparison against VS Code or
another application is claimed.

## Privacy and security

Markdown is treated as untrusted input:

- MD4C runs with raw HTML disabled.
- The reader uses a strict, deny-by-default Content Security Policy.
- Application assets and current-document images use separate origins.
- Document image handlers canonicalize paths and reject directory traversal and
  symlink escapes.
- Remote images, unrequested navigation, downloads, popups, permissions, and
  script dialogs are blocked.
- Mermaid runs with <code>securityLevel: "strict"</code>.
- External HTTP(S) and mail links leave the reader only after a click and open
  through the operating-system handler. No command shell is involved.
- WebKit hosts use nonpersistent browser data stores; all rendering libraries
  and fonts are bundled locally.

LeanMark's own code makes no network request unless you turn on the update
check in Settings. It is off by default. When it is on, LeanMark asks GitHub
at most once a day for the number of its latest release, after the first page
is shown, with a fixed User-Agent and no cookie; nothing about you or your
documents is sent, and nothing is downloaded. If a newer version exists, a
line under the toolbar says so and offers its release page, or, for a winget,
Scoop, or Chocolatey install, shows the command that updates it.
[docs/update-check.md](docs/update-check.md) gives the details. The Microsoft
Store edition has no update check: the Store updates it.

On Windows, the page is drawn by Microsoft's WebView2 runtime, which can
contact Microsoft services on its own. On one Windows 11 PC with a work
account added to Windows, the runtime held two connections to Microsoft 365
(`substrate.office.com`, port 443) while LeanMark 0.3.0 was open. Chromium's network log from that launch recorded no
request other than LeanMark's local reader page and Windows proxy
auto-detection (WPAD) lookups, so the connections do not come from the document
or the reader. They also appeared with a new, empty WebView2 profile. Other PCs
have not been measured.

Windows security smoke tests exercise hostile input in WebView2. Linux and
macOS CI run their platform-specific source policy, core, package/bundle, and
real-WebKit checks.

Private vulnerability reports follow
[SECURITY.md](https://github.com/abooodbah/leanmark/blob/main/SECURITY.md).

## Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

LeanMark saves your settings and where you stopped in each file on your own
device. The reading positions contain hashes and numbers, not file names or
text, and are never sent anywhere. You can remove them in the settings panel
([docs/reading-positions.md](docs/reading-positions.md)).

LeanMark opens an external link only when you click it, and then hands it to
the operating system. On Windows, LeanMark displays documents through
Microsoft's Edge WebView2 runtime, which Microsoft installs and updates and
which is not part of LeanMark. That runtime can contact Microsoft services on
its own. On one measured PC it held connections to `substrate.office.com`, and
the measurement found that they do not come from LeanMark's reader or the
document; details are under [Privacy and security](#privacy-and-security).
The runtime's own network use is governed by the
[Microsoft Privacy Statement](https://privacy.microsoft.com/privacystatement).

## Uninstall

- Windows, installed copy: Settings > Apps > Installed apps > LeanMark, or the
  installed <code>uninstall.ps1</code> shown under [Windows x64](#windows-x64).
- Windows, portable copy: delete the extracted folder.
- Windows, through winget: <code>winget uninstall abooodbah.LeanMark</code>.
- Windows, through Chocolatey: <code>choco uninstall leanmark</code>, from an
  administrator shell.
- Linux: <code>sudo apt remove leanmark</code>.
- macOS: move <code>LeanMark.app</code> to the Trash.

The Windows uninstaller also removes the settings and the reading positions.
On Linux and macOS, and with a portable copy, they stay. Use **Forget all
reading positions** in the settings panel first if you want them gone.

## Source builds

Node.js 20 or later installs the pinned Mermaid and IBM Plex build-time assets.
Node.js is not a runtime dependency.

### Windows

Requirements: Visual Studio 2022 Build Tools with MSVC v143, the Evergreen
WebView2 Runtime, and Node.js.

~~~powershell
.\scripts\build.ps1 -Configuration Release -Platform x64
.\tests\Test-LeanMark.ps1 -DistPath .\dist
.\scripts\package-release.ps1 -Version 0.14.0
~~~

### Linux

Requirements: CMake 3.22+, Ninja, a C++17 compiler, pkg-config, GTK 4,
WebKitGTK 6.0, Node.js, and Debian packaging tools. Ubuntu 24.04 build packages:

~~~sh
sudo apt install build-essential cmake ninja-build pkg-config \
  libgtk-4-dev libwebkitgtk-6.0-dev
./scripts/package-linux.sh --version 0.14.0
~~~

### macOS

Requirements: macOS 12+, Xcode command-line tools, CMake 3.24+, and Node.js.

~~~sh
npm ci --ignore-scripts --no-audit --no-fund
cmake -S . -B obj/macos -G Xcode -DCMAKE_BUILD_TYPE=Release
cmake --build obj/macos --config Release
ctest --test-dir obj/macos -C Release --output-on-failure
cmake --build obj/macos --config Release --target package_macos
~~~

Developer ID signing and notarization require credentialed, protected release
automation and are not simulated by the public CI build.

### Project map

- <code>src/core/</code>: portable file policy, UTF-8 validation, and MD4C
  rendering.
- <code>src/</code>: Windows host, resources, and Visual Studio project.
- <code>src/linux/</code> and <code>packaging/linux/</code>: GTK/WebKitGTK
  host and Debian metadata.
- <code>macos/</code>: AppKit/WKWebView host, bundle metadata, and packaging.
- <code>assets/</code>: shared trusted reader UI and security policy.
- <code>scripts/</code>: deterministic asset and release staging.
- <code>tests/</code>: static invariants, hostile fixtures, runtime/DOM smoke,
  package checks, and performance helpers.
- <code>site/</code>: dependency-free GitHub Pages product site.

## Related tools

LeanMark is for reading Markdown.
[LeanDoc](https://github.com/abooodbah/leandoc), a Word document viewer, is for
reading `.docx` files without opening an office suite, and
[LeanRows](https://github.com/abooodbah/leanrows), a large CSV viewer, is for
viewing CSV and log files too big for Excel. All three are read-only, work
offline, and are MIT licensed. The [Lean Apps page](https://abooodbah.github.io/)
lists them together.

## Contributing

Compatibility reports based on real, non-private Markdown documents are
welcome, especially documents containing local images or Mermaid blocks.
Rendering issues belong in the
[issue tracker](https://github.com/abooodbah/leanmark/issues/new/choose).

Contribution guidance, current priorities, and release history are documented
in
[CONTRIBUTING.md](https://github.com/abooodbah/leanmark/blob/main/CONTRIBUTING.md),
[ROADMAP.md](https://github.com/abooodbah/leanmark/blob/main/ROADMAP.md), and
[CHANGELOG.md](https://github.com/abooodbah/leanmark/blob/main/CHANGELOG.md).

## License

LeanMark is free to use, modify, and redistribute under the [MIT License](LICENSE).
Bundled dependencies retain their own permissive licenses; details are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
