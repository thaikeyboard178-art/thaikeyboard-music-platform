import "./test-react-global";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { useRecordingEditor } from "./RecordingEditor";
import { quantized } from "./editing";
import { gridTicks } from "./editing";
import type { Clip, TrackSet } from "./tracks";
import { TransportBar } from "./TransportBar";
import { applyTipPolicy, tipFor } from "../ui/tips";

/** R20N (owner 19–21/12) · row 1 of the Track area: Quantize has its own grid and opens only when something with MIDI notes is selected. */
const midi = (id: string, notes: number): Clip => ({ kind: "midi", id, trackId: "t1", name: id, startTick: 0, lengthTicks: 1920, notes: Array.from({ length: notes }, (_, i) => ({ key: 60, velocity: 90, startTick: i * 100 + 37, endTick: i * 100 + 90 })) });
const audio = { kind: "audio", id: "a1", trackId: "t2", name: "a1", startTick: 0, lengthTicks: 1920 } as unknown as Clip;
const base = (set: TrackSet, selected?: string, locked = false) => ({
  set, selected, bar: 1920, spt: 0.001, tick: 0, snapOn: true, locked, edit: () => {}, select: () => {}, selectTrack: () => {}, sample: () => undefined, audition: () => {}, seek: () => {}, toggleSnap: () => {},
});
function bar(set: TrackSet, selected?: string, locked = false): string {
  function Probe(): ReactNode {
    const editor = useRecordingEditor(base(set, selected, locked));
    return editor.toolbar({ snap: createElement("button", { "data-testid": "snap-toggle" }, "Snap On"), tail: createElement("span", { "data-testid": "tail" }) });
  }
  return renderToStaticMarkup(createElement(Probe));
}
const lockedState = (html: string) => ["re-quantize\"", "re-quantize-grid", "re-quantize-percent"].map(id => new RegExp(`data-testid="${id.replace('"', "")}"[^>]*?disabled`).test(html) || new RegExp(`disabled=""[^>]*data-testid="${id.replace('"', "")}"`).test(html));

describe("R20N · Quantize in row 1", () => {
  const two = (clips: Clip[]): TrackSet => ({ recTracks: [], clips });
  it("is locked, all three controls together, when nothing is selected", () => {
    expect(lockedState(bar(two([midi("m1", 3)])))).toEqual([true, true, true]);
  });
  it("is locked for an audio clip only and for an empty MIDI clip", () => {
    expect(lockedState(bar(two([audio]), "a1"))).toEqual([true, true, true]);
    expect(lockedState(bar(two([midi("m0", 0)]), "m0"))).toEqual([true, true, true]);
  });
  it("opens, all three together, when a MIDI clip with notes is selected", () => {
    expect(lockedState(bar(two([midi("m1", 3)]), "m1"))).toEqual([false, false, false]);
  });
  it("is locked while recording", () => {
    expect(lockedState(bar(two([midi("m1", 3)]), "m1", true))).toEqual([true, true, true]);
  });
  it("starts at 1/16 with 100 %, separate from the clip Grid that starts at 1/4", () => {
    const html = bar(two([midi("m1", 3)]), "m1");
    expect(html).toMatch(/data-testid="re-quantize-grid"[^>]*>[\s\S]*?<option value="16" selected/);
    expect(html).toMatch(/data-testid="re-grid"[\s\S]*?<option value="4" selected/);
    expect(html).toMatch(/data-testid="re-quantize-percent"[^>]*value="100"/);
  });
  it("puts the group order: Clip tools │ Snap · Grid │ Quantize │ Undo · Redo │ tail", () => {
    const html = bar(two([midi("m1", 3)]), "m1");
    const at = (id: string) => html.indexOf(`data-testid="${id}"`);
    const order = ["re-selectTool", "re-drawTool", "snap-toggle", "re-grid", "re-quantize", "re-quantize-grid", "re-quantize-percent", "re-undo", "re-redo", "tail"].map(at);
    expect(order.every(x => x >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it("snaps notes to the Quantize grid, not to the clip grid", () => {
    const n = { key: 60, velocity: 90, startTick: 200, endTick: 250 };
    const onSixteenth = quantized(n, 0, gridTicks("16", 1920), 100).startTick;
    const onQuarter = quantized(n, 0, gridTicks("4", 1920), 100).startTick;
    expect(onSixteenth % gridTicks("16", 1920)).toBe(0);
    expect(onSixteenth).not.toBe(onQuarter);
  });
  it("shows no tooltip on any of the three controls, locked or not", () => {
    const g = { closest: (s: string) => (s === "[data-tip-none]" ? {} : null) } as unknown as HTMLElement;
    expect(tipFor(g)).toBeUndefined();
    expect(readFileSync(new URL("./RecordingEditor.tsx", import.meta.url), "utf8")).toMatch(/data-testid="quantize-group" data-tip-none="true"/);
    expect(applyTipPolicy(undefined)).toBeUndefined();
  });
});

describe("R20N · Transport Meter", () => {
  const props = (meter: string | undefined) => ({ hasProject: true, meter, phase: "stopped" as const, countingIn: false, canPlay: true, onPlay() {}, onPause() {}, onStop() {}, loop: "off" as const, onLoop() {}, tempo: 100, onTempo() {},
    metronome: false, onMetronome() {}, countIn: 0 as const, onCountIn() {}, seconds: 0, progress: 0, onSeek() {}, workstation: { transpose: 0, onTranspose() {}, onExport() {} } });
  const html = (m: string | undefined) => renderToStaticMarkup(createElement(TransportBar, props(m)));
  it("shows the Style's meter, display only (no input, no stepper, no list)", () => {
    for (const m of ["4/4", "3/4", "6/8"]) {
      const cell = html(m).match(/<div class="as-tgroup as-tg-meter">[\s\S]*?<\/div>/)![0];
      expect(cell).toContain(m);
      expect(cell).not.toMatch(/<(input|select|button)/);
      expect(cell).toContain("<output");
    }
  });
  it("has the left frame in the order Tempo · Transpose · Meter · Chord · Position · Time", () => {
    const h = html("4/4"), i = (s: string) => h.indexOf(s);
    const order = ["as-tg-tempo", "as-tg-transpose", "as-tg-meter", "as-lcd-chord", "as-lcd-pos", "as-lcd-time"].map(i);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(order.every(x => x > 0)).toBe(true);
  });
});

describe("R20N · View menu and native titles", () => {
  const source = readFileSync(new URL("./ArrangerStudio.tsx", import.meta.url), "utf8");
  it("has the two work views in the View menu and no tab row", () => {
    expect(source).toMatch(/id: "view-song", label: "Chords & Timeline", testId: "menu-view-song", checked: workTab === "song"/);
    expect(source).toMatch(/id: "view-editor", label: "Pattern · Piano Roll · Arrangement", testId: "menu-view-editor", checked: workTab === "editor"/);
    expect(source).not.toMatch(/<WorkTabs/);
  });
  it("leaves no native title attribute anywhere in Module 5 (ChordQuickEntry's title is its own prop)", () => {
    const root = new URL("..", import.meta.url).pathname, bad: string[] = [];
    const walk = (dir: string) => { for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === "tools" || name === "__pycache__") continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".tsx") && !name.includes(".test.")) readFileSync(full, "utf8").split("\n").forEach((line, i) => { if ((/\stitle=/.test(line) || /\{\.\.\..*[{,]\s*title:/.test(line)) && !/<ChordQuickEntry/.test(line)) bad.push(`${full.slice(root.length)}:${i + 1}`); });
    } };
    walk(root);
    expect(bad).toEqual([]);
  });
  it("shows only the Style name in the Arranger Track column", () => {
    const track = readFileSync(new URL("./TrackArea.tsx", import.meta.url), "utf8");
    expect(track).not.toContain("song-length");
    expect(source).toMatch(/const styleHeadInTrack[\s\S]*?♪ \{project\.style\.name\}<\/button>\s*<\/div>;/);
    expect(source).toContain("styleHead={styleHeadInTrack}");
  });
});

/** R20N1 (reviewer, after the V26 block) · the Position cell carries the full text (from 1024 px) and the compact "bar · beat" pair (below 1024 px); Time shows hours. */
describe("R20N1 · Position and Time", () => {
  const props = (bar: number, beat: number, chord: string) => ({ hasProject: true, meter: "4/4", phase: "playing" as const, countingIn: false, canPlay: true, onPlay() {}, onPause() {}, onStop() {}, loop: "off" as const, onLoop() {}, tempo: 100, onTempo() {},
    metronome: false, onMetronome() {}, countIn: 0 as const, onCountIn() {}, seconds: 5025, totalSeconds: 5025, progress: 0, onSeek() {}, bar, beat, chord, workstation: { transpose: 0, onTranspose() {}, onExport() {} } });
  const html = (bar: number, beat: number, chord = "C") => renderToStaticMarkup(createElement(TransportBar, props(bar, beat, chord)));
  it("renders the full Position as the text and the compact pair as data-compact (drawn by CSS below 1024 px)", () => {
    const h = html(262144, 12);
    expect(h).toContain('data-compact="262144 · 12">Bar 262144 : Beat 12<');
    expect(h).toContain('<span class="as-tlabel" data-compact="Bar · Beat">Position</span>');
  });
  it("shows an hour or more as h:mm:ss", () => { expect(html(1, 1)).toContain("1:23:45"); });
  it("marks a long chord symbol for a smaller font and never cuts it", () => {
    expect(html(1, 1, "C13(#11)/Bb")).toContain('data-size="xs"');
    expect(html(1, 1, "Dbmaj7/F")).toContain('data-size="s"');
    expect(html(1, 1, "C")).not.toContain("data-size");
  });
});
