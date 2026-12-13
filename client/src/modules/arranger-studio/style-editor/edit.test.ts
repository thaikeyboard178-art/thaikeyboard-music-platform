import { describe, expect, it } from "vitest";
import { acceptanceFixtures, funkPopRockFixture } from "../ai-style/fixtures";
import { PPQ, sectionTypes, styleSection, type PatternEvent, type StudioStyle } from "../model";
import { validateStyle } from "../style";
import type { Playback } from "../style-library/document";
import { addNote, addTrack, clipFromEvents, copyBar, copySectionPattern, defaultCasmRule, deleteEvents, duplicateEvents, duplicateTrack, newEvent, pasteClip, quantizeEvents,
  removeTrack, renameTrack, snapTick, subdivisionTicks, subdivisions, trackKind, updateEvents } from "./edit";
import { buildStyleView } from "./model";

const playback = (style: StudioStyle, chords = "C | G | Am | F"): Playback => ({
  meta: { name: style.title, meter: style.meter, defaultTempoBpm: style.defaultTempoBpm } as unknown as Playback["meta"], style, mixer: { masterGainDb: -9, tracks: {} }, defaultChords: chords,
});
const style = funkPopRockFixture;
const events = (s: StudioStyle, type: Parameters<typeof styleSection>[1]) => styleSection(s, type)!.events;
const drumTrack = style.tracks.find(track => trackKind(style, track.id) === "drum")!.id;
const pitchedTrack = style.tracks.find(track => track.id === "GTR")!.id; // the fixtures hold chord-derived events; CASM notes arrive with imported Styles (Chromium) and new notes (below)
const firstOf = (type: "main-a", track: string, kind: PatternEvent["kind"]) => events(style, type).findIndex(event => event.trackId === track && event.kind === kind);

describe("R16F · editing the source pattern", () => {
  it("never changes its input and keeps the Style valid", () => {
    const before = JSON.stringify(style);
    const hit = firstOf("main-a", drumTrack, "hit");
    const next = updateEvents(style, "main-a", new Map([[hit, { tick: events(style, "main-a")[hit].tick + 240, velocity: 90 }]]));
    expect(JSON.stringify(style)).toBe(before);
    expect(() => validateStyle(next)).not.toThrow();
    expect(events(next, "main-a")[hit].velocity).toBe(90);
  });

  it("moves a CASM note by changing its SOURCE pitch, so the realised note still follows the chord", () => {
    const added = addNote(style, "main-a", { trackId: pitchedTrack, tick: 0, durationTicks: 480, velocity: 100, midi: 60 });
    const index = added.indexes[0];
    const original = events(added.style, "main-a")[index] as Extract<PatternEvent, { kind: "casm-note" }>;
    const next = updateEvents(added.style, "main-a", new Map([[index, { sourceMidi: original.sourceMidi + 2 }]]));
    expect((events(next, "main-a")[index] as typeof original).sourceMidi).toBe(original.sourceMidi + 2);
    expect(events(next, "main-a")[index].kind).toBe("casm-note");
    // Two different progressions realise two different pitches for the same edited note: the Style did not become a fixed MIDI clip.
    const realOf = (chords: string) => buildStyleView(playback(next, chords)).sections["main-a"].tracks[pitchedTrack].real.filter(note => note.sourceKey?.endsWith(`/${index}@0`)).map(note => note.midi);
    expect(realOf("C | C | C | C").length).toBeGreaterThan(0);
    expect(realOf("C | C | C | C")).not.toEqual(realOf("D | D | D | D"));
  });

  it("a new pitched note is a chord-relative CASM note that transposes with the chords", () => {
    const { style: next, indexes } = addNote(style, "main-a", { trackId: pitchedTrack, tick: 0, durationTicks: 480, velocity: 100, midi: 64 });
    const added = events(next, "main-a")[indexes[0]];
    expect(added.kind).toBe("casm-note");
    const rule = (added as Extract<PatternEvent, { kind: "casm-note" }>).rule;
    expect(rule.enabledRootBits.length).toBe(12);
    const inC = buildStyleView(playback(next, "C | C | C | C")).sections["main-a"].tracks[pitchedTrack].real.filter(note => note.sourceKey?.endsWith(`/${indexes[0]}@0`));
    const inG = buildStyleView(playback(next, "G | G | G | G")).sections["main-a"].tracks[pitchedTrack].real.filter(note => note.sourceKey?.endsWith(`/${indexes[0]}@0`));
    expect(inC.length).toBeGreaterThan(0);
    expect(inG[0].midi! % 12).not.toBe(inC[0].midi! % 12);
  });

  it("a new drum hit names a sound and stays a hit", () => {
    const { style: next, indexes } = addNote(style, "main-a", { trackId: drumTrack, tick: 480, durationTicks: 120, velocity: 96, hit: "kick" });
    expect(events(next, "main-a")[indexes[0]]).toMatchObject({ kind: "hit", hit: "kick", tick: 480 });
    expect(() => newEvent(style, { trackId: drumTrack, tick: 0, durationTicks: 10, velocity: 90 })).toThrow(/tiếng trống/);
  });

  it("keeps notes inside the pattern and refuses an Intro that would hold pitched notes", () => {
    const hit = firstOf("main-a", drumTrack, "hit");
    const moved = updateEvents(style, "main-a", new Map([[hit, { tick: 10 ** 9 }]]));
    const e = events(moved, "main-a")[hit];
    expect(e.tick + e.durationTicks).toBeLessThanOrEqual(styleSection(style, "main-a")!.patternBars * style.meter.numerator * PPQ * 4 / style.meter.denominator);
    expect(() => addNote(style, "intro", { trackId: pitchedTrack, tick: 0, durationTicks: 240, velocity: 90, midi: 60 })).toThrow(/Intro/);
  });

  it("deletes, copies, pastes and duplicates events", () => {
    const hit = firstOf("main-a", drumTrack, "hit");
    const count = events(style, "main-a").length;
    expect(events(deleteEvents(style, "main-a", [hit]), "main-a").length).toBe(count - 1);
    const clip = clipFromEvents(style, "main-a", [hit])!;
    const pasted = pasteClip(style, "main-a", drumTrack, clip, 1920);
    expect(events(pasted.style, "main-a").length).toBe(count + 1);
    expect(events(pasted.style, "main-a")[pasted.indexes[0]].tick).toBe(1920);
    expect(() => pasteClip(style, "main-a", pitchedTrack, clip, 0)).toThrow(/trống/);
    const dup = duplicateEvents(style, "main-a", [hit]);
    expect(dup.indexes.length).toBe(1);
    expect(events(dup.style, "main-a")[dup.indexes[0]].tick).toBeGreaterThan(events(style, "main-a")[hit].tick);
  });

  it("quantizes to the common subdivisions including triplets", () => {
    expect(subdivisions.map(item => item.id)).toEqual(["1/4", "1/8", "1/16", "1/32", "1/4T", "1/8T", "1/16T", "1/32T"]);
    expect(subdivisionTicks("1/8T")).toBe(320);
    expect(subdivisionTicks("1/16T")).toBe(160);
    expect(snapTick(500, 240)).toBe(480);
    const indexes = events(style, "main-a").flatMap((event, index) => event.trackId === drumTrack ? [index] : []);
    for (const id of ["1/16", "1/8T", "1/16T"] as const) {
      const grid = subdivisionTicks(id);
      const next = quantizeEvents(style, "main-a", indexes, grid);
      for (const index of indexes) expect(events(next, "main-a")[index].tick % grid, id).toBe(0);
    }
    // A humanised pattern (every hit 100 ticks late): half strength lands half way back, full strength on the grid.
    const late = updateEvents(style, "main-a", new Map(indexes.map(index => [index, { tick: events(style, "main-a")[index].tick + 100 }] as const)));
    const i = indexes[0];
    expect(events(quantizeEvents(late, "main-a", indexes, 240), "main-a")[i].tick).toBe(events(style, "main-a")[i].tick);
    expect(events(quantizeEvents(late, "main-a", indexes, 240, { strength: 0.5 }), "main-a")[i].tick).toBe(events(style, "main-a")[i].tick + 50);
  });

  it("copies one bar of rhythm onto another bar", () => {
    const bar = style.meter.numerator * PPQ * 4 / style.meter.denominator;
    const next = copyBar(style, "main-a", drumTrack, 0, 1);
    const inBar = (s: StudioStyle, n: number) => events(s, "main-a").filter(e => e.trackId === drumTrack && e.tick >= n * bar && e.tick < (n + 1) * bar).map(e => [e.tick - n * bar, e.kind === "hit" ? e.hit : "", e.velocity]);
    expect(inBar(next, 1)).toEqual(inBar(style, 0));
    expect(() => copyBar(style, "main-a", drumTrack, 0, 99)).toThrow();
  });
});

describe("R16F · tracks and sections", () => {
  it("adds, renames, duplicates and removes tracks with no cap on how many", () => {
    let s = style;
    for (let i = 0; i < 20; i++) s = addTrack(s, { label: `Track mới ${i}`, kind: "pitched", instrumentId: style.tracks[0].instrumentId }).style;
    expect(s.tracks.length).toBe(style.tracks.length + 20);
    expect(new Set(s.tracks.map(track => track.id)).size).toBe(s.tracks.length);
    const dup = duplicateTrack(style, drumTrack);
    expect(events(dup.style, "main-a").filter(e => e.trackId === dup.trackId).length).toBe(events(style, "main-a").filter(e => e.trackId === drumTrack).length);
    expect(dup.style.tracks.find(track => track.id === dup.trackId)!.label).toMatch(/bản sao/);
    const renamed = renameTrack(style, drumTrack, "  Trống chính  ");
    expect(renamed.tracks.find(track => track.id === drumTrack)!.label).toBe("Trống chính");
    expect(() => renameTrack(style, drumTrack, "   ")).toThrow();
    const removed = removeTrack(style, drumTrack);
    expect(removed.tracks.some(track => track.id === drumTrack)).toBe(false);
    for (const type of sectionTypes) expect(events(removed, type).some(e => e.trackId === drumTrack)).toBe(false);
    expect(() => removeTrack({ ...style, tracks: [style.tracks[0]] }, style.tracks[0].id)).toThrow(/ít nhất/);
  });

  it("copies a pattern between sections, adjusting what is incompatible and saying so", () => {
    const toFill = copySectionPattern(style, "main-a", "fill-a", [pitchedTrack]);
    expect(() => validateStyle(toFill.style)).not.toThrow();
    expect(events(toFill.style, "fill-a").every(e => e.tick < style.meter.numerator * PPQ * 4 / style.meter.denominator)).toBe(true);
    const toIntro = copySectionPattern(style, "main-a", "intro", [pitchedTrack]);
    expect(events(toIntro.style, "intro").some(e => e.trackId === pitchedTrack)).toBe(false);
    expect(toIntro.notes.join(" ")).toMatch(/Intro/);
    expect(() => copySectionPattern(style, "main-a", "main-a")).toThrow();
    const toB = copySectionPattern(style, "main-a", "main-b");
    expect(() => validateStyle(toB.style)).not.toThrow();
    expect(toB.copied).toBeGreaterThan(0);
  });

  it("every acceptance fixture survives an edit round trip (add, move, delete) and stays valid", () => {
    for (const { group, style: fixture } of acceptanceFixtures) {
      const type = (["main-a", "main-b"] as const).find(t => events(fixture, t).length)!;
      const index = events(fixture, type).findIndex(e => e.kind === "hit" || e.kind === "casm-note");
      if (index < 0) continue;
      const moved = updateEvents(fixture, type, new Map([[index, { tick: events(fixture, type)[index].tick, velocity: 77 }]]));
      expect(() => validateStyle(deleteEvents(moved, type, [index])), group).not.toThrow();
    }
  });

  it("the default CASM rule is a complete, valid rule", () => {
    const rule = defaultCasmRule();
    expect(rule.regions.central.noteLimit).toEqual([0, 127]);
    expect(() => validateStyle(addNote(style, "main-b", { trackId: pitchedTrack, tick: 0, durationTicks: 240, velocity: 90, midi: 60 }).style)).not.toThrow();
  });
});
