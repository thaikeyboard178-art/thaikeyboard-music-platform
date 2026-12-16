import { it, expect } from "vitest";
import { PPQ } from "../model";
import {
  audioData,
  audioSlice,
  glue,
  gridTicks,
  quantized,
  remember,
  resize,
  split,
  travel,
  withNotes,
  type HistoryState,
} from "./editing";
import {
  clipBlocked,
  readTrackSet,
  type AudioClip,
  type MidiClip,
} from "./tracks";
const c: AudioClip = {
  kind: "audio",
  id: "one",
  assetId: "take",
  trackId: "guitar",
  name: "A",
  startTick: 2.25,
  frames: 100,
  sampleRate: 8000,
  tempoBpm: 100,
  compensationMs: 0,
  fadeIn: { at: 0, length: 45 },
  fadeOut: { at: 100, length: 10 },
  gainDb: -6,
};
const samples = Float32Array.from({ length: 100 }, (_, i) => i / 100);
const spt = 1 / 1600;
it("split in a fade is sample exact and glue preserves the envelope", () => {
  const parts = split(c, 7.25, spt) as AudioClip[];
  expect(parts.map(x => x.frames)).toEqual([25, 75]);
  expect(parts[1].offsetFrames).toBe(25);
  expect(parts.flatMap(p => [...audioData(p, samples)])).toEqual([
    ...audioData(c, samples),
  ]);
  expect(audioData(glue(parts, spt) as AudioClip, samples)).toEqual(
    audioData(c, samples)
  );
  expect(
    glue([parts[0], { ...parts[1], assetId: "else" }], spt)
  ).toBeUndefined();
  expect(
    glue([parts[0], { ...parts[1], trackId: "else" }], spt)
  ).toBeUndefined();
  expect(glue([parts[0], { ...parts[1], gainDb: 1 }], spt)).toBeUndefined();
});
it("trim can recover all original frames and cannot overwrite another reference", () => {
  const cut = audioSlice(c, 15, 65, spt);
  const restored = resize(
    resize(cut, true, 0, spt),
    false,
    999,
    spt
  ) as AudioClip;
  expect(restored).toMatchObject({
    frames: 100,
    offsetFrames: 0,
    startTick: c.startTick,
  });
  expect(audioData({ ...c, muted: true }, samples).every(x => !x)).toBeTruthy();
  expect(samples[75]).toBe(0.75);
  expect(audioData(c, samples)[75]).toBeCloseTo(0.75 * 10 ** (-6 / 20));
  expect(clipBlocked(cut, 105)).toBeTruthy();
});
it("rejects invalid audio bounds", () => {
  const data = {
    recTracks: [
      {
        id: "guitar",
        kind: "audio",
        name: "A",
        color: "#aaaaaa",
        mix: { gainDb: 0, mute: false, pan: 0 },
      },
    ],
    clips: [c],
  };
  expect(readTrackSet(data, () => true).clips[0]).toEqual(c);
  for (const bad of [
    { offsetFrames: -1 },
    { offsetFrames: 1 },
    { gainDb: NaN },
    { fadeOut: { length: -1, at: 0 } },
  ])
    expect(() =>
      readTrackSet({ ...data, clips: [{ ...c, ...bad }] }, () => true)
    ).toThrow();
});
const n = { key: 63, startTick: 125.125, endTick: 876.625, velocity: 86 };
const m: MidiClip = {
  kind: "midi",
  trackId: "t",
  id: "m",
  name: "M",
  startTick: 14.875,
  lengthTicks: 900,
  notes: [n, { ...n, key: 69 }],
};
it("quantizes absolute starts only across a chord, including triplets and fractional clip starts", () => {
  expect(gridTicks("bar", 3000)).toBe(3000);
  for (const v of [2, 4, 8, 16, 32])
    expect(gridTicks(v + "T", 0)).toBeCloseTo((((PPQ * 4) / v) * 2) / 3);
  for (const note of m.notes)
    for (const strength of [0, 50, 100]) {
      const q = quantized(note, m.startTick, 160, strength);
      expect(q).toEqual({
        ...note,
        startTick: n.startTick + (20 * strength) / 100,
        endTick: n.endTick + (20 * strength) / 100,
      });
    }
});
it("bounds crossing notes at the cut and extends edited clips without rounding", () => {
  const [a, b] = split(m, 514.875, spt) as MidiClip[];
  expect(a.notes.map(n => n.endTick)).toEqual([500, 500]);
  expect(b.notes[1]).toEqual({ ...m.notes[1], startTick: 0, endTick: 376.625 });
  expect(withNotes(m, [{ ...n, endTick: 1500.125 }]).lengthTicks).toBe(
    1500.125
  );
});
it("coalesces one gesture, undoes 60 changes, discards redo after a fork", () => {
  let h: HistoryState<number> = { past: [], present: 0, future: [] };
  for (let i = 1; i <= 60; i++)
    for (let j = 0; j < 10; j++) h = remember(h, i * 10 + j, i);
  for (let i = 0; i < 60; i++) h = travel(h, false);
  expect(h.present).toBe(0);
  expect(travel(h, true).present).toBe(19);
  expect(remember(h, 3).future).toEqual([]);
});
