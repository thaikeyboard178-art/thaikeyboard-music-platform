import { describe, expect, it } from "vitest";
import { funkPopRockFixture } from "../ai-style/fixtures";
import { parseChord } from "../chords";
import { styleSection, type PatternEvent, type StudioSectionType, type StudioStyle } from "../model";
import type { Playback } from "../style-library/document";
import { chordTypeSuffix, foldZones, playableExamples, restrictionLabel, restrictionOf, sectionTrackRules, trackCasm, trackPlaysWith, zoneRange } from "./casm-info";
import { addNote, defaultCasmRule, ruleForTrack } from "./edit";
import { buildStyleView } from "./model";

const base = funkPopRockFixture;
const track = "GTR";
const playback = (style: StudioStyle, chords: string): Playback => ({
  meta: { name: style.title, meter: style.meter, defaultTempoBpm: style.defaultTempoBpm } as unknown as Playback["meta"], style, mixer: { masterGainDb: -9, tracks: {} }, defaultChords: chords,
});
const rule = (chordBits: number[], roots = Array.from({ length: 12 }, (_, i) => i)) => ({ ...defaultCasmRule(), enabledChordBits: chordBits, enabledRootBits: roots });
/** The track holds CASM notes with `rule` in one Section only (like the "Root" tracks of an imported Yamaha Style). */
function withRule(style: StudioStyle, type: StudioSectionType, r: ReturnType<typeof rule>, ticks = [0, 480, 960]): StudioStyle {
  const section = styleSection(style, type)!;
  const kept = section.events.filter(event => event.trackId !== track);
  const mine: PatternEvent[] = ticks.map(tick => ({ trackId: track, tick, durationTicks: 240, velocity: 90, kind: "casm-note", sourceMidi: 60, rule: r }));
  return { ...style, sections: { ...style.sections, [type]: { ...section, events: [...kept, ...mine] } } };
}
const heard = (style: StudioStyle, type: StudioSectionType, chords: string) => buildStyleView(playback(style, chords)).sections[type].tracks[track].real.length;

describe("R24B · why a track is silent for a chord (matches the Engine)", () => {
  const style = withRule(base, "main-a", rule([19]));
  const C = parseChord("C"), C7 = parseChord("C7");

  it("a rule that allows only chord type 7: silent on C, plays on C7 — the Engine agrees", () => {
    expect(trackPlaysWith(sectionTrackRules(style, "main-a", track), C)).toBe(false);
    expect(trackPlaysWith(sectionTrackRules(style, "main-a", track), C7)).toBe(true);
    expect(heard(style, "main-a", "C | C | C | C")).toBe(0);
    expect(heard(style, "main-a", "C7 | C7 | C7 | C7")).toBeGreaterThan(0);
  });

  it("uses the rule of the Section on screen, not the first rule the track has anywhere", () => {
    // Main A holds a restricted rule (first in Section order); Main B is unrestricted: the Engine plays Main B on C.
    const mixed = withRule(withRule(base, "main-a", rule([19])), "main-b", rule(Array.from({ length: 34 }, (_, i) => i)));
    expect(trackCasm(mixed, "main-b", track, C).silent).toBe(false);
    expect(trackCasm(mixed, "main-a", track, C).silent).toBe(true);
    expect(heard(mixed, "main-b", "C | C | C | C")).toBeGreaterThan(0);
    expect(heard(mixed, "main-a", "C | C | C | C")).toBe(0);
    // A note drawn in Main B takes Main B's rule (the old "first rule anywhere" was Main A's and the note stayed silent).
    expect(ruleForTrack(mixed, track, "main-b").enabledChordBits.length).toBe(34);
    expect(ruleForTrack(mixed, track, "main-a").enabledChordBits).toEqual([19]);
    expect(ruleForTrack(mixed, track).enabledChordBits).toEqual([19]);
    const drawn = addNote(mixed, "main-b", { trackId: track, tick: 1200, durationTicks: 240, velocity: 90, midi: 64 });
    const event = styleSection(drawn.style, "main-b")!.events[drawn.indexes[0]] as Extract<PatternEvent, { kind: "casm-note" }>;
    expect(event.rule.enabledChordBits.length).toBe(34);
  });

  it("a Section with no note of the track yet shows the rule a new note would take", () => {
    expect(trackCasm(style, "fill-a", track, C).silent).toBe(true);
  });

  it("the label comes from the real rule", () => {
    const only7 = restrictionOf([rule([19])])!;
    expect(restrictionLabel(only7)).toMatchObject({ label: "Chỉ phát với hợp âm 7" });
    const several = restrictionLabel(restrictionOf([rule([10, 19, 22, 8, 2, 5, 6])])!);
    expect(several.label).toBe("Chỉ phát với hợp âm {list}");
    expect(several.labelParams!.list.endsWith("…")).toBe(true);
    expect(several.full).toBe(["maj7", "maj9", "6/9", "m", "m7", "7", "9"].join(", "));
    expect(restrictionOf([rule(Array.from({ length: 34 }, (_, i) => i))])).toBeUndefined();
    const roots = restrictionLabel(restrictionOf([rule(Array.from({ length: 34 }, (_, i) => i), [0, 5, 7])])!);
    expect(roots.label).toBe("Chỉ phát với hợp âm gốc {list}");
    expect(roots.labelParams!.list).toBe("C, F, G");
  });

  it("tells the chords that make it play, written on the current root", () => {
    expect(playableExamples(restrictionOf([rule([19, 22])])!, C)).toEqual(["C7", "C9"]);
    expect(trackCasm(style, "main-a", track, C)).toMatchObject({ silent: true, example: "C7", rootRefused: false });
    const rooted = withRule(base, "main-a", rule(Array.from({ length: 34 }, (_, i) => i), [7]));
    expect(trackCasm(rooted, "main-a", track, C)).toMatchObject({ silent: true, rootRefused: true });
  });

  it("a track without rules and drum tracks are never reported silent", () => {
    expect(trackCasm(base, "main-a", "GTR", C).silent).toBe(false);
    const drum = base.tracks.find(item => item.id !== track && !styleSection(base, "main-a")!.events.some(e => e.trackId === item.id && e.kind === "casm-note"))!.id;
    expect(trackCasm(base, "main-a", drum, C).silent).toBe(false);
  });

  it("chord type names follow the 34 SFF bits", () => {
    expect(chordTypeSuffix.length).toBe(34);
    for (const symbol of ["", "m7", "7", "m7b5", "sus4", "dim7", "9"]) expect(chordTypeSuffix[parseChord("C" + symbol).casmType]).toBe(symbol);
  });
});

describe("R24B · octave folding zones", () => {
  it("find the bands outside the note limit and the range they fold into", () => {
    const limited = { ...defaultCasmRule(), regions: { low: { ...defaultCasmRule().regions.low, noteLimit: [28, 51] as const }, central: { ...defaultCasmRule().regions.central, noteLimit: [28, 51] as const }, high: { ...defaultCasmRule().regions.high, noteLimit: [28, 51] as const } } };
    const zones = foldZones(limited);
    expect(zones).toEqual([{ from: 0, to: 27, low: 28, high: 51 }, { from: 52, to: 127, low: 28, high: 51 }]);
    expect(zoneRange(zones[0])).toBe("E1–D#3");
    expect(foldZones(defaultCasmRule())).toEqual([]);
    expect(foldZones(undefined)).toEqual([]);
  });
});
