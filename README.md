# Forever Notes

An Obsidian plugin for the Forever Notes journal, the same journal the Markup app keeps. It works on desktop and on Android, and it reads and writes the same Markdown files as Markup, so you can switch apps on any day.

Your notes hold only your own text. The plugin draws the rest:

- **A bar on every journal note.** It shows where the note sits, such as `✱ Home › Years › Q4 › December`, with previous and next and a calendar. Tap a step to zoom out.
- **Day notes.** A week strip with a dot for each day you wrote, open tasks from the last 30 days that you can tick in place, and tomorrow's entry below today. Earlier years start folded.
- **Month, quarter and Years notes.** Dots for the days you wrote, and lines worth keeping, each with a Keep button.
- **Marks.** Tasks show as a circle, events as a triangle, and important lines as ✱. Commands set each mark, and you can add them to the phone's editor toolbar.
- **A ✱ Home button.** The plugin's settings can make it the last button of the phone's bottom bar.

## The notes it expects

- `Daily/MM-DD.md`: one file per calendar day, with one level 1 heading per year, newest first, such as `# Friday 2026`.
- `✱ January.md` to `✱ December.md`, `✱ Q1.md` to `✱ Q4.md` and `✱ Years.md` at the vault root, with one `# 2026` heading per year. Months keep lines under `Top three:`, and quarters under `#### Review`.
- `✱ Home.md` at the vault root.

## What it writes

The plugin changes a note only when you act:

- Your first keystroke in today's note adds today's heading, such as `# Friday 2026`, together with what you typed. Opening a note never changes it.
- Ticking a task marks that one line done.
- Keep adds the line to the month, quarter or Years note.
- Opening a day or a month that has no file yet creates an empty note.

## Install

Forever Notes is not in the Obsidian community plugin list. Install it with [BRAT](https://github.com/TfTHacker/obsidian42-brat):

1. Install and enable BRAT from Community plugins.
2. Run "BRAT: Add a beta plugin for testing".
3. Enter `dinhtungdu/forever-notes`.
4. Enable Forever Notes in Community plugins.

BRAT installs the latest GitHub release and keeps it updated.

## Build and test

You need Node 24 or newer.

```sh
npm ci
npm run typecheck
npm test
npm run build      # writes main.js, manifest.json and styles.css to build/
```

`npm run e2e` runs the plugin in a real headless Obsidian. It needs Obsidian, `xvfb-run` and `agent-browser`. Set `FN_E2E_MOBILE=1` to run the Android path on desktop. See `AGENTS.md` for details.

To release, set the version in `manifest.json` and `versions.json`, commit, then push a tag with exactly that version (no `v`). The release workflow builds the plugin and attaches the three files.

## License

See `LICENSE`.
