import { describe, expect, it } from "vitest";
import type { CasmRegion, CasmRule } from "../casm";
import { compileSffStyle, type PackForImport, type SffNote, type SffSource, type SffSourceSection, type SffSourceTrack } from "../sff-style";
import { autoProcess, decideRegisters, shiftNeeded, usedRegisters, withAutoDefaults } from "./auto-style";
import { emptyMappingRegistry } from "./mapping-registry";

const region: CasmRegion = { ntr: 0, ntt: 0, bass: false, highKey: 11, noteLimit: [0, 127], rtr: 3 };
const rule = (source: number): CasmRule => ({ source, destination: source, sourceRoot: 0, sourceChordType: 2, centralBounds: [0, 127],
  enabledRootBits: Array.from({ length: 12 }, (_, i) => i), enabledChordBits: Array.from({ length: 34 }, (_, i) => i),
  regions: { low: region, central: region, high: region } });
const track = (channel: number, voice: readonly [number, number, number]): SffSourceTrack => ({ selector: `0:${channel}`, sourceChannel: channel, bankAndProgram0: [voice] });
const note = (channel: number, pitch: number, start: number): SffNote => ({ track: 0, channel, pitch, start, end: start + 400, velocity: 62 });
const section = (name: string, tracks: readonly SffSourceTrack[], notes: readonly SffNote[], bars = 1): SffSourceSection => ({
  name, startTick: 0, endTick: 7680 * bars, bars, meter: [4, 4], bpm: 100, tracks, casm: { rules: tracks.map(item => rule(item.sourceChannel)), unsupportedRules: [] }, notes });
const source = (...sections: SffSourceSection[]): SffSource => ({ format: "SFF GE", ppq: 1920, sha256: "auto-style-test", playbackAuthorized: true, sections, warnings: [] });

const full = { lowVelocity: 1, highVelocity: 127 };
const pack = { id: "core", revision: "test", instruments: {
  standard: { kind: "drum", family: "Drums", samples: [{ id: "snare", hit: "snare", ...full }, { id: "hat", hit: "hi-hat-closed", ...full }] },
  flute: { kind: "pitched", family: "Woodwind", keyRange: [60, 72], samples: [{ id: "flute", rootMidi: 67, ...full }] },
  clarinet: { kind: "pitched", family: "Woodwind", keyRange: [52, 96], samples: [{ id: "clarinet", rootMidi: 67, ...full }] },
  piano: { kind: "pitched", family: "Piano", keyRange: [21, 108], samples: [{ id: "piano", rootMidi: 60, ...full }] },
} } as const satisfies PackForImport;
const withFlute = { ...emptyMappingRegistry(), voices: { "0/121/16": "flute" } };

describe("R13 automatic Style processing", () => {
  it("maps what the file holds, leaves absent sections empty, and mixes the tracks without any decision", () => {
    const result = autoProcess(source(section("Main A", [track(14, [0, 121, 16]), track(9, [127, 0, 0])], [note(14, 64, 0), note(9, 38, 100)]),
      section("Fill In AA", [track(14, [0, 121, 16])], [note(14, 64, 0)])), pack, withFlute);
    expect(result.mapping).toEqual({ "main-a": "Main A", "fill-a": "Fill In AA" });
    expect(result.availability.intro).toEqual({ ok: false });
    expect(result.availability.outro).toEqual({ ok: false });
    expect(result.availability["main-b"].ok).toBe(false);
    expect(result.availability["main-a"].ok).toBe(true);
    expect(Object.keys(result.mixEdits).sort()).toEqual(["0:14", "0:9"]);
    expect(result.tempoBpm).toBe(100);
    expect(result.meter).toEqual([4, 4]);
    expect(result.notices).toEqual([]);
  });

  it("plays a note beyond the sample range from the nearest sample, without changing its octave or dropping it", () => {
    const owned = source(section("Main A", [track(14, [0, 121, 16])], [note(14, 76, 0)]));
    // The plain compiler still refuses (existing behaviour, old tests rely on it) ...
    expect(() => compileSffStyle(owned, { sections: { "main-a": "Main A" }, soundPack: pack, tracks: { "0:14": { instrumentId: "flute" } } })).toThrow("ngoài âm vực");
    // ... the automatic defaults accept it with a warning and keep the written pitch.
    const compiled = compileSffStyle(owned, { sections: { "main-a": "Main A" }, soundPack: pack, tracks: { "0:14": withAutoDefaults({ instrumentId: "flute" }) } });
    expect(compiled.style.sections["main-a"].events).toEqual([expect.objectContaining({ sourceMidi: 76 })]);
    expect(compiled.warnings.join(" ")).toMatch(/ngoài âm vực/);
    const result = autoProcess(owned, pack, withFlute);
    expect(result.availability["main-a"].ok).toBe(true);
    expect(result.trackEdits).toEqual({});
    expect(result.notices.join(" ")).toMatch(/giữ nguyên quãng tám/);
  });

  it("prefers a compatible timbre with a suitable range when the shift would be too large", () => {
    const result = autoProcess(source(section("Main A", [track(14, [0, 121, 16])], [note(14, 90, 0)])), pack, withFlute);
    expect(result.trackEdits).toEqual({ "0:14": { instrumentId: "clarinet" } });
    expect(result.notices.join(" ")).toMatch(/clarinet/);
    expect(result.availability["main-a"].ok).toBe(true);
  });

  it("measures the shift against the instrument range and finds the used registers", () => {
    expect(shiftNeeded({ low: 50, high: 70 }, [60, 72])).toBe(10);
    expect(shiftNeeded({ low: 62, high: 80 }, [60, 72])).toBe(8);
    expect(shiftNeeded({ low: 62, high: 70 }, [60, 72])).toBe(0);
    expect(shiftNeeded({ low: 0, high: 127 }, undefined)).toBe(0);
    const used = usedRegisters([{ kind: "note", trackId: "a", midi: 60 }, { kind: "note", trackId: "a", midi: 64, pitchChanges: [{ midi: 70 }] }, { kind: "hit", trackId: "b" }]);
    expect(used.get("a")).toEqual({ low: 60, high: 70 });
    expect(used.has("b")).toBe(false);
  });

  it("keeps the first choice when no other timbre does clearly better", () => {
    const rows = [{ id: "t", kind: "pitched", sourceVoice: "Lead", sourceChannel: 1, compatibleInstruments: ["flute", "piano"] }] as never;
    const decisions = decideRegisters(rows, new Map([["t", { low: 40, high: 70 }]]), { t: { instrumentId: "flute" } }, pack);
    // Piano covers the register, a different family, so it is chosen; with only the flute available the flute stays.
    expect(decisions[0]).toMatchObject({ instrumentId: "piano", replacedFrom: "flute", shiftSemitones: 0 });
    const alone = decideRegisters([{ ...(rows as never as object[])[0], compatibleInstruments: ["flute"] }] as never, new Map([["t", { low: 40, high: 70 }]]), { t: { instrumentId: "flute" } }, pack);
    expect(alone[0]).toMatchObject({ instrumentId: "flute", shiftSemitones: 20 });
    expect(alone[0]?.replacedFrom).toBeUndefined();
  });

  it("reports a section the engine cannot build instead of dropping it silently", () => {
    const result = autoProcess(source(section("Main A", [track(14, [0, 121, 16])], [note(14, 64, 0)]),
      section("Intro", [track(14, [0, 121, 16])], [note(14, 64, 0)], 2)), pack, withFlute);
    expect(result.mapping).toEqual({ "main-a": "Main A" });
    expect(result.availability.intro.ok).toBe(false);
    expect(result.availability.intro.reason).toMatch(/một ô nhịp/);
    expect(result.notices.join(" ")).toMatch(/Intro/);
  });

  it("applies defaults but lets an explicit decision win", () => {
    expect(withAutoDefaults({})).toMatchObject({ allowOutOfRange: true, allowArticulationFallback: true });
    expect(withAutoDefaults({ allowOutOfRange: false })).toMatchObject({ allowOutOfRange: false });
  });
});
