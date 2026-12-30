# Reading positions

LeanMark opens a file where the reader stopped. This page is the
specification: what is saved, how a place is found again in a file that
changed, and how the person removes it. The rules are in
`src/core/Places.cpp` and the reading positions block of `assets/reader.js`,
and both are tested.

## What the reader sees

- Closing the file, closing LeanMark, or the process being stopped, and then
  opening the same file shows the same place. The page appears at the place.
  It does not show the top first.
- The place follows the text, not pixels. It holds after a change of window
  size, zoom, text width or theme.
- A file that was never scrolled opens at its top and saves nothing. A file
  left at its top opens at its top.
- A link to a heading (`other.md#part`) opens the file at its top, not at the
  remembered place. Links to headings in other files are not followed to the
  heading yet.
- A live refresh, a reload and a switch between tabs keep the place on screen
  as before. They do not use the saved one.

## What is saved

One text file, with one line for each file that was read past its top:

    <key> TAB <place> TAB <seconds since 1970>

| System | File |
| --- | --- |
| Windows | `%LOCALAPPDATA%\LeanMark\places.txt` |
| Linux | `$XDG_STATE_HOME/leanmark/places.txt`, usually `~/.local/state/leanmark/places.txt` |
| macOS | `~/Library/Application Support/LeanMark/places.txt` |

The key is a 64-bit FNV-1a hash of the file's full path, as 16 hexadecimal
digits. Paths that Windows or the Mac volume treat as the same give the same
key. The store has no name, path or text of a file. A hash is not
encryption: someone who has the store and guesses a full path can check
whether that file was read.

A moved or renamed file counts as a new file. A hash of the content instead
would lose the place at every edit, which matters more for Markdown.

The place is made of numbers and hashes:

    v1;<section>;<occurrence>;<block>;<unit>;<offset>;<text>;<document block>

| Field | Meaning |
| --- | --- |
| `section` | Hash of the heading above the place and the headings that contain it, or 0 before the first heading |
| `occurrence` | Which section with that hash, from 0 |
| `block` | Which block of the section is at the top of the window |
| `unit` | Which list item, table row or quote paragraph in that block |
| `offset` | How far into it, in thousandths of its height |
| `text` | Hash of its text, or 0 when the text is under 16 characters |
| `document block` | The block's number from the start of the document |

Limits: 1,000 files and 256 KB. The files read longest ago are dropped first.

LeanMark saves about a third of a second after scrolling stops, and when the
page is hidden or closed. It reads the store again, changes one line, writes
a temporary file and renames it over the old one. A missing, damaged or
unreadable store counts as an empty one, and the file opens at its top. A
place that cannot be written is not reported, because reading goes on.
LeanMark never writes to the files it opens.

## When the file has changed

The first rule that finds a block decides:

1. The same text in the same section. Text added or removed around it does
   not matter.
2. The same text in another section with the same headings.
3. The same text anywhere, when the section is gone. The nearest to the old
   place wins.
4. The same block number in the section, or the section's last block when it
   is shorter now.
5. The same block number in the document, or the last block when the document
   is shorter now.

So a file that grew at the end opens at the old place, text added above does
not move the reader, an edited paragraph is found by its position in its
section, and a place past the end becomes the end.

## Removing the places

"Forget all reading positions" in the settings panel removes the store. The
open documents save nothing until they are scrolled on, by a quarter of a
window or more. Deleting the file
by hand does the same.

The Windows uninstaller removes the store with the settings. The Store build
keeps it in the package's own storage, which Windows removes with the app. On
Linux and macOS the file stays until the person deletes it.

## Tests

`LEANMARK_TEST_PLACES` names a store of the test's own. It works only in a
test launch. A test launch without it has no store, so a test never reads or
changes the person's places. `user` selects the real location.

- `tests/linux/CoreTests.cpp`: key, format, limits, damaged stores, saving.
- `tests/Invoke-ReaderBrowserSmoke.mjs`: the rules above in the page.
- `tests/places_check.py` and `tests/Test-Places.ps1`: the real programs on
  Linux, macOS and Windows, including a process stopped without warning.
