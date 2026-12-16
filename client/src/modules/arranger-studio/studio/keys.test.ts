import { describe, expect, it } from "vitest";
import { assign, commandForEvent, commandIds, commands, comboOf, conflictsOf, defaultKeys, formatCombo, isTypingTarget, keyMapOf, readOverrides, resetOne, steal, type CommandId, type KeyLike } from "./keys";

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
    expect(commandForEvent(press(" "), defaultKeys, all, { typing: false, dialogOpen: true })).toBeUndefined();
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
