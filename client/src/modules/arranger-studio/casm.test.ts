import { describe, expect, it } from "vitest";
import { compileArrangement } from "./arrangement";
import { casmPitch, isCasmEnabled, pickCasmRegion, unsupportedCasmRegion, type CasmRegion, type CasmRule } from "./casm";
import { parseChord } from "./chords";
import { PPQ, type PatternEvent, type StudioStyle } from "./model";
import { readProgressionText } from "./progression-text";
import { PlaybackSchedule } from "./schedule";

const region = (overrides: Partial<CasmRegion> = {}): CasmRegion => ({
  ntr: 0, ntt: 2, bass: false, highKey: 11, noteLimit: [0, 127], rtr: 1, ...overrides,
});
const rule = (settings: Partial<CasmRule> = {}, regionSettings: Partial<CasmRegion> = {}): CasmRule => ({
  source: 12, destination: 12, sourceRoot: 0, sourceChordType: 0,
  enabledRootBits: Array.from({ length: 12 }, (_, bit) => bit), enabledChordBits: Array.from({ length: 34 }, (_, bit) => bit),
  centralBounds: [0, 127], regions: { low: region(regionSettings), central: region(regionSettings), high: region(regionSettings) },
  ...settings,
});
const note = (rule: CasmRule, overrides: Partial<Extract<PatternEvent, { kind: "casm-note" }>> = {}): PatternEvent => ({
  kind: "casm-note", rule, trackId: `source:${rule.source}`, sourceMidi: 64, tick: 837, durationTicks: 637, velocity: 86, ...overrides,
});
const bar = 4 * PPQ;
function compile(events: PatternEvent[], chords = "C, Cm@2, F@3, G/B@4") {
  const empty = { patternBars: 1, events: [] };
  const style: StudioStyle = {
    schemaVersion: 2, ppq: PPQ, id: "casm-test", revision: "1", title: "CASM test", defaultTempoBpm: 95,
    meter: { numerator: 4, denominator: 4 }, soundPack: { id: "test", revision: "1" },
    tracks: [...new Set(events.map(e => e.trackId))].map(id => ({ id, role: "fixture", instrumentId: "shared-sample" })),
    sections: { intro: empty, "main-a": { ...empty, events }, "main-b": empty, "fill-a": empty, "fill-b": empty, outro: empty },
  };
  return compileArrangement(style, { id: "test", revision: 1, title: "Test", schemaVersion: 1, style,
    sections: [{ id: "test-main", type: "main-a" }], transposeSemitones: 0, tempoBpm: 95,
    harmony: { mode: "global", progression: readProgressionText(chords, bar) }, mixer: { masterGainDb: -8, tracks: {} },
  });
}

describe("CASM in the existing arrangement and playback schedule", () => {
  it.each([["C", 0], ["Fmaj7", 2], ["Cm", 8], ["Cm7", 10], ["C7/G", 19], ["Bb7(b9)", 25],
    ["C7#9", 27], ["F#sus2", 33], ["C6/9/G", 6], ["G5", 31]])("recognizes %s as raw CASM bit %i", (symbol, bit) => {
    expect(parseChord(symbol).casmType).toBe(bit);
  });

  it("uses root/chord masks, routes alternate bass to one destination and cuts the old sample tail", () => {
    const major = rule({ source: 2, destination: 11, enabledChordBits: [0], enabledRootBits: [0] }, { bass: true, ntt: 1 });
    const minor = rule({ source: 11, destination: 11, enabledChordBits: [8], enabledRootBits: [0] }, { bass: true, ntt: 1 });
    const score = compile([
      note(major, { sourceMidi: 36, velocity: 92 }), note(minor, { sourceMidi: 36, velocity: 70 }),
      note(major, { tick: 960, sourceMidi: 43 }), note(minor, { tick: 960, sourceMidi: 43 }),
      note(major, { tick: 1943, sourceMidi: 36 }), note(minor, { tick: 1943, sourceMidi: 36 }),
    ]);
    expect(score.events).toHaveLength(2);
    expect(score.events[0]).toMatchObject({ casmSource: 2, casmDestination: 11, midi: 36, startTick: 837, endTick: 960, releaseCutoffTick: 960 });
    expect(score.events[1]).toMatchObject({ casmSource: 11, casmDestination: 11, midi: 43, startTick: 960 });
    expect(new PlaybackSchedule(score, 0).between(0, bar).map(e => [e.event.casmSource, e.start, e.cutoff]))
      .toEqual([[2, 837, 960], [11, 960, 1920]]);
    const earlier = compile([note(major, { tick: 815, durationTicks: 132 }), note(minor, { tick: 960 })]);
    expect(earlier.events[0]).toMatchObject({ endTick: 947, releaseCutoffTick: 960 });
    const passing = compile([note(major, { tick: 815, durationTicks: 132 })], "C, C@2, Cm@2.125");
    expect(passing.events[0]).toMatchObject({ endTick: 947, releaseCutoffTick: 1080 });
    const overlapping = { ...minor, enabledChordBits: [0, 8] };
    expect(() => compile([note(major), note(overlapping)])).toThrow(/Hai nguồn bass/);
  });

  it("takes High Key and Note Limit into account and preserves the original register at the source chord", () => {
    const transposed = rule({}, { highKey: 5, ntt: 0 });
    const source = [48, 52, 55];
    expect(source.map(midi => casmPitch(transposed, transposed.regions.central, midi, parseChord("F")))).toEqual([53, 57, 60]);
    expect(source.map(midi => casmPitch(transposed, transposed.regions.central, midi, parseChord("F#")))).toEqual([42, 46, 49]);
    const upperSource = { ...transposed, sourceRoot: 7 };
    expect(casmPitch(upperSource, upperSource.regions.central, 55, parseChord("G"))).toBe(55);
    expect(casmPitch(upperSource, upperSource.regions.central, 55, parseChord("Gmaj7"))).toBe(55);
    const narrow = rule({}, { ntt: 0, noteLimit: [48, 57] });
    expect(casmPitch(narrow, narrow.regions.central, 60, parseChord("C"))).toBe(48);
    expect(casmPitch(narrow, narrow.regions.central, 62, parseChord("G"))).toBe(57);
    const split = { ...narrow, centralBounds: [55, 71] as const };
    expect(pickCasmRegion(split, 53)).toBe(split.regions.low);
    expect(pickCasmRegion(split, 55)).toBe(split.regions.central);
    expect(pickCasmRegion(split, 72)).toBe(split.regions.high);
  });

  it("retains root-fixed inversions, bass non-root motion and fixed drum/key pitches", () => {
    const fixed = rule({}, { ntr: 1, ntt: 2 });
    expect([48, 52, 55].map(midi => casmPitch(fixed, fixed.regions.central, midi, parseChord("F")))).toEqual([48, 53, 57]);
    const slash = rule({ source: 2, destination: 11 }, { bass: true, ntt: 1 });
    expect([36, 43, 48].map(midi => casmPitch(slash, slash.regions.central, midi, parseChord("C/E")))).toEqual([40, 43, 52]);
    const drums = rule({ source: 9, destination: 10 });
    const score = compile([
      { kind: "hit", hit: "kick", trackId: "kit", tick: 14, durationTicks: 4, velocity: 99, rule: drums },
      note(drums, { sourceMidi: 26, fixedMidi: true, articulation: "vinyl" }),
    ], "D, Eb@2");
    expect(score.events[0]).toMatchObject({ hit: "kick", startTick: 14, endTick: 18, velocity: 99, casmSource: 9, casmDestination: 10 });
    expect(score.events[1]).toMatchObject({ midi: 26, endTick: 1474, pitchChanges: [] });
  });

  it.each([[0, 1, undefined, 960], [1, 1, 63, 1474], [2, 1, 60, 1474], [3, 2, 63, 960], [4, 2, 60, 960]])(
    "implements RTR %i across a chord change with %i attacks", (mode, attacks, target, firstEnd) => {
      const score = compile([note(rule({}, { rtr: mode }))]);
      expect(score.events).toHaveLength(attacks);
      expect(score.events[0]).toMatchObject({ midi: 64, startTick: 837, endTick: firstEnd, velocity: 86 });
      if (attacks === 2) expect(score.events[1]).toMatchObject({ midi: target, startTick: 960, endTick: 1474 });
      else if (target !== undefined) {
        expect(score.events[0]).toMatchObject({ pitchChanges: [{ tick: 960, midi: target }] });
        const plan = new PlaybackSchedule(score, 900, { startTick: 835, endTick: 1510 });
        expect(plan.between(0, 120)[0].pitchChanges).toEqual([{ tick: 60, midi: target }]);
        const resumed = new PlaybackSchedule(score, 1000).between(0, 5);
        expect(resumed[0].event).toMatchObject({ midi: target });
        expect(resumed[0].pitchChanges).toBeUndefined();
      }
    });

  it("rejects unimplemented modes explicitly instead of transposing silently", () => {
    expect(unsupportedCasmRegion(region({ ntt: 9 }))).toMatch(/NTT 9/);
    expect(unsupportedCasmRegion(region({ ntr: 2 }))).toMatch(/NTR 2/);
    expect(unsupportedCasmRegion(region({ rtr: 5 }))).toMatch(/RTR 5/);
    expect(() => compile([note(rule({}, { ntr: 2 }))])).toThrow(/NTR 2/);
    expect(isCasmEnabled(rule({ enabledRootBits: [1] }), parseChord("C"))).toBe(false);
  });
});
