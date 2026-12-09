import { describe, expect, it } from "vitest";
import { compileArrangement, eventTrace, positionAt, type Arrangement } from "./arrangement";
import { pitchClass } from "./chords";
import { mixForTrack, PPQ, type Harmony, type PatternEvent, type Project, type SectionProgression, type Style } from "./model";
import { PlaybackSchedule } from "./schedule";
import { requiredInstruments } from "./sound-bank";

const bar = 4 * PPQ;
const hit = (trackId: string, name: string, tick: number): PatternEvent =>
  ({ trackId, kind: "hit", hit: name, tick, durationTicks: 90, velocity: 81 });
const bass = (tick: number): PatternEvent =>
  ({ trackId: "BASS", kind: "bass", choice: "root-or-slash", tick, durationTicks: 720, velocity: 76 });
const chord = (trackId: string, tick: number, durationTicks: number, shape: "close" | "open" = "close"): PatternEvent =>
  ({ trackId, kind: "voicing", shape, tick, durationTicks, velocity: 62 });
const phrase = (trackId: string, tick: number, degree: string): PatternEvent =>
  ({ trackId, kind: "degree", degree, tick, durationTicks: 320, velocity: 70, articulation: "staccato" });

// Original patterns with symbolic instruments. Track order and count carry no playback semantics.
const style: Style = {
  schemaVersion: 1, id: "eight-part-fixture", revision: "1", title: "Eight independent parts", ppq: PPQ,
  meter: { numerator: 4, denominator: 4 }, defaultTempoBpm: 96, soundPack: { id: "fixture", revision: "1" },
  tracks: [
    { id: "PAD", role: "harmonic-background", instrumentId: "organ", range: [52, 76] },
    { id: "RHY2", role: "secondary-rhythm", instrumentId: "hand-percussion" },
    { id: "PHR2", role: "phrase-answer", instrumentId: "lead-pluck", range: [60, 84] },
    { id: "CHD1", role: "primary-chord", instrumentId: "electric-keys", range: [48, 84] },
    { id: "BASS", role: "bass", instrumentId: "finger-bass", range: [28, 47] },
    { id: "RHY1", role: "primary-rhythm", instrumentId: "primary-kit" },
    { id: "PHR1", role: "phrase-call", instrumentId: "electric-keys", range: [60, 84] },
    { id: "CHD2", role: "secondary-chord", instrumentId: "clean-guitar", range: [48, 84] },
  ],
  sections: {
    intro: { patternBars: 1, events: [chord("PAD", 0, bar), hit("RHY2", "shaker", 2 * PPQ)] },
    "main-a": {
      patternBars: 2, trackPatternBars: { RHY1: 1, BASS: 1 },
      events: [
        hit("RHY1", "kick", 0), hit("RHY2", "shaker", 480), bass(0),
        chord("CHD1", 480, 480), phrase("PHR1", 2 * PPQ, "3"), chord("CHD1", bar + PPQ, 720),
      ],
    },
    fill: { patternBars: 1, events: [hit("RHY1", "rim", 3 * PPQ), phrase("PHR2", 3 * PPQ, "5")] },
    "main-b": {
      patternBars: 2, trackPatternBars: { RHY1: 1, RHY2: 1, BASS: 1, PAD: 1, PHR2: 1 },
      events: [
        hit("RHY1", "kick", 0), hit("RHY1", "ghost-rim", 1440), hit("RHY2", "shaker", 720), bass(0),
        chord("PAD", 0, bar), chord("CHD2", 480, 720, "open"),
        phrase("PHR2", 2400, "5"), chord("CHD2", bar + 1440, 480),
      ],
    },
    outro: { patternBars: 2, events: [bass(0), chord("CHD1", bar, bar), chord("PAD", 0, 2 * bar)] },
  },
};

const baseProject: Project = {
  schemaVersion: 1, id: "eight-part", revision: 1, title: "Eight-part timeline",
  style: { id: style.id, revision: style.revision }, tempoBpm: 96, transposeSemitones: 0,
  sections: [
    { id: "opening", type: "intro" }, { id: "a", type: "main-a", bars: 5 },
    { id: "turn", type: "fill" }, { id: "b", type: "main-b", bars: 3 }, { id: "end", type: "outro" },
  ],
  harmony: { mode: "global", progression: {
    bars: 4,
    changes: ["Cmaj7", "C/D", "Am", "G7"].map((symbol, bar) => ({ bar, tickInBar: 0, symbol })),
  } },
  mixer: { masterGainDb: -5, tracks: {
    CHD1: { gainDb: -8, pan: -0.4, mute: false, solo: false },
    PHR1: { gainDb: -3, pan: 0.4, mute: false, solo: true },
  } },
};

const repeat = (symbol: string): SectionProgression =>
  ({ bars: 1, fit: "repeat", changes: [{ bar: 0, tickInBar: 0, symbol }] });
const sectionHarmony: Harmony = {
  mode: "section", progressions: {
    opening: repeat("Cmaj7"), a: repeat("C/D"), turn: repeat("G7"), b: repeat("F/A"), end: repeat("C"),
  },
};

function activeTracks(score: Arrangement, sectionId: string): string[] {
  return [...new Set(score.events.filter(event => event.sectionId === sectionId).map(event => event.trackId))].sort();
}

describe("multi-track arrangement and timeline", () => {
  it.each([baseProject.harmony, sectionHarmony])("compiles all eight tracks in $mode mode with independent patterns", harmony => {
    const score = compileArrangement(style, { ...baseProject, harmony });
    expect(score.sections.map(section => [section.id, section.startTick / bar, section.endTick / bar])).toEqual([
      ["opening", 0, 1], ["a", 1, 6], ["turn", 6, 7], ["b", 7, 10], ["end", 10, 12],
    ]);
    expect(new Set(score.events.map(event => event.trackId))).toEqual(new Set(style.tracks.map(track => track.id)));
    expect(activeTracks(score, "a")).toEqual(["BASS", "CHD1", "PHR1", "RHY1", "RHY2"]);
    expect(activeTracks(score, "b")).toEqual(["BASS", "CHD2", "PAD", "PHR2", "RHY1", "RHY2"]);
    expect(activeTracks(score, "turn")).toEqual(["PHR2", "RHY1"]);
    expect(requiredInstruments(score)).toHaveLength(7);
    expect(score.events.filter(e => e.sectionId === "a" && e.trackId === "RHY1").map(e => e.startTick))
      .toEqual([1, 2, 3, 4, 5].map(i => i * bar));
    expect(score.events.filter(e => e.sectionId === "a" && e.trackId === "PHR1").map(e => e.startTick))
      .toEqual([1, 3, 5].map(i => i * bar + 2 * PPQ));
    expect(score.events.every(e => e.endTick <= score.sections.find(section => section.id === e.sectionId)!.endTick)).toBe(true);
    expect(positionAt(score, 7 * bar).chord.rawSymbol).toBe(harmony.mode === "global" ? "G7" : "F/A");
    expect(eventTrace(score)).toHaveLength(score.events.length * 2);
  });

  it("keeps slash bass separate from a phrase degree and a chord part on the same instrument", () => {
    const score = compileArrangement(style, baseProject);
    const slash = score.events.find(e => e.trackId === "BASS" && e.startTick === bar);
    const phrase = score.events.find(e => e.trackId === "PHR1" && e.startTick === bar + 2 * PPQ);
    const accompanyingTracks = style.tracks.filter(track => track.instrumentId === "electric-keys");
    expect(accompanyingTracks.map(track => track.id)).toEqual(["CHD1", "PHR1"]);
    expect(accompanyingTracks.map(track => mixForTrack(baseProject.mixer, track).pan)).toEqual([-0.4, 0.4]);
    expect(accompanyingTracks.map(track => mixForTrack(baseProject.mixer, track).gainDb)).toEqual([-8, -3]);
    expect(accompanyingTracks.map(track => mixForTrack(baseProject.mixer, track).solo)).toEqual([false, true]);
    expect(slash?.kind === "note" && pitchClass(slash.midi)).toBe(2);
    expect(phrase?.kind === "note" && pitchClass(phrase.midi)).toBe(4);
    expect(phrase).toMatchObject({ articulation: "staccato" });
  });

  it("schedules the eight parts across repeat boundaries and seeks with their original harmony", () => {
    const score = compileArrangement(style, { ...baseProject, harmony: sectionHarmony });
    const loop = { startTick: 0, endTick: score.durationTicks };
    const plan = new PlaybackSchedule(score, 0, loop);
    const first = plan.between(0, score.durationTicks);
    const second = plan.between(score.durationTicks, 2 * score.durationTicks);
    expect(new Set(first.map(item => item.event.trackId)).size).toBe(8);
    expect(second.map(item => [item.event.id, item.start - score.durationTicks, item.end - score.durationTicks]))
      .toEqual(first.map(item => [item.event.id, item.start, item.end]));
    const seek = new PlaybackSchedule(score, 7 * bar + PPQ);
    expect(positionAt(score, seek.position(0)).chord.rawSymbol).toBe("F/A");
    expect(seek.between(0, 1).some(item => item.event.trackId === "PAD")).toBe(true);
  });

  it("supports rearranged tracks and an additional part without changing the format", () => {
    const score = compileArrangement(style, baseProject);
    const reversed = compileArrangement({ ...style, tracks: [...style.tracks].reverse() }, baseProject);
    expect(reversed.events).toEqual(score.events);
    const extended: Style = {
      ...style,
      tracks: [...style.tracks, { id: "counterline", role: "countermelody", instrumentId: "organ", range: [60, 84] }],
      sections: { ...style.sections, fill: { ...style.sections.fill, events: [...style.sections.fill.events, phrase("counterline", 0, "1")] } },
    };
    expect(new Set(compileArrangement(extended, baseProject).events.map(event => event.trackId)).size).toBe(9);
  });

  it("rejects an event outside its shorter track pattern and accepts a silent section", () => {
    const main = style.sections["main-a"];
    const invalid: Style = { ...style, sections: {
      ...style.sections, "main-a": { ...main, events: [...main.events, hit("RHY1", "late", bar)] },
    } };
    expect(() => compileArrangement(invalid, baseProject)).toThrow("RHY1 nằm ngoài pattern");
    const silent: Style = { ...style, sections: { ...style.sections, fill: { patternBars: 1, events: [] } } };
    const score = compileArrangement(silent, baseProject);
    expect(activeTracks(score, "turn")).toEqual([]);
    expect(positionAt(score, 6 * bar).section.id).toBe("turn");
    expect(requiredInstruments(compileArrangement(silent, { ...baseProject, sections: [{ id: "turn", type: "fill" }] }))).toEqual([]);
  });
});
