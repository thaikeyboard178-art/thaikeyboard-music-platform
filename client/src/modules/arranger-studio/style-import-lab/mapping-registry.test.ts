import { describe, expect, it } from "vitest";
import type { SffLabTrack } from "../sff-style";
import { emptyMappingRegistry, loadMappingRegistry, parseMappingRegistry, parseStyleConfiguration, resolveTrackSettings,
  saveMappingRegistry, withDrumDefault, withStyleDefaults, withVoiceDefault } from "./mapping-registry";

const hash = "a".repeat(64);
const other = "b".repeat(64);
const pitched: SffLabTrack = {
  id: "0:12", selector: "0:12", kind: "pitched", sourceChannel: 12, destinationChannels: [12], sourceVoice: "SlideSolid",
  sourcePrograms: ["0/110/27"], sourceBank: "0/110/27", sourceFamily: "Electric Guitar", sourceKitKey: "0/110/27", role: "CHD1",
  suggestedInstrumentId: "electric-clean", compatibleInstruments: ["electric-clean", "organ", "rhodes", "steel"],
  mix: { gainDb: 0, pan: 0, solo: false, mute: false }, midiKeys: [60, 64, 67], articulations: [],
};
const percussion: SffLabTrack = {
  ...pitched, id: "0:10", selector: "0:10", kind: "drum", sourceChannel: 10, destinationChannels: [10], sourceBank: "127/0/0",
  sourceKitKey: "127/0/0", sourceVoice: "Standard Kit", sourcePrograms: ["127/0/0"], sourceFamily: "Drums",
  suggestedInstrumentId: "standard", compatibleInstruments: ["standard", "rock"], midiKeys: [38, 42],
};

describe("Voice Mapping Registry", () => {
  it("uses track > saved style > saved voice > family > manual and preserves the saved Style after voice defaults change", () => {
    const defaults = withVoiceDefault(emptyMappingRegistry(), pitched.sourceBank, "organ");
    const style = withStyleDefaults(defaults, hash, { [pitched.id]: { instrumentId: "rhodes", mix: { pan: -.5 } } });
    const newDefaults = withVoiceDefault(style, pitched.sourceBank, "steel");
    expect(resolveTrackSettings(pitched, newDefaults, hash)).toMatchObject({ instrumentId: "rhodes", mix: { pan: -.5 } });
    expect(resolveTrackSettings(pitched, newDefaults, hash, { instrumentId: "electric-clean" })).toMatchObject({ instrumentId: "electric-clean", mix: { pan: -.5 } });
    expect(resolveTrackSettings(pitched, newDefaults, other).instrumentId).toBe("steel");
    expect(resolveTrackSettings(pitched, emptyMappingRegistry(), other).instrumentId).toBe("electric-clean");
    expect(resolveTrackSettings({ ...pitched, suggestedInstrumentId: null }, emptyMappingRegistry(), other).instrumentId).toBeUndefined();
    const incompatible = withVoiceDefault(style, pitched.sourceBank, "rock");
    expect(resolveTrackSettings(pitched, incompatible, other).instrumentId).toBe("electric-clean");
  });

  it("keys drum reuse by source and target kit, keeps explicit omissions, and isolates saved choices on another kit", () => {
    const defaults = withDrumDefault(emptyMappingRegistry(), percussion.sourceKitKey, "rock", { 38: "snare", 42: null });
    const style = withStyleDefaults(defaults, hash, { [percussion.id]: { instrumentId: "standard", drumMap: { 38: "rim", 42: "hat" } } });
    expect(resolveTrackSettings(percussion, style, hash).drumMap).toEqual({ 38: "rim", 42: "hat" });
    expect(resolveTrackSettings(percussion, style, hash, { instrumentId: "rock", drumMap: { 38: "rim" } }).drumMap).toEqual({ 38: "rim", 42: null });
    expect(resolveTrackSettings({ ...percussion, sourceKitKey: "different" }, style, other, { instrumentId: "rock" }).drumMap).toEqual({});
  });

  it("round-trips versioned storage and JSON and rejects malformed values without mutating the registry", () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    let saved = withVoiceDefault(emptyMappingRegistry(), pitched.sourceBank, "organ");
    saved = withDrumDefault(saved, percussion.sourceKitKey, "standard", { 38: null });
    saveMappingRegistry(saved, storage);
    expect(loadMappingRegistry(storage)).toEqual(saved);
    expect(parseMappingRegistry(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(() => parseMappingRegistry({ ...saved, schemaVersion: 2 })).toThrow(/Phiên bản/);
    expect(() => parseMappingRegistry({ ...saved, drums: { kit: { standard: { 128: "kick" } } } })).toThrow(/MIDI/);
    expect(loadMappingRegistry(storage)).toEqual(saved);
  });

  it("restores a SHA-scoped Style configuration with marker choices, voice, drum omissions and mixer values", () => {
    const setup = { schemaVersion: 1, sourceSha256: hash, sections: { "main-a": "Verse", "fill-b": "Turn B" }, masterGainDb: -9, chords: "F | C/E",
      tracks: { "0:10": { instrumentId: "rock", drumMap: { 38: null }, mix: { pan: .25, gainDb: -7, mute: false, solo: true } },
        "0:12": { instrumentId: "rhodes", allowOutOfRange: true } } };
    expect(parseStyleConfiguration(JSON.parse(JSON.stringify(setup)))).toEqual(setup);
    expect(() => parseStyleConfiguration({ ...setup, sections: { invalid: "Verse" } })).toThrow(/Section đích/);
    expect(() => parseStyleConfiguration({ ...setup, tracks: { "0:10": { mix: { pan: 2 } } } })).toThrow(/Pan track/);
  });
});
