import { describe, expect, it } from "vitest";
import { assign, commandForEvent, commandIds, commands, comboOf, conflictsOf, defaultKeys, formatCombo, isTextTarget, isTypingTarget, keyMapOf, readOverrides, resetOne, spaceAction, steal, type CommandId, type KeyLike } from "./keys";

const press = (key: string, extra: Partial<KeyLike> = {}): KeyLike => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });
const all = new Set<CommandId>(commandIds);
const free = { typing: false, dialogOpen: false };

describe("Key Commands", () => {
  it("has the agreed defaults and Undo/Redo", () => {
    expect(defaultKeys).toMatchObject({ play: "Space", home: "Home", record: "R", loop: "L", metronome: "C", mute: "M", solo: "S", save: "Ctrl+S", copy: "Ctrl+C", cut: "Ctrl+X", paste: "Ctrl+V",
      duplicate: "Ctrl+D", delete: "Delete", snap: "G", zoomIn: "Plus", zoomOut: "Minus" });
    expect(commands.some(command => /undo|redo/i.test(command.id + command.label))).toBe(true);
    expect(conflictsOf(defaultKeys)).toEqual([]);
  });
  it("reads key presses, Command counts as Ctrl, and Plus works with or without Shift", () => {
    expect(comboOf(press("s", { ctrlKey: true }))).toBe("Ctrl+S");
    expect(comboOf(press("S", { metaKey: true }))).toBe("Ctrl+S");
    expect(comboOf(press(" "))).toBe("Space");
    expect(comboOf(press("+", { shiftKey: true }))).toBe("Plus");
    expect(comboOf(press("="))).toBe("Plus");
    expect(comboOf(press("-"))).toBe("Minus");
    expect(comboOf(press("z", { ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+Z");
    expect(comboOf(press("Shift", { shiftKey: true }))).toBeUndefined();
  });
  it("runs a command only when its feature is available and nothing is being typed", () => {
    expect(commandForEvent(press(" "), defaultKeys, all, free)).toBe("play");
    expect(commandForEvent(press(" "), defaultKeys, new Set<CommandId>(["save"]), free)).toBeUndefined();
    expect(commandForEvent(press(" "), defaultKeys, all, { typing: true, dialogOpen: false })).toBeUndefined();
    expect(commandForEvent(press(" "), defaultKeys, all, { typing: false, dialogOpen: true })).toBe("play");
    expect(commandForEvent(press("r"), defaultKeys, all, { typing: false, dialogOpen: true })).toBeUndefined();
    expect(commandForEvent(press("r", { isComposing: true }), defaultKeys, all, free)).toBeUndefined();
    expect(commandForEvent(press("Process", { keyCode: 229 }), defaultKeys, all, free)).toBeUndefined();
    expect(commandForEvent(press("r", { repeat: true }), defaultKeys, all, free)).toBeUndefined();
    expect(commandForEvent(press("z", { ctrlKey: true }), defaultKeys, all, free)).toBe("undo");
  });
  it("knows where typing happens", () => {
    expect(isTypingTarget({ tagName: "INPUT", type: "text" })).toBe(true);
    expect(isTypingTarget({ tagName: "INPUT", type: "number" })).toBe(true);
    expect(isTypingTarget({ tagName: "TEXTAREA" })).toBe(true);
    expect(isTypingTarget({ tagName: "SELECT" })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: "INPUT", type: "checkbox" })).toBe(false);
    expect(isTypingTarget({ tagName: "BUTTON" })).toBe(false);
  });
  it("remaps, detects conflicts, refuses browser keys, resets one", () => {
    const moved = assign({}, "record", "J");
    expect(moved).toMatchObject({ ok: true });
    if (!moved.ok) return;
    expect(keyMapOf(moved.overrides).record).toBe("J");
    expect(commandForEvent(press("j"), keyMapOf(moved.overrides), all, free)).toBe("record");
    expect(commandForEvent(press("r"), keyMapOf(moved.overrides), all, free)).toBeUndefined();
    expect(assign({}, "record", "L")).toEqual({ ok: false, reason: "conflict", with: "loop" });
    expect(assign({}, "record", "Ctrl+W")).toEqual({ ok: false, reason: "reserved" });
    expect(assign({}, "record", "Ctrl+Z")).toEqual({ ok: false, reason: "reserved" });
    expect(resetOne(moved.overrides, "record")).toEqual({});
    const stolen = steal({}, "record", "L");
    expect(keyMapOf(stolen)).toMatchObject({ record: "L", loop: "" });
    expect(conflictsOf(keyMapOf(stolen))).toEqual([]);
    const cleared = assign({}, "snap", "");
    expect(cleared.ok && keyMapOf(cleared.overrides).snap).toBe("");
    expect(assign({}, "snap", "G")).toEqual({ ok: true, overrides: {} });
  });
  it("reads saved overrides defensively", () => {
    expect(keyMapOf({record:"Q"})).toMatchObject({record:"Q",quantize:""})
    expect(readOverrides(null)).toEqual({});
    expect(readOverrides("not json")).toEqual({});
    expect(readOverrides(JSON.stringify({ record: "Q", loop: "Ctrl+W", bogus: "X", play: 5 }))).toEqual({ record: "Q" });
  });
  it("writes keys for menus and tooltips", () => {
    expect(formatCombo("Ctrl+Shift+S")).toBe("Ctrl+Shift+S");
    expect(formatCombo("Ctrl+S", true)).toBe("⌘S");
    expect(formatCombo("Plus")).toBe("+");
    expect(formatCombo("")).toBe("");
  });
});

describe("R20K transport shortcuts", () => {
  it("Play/Pause is Space and Stop is Shift+Space by default, and no two commands share a key", () => {
    expect(defaultKeys.play).toBe("Space");
    expect(defaultKeys.stop).toBe("Shift+Space");
    expect(conflictsOf(defaultKeys)).toEqual([]);
    expect(commandForEvent(press(" ", { shiftKey: true }), defaultKeys, all, free)).toBe("stop");
    expect(commandForEvent(press("Home", { shiftKey: true }), defaultKeys, all, free)).toBeUndefined();
    expect(commandForEvent(press(" "), defaultKeys, all, free)).toBe("play");
    expect(commandForEvent(press("Home"), defaultKeys, all, free)).toBe("home");
  });
  it("they can be changed, with a conflict check", () => {
    const changed = assign({}, "play", "J");
    expect(changed.ok).toBe(true);
    if (changed.ok) { expect(keyMapOf(changed.overrides).play).toBe("J"); expect(commandForEvent(press("j"), keyMapOf(changed.overrides), all, free)).toBe("play"); }
    expect(assign({}, "stop", "Space")).toMatchObject({ ok: false, reason: "conflict", with: "play" });
  });
  it("Space is a transport key everywhere except a box where text is typed", () => {
    const el = (tagName: string, type?: string) => ({ tagName, type }) as unknown;
    for (const text of ["text", "search", "email", "password", "url", "tel"]) expect(isTextTarget(el("INPUT", text)), text).toBe(true);
    expect(isTextTarget(el("TEXTAREA"))).toBe(true);
    expect(isTextTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    for (const type of ["number", "range", "checkbox", "radio", "button"]) expect(isTextTarget(el("INPUT", type)), type).toBe(false);
    for (const tag of ["BUTTON", "SELECT", "A", "DIV"]) expect(isTextTarget(el(tag)), tag).toBe(false);
    for (const shiftKey of [false, true]) {
      const inDialog = (target: unknown) => commandForEvent(press(" ", { shiftKey }), defaultKeys, all,
        { typing: isTextTarget(target), dialogOpen: true });
      for (const target of [el("input", "text"), el("textarea"), { isContentEditable: true }]) expect(inDialog(target)).toBeUndefined();
      for (const type of ["number", "range", "button"]) expect(inDialog(el("input", type))).toBe(shiftKey ? "stop" : "play");
    }
  });
  it("plays from rest, pauses and resumes without rewinding", () => {
    expect(spaceAction("stopped")).toBe("play");
    expect(spaceAction("loading")).toBe("pause");
    expect(spaceAction("playing")).toBe("pause");
    expect(spaceAction("paused")).toBe("play");
    expect(commandForEvent(press(" ", { repeat: true }), defaultKeys, all, free)).toBeUndefined();
  });
  it("ignores the obsolete Pause command and preserves custom bindings without conflicts", () => {
    const saved = readOverrides(JSON.stringify({ pause: "J", play: "P", stop: "K" }));
    expect(saved).toEqual({ play: "P", stop: "K" });
    expect(commandForEvent(press("k"), keyMapOf(saved), all, free)).toBe("stop");
    expect(conflictsOf(keyMapOf({ loop: "Shift+Space" }))).toEqual([]);
  });
});
