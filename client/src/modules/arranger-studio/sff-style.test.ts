import { describe, expect, it } from "vitest";
import type { CasmRegion, CasmRule } from "./casm";
import { compileSffStyle, describeSffTracks, describeSffWarnings, suggestSectionMapping, type SffNote, type SffSource, type SffSourceSection, type SffSourceTrack } from "./sff-style";

const region: CasmRegion = { ntr: 1, ntt: 2, bass: false, highKey: 11, noteLimit: [0, 127], rtr: 3 };
const rule = (source: number, options: Partial<CasmRegion> = {}): CasmRule => {
  const activeRegion = { ...region, ...options };
  return { source, destination: source, sourceRoot: 0, sourceChordType: 2, centralBounds: [0, 127],
    enabledRootBits: Array.from({ length: 12 }, (_, i) => i), enabledChordBits: Array.from({ length: 34 }, (_, i) => i),
    regions: { low: activeRegion, central: activeRegion, high: activeRegion } };
};

const track = (sourceChannel: number, voice: readonly [number, number, number]): SffSourceTrack => ({
  selector: `0:${sourceChannel}`, sourceChannel, bankAndProgram0: [voice],
});
const note = (channel: number, pitch: number, start: number): SffNote => ({
  track: 0, channel, pitch, start, end: start + 400, velocity: 62,
});
const makeSection = (name: string, startTick: number, sectionTracks: readonly SffSourceTrack[], rules: readonly CasmRule[], notes: readonly SffNote[]): SffSourceSection => ({
  name, startTick, endTick: startTick + 7680, bars: 1, meter: [4, 4], bpm: 95,
  tracks: sectionTracks, casm: { rules, unsupportedRules: [] }, notes,
});
const makeSource = (sections: readonly SffSourceSection[]): SffSource => ({
  format: "SFF GE", ppq: 1920, sha256: "test-owned", playbackAuthorized: true, sections, warnings: [],
});

describe("SFF normalized adapter", () => {
  it("creates separate tracks for two source guitars without changing their event data when remapped", () => {
    const section = makeSection("Scene from owned source", 7680, [track(12, [0, 110, 27]), track(15, [0, 110, 27])],
      [rule(12), rule(15)], [note(12, 64, 7706), note(15, 67, 7734)]);
    const source = makeSource([section]);
    const mapping = { "main-b": section.name };
    const base = compileSffStyle(source, { sections: mapping }).style;
    const remap = compileSffStyle(source, { sections: mapping, tracks: { "0:15": { instrumentId: "organ", mix: { gainDb: -5, solo: true } } } }).style;
    expect(describeSffTracks(source, mapping)).toEqual([
      expect.objectContaining({ id: "0:12", sourceVoice: "SlideSolid Cool!", sourcePrograms: ["0/110/27"], destinationChannels: [12] }),
      expect.objectContaining({ id: "0:15", sourceVoice: "SlideSolid Cool!", suggestedInstrumentId: "guitar" }),
    ]);
    expect(base.tracks.map(item => item.instrumentId)).toEqual(["guitar", "guitar"]);
    expect(remap.tracks.map(item => item.instrumentId)).toEqual(["guitar", "organ"]);
    expect(remap.tracks[1]?.defaultMix).toMatchObject({ gainDb: -5, solo: true });
    expect(base.sections["main-b"].events).toEqual([
      expect.objectContaining({ kind: "casm-note", tick: 13, durationTicks: 200, sourceMidi: 64, velocity: 62 }),
      expect.objectContaining({ kind: "casm-note", tick: 27, durationTicks: 200, sourceMidi: 67, velocity: 62 }),
    ]);
    expect(remap.sections).toEqual(base.sections);
  });

  it("keeps source kit identities, includes note-gated vinyl, and reports mismatches", () => {
    const source = makeSource([makeSection("Turn A", 0, [track(9, [127, 0, 27]), track(10, [127, 0, 0])],
      [rule(9), rule(10)], [note(9, 26, 0), note(9, 42, 202), note(10, 40, 604), note(10, 127, 1000)])]);
    const result = compileSffStyle(source, { sections: suggestSectionMapping(source) });
    expect(result.style.sections["fill-a"].events).toEqual([
      expect.objectContaining({ trackId: "0:9", kind: "casm-note", sourceMidi: 26, fixedMidi: true, articulation: "vinyl" }),
      expect.objectContaining({ trackId: "0:9", kind: "hit", hit: "dance-closed" }),
      expect.objectContaining({ trackId: "0:10", kind: "hit", hit: "snare" }),
    ]);
    expect(result.warnings).toContain("Turn A · 0:10: standard chưa phát được MIDI 127.");
  });

  it("applies initial mixer CC and warns about later controller changes", () => {
    const section: SffSourceSection = {
      ...makeSection("Chorus", 0, [track(12, [0, 110, 27])], [rule(12)], [note(12, 64, 26)]),
      controls: [
        { track: 0, channel: 12, kind: "cc", number: 7, tick: 0, value: 127 },
        { track: 0, channel: 12, kind: "cc", number: 10, tick: 0, value: 32 },
        { track: 0, channel: 12, kind: "cc", number: 11, tick: 2, value: 64 },
        { track: 0, channel: 12, kind: "cc", number: 11, tick: 28, value: 70 },
        { track: 0, channel: 12, kind: "cc", number: 74, tick: 30, value: 20 },
      ],
    };
    const result = compileSffStyle(makeSource([section]), { sections: { "main-b": "Chorus" } });
    expect(result.style.tracks[0]?.defaultMix).toMatchObject({ gainDb: 20 * Math.log10(64 / 127), pan: -0.5 });
    expect(result.warnings).toEqual(["Chorus · 0:12: CC11 động chưa được áp dụng trong lúc phát.", "Chorus · 0:12: chưa phát CC74."]);
  });

  it("keeps source-analysis rows available and gates conversion of an unapproved upload", () => {
    const section = makeSection("Verse", 0, [track(2, [0, 114, 33])], [rule(2, { bass: true, ntt: 6 })], []);
    const source = { ...makeSource([{ ...section, notes: undefined }]), playbackAuthorized: false };
    expect(describeSffTracks(source)).toMatchObject([{ sourceChannel: 2, suggestedInstrumentId: "bass", kind: "pitched" }]);
    expect(describeSffWarnings(source)).toContain("Verse · 0:2: CASM NTT 6 chưa hỗ trợ.");
    expect(() => compileSffStyle(source, { sections: { "main-a": "Verse" } })).toThrow("xác nhận quyền");
  });
});
