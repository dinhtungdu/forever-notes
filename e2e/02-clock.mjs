// Every scenario runs on Friday 2026-12-11. The plugin reads "now" only from its clock, and the harness has set it.
export default async function (obs, t) {
	await t.step("the plugin's clock shows Friday 2026-12-11", async () => {
		const now = await obs.eval("(() => { const d = app.plugins.getPlugin('forever-notes').clock.now(); return { year: d.getFullYear(), month: d.getMonth() + 1, date: d.getDate(), weekday: d.getDay() }; })()");
		t.check(now.year === 2026 && now.month === 12 && now.date === 11 && now.weekday === 5, JSON.stringify(now));
	});
}
