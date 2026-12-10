import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export async function voiceCheckAssets(assetDirectory) {
  const pack = JSON.parse(await readFile(new URL("../style-authoring/voice-check/sample-pack.json", import.meta.url), "utf8"));
  const assets = new Map();
  for (const [file, { sha256 }] of Object.entries(pack.provenance)) {
    assert(/^[\w.-]+\.(wav|mp3)$/.test(file), `Invalid audio filename: ${file}`);
    const filePath = resolve(assetDirectory, file);
    assert.equal(createHash("sha256").update(await readFile(filePath)).digest("hex"), sha256, file);
    assets.set(file, filePath);
  }
  for (const instrument of Object.values(pack.instruments)) {
    for (const sample of instrument.samples) {
      assert(assets.has(sample.file), `Sample has no provenance: ${sample.file}`);
      sample.url = `/voice-check-assets/${sample.file}`;
    }
  }
  async function routeAssets(page) {
    await page.route("**/voice-check-assets/*", async route => {
      const file = assets.get(new URL(route.request().url()).pathname.split("/").pop());
      if (!file) return route.abort();
      await route.fulfill({ path: file });
    });
  }
  return { pack, routeAssets };
}
