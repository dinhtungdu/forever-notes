// Bundles the plugin into one CJS file. `node esbuild.config.mjs [--watch] [--test] [--outdir <dir>]`; default outdir: build/.
// `--test` adds the test hooks (`plugin.test`). Never ship a `--test` build.
import { build, context } from "esbuild";
import { builtinModules } from "node:module";
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const args = process.argv.slice(2);
const watch = args.includes("--watch");
const outIndex = args.indexOf("--outdir");
const outdir = resolve(outIndex >= 0 ? args[outIndex + 1] : process.env.FN_BUILD_DIR ?? resolve(root, "build"));

const options = {
	entryPoints: [resolve(root, "src/main.ts")],
	outfile: resolve(outdir, "main.js"),
	bundle: true,
	platform: "node",
	format: "cjs",
	target: "es2022",
	external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", ...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
	define: { __FN_TEST__: String(args.includes("--test")) },
	logLevel: "info",
	sourcemap: watch ? "inline" : false,
	minify: !watch,
	keepNames: true,
	legalComments: "none",
	metafile: true,
	treeShaking: true,
};

function copyStatic() {
	mkdirSync(outdir, { recursive: true });
	for (const file of ["manifest.json", "styles.css"]) copyFileSync(resolve(root, file), resolve(outdir, file));
}

if (watch) {
	const ctx = await context(options);
	await ctx.watch();
	copyStatic();
	console.log(`Watching; output in ${outdir}`);
} else {
	const result = await build(options);
	copyStatic();
	const bytes = Object.values(result.metafile.outputs).find((o) => o.entryPoint)?.bytes ?? 0;
	console.log(`Built ${outdir}/main.js (${(bytes / 1024).toFixed(1)} KB)`);
}
