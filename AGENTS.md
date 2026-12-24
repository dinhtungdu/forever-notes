# Forever Notes

An Obsidian plugin for desktop and Android that brings the Forever Notes journal of Markup into Obsidian. Plugin id `forever-notes`. It adds a bar for moving between day, month, quarter and Years notes (and from any other note to its hub), a calendar, panels around Obsidian's own editor, marks, and a ✱ Home button. Notes never hold navigation: the plugin draws it.

The approved design: https://ampcode.com/artifacts/forever-notes-plugin-design-ab29dcff-4070-4f82-9331-1698bed52b4e. Markup's own rules are in https://github.com/dinhtungdu/markup, `Sources/MarkupCore/ForeverNotes.swift`, and `JournalPlace.swift`.

## Commands

- `npm run typecheck`: `tsc --noEmit`.
- `npm test`: vitest unit tests in `test/`. They run in plain Node, so code under test must not import `obsidian`.
- `npm run build`: bundle to `build/` (`main.js`, `manifest.json`, `styles.css`). `node esbuild.config.mjs --outdir <dir> [--test]`. `--test` adds `plugin.test` (see below). Never ship a `--test` build.
- `npm run fixture`: rewrites `fixtures/vault` from `scripts/make-fixture-vault.mjs`. Commit both the script and its output. The output must not change between runs.
- `npm run e2e [-- e2e/01-areas.mjs ...]`: builds with `--test`, starts a real headless Obsidian 1.15.1, runs the scenario files in `e2e/`. `FN_E2E_OBSIDIAN=1.16.2` runs Obsidian 1.16.2 instead (below).
- `FN_E2E_MOBILE=1 npm run e2e -- e2e/00-mobile-guard.mjs e2e/01-areas.mjs`: the same, in mobile mode (below). Always run the whole suite on desktop and in mobile mode before you hand work back.
- `FN_E2E_NATIVE=1 FN_E2E_OBSIDIAN=1.16.2 npm run e2e`: the same, in native mode (below), the layout Android phones get since Obsidian 1.16. Run the whole suite in it too when a change touches what shows on a phone.
- `npm run screenshots`: remakes the README pictures in `docs/` (`scripts/screenshots.mjs`). It runs the harness in native mode on Obsidian 1.16.2 (port 9450) at the size of Tung's phone (412×915), draws a stand-in for Android's bottom bar, writes demo notes into the temp vault, and puts three phones in each picture. Run it again when a change shows on one of the screens.

## Who owns what

| Thread | Owns | Port |
| --- | --- | --- |
| scaffold (done) | `src/main.ts`, `src/areas/`, `src/clock.ts`, `src/features/index.ts`, `src/features/types.ts`, `scripts/`, build files, `e2e/00-*`, `e2e/01-*`, `e2e/02-*` | 9440 |
| core | `src/core/`, `src/vault/`, `test/` files for the rules | 9440 |
| bar | `src/features/bar/` | 9441 |
| day | `src/features/day/` | 9442 |
| period | `src/features/period/` | 9443 |
| marks | `src/features/marks/` | 9444 |

- Each feature thread works in its own git worktree, and edits only its own folder, its own `e2e/NN-<feature>.mjs` scenarios, its own `test/<feature>*.test.ts`, and its own block in `styles.css` (a comment with the feature name starts the block). It does not edit `src/main.ts`, `src/areas/`, `src/features/index.ts`, or another feature's folder.
- A feature that needs something from the scaffold or the core says so in its report. It does not edit those files.
- `src/core/` is pure rules, no Obsidian imports. `src/vault/` is the adapter: it reads headings from the metadata cache and writes with `vault.process`. Features reach it as `plugin.journal`. Views never change note text by hand: they ask the core for the change and apply it through the adapter.
- `src/core/kind.ts` is a placeholder. The core thread may implement `noteKind(path)` with its `JournalPlace`, but must keep `noteKind` and `NoteKind` exported: the areas call it.

## The area contract

Every Markdown note has a `bar`. A journal note (a day, month, quarter, Years or Home note) also has `above` and `below`. Any other note, hubs included, is a plain note: `note.kind` is `"plain"`, and it gets the bar and nothing else.

- `bar`: pinned at the top of the note's view. It does not scroll. On a journal note it shows the trail, previous and next, and the calendar. On a plain note it shows the note's hub (or ✱ Home) and the calendar.
- `above`: scrolls with the note, above its text. Journal notes only.
- `below`: scrolls with the note, below its text. Journal notes only.

A feature adds a panel to an area from its `load`. The panel is drawn on every open note it applies to, in live preview and in reading view, on desktop and on a phone. `appliesTo` defaults to every journal note, so a panel is drawn on plain notes only when it asks for them, and only in the `bar`.

A plain note's hub follows Markup's rules (`LinkedHere.swift`, `Hubs.swift`, ported in `src/core/hubs.ts`): a hub is a non-journal note whose title starts with ✱ and that carries `#hub`. A note's hubs are the hubs it links, the hubs whose other tags it carries (nested tags count), and the hubs that link it. The bar shows the first in ✱ Home's order. A hub shows its main hub when it is a sub-hub, else ✱ Home. The bar reads all of this from the metadata cache, never from files. Typing in a plain note runs no area work: only the marks' editor extension, which runs on every note.

```ts
// src/features/<name>/index.ts
import type { Feature } from "../types.ts";

export const feature: Feature = {
	id: "day",
	load(plugin) {
		plugin.areas.add({
			id: "day.open-tasks", // unique across features: start it with the feature name
			area: "above", // "bar" | "above" | "below"
			order: 10, // lower comes first inside the area (default 0)
			appliesTo: (note) => note.kind === "day", // default: every journal note (not "plain")
			render(el, note, component) {
				// `el` is empty. `note.file` is the TFile and `note.kind` is "day" | "month" | "quarter" | "years" | "home" | "plain".
				el.createDiv({ text: `Open tasks for ${note.file.basename}` });
				// `component` lives until the panel is redrawn or removed: register events on it.
				component.registerEvent(plugin.app.vault.on("modify", () => plugin.areas.refresh("above")));
			},
		});
	},
};
```

- `plugin.areas.add(panel)` returns a function that removes the panel. `plugin.areas.refresh(area?)` redraws the panels of an area (all areas when omitted): call it when what a panel shows has changed. A redraw empties `el` and calls `render` again, so keep no state in the DOM.
- The same panel can be on screen more than once: live preview and reading view each draw it, and Obsidian keeps the hidden mode's copy. Do not look up a panel by a DOM id, and do not assume one instance.
- Bar items: add several panels to `bar` with different `order`s, or one panel that draws the whole bar.
- A panel that throws is logged and skipped. The others still draw.
- An area with no panel for a note is not drawn at all.
- The marks feature is not an area panel. It uses `plugin.editorExtensions`, `plugin.registerMarkdownPostProcessor` and `plugin.addCommand`.
- A feature pushes its CodeMirror extensions into `plugin.editorExtensions` in `load`, and does not call `registerEditorExtension` itself. The plugin registers them all in one call after every feature has loaded: on desktop each call makes Obsidian reconfigure every open editor and make a synchronous call to Electron.
- Style panels with Obsidian's CSS variables, and check them at phone width (390 px).

How the areas work, so you know what to expect (`src/areas/`):

- `bar`: a `div.fn-bar` that is the first child of the view's `.view-content`. CSS makes that content a column (`.fn-has-bar`), so the note's editor or reading view takes the rest of the height and the bar never scrolls. The content also gets `fn-kind-<kind>` (`fn-kind-day`, `fn-kind-month`, `fn-kind-quarter`, `fn-kind-years`, `fn-kind-home`, `fn-kind-plain`), so a feature can style one kind of note, such as hiding the `12-11` title of day notes with `.fn-kind-day .inline-title`.
- `above` and `below` in live preview (journal notes only): two CodeMirror block widgets (`Decoration.widget({ block: true })`) from one state field, at the start and the end of the document. They are inside the editor's content, so they scroll with it. Only Live Preview gets them, not Source mode.
- `above` and `below` in reading view (journal notes only): elements inside `.markdown-preview-sizer`, after `.mod-header` and before `.mod-footer`, kept in place by a `MutationObserver`. They scroll with the sections.
- On a phone, Obsidian's view header is a row of buttons floating over the top of the content. The bar joins that row, as a flex item between its left button and its right buttons (`.view-actions`), styled like them with Obsidian's `mod-raised`. So on a phone `.fn-bar` is inside the view's `.view-header`, not its `.view-content`: look it up from `view.containerEl`.
- On Android since Obsidian 1.16, with its Native interface (on by default), Android draws the header's buttons itself: a flat left sidebar button, then ⋮ and the right sidebar button at the right (plus any header button a plugin adds; the reading view button moved into ⋮). The body has `has-native-chrome` and `is-android`, Obsidian takes `.view-actions` out of the row (`position: absolute`, hidden), and `--native-header-actions-width` on the body is the width of Android's buttons at the right (48px each). The bar keeps that much clear at its end and drops the raised look, in CSS only. The bottom bar is Android's too: it holds commands (Settings › Interface › Controls › Navigation), not ribbon items, and Obsidian hides the quick access ribbon item setting.
- `plugin.clock.now()` is the only source of "now". Never call `new Date()` or `Date.now()` for the current time anywhere else.

## The fixed date and the fixture vault

E2E runs on **Friday 2026-12-11**. A `--test` build has `plugin.test.clock.set(...)`, and the harness sets it to `2026-12-11T12:00:00` (local time) when the plugin loads. The runner puts it back before every scenario. A scenario that needs another day sets the clock itself.

`fixtures/vault` is made by `scripts/make-fixture-vault.mjs` and copied into a throwaway vault for each e2e run. `test/fixture-vault.test.ts` checks its format. It holds:

- `Daily/MM-DD.md` for 360 of the 366 days. `01-13`, `03-27`, `06-08`, `09-21`, `10-30` and `11-03` have no file, on purpose. `02-29` exists.
- Each year in a day file is a level 1 heading `# <Weekday> <YYYY>`, newest year first. No navigation, no `## Journal` heading. A `##` heading inside a day is the day's own text (`12-11` and `10-04` have one).
- Mostly 2026 entries up to Dec 11, some 2025 and 2024 sections. No 2026 section after Dec 11, except `12-12`, which has the only empty heading (`# Saturday 2026`): tomorrow, opened but not written.
- `12-11` (today) has 2026, 2025 and 2024 sections. Marks used: `- [ ]`, `- [x]`, `- ○ `, `- ✱ ` and a plain `- `. In the 30 days before Dec 11, open tasks sit only on `11-14`, `11-22`, `12-02`, `12-08` and `12-10`. Older days have open tasks anywhere.
- At the root: `✱ January.md` to `✱ December.md` (`# 2026` and `# 2025` sections, each with a `Top three:` list), `✱ Q1.md` to `✱ Q4.md` (`#### Goals` and `#### Review`), `✱ Years.md` (`# 2026`-style headings) and `✱ Home.md`, which links the seven hubs `✱ Family & Friends`, `✱ Health`, `✱ Career`, `✱ Money`, `✱ Personal Growth`, `✱ House` and `✱ Hobbies`. Each hub is a small note tagged `#hub`.
- `.obsidian/daily-notes.json`: folder `Daily`, format `MM-DD`.

A feature thread that needs another case (a day with no heading, a longer day) makes it inside its scenario, and puts the note back. Change the fixture itself only when the case helps every thread, and run `npm run fixture` so the script and its output stay in step.

## The e2e harness

`scripts/lib/obsidian.mjs` exports `startObsidian()`. It makes a temp root with a copy of `fixtures/vault`, and an isolated `XDG_CONFIG_HOME`. It starts the real Obsidian 1.15.1 (`~/.local/opt/obsidian-1.15.1-arm64/obsidian`), or the version in `FN_E2E_OBSIDIAN` (`~/.local/opt/obsidian-<version>-arm64`; 1.16.2 is there too), under `xvfb-run` with `--remote-debugging-port`, builds the plugin into the vault, turns restricted mode off and enables the plugin through the API (no click), and drives the renderer with `agent-browser --cdp`. `stop()` kills only the process group it started, so always call it in `finally`.

- Env: `FN_E2E_PORT` (default **9440**; the feature threads use 9441 to 9444, see the table), `FN_E2E_ROOT` (temp root), `FN_E2E_SHOTS` (screenshot dir; the default is inside the temp root and is deleted), `FN_E2E_KEEP=1` (keep the temp root), `FN_E2E_MOBILE=1` (mobile mode), `FN_E2E_NATIVE=1` (native mode), `FN_E2E_VIEWPORT=WxH` (mobile page size), `FN_E2E_OBSIDIAN` (version, default 1.15.1), `OBSIDIAN_BIN` (a binary, instead of a version).
- 1.15.1 stays the default: desktop users and phones that have not updated still run it. To add a version, extract its `Obsidian-<version>-arm64.AppImage` (`--appimage-extract`) into `~/.local/opt/obsidian-<version>-arm64`.
- `e2e/50-perf.mjs` checks speed: it builds a vault of about 800 notes in the temp copy, slows the CPU 4x with `obs.throttle`, and fails when a number is far past what it measured (its `LIMIT`). It takes a few minutes. When a change makes something faster or slower on purpose, update `LIMIT` with the new measured value.
- A scenario file default-exports `async (obs, t) => {}`. `obs.eval(js)` runs an expression in the renderer and returns its JSON-able result (a promise is awaited). `obs.screenshot(name)` saves a PNG. `t.step(name, fn)`, `t.check(cond, msg)` and `t.log(...)` report. Name a scenario file `NN-<feature>.mjs`.
- `plugin = app.plugins.getPlugin("forever-notes")`. In a `--test` build `plugin.test` has `{ clock, requireNode }`. Add more only in `src/test-hooks.ts`, and only what a scenario really needs.
- The runner starts every scenario on the vault window with Settings closed, no notes open, no notices on screen, and the clock on the fixed date.
- Obsidian 1.15 opens Settings in a second window, and agent-browser follows it. `obs.tab("settings")` is the open Settings window and `obs.tab("vault")` is the vault. In mobile mode `obs.tab()` does nothing: Settings opens in the same window.
- Why no `community-plugins.json`: a vault that has plugins when Obsidian opens shows a "Do you trust this vault?" dialog. The harness builds the plugin into the vault after launch.
- Look at your screenshots yourself (view them) at desktop size and at 390×844 before you call work done.

## Mobile mode (the stand-in for Android)

This runner has no Android emulator, so `FN_E2E_MOBILE=1` (or `startObsidian({ mobile: true })`) runs the same desktop Obsidian with `app.emulateMobile(true)`. `Platform.isMobile` is then true, and Obsidian shows its phone layout (`is-phone`: drawers, floating navbar) at 390×844. The window reloads once; the harness waits for it.

Under mobile emulation, the `require` Obsidian hands to plugin code does not load Node packages. It shows a notice, calls `console.error(new Error('Attempting to load NodeJS package: "<name>"'))` and returns `null`. The harness records each name in `window.__nodeLoads`. `obs.nodeLoads()` reads it. `scripts/e2e.mjs` fails a scenario that leaves the list non-empty, and `startObsidian` fails when loading the plugin asked for one. It also sets `window.process` and `window.Buffer` to `undefined`, as on Android's WebView. `e2e/00-mobile-guard.mjs` proves the block reaches plugin code. A planted `import "node:os"` at the top of `src/main.ts` fails every mobile run.

Mobile mode cannot show real WebView memory and timing, the Android file system and keyboard. A real phone is the last check.

### Native mode (Android's layout since Obsidian 1.16)

`emulateMobile` shows the old floating header and navbar even on 1.16, because Obsidian builds its native interface (`app.nativeChrome`) only inside the Android or iOS app, with the app's own `nativeChrome` plugin. `FN_E2E_NATIVE=1` (or `startObsidian({ native: true })`, which implies mobile mode, Obsidian 1.16 or later) sets what that code sets on a phone, and nothing else:

- the body classes `is-android` (set by the Android app at start) and `has-native-chrome` (set when the native interface is on, the vault setting `mobileNativeInterface`, default true);
- `--native-header-actions-width: 96px` on the body: 48px for each button Android draws at the right of the header, here ⋮ and the right sidebar.

Obsidian's own CSS then lays the page out as on the phone. Android draws its header buttons outside the page, so the harness draws stand-ins (`.fn-e2e-native`, no pointer events) where they sit, for screenshots. It draws no bottom bar: on a phone that is Android's too, and Obsidian hides its own (`.mobile-navbar`). `obs.native` tells a scenario it runs in native mode. The internals this relies on are Obsidian's: the two class names, the CSS variable, and `"nativeChrome" in app` to tell 1.16 from earlier versions. Check them again when Obsidian changes its phone layout.

## Android rules that still apply

- **No Node at load time.** Android has neither Node nor Electron, and `manifest.json` has `isDesktopOnly: false`. Do not import `node:*`, `fs`, `path` or `electron` in `src/`. If a desktop-only path needs one, load it lazily inside the function and never on the mobile path. Decide the platform with Obsidian's `Platform` (`Platform.isMobile`, `Platform.isPhone`).
- **Edit notes with `vault.process`.** Every change to a note is one `vault.process` read-modify-write, so open editors update and a sync from another app cannot be lost in between. Do not `read` then `modify`.
- Use `app.vault` and `vault.adapter`, Obsidian's `requestUrl`, and Web APIs. Check public Obsidian and CodeMirror APIs before reaching for an internal one, and say so in a comment when you must.

## Style

TypeScript, tabs, ES modules with `.ts` import paths. Comments, tests and commit messages in plain English: short sentences, common words. Commit small and logical on local `master`. Commit locally: the coordinator pushes.
