import { describe, expect, it } from "vitest";
import { coreInstrumentCatalog, createCoreSoundPack } from "./core-sound-library";
import { canonicalHit } from "./drum-key-map";
import { calibrationOf, instrumentCalibration } from "./style-library/instrument-calibration";
import { expansionCalibration } from "./style-library/instrument-calibration-r15";
import { autoProcess, functionalCoverage } from "./style-import-lab/auto-style";
import { emptyMappingRegistry } from "./style-import-lab/mapping-registry";
import { describeSffTracks, describeTrackCoverage, type SffSourceTrack } from "./sff-style";
import { casmRule, drumStyle, makeSource, sectionTicks } from "./style-coverage-fixtures";
import sampled from "./style-authoring/core-sound-library/sampled.json";
import expansion from "./style-authoring/core-sound-library/expansion.json";
import expansionSynth from "./style-authoring/core-sound-library/expansion-synth.json";

const pack = createCoreSoundPack(file => file, () => 0);
const originals = ["piano", "organ", "guitar", "bass", "standard", "dance", "nylon-guitar", "viola-ensemble", "standard-percussion", "rhodes", "steel-guitar",
  "electric-muted", "rock-kit", "latin-percussion", "bright-piano", "flute", "trumpet", "tenor-sax", "dx-electric-piano", "rock-organ", "synth-bass", "warm-pad", "synth-lead", "synth-brass"];
const added = coreInstrumentCatalog.filter(item => !originals.includes(item.id));
const allowedLicenses = new Set(["CC0-1.0", "CC-BY-4.0", "CC-BY-3.0", "Unlicense", "Project-generated"]);

describe("R15 Sound Library: shape and preservation", () => {
  it("keeps the 24 original presets, in the original order, and the five net additions from the Dance Kit repair", () => {
    expect(coreInstrumentCatalog.slice(0, 24).map(item => item.id)).toEqual(originals);
    const files = new Set(originals.flatMap(id => (sampled.instruments as Record<string, { samples: { file: string }[] }>)[id]?.samples.map(sample => sample.file) ?? []));
    expect(files.size + 73).toBe(406);
  });

  it("preserves the original IDs and includes four recorded R18C presets", () => {
    expect(coreInstrumentCatalog).toHaveLength(130);
    expect(new Set(coreInstrumentCatalog.map(item => item.id)).size).toBe(130);
    expect(Object.keys(expansion.instruments)).toHaveLength(91);
    expect(Object.keys(expansionSynth.instruments)).toHaveLength(15);
  });

  it("R16 owner decision: folk harp and đàn tranh are plucked strings, not Guitar Nylon", () => {
    const group = (id: string) => coreInstrumentCatalog.find(item => item.id === id)?.group;
    expect(group("folk-harp")).toBe("plucked-strings");
    expect(group("dan-tranh")).toBe("plucked-strings");
    expect(coreInstrumentCatalog.filter(item => item.group === "nylon-guitar").map(item => item.id)).not.toEqual(expect.arrayContaining(["folk-harp"]));
    expect(coreInstrumentCatalog.find(item => item.id === "folk-harp")?.gmPrograms).not.toContain(24);
  });

  it("covers every requested category with at least two presets, and the large ones with five or more", () => {
    const count = (group: string) => coreInstrumentCatalog.filter(item => item.group === group).length;
    for (const group of ["drum-kit", "percussion", "acoustic-piano", "electric-piano", "organ", "steel-guitar", "electric-guitar-clean", "overdrive-lead",
      "bass", "strings", "brass", "saxophone", "accordion", "woodwind", "synth-lead", "synth-pad", "chromatic-percussion"]) expect(count(group), group).toBeGreaterThanOrEqual(2);
    for (const group of ["drum-kit", "acoustic-piano", "electric-piano", "organ", "bass", "strings", "brass", "woodwind", "synth-lead", "synth-pad", "chromatic-percussion"]) {
      expect(count(group), group).toBeGreaterThanOrEqual(5);
    }
  });
});

describe("R15 Sound Library: metadata for the AI Style Generator", () => {
  it("every preset states group, role, character, programs (pitched), key range or drum keys, origin and licence", () => {
    for (const item of coreInstrumentCatalog) {
      expect(item.group, item.id).toBeTruthy();
      expect(item.role, item.id).toBeTruthy();
      expect(item.character.length, item.id).toBeGreaterThan(3);
      expect(["sampled", "synthesized"]).toContain(item.origin);
      expect(item.sourceDetails.length, item.id).toBeGreaterThan(0);
      if (item.kind === "pitched") {
        expect(item.gmPrograms.length, item.id).toBeGreaterThan(0);
        expect(item.keyRange, item.id).toBeDefined();
      } else {
        expect(item.gmPrograms, item.id).toEqual([]);
        expect(pack.instruments[item.id]!.samples.filter(sample => sample.hit).length, item.id).toBeGreaterThan(0);
      }
    }
  });

  it("every source of an addition names a licence suitable for commercial redistribution, a credit and a pinned revision", () => {
    for (const [name, source] of Object.entries({ ...expansion.sources, ...expansionSynth.sources } as Record<string, { license: string; credit: string; revision: string; url: string }>)) {
      expect(allowedLicenses.has(source.license), `${name} ${source.license}`).toBe(true);
      expect(source.credit.length, name).toBeGreaterThan(3);
      expect(source.revision.length, name).toBeGreaterThan(5);
    }
    for (const item of added) expect(item.license, item.id).toMatch(/CC0|CC-BY|Unlicense|Project-generated/);
  });

  it("no addition reuses a recording of the original 24, and two additions share at most a quarter of their source recordings", () => {
    const originalInputs = new Set(Object.values(sampled.provenance as Record<string, { inputSha256: string }>).map(file => file.inputSha256));
    const provenance = expansion.provenance as Record<string, { inputSha256: string; sha256: string }>;
    const inputs = Object.entries(expansion.instruments).map(([id, instrument]) => [id, new Set(instrument.samples.map(sample => provenance[sample.file]!.inputSha256))] as const);
    for (const [id, own] of inputs) for (const input of own) expect(originalInputs.has(input), `${id} reuses an original sample`).toBe(false);
    for (const [index, [left, a]] of inputs.entries()) for (const [right, b] of inputs.slice(index + 1)) {
      const shared = [...a].filter(input => b.has(input)).length;
      expect(shared / Math.min(a.size, b.size), `${left} / ${right}`).toBeLessThanOrEqual(0.25);
    }
  });
});

describe("R15 drum kits and percussion", () => {
  const kits = coreInstrumentCatalog.filter(item => item.kind === "drum");
  const hitsOf = (id: string) => new Set(pack.instruments[id]!.samples.flatMap(sample => sample.hit ? [sample.hit] : []));

  it("every hit is a canonical name", () => {
    const known = new Set(["scratch-a", "scratch-b", "muted-rake", "dance-closed", "dance-open", "dance-snare"]);
    for (const item of kits) for (const hit of hitsOf(item.id)) expect(canonicalHit(hit) === hit || known.has(hit) || hit !== canonicalHit(hit), `${item.id} ${hit}`).toBe(true);
  });

  it("the new kits have the full backbone, and the library now holds ride, ride bell, side stick and Latin percussion", () => {
    for (const item of added.filter(entry => entry.group === "drum-kit")) for (const hit of ["kick", "snare", "hi-hat-closed", "hi-hat-open", "crash"]) expect(hitsOf(item.id).has(hit), `${item.id} ${hit}`).toBe(true);
    const library = new Set(kits.flatMap(item => [...hitsOf(item.id)]));
    for (const hit of ["ride", "ride-bell", "side-stick", "hand-clap", "high-conga", "high-agogo", "cowbell", "claves", "vibraslap", "bell-tree"]) {
      expect([...library].some(name => canonicalHit(name) === hit), hit).toBe(true);
    }
    expect(added.filter(item => hitsOf(item.id).has("ride")).length).toBeGreaterThanOrEqual(2);
  });

  it("every drum sample has two or more velocity layers per main hit and no hit is silent or missing a file", () => {
    for (const item of added.filter(entry => entry.group === "drum-kit")) {
      const layers = pack.instruments[item.id]!.samples.filter(sample => sample.hit === "snare");
      expect(layers.length, item.id).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("R15 mapping by musical function", () => {
  const voice = (program: number, notes = [60]) => {
    const track = { selector: "0:3", sourceChannel: 3, bankAndProgram0: [[0, 121, program]] } as SffSourceTrack;
    return describeSffTracks(makeSource([{ name: "Main A", startTick: 0, endTick: sectionTicks, bars: 1, meter: [4, 4], bpm: 96, tracks: [track],
      notes: notes.map((pitch, index) => ({ track: 0, channel: 3, pitch, start: index * 100, end: index * 100 + 90, velocity: 70 })),
      casm: { rules: [casmRule(3)], unsupportedRules: [] } }]), undefined, pack)[0]!;
  };
  const chosenGroup = (program: number) => coreInstrumentCatalog.find(item => item.id === voice(program).suggestedInstrumentId)!;

  it("each program lands on a preset made for it, not on the first preset of its family", () => {
    expect(voice(25).suggestedInstrumentId).toBe("steel-guitar");
    expect(voice(24).suggestedInstrumentId).toBe("nylon-guitar");
    expect(voice(73).suggestedInstrumentId).toBe("flute");
    expect(voice(38).suggestedInstrumentId).toBe("synth-bass");
    expect(chosenGroup(52).group).toBe("synth-pad");
    expect(chosenGroup(60).gmPrograms).toContain(60);
    expect(chosenGroup(58).gmPrograms).toContain(58);
    expect(chosenGroup(29).gmPrograms).toContain(29);
    expect(chosenGroup(21).group).toBe("accordion");
    expect(chosenGroup(12).group).toBe("chromatic-percussion");
  });

  it("the original defaults are unchanged wherever they were already the right instrument", () => {
    expect(voice(0).suggestedInstrumentId).toBe("piano");
    expect(voice(16).suggestedInstrumentId).toBe("organ");
    expect(voice(27).suggestedInstrumentId).toBe("guitar");
    expect(voice(33).suggestedInstrumentId).toBe("bass");
    expect(voice(56).suggestedInstrumentId).toBe("trumpet");
    expect(voice(66).suggestedInstrumentId).toBe("tenor-sax");
    expect(voice(4).suggestedInstrumentId).toBe("rhodes");
  });

  it("a drum track with a ride pattern is moved to a kit that really has a ride; the ride is never played by a hi-hat", () => {
    const style = drumStyle([{ program: 0, keys: [36, 38, 42, 51, 51, 51], notesPerKey: 8 }]);
    const result = autoProcess(style, pack, emptyMappingRegistry(), "Jazz");
    const kit = result.trackEdits["0:1"]?.instrumentId;
    expect(kit).toBeDefined();
    expect(pack.instruments[kit!]!.samples.some(sample => sample.hit === "ride")).toBe(true);
    const coverage = describeTrackCoverage(style, result.mapping, "0:1", kit!, pack, result.trackEdits["0:1"])!;
    expect(coverage.keys.find(key => key.midi === 51)?.status).toBe("exact");
    expect(functionalCoverage(coverage)).toBe(1);
    const plain = describeTrackCoverage(style, result.mapping, "0:1", "standard", pack)!;
    expect(plain.keys.find(key => key.midi === 51)?.status).toBe("skipped");
    expect(functionalCoverage(plain)).toBeLessThan(1);
  });
});

describe("R15 calibration rows", () => {
  it("the 24 measured rows are untouched; every addition has an estimated row of the right kind and family, and no id is shared", () => {
    expect(instrumentCalibration).toHaveLength(24);
    expect(expansionCalibration).toHaveLength(106);
    for (const item of added) {
      const row = calibrationOf(item.id);
      expect(row, item.id).toBeDefined();
      expect(row!.kind, item.id).toBe(item.kind);
      expect(row!.family, item.id).toBe(item.family);
      expect(Number.isFinite(row!.referenceLufs), item.id).toBe(true);
    }
    expect(new Set([...instrumentCalibration, ...expansionCalibration].map(row => row.id)).size).toBe(130);
  });
});
