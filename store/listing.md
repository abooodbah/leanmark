# LeanMark Microsoft Store listing

Paste each field into Partner Center > your app > Submission > Store listings > English (United States). Every value below was checked against the README and the app on 2026-10-24; the short description, the opening of the description, and the first feature were updated on 2026-11-14.

## Product

- Product name (reserved in Partner Center; the package display name from 0.8.0): LeanMark Markdown Viewer. The exe, window title, Identity Name and package ids stay LeanMark.
- Publisher display name: Lean Apps Studio
- Short title (50 characters or fewer): LeanMark: Markdown viewer
- Version in this pack: 0.14.0 (package version 0.14.0.0)
- File types it opens: Markdown files (.md, .markdown, .mdown, .mkd)

## Short description

Read Markdown files without opening an editor, including the .md files your AI tools write.

(91 characters.)

## Description

LeanMark is a viewer for Markdown files, including the .md files that AI tools and coding agents write. It is for reading, not writing: open a README, a plan, a report, or notes and read them as formatted pages.

The page reloads when the file changes on disk and keeps your place, so you can watch a file update as it is written. Raw HTML is off and remote content is blocked, so a file cannot run its own scripts or load anything from the internet.

It renders GitHub-flavored Markdown, including tables, task lists, local images, and Mermaid diagrams. Everything is drawn on your PC, and this edition's own code makes no network requests: the Store keeps LeanMark up to date, so it has no update check of its own. Links leave the app only when you click them, and then open in your browser.

Every file you open joins one window as a tab. An outline of the headings, find, print, zoom, and light and dark themes are built in. Each Mermaid diagram and image has an expand button that opens it full-window with its own zoom and panning.

LeanMark draws pages with the Microsoft Edge WebView2 runtime that Windows already provides, so the app itself stays small. It does not edit files.

LeanMark is free and open source under the MIT License. The source code, release notes, and measurements are on GitHub.

## Product features

- Read the .md files your AI tools and coding agents write
- GitHub-flavored Markdown: tables, task lists, strikethrough, autolinks
- Mermaid diagrams rendered offline
- Expand any diagram or image to full window, with zoom and panning
- Every opened file joins one window as a tab
- Refreshes when the file changes on disk and keeps your place
- Heading outline that marks the section you are reading, find, and reading progress
- Copy one section or the whole file as Markdown
- Light, dark, and system themes, plus two softer dark themes (Dim and Dusk)
- Zoom from 50 to 300 percent
- Print
- Opens .md, .markdown, .mdown, and .mkd files
- No telemetry; remote images and raw HTML are blocked
- Free and open source (MIT License)

## Search terms (7)

The Store page takes its terms from `store/listing-text.json`, sent by the "Store page text" workflow. The file holds Japanese and Chinese. The English list below is the first version.

- markdown
- markdown viewer
- mermaid
- readme
- md reader
- documentation
- offline

## Category

- Category: Productivity
- Subcategory or secondary category: Utilities & tools

## What's new in this version

Settings now show which version of LeanMark is running.

## Copyright and trademark info

Copyright (c) 2026 Abdulfatah Bahbouh. Released under the MIT License.

## Links

- Website: https://abooodbah.github.io/leanmark/
- Support contact: https://github.com/abooodbah/leanmark/issues
- Privacy policy: https://github.com/abooodbah/leanmark#privacy-policy

## Additional information

- Pricing: Free. No in-app purchases, no ads, no subscriptions.
- Personal information: the app does not access, collect, or transmit personal information. It saves settings and reading positions on the device only; the positions are hashes and numbers, without file names or text.
- System requirements: Windows 10 version 1809 or later, or Windows 11, x64. Needs the Microsoft Edge WebView2 Runtime, which is part of Windows 11 and is installed on supported Windows 10 PCs by Windows Update.

## Screenshots

Upload the files in `store/screenshots/` in this order (Desktop, 1920x1080). Each one is the packaged app running on Windows 11 with public sample files from this repository or generated sample data.

| File | Caption |
| --- | --- |
| 01-showcase-dark.png | A Markdown document with lists, tasks, and Unicode text, in the dark theme. |
| 02-document-light.png | A longer document with its heading outline and a table, in the light theme. |
| 03-diagram-light.png | A Mermaid flowchart and a table rendered offline. |
| 04-tabs-light.png | Three files open as tabs in one window. |
| 05-diagram-dark.png | The same runbook and diagram in the dark theme. |
