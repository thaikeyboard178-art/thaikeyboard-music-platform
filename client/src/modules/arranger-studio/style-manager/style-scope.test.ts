// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * R06B: the Style Manager now lives inside the Admin Dashboard, so none of its three stylesheets may style anything outside
 * `.style-manager` (before R06B they carried :root, body, *, button, h1/h2/p … rules for the stand-alone Lab).
 */
const files = ["../style-import-lab/styles.css", "./manager.css", "./workbench.css"];
const selectorsOf = (css: string): string[] => {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: string[] = [];
  const walk = (block: string) => {
    let depth = 0, start = 0;
    for (let index = 0; index < block.length; index += 1) {
      const ch = block[index];
      if (ch === "{") {
        if (depth === 0) {
          const head = block.slice(start, index).trim();
          const close = (() => { let level = 1, at = index + 1; while (level && at < block.length) { if (block[at] === "{") level += 1; if (block[at] === "}") level -= 1; at += 1; } return at; })();
          if (head.startsWith("@media") || head.startsWith("@supports")) walk(block.slice(index + 1, close - 1));
          else if (!head.startsWith("@")) out.push(head);
          index = close - 1; start = close; continue;
        }
      }
    }
  };
  walk(withoutComments);
  return out.flatMap(list => list.split(/,(?![^(]*\))/).map(part => part.trim()));
};

describe("Style Manager CSS is scoped (R06B)", () => {
  for (const file of files) {
    it(`${file}: every selector starts with .style-manager`, () => {
      const selectors = selectorsOf(readFileSync(new URL(file, import.meta.url), "utf8"));
      expect(selectors.length).toBeGreaterThan(20);
      expect(selectors.filter(selector => !selector.startsWith(".style-manager"))).toEqual([]);
    });
    it(`${file}: no global at-rule that would escape the scope`, () => {
      const css = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(css).not.toMatch(/@(import|font-face|keyframes|property|layer)\b/);
      expect(css).not.toMatch(/(^|[\s,{}])(:root|html|body)\s*[,{]/m);
    });
  }
});
