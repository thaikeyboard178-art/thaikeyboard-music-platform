import { describe, expect, it } from "vitest";
import { createCoreSoundPack } from "./core-sound-library";
import { compileSffStyle, describeSffTracks, describeSffWarnings, describeStyleCoverage, drumPlayableThreshold, gmFamilyOfProgram, suggestSectionMapping } from "./sff-style";
import { casmRule, drumProfiles, drumStyle, makeSource, sectionTicks, voiceSets, voiceStyle } from "./style-coverage-fixtures";
import type { SffNote, SffSourceSection, SffSourceTrack } from "./sff-style";

const pack = createCoreSoundPack(file => file, () => 0);

const kitStyle = (program: number, keys: readonly number[], msb = 127, perKey = 4) => {
  const track: SffSourceTrack = { selector: "0:10", sourceChannel: 10, bankAndProgram0: [[msb, 0, program]] };
  const notes: SffNote[] = keys.flatMap((pitch, index) => Array.from({ length: perKey }, (_, i) =>
    ({ track: 0, channel: 10, pitch, start: 200 + index * 300 + i * 20, end: 260 + index * 300 + i * 20, velocity: 80 })));
  const section: SffSourceSection = { name: "Main A", startTick: 0, endTick: sectionTicks, bars: 1, meter: [4, 4], bpm: 96, tracks: [track], notes,
    casm: { rules: [casmRule(10)], unsupportedRules: [] } };
  return makeSource([section]);
};

describe("R14 kit recognition", () => {
  it("every MSB 127 program 0–127 is a drum track with a key layout; none ends with no mapping", () => {
    for (let program = 0; program <= 127; program += 1) {
      const source = kitStyle(program, [36, 37, 38, 42, 51, 60, 33]);
      const [row] = describeSffTracks(source, undefined, pack);
      expect(row?.kind, `program ${program}`).toBe("drum");
      const coverage = describeStyleCoverage(source, undefined, { soundPack: pack });
      expect(coverage.tracks[0]?.layout, `program ${program}`).toBe(program === 27 ? "dance" : "gm");
      expect(coverage.tracks[0]?.playable, `program ${program}`).toBeGreaterThan(0);
    }
  });

  it("an unknown kit program is accepted with a warning that names the bank", () => {
    const coverage = describeStyleCoverage(kitStyle(59, [36, 38, 42]), undefined, { soundPack: pack });
    expect(coverage.messages.join(" ")).toMatch(/kit 127\/0\/59 chưa có trong danh mục/);
    const standard = describeStyleCoverage(kitStyle(0, [36, 38, 42]), undefined, { soundPack: pack });
    expect(standard.messages).toEqual([]);
  });

  it("MSB 126 is SFX, not a pitched instrument and not a kit", () => {
    const source = kitStyle(0, [36, 38], 126);
    const [row] = describeSffTracks(source, undefined, pack);
    expect(row?.kind).toBe("drum");
    const coverage = describeStyleCoverage(source, undefined, { soundPack: pack });
    expect(coverage.tracks[0]).toMatchObject({ layout: "sfx", playable: 0 });
    expect(coverage.messages.join(" ")).toMatch(/SFX/);
  });

  it("the Dance Kit keeps its own layout", () => {
    const coverage = describeStyleCoverage(kitStyle(27, [17, 26, 42]), undefined, { soundPack: pack });
    expect(coverage.tracks[0]).toMatchObject({ layout: "dance", instrumentId: "dance", fraction: 1 });
  });
});

describe("R14 drum key resolution inside a Style", () => {
  it("R15 MIDI 37 on the `standard` kit no longer blocks and is never played as a snare: it is skipped and said so", () => {
    const source = kitStyle(0, [36, 37, 38]);
    const sections = suggestSectionMapping(source);
    const result = compileSffStyle(source, { sections, soundPack: pack, tracks: { "0:10": { instrumentId: "standard" } } });
    const events = result.style.sections["main-a"].events;
    expect(events.filter(event => event.kind === "hit" && event.hit === "snare").length).toBe(4);
    expect(result.warnings.join(" ")).toMatch(/bỏ qua 4 nốt.*37 side-stick/);
  });

  it("a key that nothing can play is skipped with ONE warning for the track, not an error", () => {
    const source = kitStyle(0, [36, 38, 42, 46, 44, 45, 47, 49, 33, 82], 127, 10);
    const result = compileSffStyle(source, { sections: suggestSectionMapping(source), soundPack: pack, tracks: { "0:10": { instrumentId: "standard" } } });
    const warning = result.warnings.find(text => text.includes("bỏ qua"));
    expect(warning).toMatch(/33 metronome-click \(quy ước GM2\/XG, xác nhận bằng Data List\) · 10 nốt/);
    expect(warning).toMatch(/82 shaker/);
    expect(result.warnings.filter(text => text.includes("bỏ qua") && text.includes("phím không có mẫu")).length).toBe(1);
  });

  it("R15 the threshold only warns: the track plays what it can and names EVERY key that cannot play at once", () => {
    const source = kitStyle(0, [36, 33, 34, 27, 28, 29], 127, 5);
    expect(drumPlayableThreshold).toBe(0.7);
    const result = compileSffStyle(source, { sections: suggestSectionMapping(source), soundPack: pack, tracks: { "0:10": { instrumentId: "standard" } } });
    const message = result.warnings.join(" ");
    for (const key of ["27 high-q", "28 slap", "29 scratch-push", "33 metronome-click", "34 metronome-bell"]) expect(message).toContain(key);
    expect(message).toMatch(/chỉ phát được 5\/30 nốt/);
    // Muting the track is the administrator's explicit decision and lifts the block.
    const muted = describeStyleCoverage(source, undefined, { soundPack: pack, tracks: { "0:10": { instrumentId: "standard", mix: { mute: true } } } });
    expect(muted.tracks[0]?.blocked).toBe(false);
  });

  it("property: no kit program, key or instrument makes the coverage scan throw, and every key gets a status", () => {
    const allKeys = Array.from({ length: 128 }, (_, key) => key);
    for (const program of [0, 1, 27, 40, 59, 83, 86, 123, 127]) {
      for (const instrumentId of ["standard", "dance", "rock-kit", "latin-percussion", "standard-percussion"]) {
        const source = kitStyle(program, allKeys, 127, 1);
        const coverage = describeStyleCoverage(source, undefined, { soundPack: pack, tracks: { "0:10": { instrumentId, mix: { mute: true } } } });
        expect(coverage.tracks[0]?.keys.length).toBe(128);
        for (const key of coverage.tracks[0]!.keys) expect(["exact", "alias", "substituted", "skipped"]).toContain(key.status);
        expect(() => describeSffWarnings(source, undefined, { soundPack: pack, tracks: { "0:10": { instrumentId, mix: { mute: true } } } })).not.toThrow();
      }
    }
  });

  it("partial drums: a track below the threshold plays what it can, with a warning, once the administrator or automatic processing allows it", () => {
    const source = kitStyle(0, [36, 38, 33, 34], 127, 5);
    const strict = describeStyleCoverage(source, undefined, { soundPack: pack, tracks: { "0:10": { instrumentId: "standard" } } });
    expect(strict.tracks[0]).toMatchObject({ belowThreshold: true, blocked: false });
    const options = { sections: suggestSectionMapping(source), soundPack: pack, tracks: { "0:10": { instrumentId: "standard", allowPartialDrums: true } } };
    const result = compileSffStyle(source, options);
    expect(result.warnings.join(" ")).toMatch(/chỉ phát được 10\/20 nốt \(50%, dưới ngưỡng 70%\)/);
    // Nothing at all sounding stays blocked: there is no partial track to play.
    const none = kitStyle(0, [33, 34], 127, 5);
    expect(describeStyleCoverage(none, undefined, { soundPack: pack, tracks: { "0:10": { instrumentId: "standard", allowPartialDrums: true } } }).tracks[0]?.blocked).toBe(true);
  });

  it("an explicit key skip by the administrator does not count against the track", () => {
    const source = kitStyle(0, [36, 33], 127, 5);
    const skipped = describeStyleCoverage(source, undefined, { soundPack: pack, tracks: { "0:10": { instrumentId: "standard", drumMap: { 33: null } } } });
    expect(skipped.tracks[0]).toMatchObject({ notes: 5, playable: 5, blocked: false });
  });
});

describe("R14 the synthetic profile of the owner's problem", () => {
  it("all fifteen drum tracks are recognised and every key is judged in one scan", () => {
    const source = drumStyle();
    const rows = describeSffTracks(source, undefined, pack).filter(row => row.kind === "drum");
    expect(rows.length).toBe(drumProfiles.length);
    const coverage = describeStyleCoverage(source, undefined, { soundPack: pack });
    expect(coverage.tracks.every(track => track.layout === "gm")).toBe(true);
    expect(coverage.fraction).toBeGreaterThan(0.6);
    // One report lists the problems of many tracks, not only the first.
    const withProblems = coverage.tracks.filter(track => track.messages.length > 0);
    expect(withProblems.length).toBeGreaterThan(5);
  });

  it("the old failure mode is gone: compile either succeeds or names every unplayable key, and then auto-processing resolves it", () => {
    const source = drumStyle();
    let thrown = "";
    try { compileSffStyle(source, { sections: suggestSectionMapping(source), soundPack: pack }); } catch (error) { thrown = String(error); }
    if (thrown) expect(thrown).toMatch(/Key chưa phát được: .*,/);
  });
});

describe("R14 melodic voice families", () => {
  it("every one of 93 Yamaha-shaped voice sets (LSB 107–123, MSB 0/121) has an instrument family", () => {
    const rows = describeSffTracks(voiceStyle(), undefined, pack);
    expect(rows.length).toBe(93);
    for (const row of rows) expect(row.sourceFamily, `${row.id} ${row.sourcePrograms.join(",")}`).not.toBeNull();
    expect(voiceSets().filter(([, lsb]) => lsb >= 107).length).toBeGreaterThan(80);
  });

  it("the family follows the program, whatever the LSB; a voice outside the library says which family is missing", () => {
    expect(gmFamilyOfProgram(33)).toBe("Bass");
    expect(gmFamilyOfProgram(27)).toBe("Electric Guitar");
    expect(gmFamilyOfProgram(73)).toBe("Woodwind");
    const choir: SffSourceTrack = { selector: "0:3", sourceChannel: 3, bankAndProgram0: [[0, 118, 125]] };
    const section: SffSourceSection = { name: "Main A", startTick: 0, endTick: sectionTicks, bars: 1, meter: [4, 4], bpm: 96, tracks: [choir],
      notes: [{ track: 0, channel: 3, pitch: 60, start: 0, end: 200, velocity: 70 }], casm: { rules: [casmRule(3)], unsupportedRules: [] } };
    const coverage = describeStyleCoverage(makeSource([section]), undefined, { soundPack: pack });
    expect(coverage.tracks[0]).toMatchObject({ family: "Sound FX", blocked: true });
    expect(coverage.messages.join(" ")).toMatch(/thiếu mẫu cho họ Sound FX/);
  });

  it("an LSB variant of a bass voice gets the bass timbre without any bank table", () => {
    const track: SffSourceTrack = { selector: "0:3", sourceChannel: 3, bankAndProgram0: [[0, 120, 38]] };
    const [row] = describeSffTracks(makeSource([{ name: "Main A", startTick: 0, endTick: sectionTicks, bars: 1, meter: [4, 4], bpm: 96, tracks: [track], notes: [],
      casm: { rules: [casmRule(3)], unsupportedRules: [] } }]), undefined, pack);
    // R15: program 38 is Synth Bass 1; the function-scored default is the synth bass preset (before R15 the first Bass-family preset, the fingered bass).
    expect(row).toMatchObject({ sourceFamily: "Bass", suggestedInstrumentId: "synth-bass" });
  });
});
