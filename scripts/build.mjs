// Assemble the unpacked extension in dist/.
//
// The files in extension/ are copied as they are, the prebuilt senko.wgsl
// runtime included: it finds its workers and Wasm relative to its entry file.
// Only the two content scripts are bundled, since content scripts cannot
// import modules and they are written as several (bar/, page/ and store/).
//
// With --debug the extension gets a shortcut that takes a picture of the
// player (debug/shot.js), for working on it. What that needs is added here
// and nowhere else, so the extension as it is published has none of it.
import { build } from "esbuild";
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sources = path.join(root, "extension");
const out = path.join(root, "dist");
const debug = process.argv.includes("--debug");

const contentScripts = ["content-main.js", "content-bridge.js"].map((file) =>
  path.join(sources, file),
);
const bundled = [
  ...contentScripts,
  ...["bar", "page", "store"].map((dir) => path.join(sources, dir)),
];

await rm(out, { recursive: true, force: true });
await cp(sources, out, {
  recursive: true,
  filter: (file) => !bundled.includes(file) && path.basename(file) !== ".DS_Store",
});
await build({
  entryPoints: contentScripts,
  outdir: out,
  bundle: true,
  format: "iife",
  target: "chrome124", // the manifest's minimum_chrome_version
  // cs16.css and its font travel inside the page script: the panel's shadow
  // tree takes the stylesheet as text, and the document the font as bytes.
  loader: { ".css": "text", ".ttf": "binary" },
  logLevel: "warning",
});

// The notices go wherever the extension goes.
for (const file of ["LICENSE", "THIRD_PARTY_LICENSES"]) {
  await cp(path.join(root, file), path.join(out, file));
}

const manifest = JSON.parse(await readFile(path.join(out, "manifest.json"), "utf8"));

if (debug) {
  await cp(path.join(root, "debug"), path.join(out, "debug"), {
    recursive: true,
    filter: (file) => path.basename(file) !== ".DS_Store",
  });
  // The service worker as it is, and the shortcut's listener beside it.
  await writeFile(
    path.join(out, "background-debug.js"),
    'import "./background.js";\nimport "./debug/shot.js";\n',
  );
  manifest.name += " (debug)";
  manifest.background.service_worker = "background-debug.js";
  // A shortcut lets the extension see the tab it was pressed in: enough to take its picture.
  manifest.permissions.push("activeTab", "downloads");
  manifest.commands = {
    "zanshin-shot": {
      suggested_key: { default: "Alt+Shift+S" },
      description: "Screenshot the player",
    },
  };
  manifest.content_scripts.push({
    matches: ["https://www.youtube.com/*"],
    js: ["debug/shot-page.js"],
    run_at: "document_idle",
  });
  await writeFile(path.join(out, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
}

console.log(`Built ${manifest.name} ${manifest.version} → ${path.relative(root, out)}/`);
