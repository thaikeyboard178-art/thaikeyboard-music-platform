import { build as bundleWorker } from "esbuild";
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, relative, resolve, sep } from "node:path";
import { build as buildClient } from "vite";

const project = resolve(import.meta.dirname, "..");
const temp = await mkdtemp(join(tmpdir(), "thaikeyboard-sites-"));
const client = join(temp, "client");
const output = join(temp, "dist");
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
};
const textExtensions = new Set([".html", ".css", ".js", ".json", ".svg"]);

async function clientAssetMap(directory, assets) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, item.name);
    if (item.isDirectory()) {
      await clientAssetMap(file, assets);
      continue;
    }
    const extension = extname(file);
    const binary = !textExtensions.has(extension);
    const key = "/" + relative(client, file).split(sep).join("/");
    assets[key] = {
      type: types[extension] ?? "application/octet-stream",
      binary,
      content: await readFile(file, binary ? "base64" : "utf8"),
    };
  }
}

try {
  // Build the existing Vite app in isolation. The Worker owns its immutable
  // assets so deployment does not require a second host or runtime binding.
  await buildClient({
    configFile: join(project, "vite.config.ts"),
    build: { outDir: client, emptyOutDir: true, sourcemap: false },
  });
  const assets = {};
  await clientAssetMap(client, assets);
  if (!assets["/index.html"]) throw new Error("Missing client entry document.");
  await bundleWorker({
    entryPoints: [join(project, "worker/index.js")],
    outfile: join(output, "server/index.js"),
    bundle: true,
    platform: "browser",
    target: "es2022",
    format: "esm",
    plugins: [{
      name: "sites-client-assets",
      setup(build) {
        build.onResolve({ filter: /^sites:client-assets$/ }, args => ({
          path: args.path, namespace: "sites-assets",
        }));
        build.onLoad({ filter: /.*/, namespace: "sites-assets" }, () => ({
          contents: JSON.stringify(assets), loader: "json",
        }));
      },
    }],
  });
  const metadata = join(output, ".openai");
  await mkdir(metadata, { recursive: true });
  await cp(join(project, ".openai/hosting.json"), join(metadata, "hosting.json"));
  await cp(join(project, "drizzle"), join(metadata, "drizzle"), { recursive: true });

  // Publish the completed build as one directory; do not mix in old static artifacts.
  await rm(join(project, "dist"), { recursive: true, force: true });
  await cp(output, join(project, "dist"), { recursive: true });
} finally {
  await rm(temp, { recursive: true, force: true });
}
