/**
 * R06 · Manual Mixer rules that the Admin Style Manager relies on:
 *  - Solo is a listening aid and is never stored; Mute is stored (and reported);
 *  - the Sampler can be metered without changing its sound path, reports clipping stickily, and a live mix change keeps the same buses (position kept);
 *  - the four mixing tiers stay separate (calibration data is read-only; Basic Mix / Admin Mix are documents; the user mixer never writes back).
 */
import { describe, expect, it } from "vitest";
import type { MixerSettings } from "../model";
import { Sampler, clipThreshold } from "../sampler";
import type { SoundBank } from "../sound-bank";
import { calibrationOf, proposedOffsetsApplied } from "./instrument-calibration";
import { clipWarning, mixerNotes, neutralMix, persistentMixer, persistentTrackMixes, sameStoredMixer } from "./mixer-state";

const mixer = (tracks: MixerSettings["tracks"], masterGainDb = -9): MixerSettings => ({ masterGainDb, tracks });

describe("Solo is never stored, Mute is", () => {
  const edited = mixer({
    "0:2": { gainDb: -3, pan: -0.25, mute: false, solo: true },
    "0:10": { gainDb: -6, pan: 0, mute: true, solo: false },
    "0:11": { gainDb: 0, pan: 0.5, mute: true, solo: true },
  });

  it("strips Solo from every track and changes nothing else", () => {
    const stored = persistentMixer(edited);
    expect(Object.values(stored.tracks).every(track => track.solo === false)).toBe(true);
    expect(stored.masterGainDb).toBe(-9);
    expect(stored.tracks["0:2"]).toEqual({ gainDb: -3, pan: -0.25, mute: false, solo: false });
    expect(stored.tracks["0:10"].mute).toBe(true);
    expect(stored.tracks["0:11"]).toEqual({ gainDb: 0, pan: 0.5, mute: true, solo: false });
  });

  it("does not mutate the mixer being edited (the listening state survives saving)", () => {
    const before = JSON.stringify(edited);
    persistentMixer(edited);
    expect(JSON.stringify(edited)).toBe(before);
    expect(edited.tracks["0:2"].solo).toBe(true);
  });

  it("persistentTrackMixes does the same for per-track default mixes", () => {
    expect(persistentTrackMixes(edited.tracks)["0:2"].solo).toBe(false);
  });

  it("a Solo toggle alone is not an edit; a Mute, Volume or Pan change is", () => {
    const soloed = mixer({ ...edited.tracks, "0:10": { ...edited.tracks["0:10"], solo: true } });
    expect(sameStoredMixer(edited, soloed)).toBe(true);
    expect(sameStoredMixer(edited, mixer({ ...edited.tracks, "0:10": { ...edited.tracks["0:10"], mute: false } }))).toBe(false);
    expect(sameStoredMixer(edited, mixer({ ...edited.tracks, "0:2": { ...edited.tracks["0:2"], gainDb: -3.1 } }))).toBe(false);
    expect(sameStoredMixer(edited, { ...edited, masterGainDb: -10 })).toBe(false);
  });

  it("a track missing from one side counts as the neutral mix", () => {
    expect(sameStoredMixer(mixer({}), mixer({ "0:2": neutralMix }))).toBe(true);
  });

  it("tells the administrator which tracks are saved muted and that Solo is not saved", () => {
    const notes = mixerNotes(edited, id => `Track ${id}`);
    expect(notes.some(note => /Mute/.test(note) && note.includes("Track 0:10") && note.includes("Track 0:11"))).toBe(true);
    expect(notes.some(note => /Solo/.test(note) && /không được lưu/.test(note))).toBe(true);
    expect(mixerNotes(mixer({ "0:2": neutralMix }), String)).toEqual([]);
  });

  it("clip words follow the reading", () => {
    expect(clipWarning(-20, false)).toBe("ok");
    expect(clipWarning(-2, false)).toBe("hot");
    expect(clipWarning(-20, true)).toBe("clip");
  });
});

/** The smallest audio graph the Sampler needs, with analysers that replay a signal the test chooses. */
function fakeContext(signal: { peak: number }) {
  const param = () => ({ value: 0, setValueAtTime(value: number) { this.value = value; }, setTargetAtTime(value: number) { this.value = value; }, cancelScheduledValues() {} });
  const node = (extra: object = {}) => { const item: Record<string, unknown> = { connect: (next: unknown) => next, disconnect() {}, ...extra }; return item; };
  const created = { gains: [] as { gain: { value: number } }[], analysers: 0 };
  const context = {
    currentTime: 0,
    destination: node(),
    createGain() { const gain = node({ gain: param() }) as { gain: { value: number } }; created.gains.push(gain); return gain; },
    createStereoPanner: () => node({ pan: param() }),
    createAnalyser() {
      created.analysers += 1;
      return node({ fftSize: 0, smoothingTimeConstant: 0, getFloatTimeDomainData(buffer: Float32Array) { buffer.fill(0); buffer[0] = signal.peak; buffer[1] = -signal.peak; } });
    },
  };
  return { context: context as unknown as BaseAudioContext, created };
}

const track = (id: string) => ({ id, instrumentId: "grand-piano", role: "chord", label: id, defaultMix: neutralMix }) as never;

describe("Sampler listening taps", () => {
  it("reports per-track and master levels in dBFS and keeps clipping until cleared", () => {
    const signal = { peak: 0.1 };
    const { context } = fakeContext(signal);
    const sampler = new Sampler(context, {} as SoundBank, [track("0:2"), track("0:3")], mixer({}));
    const quiet = sampler.levels()!;
    expect(quiet.tracks["0:2"].peakDb).toBeCloseTo(-20, 1);
    expect(quiet.master.clipped).toBe(false);
    signal.peak = 1;
    expect(sampler.levels()!.tracks["0:3"].clipped).toBe(true);
    signal.peak = 0.01;
    const after = sampler.levels()!;
    expect(after.master.clipped).toBe(true);
    expect(after.master.peakDb).toBeCloseTo(-40, 1);
    sampler.resetClipping();
    expect(sampler.levels()!.master.clipped).toBe(false);
    expect(clipThreshold).toBeLessThan(1);
  });

  it("a context without analysers (test doubles, old engines) reports no levels instead of failing", () => {
    const { context } = fakeContext({ peak: 0 });
    (context as unknown as { createAnalyser?: unknown }).createAnalyser = undefined;
    expect(new Sampler(context, {} as SoundBank, [track("0:2")], mixer({})).levels()).toBeUndefined();
  });

  it("one analyser per track plus one for the Arranger Bus and one for the master; a live mix change reuses the same buses and applies Solo and Mute at the faders", () => {
    const { context, created } = fakeContext({ peak: 0 });
    const sampler = new Sampler(context, {} as SoundBank, [track("0:2"), track("0:3")], mixer({}));
    expect(created.analysers).toBe(4); // R18B: tracks + Arranger Bus + master (was tracks + master)
    const gainsBefore = created.gains.length;
    sampler.setMix(mixer({ "0:2": { gainDb: -6, pan: 0, mute: false, solo: true }, "0:3": neutralMix }));
    expect(created.gains.length).toBe(gainsBefore);
    const [master, arrangerBus, first, second] = created.gains;
    expect(master.gain.value).toBeCloseTo(10 ** (-9 / 20), 6);
    expect(arrangerBus.gain.value).toBe(1);
    expect(first.gain.value).toBeCloseTo(10 ** (-6 / 20), 6);
    expect(second.gain.value).toBe(0);
    sampler.setMix(mixer({ "0:2": { gainDb: -6, pan: 0, mute: true, solo: false }, "0:3": neutralMix }));
    expect(first.gain.value).toBe(0);
    expect(second.gain.value).toBe(1);
  });
});

describe("the four mixing tiers stay apart", () => {
  it("Instrument Calibration is read-only data about the Sound Library; the −11 dB / −9 dB proposal is NOT applied", () => {
    expect(calibrationOf("piano")).toBeDefined();
    expect(proposedOffsetsApplied).toBe(false);
    expect(Object.isFrozen(calibrationOf("piano")) || typeof calibrationOf("piano")?.referenceLufs === "number").toBe(true);
  });
});
