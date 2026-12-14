import { describe, expect, it } from "vitest";
import type { Arrangement } from "../arrangement";
import {
  PerformanceRecorder, describePerformance, emptyPerformance, latencyToTicks, mergeTake, mixerForPart, mixerWithPerformance, notesBefore, performanceTrackId,
  readPerformance, shiftNotes, withPerformance, type PerformanceNote,
} from "./performance";

const msg = (timeStamp: number, ...data: number[]) => ({ data, timeStamp });
/** 1 ms = 1 tick, from time 1000 on; undefined before (a count-in). */
const clock = (time: number) => time < 1000 ? undefined : time - 1000;

describe("PerformanceRecorder", () => {
  it("turns note on/off pairs into notes at the heard position, ignoring channels and other messages", () => {
    const recorder = new PerformanceRecorder(clock);
    expect(recorder.receive(msg(1100, 0x90, 60, 100))).toEqual({ key: 60, velocity: 100, on: true });
    recorder.receive(msg(1150, 0x93, 64, 80)); // channel 4
    recorder.receive(msg(1200, 0x80, 60, 0));
    recorder.receive(msg(1300, 0x93, 64, 0)); // note-on with velocity 0 is a note-off
    expect(recorder.receive(msg(1310, 0xe0, 0, 64))).toBeUndefined(); // pitch bend: ignored
    expect(recorder.receive(msg(1320, 0xc0, 5))).toBeUndefined(); // program change: ignored
    expect(recorder.finish(2000)).toEqual([
      { key: 60, velocity: 100, startTick: 100, endTick: 200 },
      { key: 64, velocity: 80, startTick: 150, endTick: 300 },
    ]);
  });

  it("holds released notes while the sustain pedal is down", () => {
    const recorder = new PerformanceRecorder(clock);
    recorder.receive(msg(1000, 0xb0, 64, 127));
    recorder.receive(msg(1100, 0x90, 60, 90));
    recorder.receive(msg(1200, 0x80, 60, 0));
    recorder.receive(msg(1300, 0x90, 62, 90)); // still held under the pedal
    recorder.receive(msg(1500, 0xb0, 64, 0)); // pedal up: 60 ends, 62 is still down
    recorder.receive(msg(1600, 0x80, 62, 0));
    expect(recorder.finish(2000)).toEqual([
      { key: 60, velocity: 90, startTick: 100, endTick: 500 },
      { key: 62, velocity: 90, startTick: 300, endTick: 600 },
    ]);
  });

  it("drops notes started during the count-in, keeps a minimum length, closes hanging notes, and applies the latency offset", () => {
    const recorder = new PerformanceRecorder(clock, -20);
    recorder.receive(msg(900, 0x90, 48, 70)); // count-in: not recorded
    recorder.receive(msg(1100, 0x90, 50, 70));
    recorder.receive(msg(1101, 0x80, 50, 0)); // very short tap
    recorder.receive(msg(1500, 0x90, 52, 70)); // never released
    recorder.receive(msg(1600, 0x80, 48, 0));
    expect(recorder.finish(1700)).toEqual([
      { key: 50, velocity: 70, startTick: 80, endTick: 95 },
      { key: 52, velocity: 70, startTick: 480, endTick: 1700 },
    ]);
  });
});

describe("takes", () => {
  const old: PerformanceNote[] = [
    { key: 60, velocity: 80, startTick: 0, endTick: 480 },
    { key: 62, velocity: 80, startTick: 400, endTick: 1200 },
    { key: 64, velocity: 80, startTick: 1000, endTick: 1100 },
    { key: 65, velocity: 80, startTick: 3000, endTick: 3100 },
  ];
  it("replaces only the notes that start inside the recorded range (punch-in)", () => {
    const merged = mergeTake(old, [{ key: 72, velocity: 99, startTick: 960, endTick: 1500 }], 960, 2000);
    expect(merged).toEqual([
      { key: 60, velocity: 80, startTick: 0, endTick: 480 },
      { key: 62, velocity: 80, startTick: 400, endTick: 960 },
      { key: 72, velocity: 99, startTick: 960, endTick: 1500 },
      { key: 65, velocity: 80, startTick: 3000, endTick: 3100 },
    ]);
    expect(notesBefore(old, 960)).toEqual(merged.slice(0, 2));
  });
  it("moves notes for a latency correction without going before the song start", () => {
    expect(shiftNotes(old.slice(0, 2), -100)).toEqual([{ key: 60, velocity: 80, startTick: 0, endTick: 380 }, { key: 62, velocity: 80, startTick: 300, endTick: 1100 }]);
    // +30 ms of measured latency at 1 ms per tick is heard 30 ticks late: notes move 30 ticks earlier.
    expect(latencyToTicks(30, 0.001)).toBe(-30);
    expect(describePerformance(old, 960)).toBe("4 notes · bars 1–4");
    expect(describePerformance([], 960)).toBe("No performance yet.");
  });
});

describe("the performance in the score and the mixer", () => {
  const score = {
    style: { tracks: [{ id: "bass", role: "bass", instrumentId: "bass" }] },
    tempoBpm: 100, barTicks: 960, beatTicks: 240, durationTicks: 1920, harmonyDurationTicks: 1920,
    sections: [{ id: "a", startTick: 0, endTick: 960 }, { id: "b", startTick: 960, endTick: 1920 }],
    chords: [],
    events: [{ id: 7, trackId: "bass", sectionId: "a", startTick: 0, endTick: 240, velocity: 90, kind: "note", midi: 40, chordSymbol: "C" }],
  } as unknown as Arrangement;
  const performance = { ...emptyPerformance("piano"), notes: [
    { key: 60, velocity: 90, startTick: 900, endTick: 1000 },
    { key: 67, velocity: 90, startTick: 1800, endTick: 2400 },
    { key: 72, velocity: 90, startTick: 2000, endTick: 2100 },
  ] };

  it("adds one track with the notes as played: accompaniment untouched, notes past the end cut", () => {
    const both = withPerformance(score, performance);
    expect(both.style.tracks.map(track => track.id)).toEqual(["bass", performanceTrackId]);
    expect(both.style.tracks[1]).toMatchObject({ role: "live", label: "Biểu diễn", instrumentId: "piano" });
    expect(both.events.filter(event => event.trackId === "bass")).toEqual(score.events);
    const played = both.events.filter(event => event.trackId === performanceTrackId);
    expect(played.map(event => [event.startTick, event.endTick, event.sectionId, event.kind === "note" ? event.midi : 0])).toEqual([[900, 1000, "a", 60], [1800, 1920, "b", 67]]);
    expect(new Set(both.events.map(event => event.id)).size).toBe(both.events.length);
    expect(both.chords).toBe(score.chords);
    expect(both.sections).toBe(score.sections);
  });

  it("leaves the score alone without a performance, and adds an empty live track while recording", () => {
    expect(withPerformance(score, undefined)).toBe(score);
    expect(withPerformance(score, emptyPerformance())).toBe(score);
    const live = withPerformance(score, emptyPerformance(), true);
    expect(live.style.tracks.at(-1)?.id).toBe(performanceTrackId);
    expect(live.events).toEqual(score.events);
  });

  it("gives the performance its own mixer strip and mutes the other part for an export choice", () => {
    const mixer = { masterGainDb: -2, tracks: { bass: { gainDb: -3, pan: 0, mute: false, solo: false } } };
    const full = mixerWithPerformance(mixer, { ...performance, mix: { gainDb: -6, pan: 0.2, mute: false } }, new Set([performanceTrackId]));
    expect(full.tracks[performanceTrackId]).toEqual({ gainDb: -6, pan: 0.2, mute: false, solo: true });
    expect(mixerForPart(full, "both")).toBe(full);
    expect(mixerForPart(full, "accompaniment").tracks[performanceTrackId].mute).toBe(true);
    expect(mixerForPart(full, "accompaniment").tracks.bass.mute).toBe(false);
    expect(mixerForPart(full, "performance").tracks.bass.mute).toBe(true);
    expect(mixerForPart(full, "performance").tracks[performanceTrackId].mute).toBe(false);
    expect(mixerWithPerformance(mixer, undefined, new Set())).toBe(mixer);
  });
});

describe("readPerformance", () => {
  const ok = (id: string) => id === "piano";
  it("reads a valid stored performance and sorts its notes", () => {
    expect(readPerformance({ instrumentId: "piano", mix: { gainDb: -3, pan: 0, mute: false }, inputName: "Keyboard",
      notes: [{ key: 64, velocity: 70, startTick: 480, endTick: 500 }, { key: 60, velocity: 80, startTick: 0, endTick: 10 }] }, ok)).toEqual({
      instrumentId: "piano", mix: { gainDb: -3, pan: 0, mute: false }, inputName: "Keyboard",
      notes: [{ key: 60, velocity: 80, startTick: 0, endTick: 10 }, { key: 64, velocity: 70, startTick: 480, endTick: 500 }],
    });
    expect(readPerformance(undefined, ok)).toBeUndefined();
  });
  it("refuses unknown instruments, drum kits and broken notes", () => {
    const base = { instrumentId: "piano", mix: { gainDb: 0, pan: 0, mute: false }, notes: [] };
    expect(() => readPerformance({ ...base, instrumentId: "standard" }, ok)).toThrow(/không hợp lệ/);
    expect(() => readPerformance({ ...base, notes: [{ key: 128, velocity: 1, startTick: 0, endTick: 1 }] }, ok)).toThrow(/Nốt/);
    expect(() => readPerformance({ ...base, notes: [{ key: 60, velocity: 1, startTick: 5, endTick: 5 }] }, ok)).toThrow(/Nốt/);
    expect(() => readPerformance({ ...base, mix: { gainDb: 0, pan: 2, mute: false } }, ok)).toThrow(/Mixer/);
  });
});
