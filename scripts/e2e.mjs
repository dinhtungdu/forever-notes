// `npm run e2e [-- e2e/engine.mjs ...]`: builds Forever Notes, starts a headless Obsidian on a throwaway vault, and runs the
// scenario files in e2e/ (or the ones named) against it. Env: FN_E2E_PORT (9440), FN_E2E_ROOT, FN_E2E_SHOTS,
// FN_E2E_KEEP=1 to keep the temp dir, FN_E2E_MOBILE=1 for
// mobile mode (emulated mobile, Android code path, any Node or Electron load by the plugin fails the scenario),
// FN_E2E_NATIVE=1 for mobile mode with the layout of Android's native interface (Obsidian 1.16 or later),
// FN_E2E_OBSIDIAN=<version> to run another Obsidian than 1.15.1. See scripts/lib/obsidian.mjs.
// A scenario file default-exports `async (obs, t) => {}`; `t.step(name, fn)` records a result and `t.check(cond, msg)` fails.
import { readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { FIXED_NOW, repo, startObsidian } from "./lib/obsidian.mjs";

const named = process.argv.slice(2);
const files = (named.length ? named : readdirSync(join(repo, "e2e")).filter((f) => f.endsWith(".mjs")).sort().map((f) => join("e2e", f))).map((f) => resolve(repo, f));

let failures = 0;
const t = {
	async step(name, fn) {
		try {
			await fn();
			console.log(`  ok   ${name}`);
		} catch (error) {
			failures++;
			console.log(`  FAIL ${name}\n       ${error instanceof Error ? error.message : error}`);
		}
	},
	check(condition, message) {
		if (!condition) throw new Error(message);
	},
	log: (...args) => console.log("       ", ...args),
};

const obs = await startObsidian();
console.log(`Obsidian ${obs.version} is up on port ${obs.port}${obs.native ? " (native mode)" : obs.mobile ? " (mobile mode)" : ""}; root ${obs.root}`);

/**
 * Scenarios share one Obsidian, so each starts from the same state: the vault window, Settings closed, no open notes, no notices on screen,
 * and the clock on the fixed date. (Notes a scenario edits are the scenario's to put back.)
 */
async function reset() {
	await obs.tab("vault");
	await obs.eval(`(async () => {
		app.setting.close();
		app.workspace.detachLeavesOfType("markdown");
		document.querySelectorAll('.notice').forEach((notice) => notice.remove());
		app.plugins.getPlugin('forever-notes').test.clock.set(${JSON.stringify(FIXED_NOW)});
		return true;
	})()`);
}

try {
	for (const file of files) {
		console.log(`\n${file.replace(`${repo}/`, "")}`);
		try {
			await reset();
			await (await import(pathToFileURL(file).href)).default(obs, t);
			// Mobile mode: the plugin must not have asked for a Node or Electron package. A scenario that does so on purpose clears the list.
			const loads = await obs.nodeLoads();
			if (loads.length) throw new Error(`the plugin tried to load Node packages: ${loads.join(", ")}`);
		} catch (error) {
			failures++;
			console.log(`  FAIL ${file.replace(`${repo}/`, "")} stopped early\n       ${error instanceof Error ? error.message : error}`);
		}
	}
} finally {
	await obs.stop();
	if (!process.env.FN_E2E_KEEP) rmSync(obs.root, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
