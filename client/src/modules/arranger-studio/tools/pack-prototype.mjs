import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const [build, output] = process.argv.slice(2);
if (!build || !output) throw new Error("Usage: node pack-prototype.mjs <directory from Vite build> <output.html>");
let html = await readFile(resolve(build, "index.html"), "utf8");
const script = /<script\b[^>]+src="([^"]+)"[^>]*><\/script>/u.exec(html);
const stylesheet = /<link\b[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/u.exec(html);
if (!script || !stylesheet) throw new Error("Expected one script and one stylesheet in the prototype build.");
const javascript = await readFile(resolve(build, script[1]), "utf8");
const css = await readFile(resolve(build, stylesheet[1]), "utf8");
html = html.replace(script[0], () => `<script type="module">${javascript.replace(/<\/script/gi, "<\\/script")}</script>`);
html = html.replace(stylesheet[0], () => `<style>${css}</style>`);
await writeFile(resolve(output), html);
