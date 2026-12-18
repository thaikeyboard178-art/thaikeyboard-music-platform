import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * R20E / R20H · Only a hard-to-read symbol gets a word; a symbol everyone knows stays alone (with an aria-label for screen readers).
 * Source: the project owner, 18/12 (R20H), replacing the R20E rule "every button shows a word".
 * Icon-only (everyone knows them): ▶ ■ ❚❚, ● Record, ⤓ Export, ↶ ↷ Undo / Redo, ✂ Cut, ✎ Draw, ⋯ track menu, ↻ Refresh, ↑ ↓ (Admin),
 * ☀ ☾ theme, ✕ / × close, ± next to a number box or a slider. Everything else keeps its word: Arm, Select ➤, Range ⊏⊐, Glue ⛓, Erase ⌫,
 * ✕ Delete, ＋♪ Chord, ⧉ Duplicate, Mute, Solo, zoom −/+, the Transport setting labels.
 */
const here = new URL(".", import.meta.url);
const files = readdirSync(here).filter(name => name.endsWith(".tsx") && !name.includes(".test."));

/** The text a button shows by itself: its body without {expressions} and tags. Returns [startLine, symbolText, openingTag]. */
function buttons(source: string): { line: number; text: string; tag: string }[] {
  const found: { line: number; text: string; tag: string }[] = [];
  let at = 0;
  for (;;) {
    const start = source.indexOf("<button", at);
    if (start < 0) return found;
    let depth = 0; let end = start;
    for (; end < source.length - 1; end += 1) {
      const c = source[end];
      if (c === "{") depth += 1; else if (c === "}") depth -= 1;
      else if (c === ">" && depth === 0 && source[end - 1] !== "=") break;
    }
    const close = source.indexOf("</button>", end);
    if (close < 0) return found;
    const body = source.slice(end + 1, close);
    // Words coming from t("…") / tr("…", "…") count; other expressions are treated as unknown text and skipped by the length test below.
    const literal = [...body.matchAll(/\bt\("([^"]*)"|\btr\("([^"]*)"/g)].map(m => m[1] ?? m[2]).join(" ");
    const plain = body.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, " ").replace(/<[^>]*>/g, " ");
    const hasExpression = /\{/.test(body) && !/^\s*[^{}]*$/.test(body);
    found.push({ line: source.slice(0, start).split("\n").length, text: (plain + " " + literal).replace(/\s+/g, " ").trim() + (hasExpression ? " ⟨expr⟩" : ""), tag: source.slice(start, end) });
    at = close + 9;
  }
}

describe("every button shows a word (R20E)", () => {
  const allowed = new Set(["✕", "×", "▶", "■", "❚❚", "−", "+", "＋", "●", "⤓", "↶", "↷", "⋯", "↻", "☀", "☾", "↑", "↓"]);
  it("has no button that is only a symbol, except the listed ones", () => {
    const bad: string[] = [];
    for (const name of files) for (const b of buttons(readFileSync(new URL(name, here), "utf8"))) {
      if (/[A-Za-zÀ-ỹ]{2,}/.test(b.text) || b.text.includes("⟨expr⟩")) continue;
      if (b.tag.includes('data-testid="roll-note"')) continue; // a note drawn on the Piano Roll, not a labelled control; its pitch / velocity show in the editor when it is selected
      const symbol = b.text.trim();
      if (!allowed.has(symbol)) { bad.push(`${name}:${b.line} “${symbol}”`); continue; }
      // ± is allowed only where it sits next to a number or slider (the zoom pair now carries a word); ✕ × only as a close button.
      if (["−", "+", "＋"].includes(symbol) && name !== "TransportBar.tsx") bad.push(`${name}:${b.line} “${symbol}” (±) is allowed only beside the Tempo / Transpose number boxes`);
    }
    expect(bad).toEqual([]);
  });
  it("uses no native title attribute in the Studio (lock reasons go through data-tip-off)", () => {
    const bad: string[] = [];
    for (const name of files) readFileSync(new URL(name, here), "utf8").split("\n").forEach((line, i) => {
      if (/\stitle=/.test(line) && !/<ChordQuickEntry/.test(line)) bad.push(`${name}:${i + 1}`);
    });
    expect(bad).toEqual([]);
  });
});
