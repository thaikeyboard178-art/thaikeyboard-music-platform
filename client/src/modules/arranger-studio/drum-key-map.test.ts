import { describe, expect, it } from "vitest";
import { canonicalHit, danceDrumKeys, drumKeyEntry, gmDrumKeys, hitAliases, hitSubstitutes, resolveDrumKey, type AvailableDrumSound, type DrumKeyStatus, type KeyLayout } from "./drum-key-map";
import { createCoreSoundPack } from "./core-sound-library";
import { describeDrumSounds } from "./sff-style";

const pack = createCoreSoundPack(file => file, () => 0);
const drumInstruments = Object.entries(pack.instruments ?? {}).filter(([id]) => describeDrumSounds(pack, id).length > 0);
const canonicalIds = new Set([...Object.values(gmDrumKeys), ...Object.values(danceDrumKeys)].map(entry => entry.id));
const layouts: KeyLayout[] = ["gm", "dance", "sfx"];
const statuses: readonly DrumKeyStatus[] = ["exact", "alias", "substituted", "skipped"];

describe("R14 drum key map: one vocabulary", () => {
  it("every name in the key tables is already canonical (an alias is never a table entry)", () => {
    for (const id of canonicalIds) expect(canonicalHit(id), id).toBe(id);
    for (const names of Object.values(hitAliases)) for (const name of names) expect(canonicalIds.has(name), `${name} must not be a canonical id`).toBe(false);
  });

  it("every alias points to a canonical id of the tables", () => {
    for (const canonical of Object.keys(hitAliases)) expect(canonicalIds.has(canonical), canonical).toBe(true);
  });

  it("every hit of every drum instrument in the Core Sound Library names a canonical id (guards against drift)", () => {
    expect(drumInstruments.length).toBeGreaterThanOrEqual(5);
    for (const [id] of drumInstruments) {
      for (const sound of describeDrumSounds(pack, id)) {
        const named = sound.hit ?? sound.articulation ?? "";
        expect(canonicalIds.has(canonicalHit(named)), `${id}: “${named}” has no canonical id`).toBe(true);
      }
    }
  });

  it("substitute tables only name canonical ids and never loop to themselves", () => {
    const allowed = new Set([...canonicalIds, "shaker", "cabasa", "maracas", "claves", "cowbell"]);
    for (const [from, options] of Object.entries(hitSubstitutes)) {
      expect(allowed.has(from), `${from} is not a canonical hit`).toBe(true);
      for (const option of options) {
        expect(allowed.has(option.to), `${from} → ${option.to}`).toBe(true);
        expect(option.to).not.toBe(from);
      }
    }
  });

  it("the General MIDI range 35–81 is fully named and 26–34, 82–87 are labelled as convention", () => {
    for (let midi = 35; midi <= 81; midi += 1) expect(gmDrumKeys[midi]?.confidence, `key ${midi}`).toBe("gm");
    for (const midi of [26, 27, 28, 29, 31, 32, 33, 34, 82, 83, 84, 85, 86, 87]) expect(gmDrumKeys[midi]?.confidence, `key ${midi}`).toBe("convention");
  });

  it("Bossa-style Latin names resolve through the alias table (high-bongo ↔ bongo-high)", () => {
    const latin = describeDrumSounds(pack, "latin-percussion");
    expect(resolveDrumKey("gm", 60, latin)).toMatchObject({ status: "alias", target: "bongo-high" });
    expect(resolveDrumKey("gm", 73, latin)).toMatchObject({ status: "alias", target: "guiro-short" });
    expect(resolveDrumKey("gm", 62, latin)).toMatchObject({ status: "alias", target: "conga-muted" });
  });
});

describe("R14 drum key resolution never fails", () => {
  const sets: Record<string, readonly AvailableDrumSound[]> = {
    none: [], ...Object.fromEntries(drumInstruments.map(([id]) => [id, describeDrumSounds(pack, id)])),
  };

  it("every key 0–127, every layout and every instrument ends as exact | alias | substituted | skipped, with a sample that exists", () => {
    for (const layout of layouts) {
      for (const [name, available] of Object.entries(sets)) {
        for (let midi = 0; midi <= 127; midi += 1) {
          const result = resolveDrumKey(layout, midi, available);
          expect(statuses, `${layout}/${name}/${midi}`).toContain(result.status);
          if (result.status === "skipped") expect(result.target).toBeUndefined();
          else expect(available.some(sound => sound.key === result.target), `${layout}/${name}/${midi}`).toBe(true);
        }
      }
    }
  });

  it("R15 (owner decision 3) MIDI 37 (side stick) on the plain `standard` kit is skipped, never played as a snare; the rock kit has the real hit", () => {
    expect(resolveDrumKey("gm", 37, describeDrumSounds(pack, "standard"))).toMatchObject({ status: "skipped" });
    expect(resolveDrumKey("gm", 37, describeDrumSounds(pack, "rock-kit"))).toMatchObject({ status: "exact", target: "side-stick" });
  });

  it("R15 (owner decision 3) a ride with no ride sample is skipped, never carried by a hi-hat; the new jazz kit has a real ride", () => {
    expect(resolveDrumKey("gm", 51, describeDrumSounds(pack, "standard"))).toMatchObject({ status: "skipped" });
    expect(resolveDrumKey("gm", 51, describeDrumSounds(pack, "virtuosity-jazz"))).toMatchObject({ status: "exact", target: "ride" });
    expect(resolveDrumKey("gm", 53, describeDrumSounds(pack, "virtuosity-jazz"))).toMatchObject({ status: "exact", target: "ride-bell" });
  });

  it("the administrator's own mapping wins, including an explicit skip", () => {
    const available = describeDrumSounds(pack, "standard");
    expect(resolveDrumKey("gm", 38, available, { 38: "kick" })).toMatchObject({ status: "exact", target: "kick", manual: true });
    expect(resolveDrumKey("gm", 38, available, { 38: null })).toMatchObject({ status: "skipped", manual: true });
  });

  it("keys outside the layout and every key of an SFX kit are skipped, never undefined", () => {
    const available = describeDrumSounds(pack, "standard");
    expect(drumKeyEntry("gm", 5)).toBeUndefined();
    expect(resolveDrumKey("gm", 5, available).status).toBe("skipped");
    expect(resolveDrumKey("sfx", 38, available).status).toBe("skipped");
  });

  it("the Dance Kit keeps its specials and falls back to the General MIDI table for the rest", () => {
    const dance = describeDrumSounds(pack, "dance");
    expect(resolveDrumKey("dance", 17, dance)).toMatchObject({ status: "exact", target: "scratch-a" });
    expect(resolveDrumKey("dance", 42, dance)).toMatchObject({ status: "alias", target: "dance-closed" });
    expect(resolveDrumKey("dance", 36, describeDrumSounds(pack, "standard"))).toMatchObject({ status: "exact", target: "kick" });
  });
});
