import { describe, expect, it } from "vitest";
import {
  alignedStartTick, audioTrackId, mixTakeInto, mixerWithTake, readAudioTake, takeBlocked, takeEndTick, takeGains, takePieces, type ProjectAudioTake,
} from "./audio-take";
import { fromPcm16, MemoryTakeStore, toPcm16 } from "./take-storage";

const take: ProjectAudioTake = {
  id: "take-1", startTick: 3840, tempoBpm: 90, sampleRate: 48000, frames: 48000 * 4, mix: { gainDb: 0, pan: 0, mute: false }, compensationMs: 42,
};
const spt = 60 / (960 * 90);

describe("audio take (R10)", () => {
  it("plays only at the tempo it was recorded at", () => {
    expect(takeBlocked(take, 90)).toBeUndefined();
    expect(takeBlocked(take, 100)).toMatch(/90 BPM/);
    expect(takeBlocked(undefined, 100)).toBeUndefined();
  });

  it("subtracts the measured latency from the captured position", () => {
    // 42 ms at 90 BPM is 60.48 ticks earlier.
    expect(alignedStartTick(3900.48, 42, spt)).toBeCloseTo(3840, 6);
    expect(takeEndTick(take, spt)).toBeCloseTo(3840 + 4 / spt, 6);
  });

  it("starts the take part-way when a run starts inside it, and again on each loop pass", () => {
    const end = takeEndTick(take, spt);
    // A run from bar 1 without loop: the take starts at elapsed 3840.
    expect(takePieces({ startTick: 0, firstLength: 20000 }, take.startTick, end, 0, 100000)).toEqual([{ elapsed: 3840, offsetTicks: 0, lengthTicks: end - 3840 }]);
    // A run from tick 5000: the take is already sounding, so it starts at once, 1160 ticks in.
    expect(takePieces({ startTick: 5000, firstLength: 15000 }, take.startTick, end, 0, 10)).toEqual([{ elapsed: 0, offsetTicks: 1160, lengthTicks: end - 5000 }]);
    // Only pieces starting inside the window are returned (the pump asks window after window).
    expect(takePieces({ startTick: 0, firstLength: 20000 }, take.startTick, end, 0, 3840)).toEqual([]);
    // Loop bars 2-3 (3840..11520) from tick 0: first pass at 3840, then every 7680 ticks, cut at the loop end.
    const loop = { startTick: 3840, endTick: 11520 };
    const pieces = takePieces({ startTick: 0, firstLength: 11520, loop }, take.startTick, end, 0, 11520 + 2 * 7680);
    expect(pieces.map(piece => piece.elapsed)).toEqual([3840, 11520, 19200]);
    expect(pieces.every(piece => piece.offsetTicks === 0 && piece.lengthTicks === Math.min(end, 11520) - 3840)).toBe(true);
  });

  it("gives the take a strip with the shared Solo, and silences it when another strip is soloed", () => {
    const base = { masterGainDb: 0, tracks: { bass: { gainDb: 0, pan: 0, mute: false, solo: false } } };
    const mixer = mixerWithTake(base, take, new Set());
    expect(mixer.tracks[audioTrackId]).toEqual({ gainDb: 0, pan: 0, mute: false, solo: false });
    expect(mixerWithTake(base, take, new Set(), false)).toBe(base);
    const centre = takeGains(mixer);
    expect(centre.left).toBeCloseTo(Math.SQRT1_2, 6);
    expect(centre.right).toBeCloseTo(Math.SQRT1_2, 6);
    expect(takeGains(mixerWithTake({ ...base, tracks: { bass: { ...base.tracks.bass, solo: true } } }, take, new Set()))).toEqual({ left: 0, right: 0 });
    expect(takeGains(mixerWithTake(base, { ...take, mix: { ...take.mix, mute: true } }, new Set()))).toEqual({ left: 0, right: 0 });
  });

  it("mixes the take into a rendered mix at its start, resampling when the rates differ", () => {
    const left = new Float32Array(100);
    const right = new Float32Array(100);
    const samples = new Float32Array(40).fill(0.5);
    mixTakeInto([left, right], 1000, samples, 2000, 0.05, { left: 1, right: 0.5 });
    expect(left[49]).toBe(0);
    expect(left[50]).toBeCloseTo(0.5, 6);
    expect(right[60]).toBeCloseTo(0.25, 6);
    // 40 samples at 2 kHz last 20 ms: 20 frames at 1 kHz.
    expect(left[69]).toBeCloseTo(0.5, 6);
    expect(left[71]).toBe(0);
  });

  it("validates a stored take description", () => {
    expect(readAudioTake(JSON.parse(JSON.stringify(take)))).toEqual(take);
    expect(readAudioTake(undefined)).toBeUndefined();
    expect(() => readAudioTake({ ...take, frames: 0 })).toThrow(/Bản thu/);
    expect(() => readAudioTake({ ...take, id: "../x" })).toThrow(/Bản thu/);
    expect(() => readAudioTake({ ...take, mix: { gainDb: 0, pan: 3, mute: false } })).toThrow(/Mixer/);
  });

  it("keeps samples as 16-bit PCM like the WAV export", async () => {
    const samples = Float32Array.from([0, 0.5, -0.5, 1, -1, 2]);
    expect(Array.from(toPcm16(samples))).toEqual([0, 16384, -16384, 32767, -32768, 32767]);
    const back = fromPcm16(toPcm16(samples));
    expect(back[1]).toBeCloseTo(0.5, 4);
    const store = new MemoryTakeStore();
    await store.put("a", samples, 48000);
    expect((await store.get("a"))?.sampleRate).toBe(48000);
    await store.remove("a");
    expect(await store.get("a")).toBeUndefined();
  });
});

describe("capturing a take (R10)", () => {
  it("joins captured chunks, keeping a lost block as silence", async () => {
    const { joinChunks } = await import("./capture");
    const joined = joinChunks([{ frame: 1000, samples: Float32Array.from([1, 2]) }, { frame: 1004, samples: Float32Array.from([3]) }], 48000);
    expect(joined.firstFrame).toBe(1000);
    expect(Array.from(joined.samples)).toEqual([1, 2, 0, 0, 3]);
    expect(joinChunks([], 48000).samples.length).toBe(0);
  });

  it("keeps only what was played from the recording point, placed by the latencies", async () => {
    const { trimCapture } = await import("./capture");
    const rate = 1000;
    // Capture started at context time 1.0 s (frame 1000); the run plays tick 3840 at context time 2.0 s; 0.05 s of latency.
    const captured = { firstFrame: 1000, sampleRate: rate, samples: Float32Array.from({ length: 3000 }, (_, index) => index) };
    const trimmed = trimCapture(captured, { anchor: 2, secondsPerTick: spt, fromTick: 3840 }, 0.05, 3.55)!;
    // First kept sample arrived at 2.05 s: played with the song at tick 3840 exactly.
    expect(trimmed.samples[0]).toBe(1050);
    expect(trimmed.startTick).toBeCloseTo(3840, 6);
    // Ends at 3.55 s: 1.5 s kept.
    expect(trimmed.samples.length).toBe(1500);
    // Less than 50 ms: nothing.
    expect(trimCapture(captured, { anchor: 2, secondsPerTick: spt, fromTick: 0 }, 0.05, 2.06)).toBeUndefined();
    // A negative correction larger than what was captured before the anchor: starts at the first sample, a little before the tick.
    const early = trimCapture(captured, { anchor: 1.01, secondsPerTick: spt, fromTick: 0 }, -0.02, 3)!;
    expect(early.samples[0]).toBe(0);
    expect(early.startTick).toBeCloseTo(0.01 / spt, 6);
  });

  it("deletes only takes no saved project refers to", async () => {
    const { collectTakes } = await import("./take-storage");
    const store = new MemoryTakeStore();
    for (const id of ["a", "b", "c", "d"]) await store.put(id, new Float32Array(4), 48000);
    expect(await collectTakes(store, ["a", "b"], ["c"])).toEqual(["d"]);
    expect((await store.keys()).sort()).toEqual(["a", "b", "c"]);
  });

  // R18: a schema 1 project's single audio take becomes an Audio track with one clip (same asset id); the checks of the old take stay.
  it("reads a schema 1 project with an audio take as an Audio track and clip; one without a take has no tracks", async () => {
    const { projectFormat, readProject } = await import("./project");
    const base = {
      format: projectFormat, schemaVersion: 1, id: "p", title: "R10", createdAt: "2026-12-11T00:00:00.000Z", updatedAt: "2026-12-11T00:00:00.000Z",
      style: { styleId: "s", revision: 1, name: "Pop", categoryName: "Pop", meter: { numerator: 4, denominator: 4 } }, tempoBpm: 90, transposeSemitones: 0,
      harmonyMode: "global", globalProgression: [{ chords: [{ symbol: "C", position: 1 }] }], sections: [{ id: "m", type: "main-a", bars: 4, repeat: 1, progression: [] }],
      loop: { mode: "off" }, metronome: false, countInBars: 0,
    };
    expect(readProject(base).recTracks).toEqual([]);
    const migrated = readProject({ ...base, audioTake: take });
    expect(migrated.recTracks).toHaveLength(1);
    const [clip] = migrated.clips;
    expect(clip.kind === "audio" && [clip.assetId, clip.startTick, clip.frames, clip.sampleRate, clip.tempoBpm]).toEqual([take.id, take.startTick, take.frames, take.sampleRate, take.tempoBpm]);
    expect(migrated.recTracks[0].mix).toEqual(take.mix);
    expect(() => readProject({ ...base, audioTake: { ...take, sampleRate: 3 } })).toThrow(/Bản thu/);
  });
});
