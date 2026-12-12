// The three areas on a day note: the bar, and `above` and `below` the text, in live preview and in reading view.
// The scenario adds its own probe panel to each area, so it does not depend on what the features draw.
// Each area must show its probe once, the bar must stay put while the note scrolls, and `above` and `below` must scroll with the note.
// Screenshots (`areas-<mode>-<top|bottom>-<desktop|mobile>.png`) go to the shots folder.
export default async function (obs, t) {
	const device = obs.mobile ? "mobile" : "desktop";
	await obs.eval(`(() => {
		const plugin = app.plugins.getPlugin("forever-notes");
		window.__fnProbes = ["bar", "above", "below"].map((area) => plugin.areas.add({
			id: "e2e.probe-" + area,
			area,
			render: (el, note) => el.createDiv({ cls: "fn-e2e-probe", text: area + " · " + note.kind + " · " + note.file.basename }),
		}));
		plugin.areas.refresh();
		return true;
	})()`);
	try {
	const open = (path, mode) => obs.eval(`(async () => {
		const file = app.vault.getFileByPath(${JSON.stringify(path)});
		const leaf = app.workspace.getLeaf(false);
		await leaf.setViewState({ type: 'markdown', state: { file: file.path, mode: ${JSON.stringify(mode)}, source: false }, active: true });
		app.workspace.setActiveLeaf(leaf, { focus: true });
		await new Promise((r) => setTimeout(r, 1000));
		return true;
	})()`);
	/** Which probes are on screen right now, and where. Boxes the other mode keeps hidden do not count. */
	const look = () => obs.eval(`(() => {
		const view = app.workspace.getLeavesOfType('markdown')[0].view;
		const root = view.containerEl; // On a phone the bar is in the view's header, outside its content.
		const scroller = view.getMode() === 'preview' ? root.querySelector('.markdown-reading-view .markdown-preview-view') : root.querySelector('.cm-scroller');
		const boxes = (area) => Array.from(root.querySelectorAll(area === 'bar' ? '.fn-bar .fn-e2e-probe' : '.fn-area-' + area + ' .fn-e2e-probe'))
			.map((e) => ({ text: e.textContent.trim(), rect: e.getBoundingClientRect() }))
			.filter((b) => b.rect.width > 0 && b.rect.height > 0)
			.map((b) => ({ text: b.text, top: Math.round(b.rect.top), bottom: Math.round(b.rect.bottom) }));
		const view_ = scroller.getBoundingClientRect();
		const header = root.querySelector('.view-header');
		return { headerTop: header ? Math.round(header.getBoundingClientRect().top) : null, bar: boxes('bar'), above: boxes('above'), below: boxes('below'), scrollTop: scroller.scrollTop, overflow: scroller.scrollHeight - scroller.clientHeight, viewTop: Math.round(view_.top), viewBottom: Math.round(view_.bottom) };
	})()`);
	const scrollTo = (where) => obs.eval(`(async () => {
		const view = app.workspace.getLeavesOfType('markdown')[0].view;
		const scroller = view.getMode() === 'preview' ? view.contentEl.querySelector('.markdown-reading-view .markdown-preview-view') : view.contentEl.querySelector('.cm-scroller');
		scroller.scrollTop = ${where === "bottom" ? "scroller.scrollHeight" : "0"};
		await new Promise((r) => setTimeout(r, 600));
		return true;
	})()`);

	for (const [mode, name] of [["source", "live"], ["preview", "reading"]]) {
		await t.step(`${device}, ${name}: the bar stays put, above and below scroll with the note`, async () => {
			await open("Daily/12-11.md", mode);
			await scrollTo("top");
			const top = await look();
			t.check(top.bar.length === 1 && top.bar[0].text === "bar · day · 12-11", `bar: ${JSON.stringify(top.bar)}`);
			t.check(top.above.length === 1 && top.above[0].text === "above · day · 12-11", `above: ${JSON.stringify(top.above)}`);
			t.check(top.bar[0].bottom <= top.above[0].top, "the bar sits above the 'above' box");
			t.check(top.overflow > 50, `the note must be longer than the screen to test scrolling (overflow ${top.overflow})`);
			await obs.screenshot(`areas-${name}-top-${device}`);

			await scrollTo("bottom");
			const bottom = await look();
			// On a phone the bar is in Obsidian's header row, which Obsidian slides away while the note scrolls down. It moves with that row.
			const pinned = obs.mobile ? (box, view) => box.top - view.headerTop : (box) => box.top;
			t.check(bottom.bar.length === 1 && pinned(bottom.bar[0], bottom) === pinned(top.bar[0], top), `the bar moved: ${JSON.stringify(top.bar[0])} header ${top.headerTop} to ${JSON.stringify(bottom.bar[0])} header ${bottom.headerTop}`);
			t.check(bottom.above.length === 0 || bottom.above[0].bottom <= bottom.viewTop, "the 'above' box did not scroll up with the note");
			t.check(bottom.below.length === 1 && bottom.below[0].text === "below · day · 12-11", `below: ${JSON.stringify(bottom.below)}`);
			t.check(bottom.below[0].bottom <= bottom.viewBottom && bottom.below[0].top >= bottom.viewTop, "the 'below' box is on screen after scrolling to the end");
			await obs.screenshot(`areas-${name}-bottom-${device}`);
		});
	}

	await t.step(`${device}: opening another day in the same view redraws the areas; a plain note has none`, async () => {
		await open("Daily/12-11.md", "source");
		await open("Daily/12-10.md", "source");
		const kinds = () => obs.eval(`[...app.workspace.getMostRecentLeaf().view.contentEl.classList].filter((c) => c.startsWith("fn-kind-")).join(" ")`);
		let seen = await look();
		t.check((await kinds()) === "fn-kind-day", `day kind class: ${await kinds()}`);
		t.check(seen.bar[0]?.text === "bar · day · 12-10" && seen.above[0]?.text === "above · day · 12-10", JSON.stringify(seen));
		await open("✱ December.md", "source");
		seen = await look();
		t.check((await kinds()) === "fn-kind-month", `month kind class: ${await kinds()}`);
		t.check(seen.bar[0]?.text === "bar · month · ✱ December" && seen.above[0]?.text === "above · month · ✱ December", JSON.stringify(seen));
		// A plain note (a hub here) gets the bar, but panels that keep the default `appliesTo` stay on journal notes.
		await open("✱ Health.md", "source");
		seen = await look();
		t.check((await kinds()) === "fn-kind-plain", `plain kind class: ${await kinds()}`);
		t.check(seen.bar.length === 0 && seen.above.length === 0 && seen.below.length === 0, `a plain note shows journal panels: ${JSON.stringify(seen)}`);
	});

	await t.step(`${device}: a plain note has the bar and its title, and no above or below, in live preview and reading view`, async () => {
		// Even a panel that asks for every note gets no place above or below a plain note's text.
		await obs.eval(`(() => {
			const plugin = app.plugins.getPlugin("forever-notes");
			window.__fnProbes.push(...["above", "below"].map((area) => plugin.areas.add({ id: "e2e.anywhere-" + area, area, appliesTo: () => true, render: (el) => el.createDiv({ text: area }) })));
			return true;
		})()`);
		for (const mode of ["source", "preview"]) {
			await open("✱ Health.md", mode);
			const seen = await obs.eval(`(() => {
				const view = app.workspace.getLeavesOfType('markdown')[0].view, root = view.containerEl;
				const title = view.contentEl.querySelector(view.getMode() === 'preview' ? '.markdown-reading-view .inline-title' : '.markdown-source-view .inline-title');
				return { bar: root.querySelectorAll('.fn-bar > [data-panel="bar.bar"]').length, areas: root.querySelectorAll('.fn-area-above, .fn-area-below').length, title: !!title && title.getClientRects().length > 0 };
			})()`);
			t.check(seen.bar === 1 && seen.areas === 0 && seen.title, `${mode}: ${JSON.stringify(seen)}`);
		}
	});

	// CodeMirror gives the DOM of an equal widget to the new widget after an edit. The panels drawn into it must still go when the note closes.
	await t.step(`${device}: typing in live preview, then closing the note, leaves no panels drawing`, async () => {
		const mounts = () => obs.eval(`app.plugins.getPlugin("forever-notes").areas.mounts.size`);
		// Every note has a bar now, so start with none open.
		await obs.eval(`(async () => { app.workspace.detachLeavesOfType("markdown"); await new Promise((r) => setTimeout(r, 500)); return true; })()`);
		const before = await mounts();
		await open("Daily/12-11.md", "source");
		const during = await mounts();
		const typed = await obs.eval(`(async () => {
			const editor = app.workspace.getLeavesOfType('markdown')[0].view.editor;
			const text = editor.getValue();
			for (let i = 0; i < 3; i++) {
				editor.replaceRange("x", { line: editor.lastLine(), ch: editor.getLine(editor.lastLine()).length });
				editor.replaceRange("y", { line: 2, ch: 0 });
				await new Promise((r) => setTimeout(r, 100));
			}
			const changed = editor.getValue() !== text;
			editor.setValue(text);
			await new Promise((r) => setTimeout(r, 300));
			return changed;
		})()`);
		await obs.eval(`(async () => { app.workspace.detachLeavesOfType("markdown"); await new Promise((r) => setTimeout(r, 500)); return true; })()`);
		const after = await mounts();
		t.check(typed && during > before, `typed ${typed}, mounts while open ${during}`);
		t.check(after === before, `mounts before ${before}, while open ${during}, after closing ${after}`);
	});

	await t.step(`${device}: renaming an open journal note to a plain name takes its areas away, in live preview and reading view`, async () => {
		for (const mode of ["source", "preview"]) {
			await open("Daily/12-11.md", mode);
			const before = await look();
			await obs.eval(`(async () => { await app.fileManager.renameFile(app.vault.getFileByPath("Daily/12-11.md"), "Daily/renamed.md"); await new Promise((r) => setTimeout(r, 800)); return true; })()`);
			const renamed = await look();
			await obs.eval(`(async () => { await app.fileManager.renameFile(app.vault.getFileByPath("Daily/renamed.md"), "Daily/12-11.md"); await new Promise((r) => setTimeout(r, 800)); return true; })()`);
			const back = await look();
			t.check(before.bar.length === 1 && before.above.length === 1, `${mode} before: ${JSON.stringify(before)}`);
			t.check(renamed.bar.length === 0 && renamed.above.length === 0 && renamed.below.length === 0, `${mode} after the rename: ${JSON.stringify(renamed)}`);
			t.check(back.bar[0]?.text === "bar · day · 12-11" && back.above[0]?.text === "above · day · 12-11", `${mode} renamed back: ${JSON.stringify(back)}`);
		}
	});
	} finally {
		await obs.eval(`(() => { (window.__fnProbes ?? []).forEach((remove) => remove()); delete window.__fnProbes; return true; })()`);
	}
}
