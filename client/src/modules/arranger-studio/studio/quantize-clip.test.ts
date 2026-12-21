import { describe, expect, it } from "vitest";
import { PPQ } from "../model";
import { gridTicks, quantizeClip, remember, travel, type HistoryState } from "./editing";
import { addTrack, addClip, readTrackSet, withRecTracks, stripId, type MidiClip, type TrackSet } from "./tracks";
import type { Arrangement } from "../arrangement";

// R20N2 (verification A3): a MIDI clip starting at song tick 987 with notes at 0 / 441 / 858 (absolute 987 / 1428 / 1845).
const note = (startTick: number, length = 366, key = 60) => ({ key, velocity: 90, startTick, endTick: startTick + length });
const clip = (startTick: number, notes = [note(0, 367), note(441, 366, 62), note(858, 379, 64)], lengthTicks = 1300): MidiClip =>
  ({ kind: "midi", id: "c1", trackId: "t1", name: "Take", startTick, lengthTicks, notes });
const abs = (c: MidiClip) => c.notes.map(n => c.startTick + n.startTick);
const g16 = gridTicks("16", 4 * PPQ);
const rightEdge = (c: MidiClip) => c.startTick + c.lengthTicks;

describe("R20N2 · Quantize may pull the clip start back", () => {
  it("the owner case: 987 / 1428 / 1845 → 960 / 1440 / 1920 at 100%, clip start 960, nothing else changes", () => {
    const before = clip(987), after = quantizeClip(before, undefined, g16, 100);
    expect(g16).toBe(240);
    expect(abs(after)).toEqual([960, 1440, 1920]);
    expect(after.startTick).toBe(960);
    expect(after.notes.map(n => n.endTick - n.startTick)).toEqual([367, 366, 379]);
    expect(after.notes.map(n => [n.key, n.velocity])).toEqual(before.notes.map(n => [n.key, n.velocity]));
    expect(rightEdge(after)).toBe(2299); // the last note now ends at 1920 + 379, past the old edge 2287: the clip grows as before
  });
  it("strength 0 / 50 / 100%", () => {
    const before = clip(987);
    const zero = quantizeClip(before, undefined, g16, 0);
    expect(zero).toEqual(before);
    const half = quantizeClip(before, undefined, g16, 50);
    expect(abs(half)).toEqual([973.5, 1434, 1882.5]);
    expect(half.startTick).toBe(973);
    expect(rightEdge(half)).toBe(rightEdge(before));
    expect(abs(quantizeClip(before, undefined, g16, 100))).toEqual([960, 1440, 1920]);
  });
  it("a note before the grid point and one after it", () => {
    const c = clip(1000, [note(0), note(120)]); // absolute 1000 (before 1200? no: nearest 960) and 1120 (nearest 1200)
    const q = quantizeClip(c, undefined, g16, 100);
    expect(abs(q)).toEqual([960, 1200]);
    const after = clip(1190, [note(0)]); // 1190 → 1200 (after the note): the clip start does not move
    const r = quantizeClip(after, undefined, g16, 100);
    expect(abs(r)).toEqual([1200]);
    expect(r.startTick).toBe(1190);
    expect(r.notes[0].startTick).toBe(10);
  });
  it("only the first note chosen: the others keep their absolute position", () => {
    const before = clip(987), after = quantizeClip(before, [0], g16, 100);
    expect(abs(after)).toEqual([960, 1428, 1845]);
    expect(after.startTick).toBe(960);
    expect(rightEdge(after)).toBe(rightEdge(before));
  });
  it("a chosen later note pulling back does not move an unchosen earlier note", () => {
    const before = clip(987, [note(0), note(441)]);
    const after = quantizeClip(before, [1], g16, 100); // 1428 → 1440 (forward): clip start stays
    expect(abs(after)).toEqual([987, 1440]);
    expect(after.startTick).toBe(987);
  });
  it("clip start at 10 ticks: the target 0 is the floor, the clip starts at 0", () => {
    const before = clip(10, [note(0), note(230)]); // absolute 10 → 0 ; 240 → 240
    const after = quantizeClip(before, undefined, g16, 100);
    expect(after.startTick).toBe(0);
    expect(abs(after)).toEqual([0, 240]);
    expect(rightEdge(after)).toBe(rightEdge(before));
    const odd = clip(100, [note(0)]); // 100 → 0 at 240 grid
    expect(quantizeClip(odd, undefined, g16, 100).startTick).toBe(0);
  });
  it("grids 1/8, 1/16 and 1/8T", () => {
    const g8 = gridTicks("8", 4 * PPQ), g8t = gridTicks("8T", 4 * PPQ);
    expect([g8, g16, g8t]).toEqual([480, 240, 320]);
    for (const step of [g8, g16, g8t]) {
      const q = quantizeClip(clip(987), undefined, step, 100);
      for (const a of abs(q)) expect(a % step).toBe(0);
    }
    expect(abs(quantizeClip(clip(987), undefined, g8, 100))).toEqual([960, 1440, 1920]);
    expect(abs(quantizeClip(clip(987), undefined, g8t, 100))).toEqual([960, 1280, 1920]);
  });
  it("a clip right after another on the same track: the model allows overlap, the start moves and the earlier clip is untouched", () => {
    const first: MidiClip = { ...clip(0, [note(0)], 970), id: "c0" };
    const set: TrackSet = { recTracks: [], clips: [first, clip(987)] };
    const moved = quantizeClip(set.clips[1] as MidiClip, undefined, g16, 100);
    expect(moved.startTick).toBe(960);
    expect(first.startTick + first.lengthTicks).toBe(970); // overlaps 10 ticks, like Move / Duplicate already can
  });
  it("Undo and Redo restore both the notes and the clip start in one step", () => {
    const before = clip(987), after = quantizeClip(before, undefined, g16, 100);
    let h: HistoryState<MidiClip> = { past: [], present: before, future: [] };
    h = remember(h, after);
    expect(h.past).toHaveLength(1);
    h = travel(h, false);
    expect(h.present).toEqual(before);
    expect(h.present.startTick).toBe(987);
    h = travel(h, true);
    expect(h.present).toEqual(after);
  });
  it("Save → reopen keeps the new start and the relative notes; MIDI events are at the absolute ticks", () => {
    const c = quantizeClip(clip(987), undefined, g16, 100);
    const made = addTrack({ recTracks: [], clips: [] }, "midi", { instrumentId: "piano" });
    const json = JSON.parse(JSON.stringify(addClip(made.set, { ...c, trackId: made.track.id })));
    const back = readTrackSet(json, () => true);
    const reopened = back.clips[0] as MidiClip;
    expect(reopened.startTick).toBe(960);
    expect(abs(reopened)).toEqual([960, 1440, 1920]);
    const score = { durationTicks: 9999, sections: [{ id: "s", startTick: 0, endTick: 9999 }], events: [], style: { tracks: [] } } as unknown as Arrangement;
    const played = withRecTracks(score, back);
    expect(played.events.map(e => e.startTick)).toEqual([960, 1440, 1920]);
    expect(played.events.map(e => e.endTick - e.startTick)).toEqual([367, 366, 379]);
    expect(played.events.every(e => e.trackId === stripId(made.track.id))).toBe(true);
  });
});
