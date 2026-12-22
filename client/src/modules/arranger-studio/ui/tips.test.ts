import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { pairs } from "../studio/i18n";
import { applyTipPolicy, explainedTerm, isInMenu, isLocked, isMenuOpen, tipsByTestId, type TipInfo } from "./tips";

/**
 * R20D · The tooltip policy (owner request 17/12): a tooltip appears only for (A) the reason a control is locked / an error, or
 * (B) a term a beginner would not know. This replaces the R17B expectations that every menu, transport and file button had a tooltip.
 */
const tip = (title: string, extra: Partial<TipInfo> = {}): TipInfo => ({ title, body: "Một câu giải thích.", hold: true, ...extra });

describe("tooltip policy (R20D)", () => {
  it("shows nothing for controls whose own words say what they do", () => {
    for (const title of ["File", "Edit", "View", "Tools", "Help", "Load Style", "Close", "Save", "Save Project", "Open Project", "New Project", "Home", "Project Name",
      "Simple Mode", "Studio Mode", "Light / Dark Mode", "Play", "Pause", "Stop", "Export", "Rename", "Copy", "Cut", "Paste", "Duplicate", "Delete", "Track Menu", "Zoom In"]) {
      expect(applyTipPolicy(tip(title)), title).toBeUndefined();
    }
  });
  // R20M · chủ dự án 19/12: "Global Chords" và "Section Chords" bị bỏ khỏi danh sách thuật ngữ (thay quyết định R20D): chỉ còn một chế độ hòa âm, không còn nút/tooltip của chúng.
  it("keeps the explanation of every listed term (type B)", () => {
    for (const title of ["Record Arm", "Overdub", "Count-in", "Metronome", "Transpose", "Loop", "Quick Entry", "Main A", "Fill B", "Intro 1", "Outro",
      "Arranger Bus", "Arranger Mixer", "Project Mixer", "Solo", "Mute", "Pan", "Snap to Grid", "Quantize", "Velocity", "Glue clips", "Split clip", "Range selection", "Fade", "Gain", "Input Latency",
      "CASM", "Mapping", "Basic Mix", "Calibration", "GM", "Bank / Program", "Draft", "Publish", "Unpublish", "Hard Revoke", "Submission"]) {
      expect(applyTipPolicy(tip(title)), title).toBeDefined();
      expect(explainedTerm.test(title), title).toBe(true);
    }
  });
  it("does not widen the list: other words stay silent", () => {
    for (const title of ["Transpose −1", "Loop Length", "Mixer Scope", "Add Bar", "Apply Chords", "Preview", "Position", "Time", "Zoom Out", "Fit Song", "Inspector", "Erase clip", "Select clips"]) {
      expect(applyTipPolicy(tip(title)), title).toBeUndefined();
    }
  });
  it("always keeps the reason a control is locked (type A), even for a control with no explanation", () => {
    for (const title of ["Save", "Play", "Stop", "Record", "Export", "Tempo", "Anything at all"]) {
      const shown = applyTipPolicy(tip(title, { off: "Chưa có dự án." }), true);
      expect(shown?.off, title).toBe("Chưa có dự án.");
      expect(shown?.body, `${title}: only the reason, no extra words`).toBeUndefined();
    }
  });
  it("keeps the explanation and the reason together on a listed term that is locked", () => {
    const shown = applyTipPolicy(tip("Metronome", { off: "Chưa có dự án." }), true);
    expect(shown?.body).toBeTruthy();
    expect(shown?.off).toBe("Chưa có dự án.");
  });
});

describe("the one rule (R20F)", () => {
  const reason = { off: "Chưa có dự án." };
  it("branch 1: a locked control with a reason shows only the reason", () => {
    for (const title of ["Save", "Save Project", "Save Project As", "Export", "Export Project", "Export Audio (WAV / MP3)", "Play", "Stop", "Tempo", "Record", "Save Draft Now", "Export Style"]) {
      const shown = applyTipPolicy(tip(title, reason), true);
      expect(shown?.off, title).toBe(reason.off);
      expect(shown?.body, title).toBeUndefined();
    }
    expect(applyTipPolicy(tip("Play"), true), "locked with no reason: nothing").toBeUndefined();
  });
  it("branch 2: a working control that is a listed term shows the explanation and never the reason", () => {
    for (const title of ["Metronome", "Count-in", "Transpose", "Loop", "Snap to Grid", "Publish", "Save Draft"]) {
      const shown = applyTipPolicy(tip(title, reason), false);
      expect(shown?.body, title).toBeTruthy();
      expect(shown?.off, title).toBeUndefined();
    }
  });
  it("branch 3: a working control that is not a listed term shows nothing at all, not even its heading", () => {
    for (const title of ["Save", "Save Project", "Save Project As", "Export", "Export Project", "Export Audio (WAV / MP3)", "Export MIDI", "Play", "Stop", "Tempo", "Lưu bản nháp", "Export Style", "Record"]) {
      expect(applyTipPolicy(tip(title, reason), false), title).toBeUndefined();
      expect(applyTipPolicy(tip(title), false), title).toBeUndefined();
    }
  });
  it("a term that is also a lock shows the reason when locked and the explanation when it works", () => {
    for (const title of ["Metronome", "Count-in", "Transpose", "Loop"]) {
      const locked = applyTipPolicy(tip(title, reason), true);
      const working = applyTipPolicy(tip(title, reason), false);
      expect(locked?.off, `${title} locked`).toBe(reason.off);
      expect(working?.off, `${title} working`).toBeUndefined();
      expect(working?.body, `${title} working`).toBeTruthy();
    }
  });
  const fake = (tag: string, attrs: Record<string, string> = {}, disabled = false) => ({
    disabled, getAttribute: (name: string) => attrs[name] ?? null, hasAttribute: (name: string) => name in attrs, closest: () => null,
    matches: (selector: string) => selector.split(",").map(item => item.trim().toLowerCase()).includes(tag),
  }) as unknown as HTMLElement;
  it("isLocked: a working button is not locked even if it carries a reason; a disabled one is; a badge with its own reason is", () => {
    expect(isLocked(fake("button", { "data-tip-off": reason.off }))).toBe(false);
    expect(isLocked(fake("button", { "data-tip-off": reason.off }, true))).toBe(true);
    expect(isLocked(fake("button", { "aria-disabled": "true" }))).toBe(true);
    expect(isLocked(fake("small", { "data-tip-off": "Out of range" }))).toBe(true);
    expect(isLocked(fake("small"))).toBe(false);
  });
});

describe("tooltip registry (R20D)", () => {
  const entries = Object.entries(tipsByTestId);
  it("holds only entries that can show: a listed term or a lock reason", () => {
    for (const [id, entry] of entries) expect(explainedTerm.test(entry.title) || !!entry.off, `${id} (${entry.title}) is neither a listed term nor a lock reason`).toBe(true);
  });
  it("keeps headings in English and every explanation to one short sentence", () => {
    for (const [id, entry] of entries) {
      expect(/^[\x20-\x7e]+$/.test(entry.title), `${id}: heading is English`).toBe(true);
      const words = (entry.body ?? "").trim().split(/\s+/).filter(Boolean).length;
      if (explainedTerm.test(entry.title)) expect(words, `${id}: explanation of ${words} words`).toBeLessThanOrEqual(24);
    }
  });
  it("never invents a shortcut: the registry carries none", () => {
    for (const [id, entry] of entries) expect((entry as { keys?: string }).keys, id).toBeUndefined();
  });
  it("explains every control that can be locked", () => {
    for (const id of ["play", "stop", "save-project", "tempo", "export-menu", "transport-export", "record", "loop-mode", "metronome", "count-in"]) {
      expect(tipsByTestId[id]?.off, `${id} says why it is off`).toBeTruthy();
    }
  });
  it("has no tooltip left for the removed Global / Section chord modes (R20M, chủ dự án 19/12)", () => {
    expect(tipsByTestId["mode-global"]).toBeUndefined();
    expect(tipsByTestId["mode-section"]).toBeUndefined();
    expect(explainedTerm.test("Global Chords")).toBe(false);
    expect(explainedTerm.test("Section Chords")).toBe(false);
  });
  it("lists the type-B terms of the Studio that have a registry entry", () => {
    for (const id of ["transport-transpose", "loop-mode", "metronome", "count-in", "quick-open", "midi-latency", "audio-latency"]) expect(tipsByTestId[id], id).toBeDefined();
  });
  it("removes the tooltips of obvious controls from the registry", () => {
    for (const id of ["menu-file", "menu-edit", "menu-view", "menu-tools", "menu-help", "menu-load-style", "styles-close", "studio-home", "project-title", "mode-simple-ui", "mode-studio-ui", "theme-toggle", "pause", "new-project", "open-project"]) {
      expect(tipsByTestId[id], id).toBeUndefined();
    }
  });
});

describe("no tooltip in a menu (R20I, owner 17/12)", () => {
  const inside = (selectors: string[]) => ({ closest: (selector: string) => (selectors.some(item => selector.includes(item)) ? {} : null) }) as unknown as Element;
  it("applyTipPolicy returns nothing for anything in a menu: lock reason (A) and listed term (B) alike", () => {
    for (const title of ["Reset Transpose", "Transpose", "Metronome", "Save", "Mute", "Publish"]) {
      expect(applyTipPolicy(tip(title, { off: "Chưa có dự án." }), true, true), `${title} locked`).toBeUndefined();
      expect(applyTipPolicy(tip(title), false, true), `${title} unlocked`).toBeUndefined();
    }
  });
  it("outside a menu the R20F rules are unchanged", () => {
    expect(applyTipPolicy(tip("Reset Transpose", { off: "Chưa có dự án." }), true, false)?.off).toBe("Chưa có dự án.");
    expect(applyTipPolicy(tip("Mute"), false, false)).toBeDefined();
  });
  it("isInMenu: menu, menu bar, menu items, list boxes and the track menu are menus; a plain button is not", () => {
    for (const role of ["[role='menu']", "[role='menubar']", "[role='menuitem']", "[role='listbox']", ".as-trackmenu"]) expect(isInMenu(inside([role])), role).toBe(true);
    expect(isInMenu(inside([]))).toBe(false);
  });
  it("isMenuOpen: true while a menu is in the page, false otherwise", () => {
    expect(isMenuOpen({ querySelector: () => ({}) } as unknown as ParentNode)).toBe(true);
    expect(isMenuOpen({ querySelector: () => null } as unknown as ParentNode)).toBe(false);
  });
});

describe("tooltips that always explain their purpose (R20J, owner 18/12)", () => {
  const always = (title: string, extra: Partial<TipInfo> = {}): TipInfo => ({ title, body: "Purpose.", keys: "Space", hold: true, always: true, ...extra });
  it("shows purpose and key even for a plain word, and the reason is added only when locked", () => {
    expect(applyTipPolicy(always("Play"), false)).toMatchObject({ title: "Play", body: "Purpose.", keys: "Space" });
    expect(applyTipPolicy(always("Play"), false)?.off).toBeUndefined();
    expect(applyTipPolicy(always("Quantize", { off: "Select a MIDI clip first." }), false)?.off).toBeUndefined();
    expect(applyTipPolicy(always("Quantize", { off: "Select a MIDI clip first." }), true)?.off).toBe("Select a MIDI clip first.");
    expect(applyTipPolicy(always("Quantize"), true)?.body).toBe("Purpose.");
  });
  it("still never inside a menu (R20I)", () => {
    expect(applyTipPolicy(always("Play"), false, true)).toBeUndefined();
  });
  it("the same answer in English and in Vietnamese, for every pair of the dictionary", () => {
    const wrong: string[] = [];
    for (const [english, vietnamese] of pairs) {
      for (const locked of [false, true]) {
        const a = applyTipPolicy({ title: english, body: "b", off: "r", hold: true }, locked) !== undefined;
        const b = applyTipPolicy({ title: vietnamese, body: "b", off: "r", hold: true }, locked) !== undefined;
        if (a !== b) wrong.push(`${english} | ${vietnamese} (locked=${locked}): EN ${a}, VI ${b}`);
      }
    }
    expect(wrong).toEqual([]);
  });
  it("every Recording Editor tool, the grid, Undo, Redo and Play / Pause / Stop / Record / Export carry data-tip-always, not a rule on screen words", () => {
    const root = new URL("../studio/", import.meta.url);
    const editor = readFileSync(new URL("RecordingEditor.tsx", root), "utf8");
    const transport = readFileSync(new URL("TransportBar.tsx", root), "utf8");
    // R20N (owner 21/12) replaces R20J here: Quantize, its grid and its % have NO tooltip (data-tip-none), so 3 fewer carry data-tip-always.
    const toolbar = readFileSync(new URL("ToolbarControls.tsx", root), "utf8");
    expect((editor + toolbar).match(/data-tip-always/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
    expect(editor).toMatch(/data-testid="quantize-group" data-tip-none="true"/);
    for (const id of ["play", "pause", "stop", "transport-export"]) expect(new RegExp(`data-testid="${id}"[^>]*data-tip-always`).test(transport), id).toBe(true);
    expect(transport).toMatch(/data-tip-always="true" data-tip=\{recording/);
  });
});
