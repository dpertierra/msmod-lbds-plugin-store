import { cp, mkdir, rm } from "node:fs/promises";

import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });

await build({
  entryPoints: ["src/index.ts"],
  outfile: "dist/index.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  legalComments: "none",
  logLevel: "warning",
});

await cp("manifest.json", "dist/manifest.json");
await cp("README.md", "dist/README.md");

console.log("dist/index.js, dist/manifest.json y dist/README.md listos");
