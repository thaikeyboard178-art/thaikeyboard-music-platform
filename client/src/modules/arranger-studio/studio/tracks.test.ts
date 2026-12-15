import { describe, expect, it } from "vitest";
import { addClip, addTrack, armTrack, clipBlocked, clipEndTick, disarmTrack, duplicateClip, duplicateTrack, editTrack, midiClipFromTake, midiExportable, migrateV1, mixerWithRecTracks,
  moveClip, moveTrack, readTrackSet, recordBlocked, recordStopTick, removeClip, removeTrack, renameClip, snapTick, stripId, withRecTracks, type TrackSet } from "./tracks";
import { readProject, projectFormat } from "./project";
import type { ProjectPerformance } from "./performance";
import type { ProjectAudioTake } from "./audio-take";
import type { Arrangement } from "../arrangement";
import type { MixerSettings } from "../model";

const empty: TrackSet = { recTracks: [], clips: [] };
const notes = [{ key: 60, velocity: 90, startTick: 480, endTick: 960 }, { key: 64, velocity: 80, startTick: 960, endTick: 1440 }];
const okInstrument = () => true;

function withMidi() {
  const { set, track } = addTrack(empty, "midi", { instrumentId: "piano" });
  const clip = midiClipFromTake(track, notes, 1440, { index: 1 })!;
  return { set: addClip(set, clip), track, clip };
}

describe("tracks · model", () => {
  it("adds tracks with unique names, colours and order", () => {
    let set = empty;
    set = addTrack(set, "midi").set; set = addTrack(set, "midi").set; set = addTrack(set, "audio").set;
    expect(set.recTracks.map(t => t.name)).toEqual(["MIDI 1", "MIDI 2", "Audio 1"]);
    expect(new Set(set.recTracks.map(t => t.color)).size).toBe(3);
    const moved = moveTrack(set, set.recTracks[2].id, 0);
    expect(moved.recTracks.map(t => t.name)).toEqual(["Audio 1", "MIDI 1", "MIDI 2"]);
  });

  it("stores MIDI clip notes relative to the clip and plays them at the clip position", () => {
    const { set, clip } = withMidi();
    expect(clip.startTick).toBe(480);
    expect(clip.notes[0].startTick).toBe(0);
    const moved = moveClip(set, clip.id, 1920);
    const score = { durationTicks: 9999, sections: [{ id: "s", startTick: 0, endTick: 9999 }], events: [], style: { tracks: [] } } as unknown as Arrangement;
    const played = withRecTracks(score, moved);
    expect(played.events.map(e => e.startTick)).toEqual([1920, 2400]);
    expect(played.events.every(e => e.trackId === stripId(set.recTracks[0].id))).toBe(true);
  });

  it("removes a track with its clips, duplicates a track with its clips, edits clips", () => {
    const { set, track, clip } = withMidi();
    const copy = duplicateTrack(set, track.id);
    expect(copy.set.recTracks).toHaveLength(2);
    expect(copy.set.clips).toHaveLength(2);
    expect(removeTrack(copy.set, track.id).clips.every(c => c.trackId === copy.track!.id)).toBe(true);
    expect(renameClip(set, clip.id, "  Intro  ").clips[0].name).toBe("Intro");
    expect(removeClip(set, clip.id).clips).toHaveLength(0);
    const dup = duplicateClip(set, clip.id, 0.001);
    expect(dup.set.clips).toHaveLength(2);
    expect(dup.clip!.startTick).toBe(clipEndTick(clip, 0.001));
  });

  it("moves a clip to another track only of the same kind, never below zero; snaps", () => {
    const { set, clip } = withMidi();
    const a = addTrack(set, "audio");
    expect(moveClip(a.set, clip.id, -50, a.track.id).clips[0].trackId).toBe(clip.trackId);
    expect(moveClip(a.set, clip.id, -50).clips[0].startTick).toBe(0);
    expect(snapTick(500, 480)).toBe(480);
    expect(snapTick(500, 0)).toBe(500);
  });

  it("an empty take makes no clip", () => {
    const { track } = addTrack(empty, "midi");
    expect(midiClipFromTake(track, [], 100, { index: 1 })).toBeUndefined();
  });
});

describe("tracks · recording rules", () => {
  it("Record needs an armed track whose input is ready", () => {
    const m = addTrack(empty, "midi"); const a = addTrack(m.set, "audio");
    expect(recordBlocked(a.set, new Set(), { midi: true, audio: true })).toMatch(/Arm a track/);
    const armed = armTrack(a.set, new Set(), m.track.id);
    expect(recordBlocked(a.set, armed, { midi: false, audio: true })).toMatch(/MIDI input/);
    expect(recordBlocked(a.set, armed, { midi: true, audio: false })).toBeUndefined();
    const both = armTrack(a.set, armed, a.track.id);
    expect(both.size).toBe(2);
    expect(recordBlocked(a.set, both, { midi: true, audio: false })).toMatch(/audio input/);
  });

  it("arming a second track of the same kind moves the arm", () => {
    const one = addTrack(empty, "midi"); const two = addTrack(one.set, "midi");
    const first = armTrack(two.set, new Set(), one.track.id);
    const second = armTrack(two.set, first, two.track.id);
    expect([...second]).toEqual([two.track.id]);
    expect(disarmTrack(second, two.track.id).size).toBe(0);
  });

  it("loop recording stops at the loop end in one pass", () => {
    expect(recordStopTick({ startTick: 0, endTick: 1920 }, 480)).toBe(1920);
    expect(recordStopTick({ startTick: 0, endTick: 1920 }, 2000)).toBeUndefined();
    expect(recordStopTick(undefined, 0)).toBeUndefined();
  });

  it("a new take never replaces an earlier clip", () => {
    const { set, track } = withMidi();
    const next = addClip(set, midiClipFromTake(track, notes, 1440, { index: 2 })!);
    expect(next.clips).toHaveLength(2);
    expect(next.clips[0].notes).toEqual((set.clips[0] as typeof next.clips[0]).notes);
  });
});

describe("tracks · mixer, export and tempo", () => {
  it("builds one strip per track and keeps Solo across tracks", () => {
    const { set, track } = withMidi();
    const edited = editTrack(set, track.id, { mix: { gainDb: -6, pan: 0.5, mute: false } });
    const mixer = mixerWithRecTracks({ masterGainDb: 0, tracks: {} } as MixerSettings, edited, new Set([stripId(track.id)]));
    expect(mixer.tracks[stripId(track.id)]).toEqual({ gainDb: -6, pan: 0.5, mute: false, solo: true });
    expect(midiExportable(set)).toHaveLength(1);
  });

  it("audio clips are blocked when the tempo differs", () => {
    const audio = { kind: "audio", id: "c", trackId: "t", name: "Take", startTick: 0, assetId: "a", tempoBpm: 100, sampleRate: 48000, frames: 48000, compensationMs: 0 } as const;
    expect(clipBlocked(audio, 100)).toBeUndefined();
    expect(clipBlocked(audio, 120)).toMatch(/100 BPM/);
  });
});

describe("tracks · migration and reading", () => {
  const performance: ProjectPerformance = { instrumentId: "piano", mix: { gainDb: -3, pan: 0, mute: false }, notes, inputName: "Keys", recordedAt: "2026-01-01T00:00:00Z" };
  const take: ProjectAudioTake = { id: "take-1", startTick: 100.5, tempoBpm: 110, sampleRate: 48000, frames: 96000, mix: { gainDb: 2, pan: -0.3, mute: true }, deviceLabel: "Mic", compensationMs: 12 };

  it("migrates one MIDI performance and one audio take without losing anything", () => {
    const set = migrateV1(performance, take);
    expect(set.recTracks.map(t => [t.kind, t.name])).toEqual([["midi", "MIDI 1"], ["audio", "Audio 1"]]);
    expect(set.recTracks[0].mix).toEqual(performance.mix);
    expect(set.recTracks[1].mix).toEqual(take.mix);
    const [midi, audio] = set.clips;
    expect(midi.kind === "midi" && midi.notes.map(n => [n.key, n.velocity, midi.startTick + n.startTick, midi.startTick + n.endTick])).toEqual(notes.map(n => [n.key, n.velocity, n.startTick, n.endTick]));
    expect(audio.kind === "audio" && [audio.assetId, audio.startTick, audio.frames, audio.compensationMs]).toEqual(["take-1", 100.5, 96000, 12]);
    expect(migrateV1(undefined, undefined)).toEqual(empty);
  });

  const base = {
    format: projectFormat, id: "p1", title: "Old", createdAt: "2026-01-01", updatedAt: "2026-01-01", tempoBpm: 100, transposeSemitones: 0, harmonyMode: "global",
    style: { styleId: "s", revision: 1, name: "Pop", categoryName: "Pop", meter: { numerator: 4, denominator: 4 } }, globalProgression: [], sections: [{ id: "a", type: "main-a", repeat: 1, progression: [] }],
    loop: { mode: "off" }, metronome: false, countInBars: 0,
  };

  it("opens a version 1 project and writes version 2 data", () => {
    const project = readProject({ ...base, schemaVersion: 1, performance, audioTake: take });
    expect(project.schemaVersion).toBe(2);
    expect(project.recTracks).toHaveLength(2);
    expect(project.clips).toHaveLength(2);
    const again = readProject(JSON.parse(JSON.stringify(project)));
    expect(again.clips).toEqual(project.clips);
    expect(again.recTracks).toEqual(project.recTracks);
  });

  it("opens a version 1 project without any recording", () => {
    const project = readProject({ ...base, schemaVersion: 1 });
    expect(project.recTracks).toEqual([]);
  });

  it("rejects broken tracks and clips", () => {
    const { set } = withMidi();
    expect(() => readTrackSet({ recTracks: set.recTracks, clips: [{ ...set.clips[0], trackId: "ghost" }] }, okInstrument)).toThrow();
    expect(() => readTrackSet({ recTracks: [{ ...set.recTracks[0], mix: { gainDb: 99, pan: 0, mute: false } }], clips: [] }, okInstrument)).toThrow();
    expect(() => readTrackSet({ recTracks: [{ ...set.recTracks[0], instrumentId: "nope" }], clips: [] }, id => id === "piano")).toThrow();
    expect(readTrackSet(JSON.parse(JSON.stringify(set)), okInstrument)).toEqual(set);
  });

  it("reads clips and notes whose ticks are fractions (a clip nudged by milliseconds)", () => {
    const set = readTrackSet({ recTracks: [{ id: "t1", kind: "midi", name: "P", color: "#fff", instrumentId: "piano", mix: { gainDb: 0, pan: 0, mute: false } }],
      clips: [{ kind: "midi", id: "c1", trackId: "t1", name: "P · take 1", startTick: 3865.4, lengthTicks: 1234.56, notes: [{ key: 60, velocity: 90, startTick: 10.5, endTick: 99.25 }] }] }, () => true);
    expect(set.clips[0]).toMatchObject({ startTick: 3865.4, lengthTicks: 1234.56 });
    expect(() => readTrackSet({ recTracks: set.recTracks, clips: [{ ...set.clips[0], lengthTicks: 0 }] }, () => true)).toThrow();
  });
});
