import { describe, expect, it } from "vitest";
import { tipsByTestId } from "./tips";

describe("tooltip registry (R17B)", () => {
  const entries = Object.entries(tipsByTestId);

  it("gives every entry an English heading and a Vietnamese explanation", () => {
    for (const [id, entry] of entries) {
      expect(entry.title.trim(), id).not.toBe("");
      // Headings are the English DAW terms: plain ASCII, short.
      expect(/^[\x20-\x7e]+$/.test(entry.title), `${id}: heading "${entry.title}" is English`).toBe(true);
      expect(entry.title.length, id).toBeLessThanOrEqual(32);
      expect(entry.body?.trim().length ?? 0, `${id}: has an explanation`).toBeGreaterThan(8);
    }
  });

  it("never invents a shortcut: the registry carries none (only the Style Editor's real keys are added by name)", () => {
    for (const [id, entry] of entries) expect((entry as { keys?: string }).keys, id).toBeUndefined();
  });

  it("explains controls that can be disabled", () => {
    for (const id of ["play", "stop", "save-project", "tempo", "export-menu", "transport-export"]) {
      expect(tipsByTestId[id]?.off, `${id} says why it is off`).toBeTruthy();
    }
  });

  it("covers the controls the owner named", () => {
    for (const id of ["play", "pause", "stop", "tempo", "transport-transpose", "loop-mode", "metronome", "count-in", "transport-rec-midi", "transport-rec-audio", "transport-export", "mode-global", "mode-section", "menu-file", "menu-edit", "menu-view", "menu-tools", "menu-help"]) {
      expect(tipsByTestId[id], id).toBeDefined();
    }
  });
});
