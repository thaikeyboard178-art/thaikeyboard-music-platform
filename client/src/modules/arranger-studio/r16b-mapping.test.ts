import { describe, expect, it } from "vitest";
import { createCoreSoundPack } from "./core-sound-library";
import { gmPrograms } from "./studio/midi-export";
import { drumKeyEntry } from "./drum-key-map";
import { chooseSample } from "./sound-bank";
import { timbreGroupsOfProgram, functionScore, type PackForImport } from "./sff-style";
import { decideRegisters } from "./style-import-lab/auto-style";
import type { ScoreEvent } from "./arrangement";

const pack = createCoreSoundPack(file => file, () => 0) as unknown as PackForImport & { instruments: Record<string, any> };
const entries = Object.entries(pack.instruments) as [string, any][];

const noteEvent = (midi: number, velocity: number, articulation?: string): ScoreEvent =>
  ({ id: 1, trackId: "t", sectionId: "main-a", startTick: 0, endTick: 100, velocity, articulation, kind: "note", midi, chordSymbol: "C" });
const hitEvent = (hit: string, velocity: number, articulation?: string): ScoreEvent =>
  ({ id: 1, trackId: "t", sectionId: "main-a", startTick: 0, endTick: 100, velocity, articulation, kind: "hit", hit });

describe("R16B sample mapping, general mechanism", () => {
  it("finds a sample for every velocity 1–127 on every key or hit of all 130 presets", () => {
    expect(entries).toHaveLength(130);
    const missing: string[] = [];
    for (const [id, instrument] of entries) {
      const samples = instrument.samples as any[];
      if (instrument.kind === "drum") {
        for (const sample of samples) {
          for (let velocity = 1; velocity <= 127; velocity += 1) {
            if (!chooseSample(samples, hitEvent(sample.hit, velocity, sample.articulation), 0, false)) missing.push(`${id} ${sample.hit} v${velocity}`);
          }
        }
      } else {
        const [low, high] = instrument.keyRange as [number, number];
        for (let midi = low; midi <= high; midi += 1) {
          for (let velocity = 1; velocity <= 127; velocity += 1) {
            const chosen = chooseSample(samples, noteEvent(midi, velocity), 0, !!instrument.roundRobin);
            if (!chosen) missing.push(`${id} m${midi} v${velocity}`);
            else expect(Number.isFinite(chosen.rate)).toBe(true);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("Knight Upright plays velocity 85 and 118 (it had a single 1–70 layer)", () => {
    const samples = pack.instruments["knight-upright"].samples as any[];
    for (const velocity of [70, 71, 85, 100, 118, 127]) expect(chooseSample(samples, noteEvent(60, velocity), 0, false)).toBeDefined();
  });

  it("with partial layers the nearest layer is used and a layer that contains the velocity still wins", () => {
    const layers = [{ id: "soft", rootMidi: 60, lowVelocity: 1, highVelocity: 70, articulation: undefined },
      { id: "hard", rootMidi: 60, lowVelocity: 71, highVelocity: 100, articulation: undefined }] as any[];
    expect(chooseSample(layers, noteEvent(60, 50), 0, false)?.sample.id).toBe("soft");
    expect(chooseSample(layers, noteEvent(60, 90), 0, false)?.sample.id).toBe("hard");
    expect(chooseSample(layers, noteEvent(60, 120), 0, false)?.sample.id).toBe("hard");
    expect(chooseSample(layers, noteEvent(72, 90), 0, false)?.rate).toBeCloseTo(2);
  });

  it("preserves pitch: the sample is shifted to the written note and articulation is never mixed", () => {
    const samples = [{ id: "a", rootMidi: 60, lowVelocity: 1, highVelocity: 127 }, { id: "b", rootMidi: 60, lowVelocity: 1, highVelocity: 127, articulation: "slide" }] as any[];
    expect(chooseSample(samples, noteEvent(67, 64, "slide"), 0, false)?.sample.id).toBe("b");
    expect(chooseSample(samples, noteEvent(67, 64), 0, false)?.rate).toBeCloseTo(2 ** (7 / 12));
    expect(chooseSample(samples, noteEvent(60, 64, "ghost"), 0, false)).toBeUndefined();
  });
});

describe("R16B auto voice mapping keeps the right timbre", () => {
  const best = (program: number) => {
    let top = "";
    let score = 0;
    for (const [id, instrument] of entries) {
      if (instrument.kind === "drum") continue;
      const value = functionScore(instrument, id, program, "");
      if (value > score) { top = id; score = value; }
    }
    return { id: top, group: pack.instruments[top]?.group as string | undefined, score };
  };

  it("maps every General MIDI program to a preset of a group that can stand for it, never a generic piano", () => {
    const reported: number[] = [];
    for (let program = 0; program < 128; program += 1) {
      const groups = timbreGroupsOfProgram(program);
      if (!groups.length) { reported.push(program); continue; }
      const result = best(program);
      expect(groups, `program ${program} → ${result.id}`).toContain(result.group);
      if (program >= 4) expect(result.group, `program ${program}`).not.toBe("acoustic-piano");
    }
    // Timpani and the sound effects are the only programs the library cannot voice; they are reported, never covered by a piano
    expect(reported).toEqual([47, ...Array.from({ length: 8 }, (_, i) => 120 + i)]);
  });

  it.each([
    [32, "bass"], [33, "bass"], [24, "nylon-guitar"], [25, "steel-guitar"], [27, "electric-guitar-clean"], [29, "overdrive-lead"],
    [30, "distortion-guitar"], [16, "organ"], [48, "strings"], [65, "saxophone"], [66, "tenor-sax"], [73, "woodwind"], [56, "brass"], [4, "electric-piano"],
  ])("program %i is voiced by %s (group or preset)", (program, expected) => {
    const result = best(program);
    expect([result.group, result.id]).toContain(expected);
  });

  it("never swaps a timbre across groups to cover a register: 118 swaps, 69 of them to piano, were the R15 behaviour", () => {
    const wide = { low: 24, high: 100 };
    for (const [id, instrument] of entries) {
      if (instrument.kind === "drum" || !instrument.keyRange || instrument.group === "acoustic-piano") continue;
      const row = { id: "t", kind: "pitched", sourceVoice: id, sourceChannel: 1, sourceFamily: null, sourcePrograms: [`0/0/${instrument.gmPrograms?.[0] ?? 0}`],
        compatibleInstruments: entries.filter(([, other]) => other.kind !== "drum").map(([other]) => other) } as never;
      const [decision] = decideRegisters([row], new Map([["t", wide]]), { t: { instrumentId: id } }, pack);
      if (!decision) continue;
      const chosen = pack.instruments[decision.instrumentId];
      expect(chosen.group, `${id} → ${decision.instrumentId}`).toBe(instrument.group);
    }
  });
});

it("uses the recorded Dance Kick and Snare across the full velocity range at GM and legacy kit keys", () => {
  const dance = pack.instruments.dance;
  for (const [key, hit] of [[35, "kick"], [36, "kick"], [32, "dance-snare"], [38, "dance-snare"], [40, "dance-snare"]] as const) {
    expect(drumKeyEntry("dance", key)?.id).toBe(hit === "kick" ? "kick" : "snare");
    expect(dance.drumKeys[key]).toBe(hit);
    const chosen = [1, 20, 75, 120, 127].map(velocity => chooseSample(dance.samples, hitEvent(hit, velocity), 0, false));
    expect(chosen.map(sample => sample?.rate)).toEqual([1, 1, 1, 1, 1]);
    expect([...new Set(chosen.map(sample => sample?.sample.url))]).toEqual([`dance-zome7-${hit === "kick" ? "kick" : "snare"}-v1.wav`]);
    if (hit === "dance-snare") {
      expect([1, 20, 75, 120, 127].map(velocity => chooseSample(dance.samples, hitEvent("snare", velocity), 0, false)?.sample.url))
        .toEqual(chosen.map(sample => sample?.sample.url));
    }
  }
});

it("R18C exports the four recorded presets with their declared GM programs", () => {
  for (const [id, program] of [["trumpet-staccato", 56], ["trombone-staccato", 57], ["tenor-sax-staccato", 66], ["tenor-sax-vibrato", 66]] as const) {
    expect(gmPrograms[id]).toBe(program);
    expect(pack.instruments[id].gmPrograms).toEqual([program]);
  }
});
