import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { pairs, translate } from "./i18n";
import { guide } from "./i18n-guide";
import { commands } from "./keys";
import { tipsByTestId } from "../ui/tips";

const here = dirname(fileURLToPath(import.meta.url));
const moduleRoot = join(here, "..");
const read = (dir: string) => readdirSync(join(moduleRoot, dir)).filter(name => /\.tsx?$/.test(name) && !/\.test\.|i18n/.test(name)).map(name => ({ name, text: readFileSync(join(moduleRoot, dir, name), "utf8") }));
const sources = [...read("studio"), ...read("ui")];
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
const known = new Set(pairs.flatMap(pair => [pair[0], pair[1]]));
const unescape = (text: string) => text.replace(/\\"/g, '"');

/** Every string literal inside the parentheses of each `t(…)` call. */
function translated(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/(?<![\w.])t\(/g)) {
    let depth = 1;
    let at = (match.index ?? 0) + match[0].length;
    while (at < text.length && depth) {
      const char = text[at];
      if (char === '"') { let end = at + 1; while (text[end] !== '"') end += text[end] === "\\" ? 2 : 1; found.push(unescape(text.slice(at + 1, end))); at = end; }
      else if (char === "(") depth += 1; else if (char === ")") depth -= 1;
      at += 1;
    }
  }
  return found;
}

describe("the Studio dictionary", () => {
  it("has both languages for every sentence, with the same {values}", () => {
    for (const [english, vietnamese] of pairs) {
      expect(english.trim(), "English").not.toBe("");
      expect(vietnamese.trim(), "Tiếng Việt").not.toBe("");
      expect(placeholders(english), english).toEqual(placeholders(vietnamese));
    }
  });
  it("has each English sentence once", () => {
    const seen = new Map<string, number>();
    for (const [english] of pairs) seen.set(english, (seen.get(english) ?? 0) + 1);
    expect([...seen].filter(([, count]) => count > 1).map(([text]) => text)).toEqual([]);
  });
  it("translates both ways and fills in values", () => {
    expect(translate("vi", "Save Project")).toBe("Lưu dự án");
    expect(translate("en", "Lưu dự án vào thiết bị này.")).toBe("Saves the project, with all tracks and clips, on this device.");
    expect(translate("vi", "Opened “{title}”.", { title: "Bài 1" })).toBe("Đã mở “Bài 1”.");
    expect(translate("en", "Opened “{title}”.", { title: "Song 1" })).toBe("Opened “Song 1”.");
    expect(translate("vi", "Something not in the table")).toBe("Something not in the table");
  });
  it("keeps technical terms in both languages", () => {
    for (const term of ["MIDI", "Audio", "Piano Roll", "Mixer", "Main A", "Main B", "Fill A", "Fill B", "Simple", "Studio"]) {
      for (const lang of ["en", "vi"] as const) {
        const sample = [translate(lang, "Simple Mode"), translate(lang, "Studio Mode"), translate(lang, "Show Mixer"), translate(lang, "Add MIDI Track"), translate(lang, "Add Audio Track")].join(" ");
        if (term === "Simple" || term === "Studio" || term === "Mixer" || term === "MIDI" || term === "Audio") expect(sample).toContain(term);
      }
    }
  });
  it("has every sentence that the screens pass to t(…)", () => {
    const missing = sources.flatMap(file => translated(file.text).filter(text => /[A-Za-zÀ-ỹ]{2}/.test(text) && !/^[a-z]+$/.test(text) && !text.startsWith("${") && !known.has(text)).map(text => `${file.name}: ${text}`));
    expect(missing).toEqual([]);
  });
  it("has the menu labels, help lines and reasons of the Studio", () => {
    const studio = sources.find(file => file.name === "ArrangerStudio.tsx")!.text;
    const literals = [...studio.matchAll(/\b(?:label|tip|off|tipTitle): "((?:[^"\\\n]|\\.)*)"/g)].map(match => unescape(match[1]));
    const missing = literals.filter(text => !known.has(text));
    expect(missing).toEqual([]);
  });
  it("has the tooltip text of the controls the Studio uses", () => {
    const studio = sources.filter(file => file.name !== "tips.ts" && file.name !== "tips.test.ts").map(file => file.text).join("\n");
    const missing: string[] = [];
    for (const [testId, entry] of Object.entries(tipsByTestId)) {
      if (!studio.includes(`"${testId}"`)) continue;
      for (const text of [entry.title, entry.body, entry.off]) if (text && !known.has(text)) missing.push(`${testId}: ${text}`);
    }
    expect(missing).toEqual([]);
  });
  it("has the data-tip texts written in the Studio screens", () => {
    const missing = sources.filter(file => !/^(tips|Tooltip)/.test(file.name)).flatMap(file => [...file.text.matchAll(/data-tip(?:-body|-off)?="((?:[^"\\\n]|\\.)*)"/g)].map(match => ({ name: file.name, text: unescape(match[1]) }))
      .filter(item => /[A-Za-zÀ-ỹ]{2}/.test(item.text) && !known.has(item.text)).map(item => `${item.name}: ${item.text}`));
    expect(missing).toEqual([]);
  });
  it("names every Key Command and its group in both languages", () => {
    for (const command of commands) { expect(known.has(command.label), command.label).toBe(true); expect(known.has(command.group), command.group).toBe(true); }
  });
});

describe("the User Guide", () => {
  it("has every topic in both languages with the same number of paragraphs", () => {
    expect(guide.length).toBeGreaterThanOrEqual(12);
    for (const topic of guide) {
      expect(topic.title.en.length, topic.id).toBeGreaterThan(2);
      expect(topic.title.vi.length, topic.id).toBeGreaterThan(2);
      expect(topic.body.vi.length, topic.id).toBe(topic.body.en.length);
      expect(topic.body.en.every(text => text.length > 20), topic.id).toBe(true);
    }
    expect(new Set(guide.map(topic => topic.id)).size).toBe(guide.length);
  });
  it("covers the topics the Studio really has", () => {
    const ids = guide.map(topic => topic.id);
    for (const id of ["modes", "style", "chords", "notation", "sections", "tracks", "record", "overdub", "clips", "mixer", "save", "export", "keys", "prefs"]) expect(ids).toContain(id);
  });
  it("does not describe features that are not there", () => {
    const text = guide.flatMap(topic => [...topic.body.en, ...topic.body.vi]).join(" ");
    expect(text).not.toMatch(/REC MIDI|REC AUDIO|Piano Roll editing|Split|Glue|Quantize|Automation/i);
  });
});
