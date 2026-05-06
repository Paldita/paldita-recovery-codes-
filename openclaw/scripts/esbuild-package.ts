import { build } from "esbuild";
import { builtinModules } from "node:module";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoDistDir = resolve(__dirname, "../dist");
const outDir = resolve(repoDistDir, "esbuild");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const entryPoints = {
  entry: resolve(__dirname, "../src/entry.ts"),
  index: resolve(__dirname, "../src/index.ts"),
  extensionAPI: resolve(__dirname, "../src/extensionAPI.ts"),
  "plugin-sdk/index": resolve(__dirname, "../src/plugin-sdk/index.ts"),
};

const external = [
  ...builtinModules,
  ...builtinModules.map((name) => `node:${name}`),
];

try {
  const result = await build({
    entryPoints,
    bundle: true,
    platform: "node",
    target: ["node24"],
    format: "esm",
    splitting: true,
    outdir: outDir,
    chunkNames: "chunks/[name]-[hash]",
    entryNames: "[dir]/[name]",
    metafile: true,
    minify: true,
    sourcemap: true,
    external,
    logLevel: "info",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    loader: {
      ".ts": "ts",
      ".tsx": "tsx",
      ".js": "js",
      ".mjs": "js",
      ".cjs": "js",
      ".json": "json",
    },
  });

  writeFileSync(resolve(outDir, "esbuild-meta.json"), JSON.stringify(result.metafile, null, 2));
  console.log(`\nEsbuild package complete: ${Object.keys(entryPoints).length} entries written to ${outDir}`);
  console.log(`Meta file: ${resolve(outDir, "esbuild-meta.json")}`);
} catch (error) {
  console.error("Esbuild packaging failed:", error);
  process.exit(1);
}
