import { describe, expect, it } from "vitest";
import { classifyRoles, computeBasicMix, genreGroupFor, genreGroups, genreTargets, type BasicMixTrack, type MixRole, type RoleEvidence } from "./basic-mix";
import { calibrationOf, instrumentCalibration, proposedOffsetsApplied } from "./instrument-calibration";
import { persistentMixer, sameStoredMixer } from "./mixer-state";

// A synthetic 7-track Style in the shape of an SFF import: drum, percussion, bass, two chord parts, pad, phrase. Source faders are Yamaha-like.
const evidence: RoleEvidence[] = [
  { id: "0:10", kind: "drum", instrumentId: "standard", label: "Dr", destinationChannels: [10] },
  { id: "0:9", kind: "drum", instrumentId: "dance", label: "Pc", destinationChannels: [9] },
  { id: "0:11", kind: "pitched", instrumentId: "bass", label: "Bs a", destinationChannels: [11] },
  { id: "0:12", kind: "pitched", instrumentId: "guitar", label: "60Cl", destinationChannels: [12] },
  { id: "0:13", kind: "pitched", instrumentId: "piano", label: "Pf", destinationChannels: [13] },
  { id: "0:14", kind: "pitched", instrumentId: "organ", label: "Ogn", destinationChannels: [14] },
  { id: "0:15", kind: "pitched", instrumentId: "guitar", label: "ClGt", destinationChannels: [15] },
];
const sourceGain: Record<string, number> = { "0:10": -6.5, "0:9": -10, "0:11": -4.5, "0:12": -12.5, "0:13": -10.1, "0:14": -8, "0:15": -16 };
// Stem loudness at 0 dB (LUFS scale): what a measurement of the audition would return. Guitar and organ are much hotter than bass and kit.
const levelAtZero: Record<string, number> = { "0:10": -33, "0:9": -32.5, "0:11": -33.9, "0:12": -13.6, "0:13": -28.6, "0:14": -24.4, "0:15": -16.5 };

function tracks(measured = true, gains: Record<string, number> = sourceGain): BasicMixTrack[] {
  const roles = classifyRoles(evidence);
  return evidence.map(item => ({ id: item.id, role: roles[item.id], instrumentId: item.instrumentId, sourceGainDb: sourceGain[item.id], currentGainDb: gains[item.id], muted: false,
    ...(measured ? { measuredLufs: levelAtZero[item.id] + gains[item.id] } : {}) }));
}
const totalPower = (rows: { gain: number; level: number }[]) => 10 * Math.log10(rows.reduce((sum, row) => sum + 10 ** ((row.gain + row.level) / 10), 0));

describe("Basic Mix: roles", () => {
  it("uses the SFF destination channel as the strongest evidence", () => {
    expect(classifyRoles(evidence)).toEqual({ "0:10": "rhythm", "0:9": "sub-rhythm", "0:11": "bass", "0:12": "chord", "0:13": "chord-2", "0:14": "pad", "0:15": "phrase" });
  });
  it("falls back to label, instrument family and register for a Style opened from the library", () => {
    const stored: RoleEvidence[] = [
      { id: "0:10", kind: "drum", instrumentId: "standard", label: "Dr" }, { id: "0:9", kind: "drum", instrumentId: "dance", label: "Pc" },
      { id: "0:2", kind: "pitched", instrumentId: "bass", label: "Bs b" }, { id: "0:4", kind: "pitched", instrumentId: "piano", label: "Pf Bs" },
      { id: "0:12", kind: "pitched", instrumentId: "guitar", label: "60Cl" }, { id: "0:13", kind: "pitched", instrumentId: "piano", label: "Pf" },
      { id: "0:14", kind: "pitched", instrumentId: "organ", label: "Ogn" }, { id: "0:16", kind: "pitched", instrumentId: "tenor-sax", label: "Lead" },
    ];
    const roles = classifyRoles(stored);
    expect(roles["0:10"]).toBe("rhythm");
    expect(roles["0:9"]).toBe("sub-rhythm");
    expect(roles["0:2"]).toBe("bass");
    expect(roles["0:4"]).toBe("bass"); // "Pf Bs": a piano playing the bass register
    expect(roles["0:12"]).toBe("chord");
    expect(roles["0:13"]).toBe("chord-2");
    expect(roles["0:16"]).toBe("phrase");
  });
  it("makes the first drum track the main rhythm when no track says so", () => {
    expect(classifyRoles([{ id: "0:9", kind: "drum", instrumentId: "latin-percussion", label: "Pc" }, { id: "0:3", kind: "drum", instrumentId: "standard-percussion", label: "Pc" }])["0:9"]).toBe("rhythm");
  });
});

describe("Basic Mix: genre groups", () => {
  it("maps the library categories and falls back to the generic profile", () => {
    expect(["Pop", "Ballad", "Rock", "Latin", "Jazz", "Dance", "Country", "Waltz", "Traditional"].map(genreGroupFor))
      .toEqual(["pop", "ballad", "rock", "latin", "jazz", "dance", "country", "waltz", "traditional"]);
    expect(genreGroupFor("Bossa Nova")).toBe("latin");
    expect(genreGroupFor("Nhạc Dân Gian")).toBe("traditional");
    expect(genreGroupFor("Mới lạ")).toBe("generic");
    expect(genreGroupFor(undefined)).toBe("generic");
  });
  it("does not use one set of values for every genre", () => {
    // "generic" and "pop" share the same body targets on purpose; every other group differs from all the others.
    const distinct = new Set(genreGroups.filter(group => group !== "generic").map(group => JSON.stringify(genreTargets[group])));
    expect(distinct.size).toBe(genreGroups.length - 1);
  });
});

describe("Basic Mix: computation", () => {
  it("is deterministic and keeps the overall loudness of the measured mix", () => {
    const input = tracks();
    const first = computeBasicMix(input, { genre: "rock" });
    expect(computeBasicMix(input, { genre: "rock" })).toEqual(first);
    const before = totalPower(input.map(item => ({ gain: item.currentGainDb, level: levelAtZero[item.id] })));
    const after = totalPower(input.map(item => ({ gain: first.tracks[item.id].afterDb, level: levelAtZero[item.id] })));
    expect(Math.abs(after - before)).toBeLessThan(0.15); // rounding of each gain to 0.1 dB only
    expect(first.confidence).toBe("measured");
  });
  it("fixes the unreasonable balance of the source mix: the hot guitar no longer sits far above the bass", () => {
    const sourceLevels = tracks().map(item => ({ id: item.id, level: item.currentGainDb + levelAtZero[item.id] }));
    const guitarOverBassBefore = sourceLevels.find(row => row.id === "0:12")!.level - sourceLevels.find(row => row.id === "0:11")!.level;
    const mix = computeBasicMix(tracks(), { genre: "rock" });
    const guitarOverBassAfter = mix.tracks["0:12"].afterDb + levelAtZero["0:12"] - (mix.tracks["0:11"].afterDb + levelAtZero["0:11"]);
    expect(guitarOverBassBefore).toBeGreaterThan(10);
    expect(guitarOverBassAfter).toBeLessThan(0);
  });
  it("sourceWeight 0 reproduces the genre profile exactly; 1 keeps the source balance", () => {
    const pure = computeBasicMix(tracks(), { genre: "jazz", sourceWeight: 0 });
    for (const item of tracks()) {
      const relative = pure.tracks[item.id].afterDb + levelAtZero[item.id] - (pure.tracks["0:10"].afterDb + levelAtZero["0:10"]);
      expect(relative).toBeCloseTo(genreTargets.jazz[item.role as MixRole] - genreTargets.jazz.rhythm, 0);
    }
    const kept = computeBasicMix(tracks(), { genre: "jazz", sourceWeight: 1 });
    // Levels (gain + loudness at 0 dB), not gains: the source balance is what the faders would have produced on equally loud voices.
    for (const item of tracks()) expect(kept.tracks[item.id].afterDb + levelAtZero[item.id] - (kept.tracks["0:10"].afterDb + levelAtZero["0:10"])).toBeCloseTo(sourceGain[item.id] - sourceGain["0:10"], 0);
  });
  it("gives different results for different genres on the same tracks", () => {
    const results = (["rock", "ballad", "jazz", "dance", "waltz"] as const).map(genre => JSON.stringify(Object.values(computeBasicMix(tracks(), { genre }).tracks).map(row => row.afterDb)));
    expect(new Set(results).size).toBe(results.length);
  });
  it("never changes pan or mute and does not touch the tracks it was given", () => {
    const input = tracks();
    const copy = JSON.stringify(input);
    const mix = computeBasicMix([...input, { id: "0:3", role: "chord", instrumentId: "piano", sourceGainDb: -30, currentGainDb: -30, muted: true }], { genre: "pop" });
    expect(JSON.stringify(input)).toBe(copy);
    expect(mix.tracks["0:3"].afterDb).toBe(-30);
    expect(mix.tracks["0:3"].deltaDb).toBe(0);
  });
  it("estimates from the calibration table when nothing was measured, and says so", () => {
    const mix = computeBasicMix(tracks(false), { genre: "pop" });
    expect(mix.confidence).toBe("estimated");
    expect(Object.values(mix.tracks).every(row => row.basis === "calibration")).toBe(true);
    expect(mix.notes.join(" ")).toMatch(/ước lượng/);
  });
  it("uses a measured sibling with the same instrument for a track that plays nothing in the measured passage", () => {
    const input = tracks().map(item => item.id === "0:15" ? { ...item, measuredLufs: null } : item);
    const mix = computeBasicMix(input, { genre: "rock" });
    expect(mix.tracks["0:15"].basis).toBe("sibling");
    expect(mix.tracks["0:15"].levelAtZeroLufs).toBeCloseTo(levelAtZero["0:12"], 5);
    expect(mix.confidence).toBe("partly-measured");
  });
  it("keeps every gain inside the fader range and says when it had to lower everything", () => {
    // A very quiet bass next to loud parts needs a huge boost; the whole mix is lowered instead of passing the top of the fader.
    const quiet = tracks().map(item => ({ ...item, currentGainDb: 0, measuredLufs: item.id === "0:11" ? -60 : -20 }));
    const mix = computeBasicMix(quiet, { genre: "dance" });
    for (const row of Object.values(mix.tracks)) { expect(row.afterDb).toBeLessThanOrEqual(6); expect(row.afterDb).toBeGreaterThanOrEqual(-60); }
    expect(mix.headroomShiftDb).toBeLessThan(0);
  });
  it("is not the FunkPopRock variant C: no genre profile reproduces those numbers", () => {
    const c = { "0:2": 5.2, "0:11": 5.0, "0:12": -23.2, "0:15": -27 };
    for (const genre of genreGroups) {
      const mix = computeBasicMix(tracks(), { genre });
      const worst = Math.max(...Object.entries(c).map(([id, value]) => Math.abs(mix.tracks[id === "0:2" ? "0:11" : id].afterDb - value)));
      expect(worst).toBeGreaterThan(1);
    }
  });
});

describe("Instrument Calibration data", () => {
  it("describes the 24 Core instruments measured in R05A and is only a description", () => {
    expect(instrumentCalibration).toHaveLength(24);
    expect(new Set(instrumentCalibration.map(row => row.id)).size).toBe(24);
    expect(calibrationOf("guitar")!.referenceLufs - calibrationOf("bass")!.referenceLufs).toBeGreaterThan(10);
    expect(proposedOffsetsApplied).toBe(false);
  });
});

describe("Mixer rules: Solo is never stored", () => {
  const mixer = { masterGainDb: -9, tracks: { a: { gainDb: -3, pan: 0.2, mute: false, solo: true }, b: { gainDb: -6, pan: 0, mute: true, solo: false } } };
  it("strips Solo and keeps everything else, Mute included", () => {
    expect(persistentMixer(mixer)).toEqual({ masterGainDb: -9, tracks: { a: { gainDb: -3, pan: 0.2, mute: false, solo: false }, b: { gainDb: -6, pan: 0, mute: true, solo: false } } });
    expect(mixer.tracks.a.solo).toBe(true);
  });
  it("compares mixers without looking at Solo", () => {
    expect(sameStoredMixer(mixer, persistentMixer(mixer))).toBe(true);
    expect(sameStoredMixer(mixer, { ...mixer, masterGainDb: -8 })).toBe(false);
  });
});
