import { describe, expect, it } from "vitest";
import original from "../../../../../docs/arranger-studio/mix-profiles/funkpoprock-A-original.json";
import balanced from "../../../../../docs/arranger-studio/mix-profiles/funkpoprock-B-balanced.json";
import groove from "../../../../../docs/arranger-studio/mix-profiles/funkpoprock-C-groove-focused.json";
import { parseStyleConfiguration } from "./mapping-registry";

/** R05A: the three FunkPopRock mixer profiles are ordinary Style configurations that change the mixer and nothing else. */
const profiles = { A: original, B: balanced, C: groove };

describe("FunkPopRock mixer profiles (R05A)", () => {
  it.each(Object.entries(profiles))("profile %s is a valid Style configuration for the reference file", (_name, profile) => {
    const parsed = parseStyleConfiguration(profile);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.sourceSha256).toBe("00272bcdb14d8c44b0de6f393465079947ba1d7536ddad23fe065b3d0797f6db");
    expect(parsed.sections).toEqual({ "main-a": "Main B", "main-b": "Main C", "fill-a": "Fill In BB", "fill-b": "Fill In CC" });
    expect(parsed.masterGainDb).toBe(-9);
    for (const settings of Object.values(parsed.tracks)) {
      if (settings.mix?.gainDb !== undefined) expect(settings.mix.gainDb).toBeGreaterThanOrEqual(-60), expect(settings.mix.gainDb).toBeLessThanOrEqual(6);
    }
  });

  it("A keeps the importer's own gains: it overrides no mixer value", () => {
    expect(Object.values(parseStyleConfiguration(original).tracks).every(settings => settings.mix === undefined)).toBe(true);
  });

  it("B and C change track gain only: same tracks, same sections, same master, same out-of-range choices, no pan, no sound, no drum mapping", () => {
    const reference = parseStyleConfiguration(original);
    for (const profile of [balanced, groove]) {
      const parsed = parseStyleConfiguration(profile);
      expect(Object.keys(parsed.tracks).sort()).toEqual(["0:10", "0:11", "0:12", "0:13", "0:14", "0:15", "0:2", "0:4", "0:5", "0:9"]);
      expect(parsed.sections).toEqual(reference.sections);
      expect(parsed.masterGainDb).toBe(reference.masterGainDb);
      for (const [id, settings] of Object.entries(parsed.tracks)) {
        expect(Object.keys(settings.mix ?? {})).toEqual(["gainDb"]);
        expect(settings.instrumentId).toBeUndefined();
        expect(settings.drumMap).toBeUndefined();
        expect(settings.allowOutOfRange).toBe(reference.tracks[id]?.allowOutOfRange);
      }
    }
  });

  it("C holds back the harmony and decoration tracks more than B and lifts the bass tracks above B", () => {
    const gain = (profile: typeof balanced, id: string) => parseStyleConfiguration(profile).tracks[id]!.mix!.gainDb!;
    for (const id of ["0:12", "0:13", "0:14", "0:15", "0:5"]) expect(gain(groove, id)).toBeLessThan(gain(balanced, id));
    // 0:4 (Piano Bass) is a bass-register track: the groove variant lifts it together with the electric bass
    for (const id of ["0:2", "0:11", "0:4"]) expect(gain(groove, id)).toBeGreaterThan(gain(balanced, id));
  });
});
