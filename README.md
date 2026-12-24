# Forever Notes

An Obsidian plugin for the Forever Notes journal, the same journal the Markup app keeps. It works on desktop and on Android, and it reads and writes the same Markdown files as Markup, so you can switch apps on any day.

![Today's note with its open tasks and tomorrow, an earlier day in dark mode with its marks, and the calendar](docs/day.png)

![A month, a quarter and Years, each with dots for the days you wrote](docs/periods.png)

![Another note with its hub in the bar, the ✱ House hub with ✱ Home in its bar, and ✱ Home with its hubs](docs/notes.png)

The pictures show Obsidian 1.16 on an Android phone.

Your notes hold only your own text. The plugin draws the rest:

- **A bar on every note.** On a journal note it shows where the note sits, such as `✱ Home › Years › Q4 › December`, with previous and next and a calendar. Tap a step to zoom out. A phone shows only the step above, such as December. On any other note the bar shows the note's hub, or ✱ Home, and the calendar.
- **Day notes.** A week strip with a dot for each day you wrote, open tasks from the last 30 days that you can tick in place, and tomorrow's entry below today. Earlier years start folded.
- **Month, quarter and Years notes.** Dots for the days you wrote.
- **Marks.** Tasks show as a circle, events as a triangle, and important lines as ✱. Commands set each mark, and you can add them to the phone's editor toolbar.
- **A ✱ Home button.** On desktop it is in the left ribbon. On a phone it is in the ☰ menu of the bottom bar, and a setting can make it the bar's last button. Obsidian 1.16's native interface on Android has no ☰ menu: add the "Open ✱ Home" command to its bottom bar in Settings › Interface › Controls › Navigation.

## The notes it expects

- `Daily/MM-DD.md`: one file per calendar day, with one level 1 heading per year, newest first, such as `# Friday 2026`.
- `✱ January.md` to `✱ December.md`, `✱ Q1.md` to `✱ Q4.md` and `✱ Years.md` at the vault root, with one `# 2026` heading per year.
- `✱ Home.md` at the vault root.
- Hubs, if you like: notes whose title starts with ✱ and that carry `#hub`, such as `✱ House.md`. A note's hub is a hub it links, a hub that links it, or a hub with one of the note's tags (other than `#hub`).

## What it writes

The plugin changes a note only when you act:

- Your first keystroke in today's note adds today's heading, such as `# Friday 2026`, together with what you typed. Opening a note never changes it.
- Ticking a task marks that one line done.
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

`npm run e2e` runs the plugin in a real headless Obsidian. It needs Obsidian, `xvfb-run` and `agent-browser`. Set `FN_E2E_MOBILE=1` to run the Android path on desktop, and add `FN_E2E_NATIVE=1 FN_E2E_OBSIDIAN=1.16.2` for the layout of Obsidian 1.16's native interface on Android. See `AGENTS.md` for details.

`npm run screenshots` makes the pictures above again. It starts the same headless Obsidian as `npm run e2e`, on Obsidian 1.16.2 in the layout of its native interface on Android. It writes demo notes into a copy of the test vault and saves three rows of phones to `docs/`. Android draws the header buttons and the bottom bar itself, so the pictures show stand-ins for them, drawn to match a real phone.

To release, set the version in `manifest.json` and `versions.json`, commit, then push a tag with exactly that version (no `v`). The release workflow builds the plugin and attaches the three files.

## License

See `LICENSE`.
