import { describe, expect, it } from "vitest";
import { performanceInstruments, projectFormat, readProject, storedProject, type StudioProject } from "./project";

const base = {
  format: projectFormat, schemaVersion: 1, id: "project-r09", title: "R09", createdAt: "2026-12-11T00:00:00.000Z", updatedAt: "2026-12-11T00:00:00.000Z",
  style: { styleId: "style-1", revision: 1, name: "Pop", categoryName: "Pop", meter: { numerator: 4, denominator: 4 } },
  tempoBpm: 90, transposeSemitones: 0, harmonyMode: "global", globalProgression: [{ chords: [{ symbol: "C", position: 1 }] }],
  sections: [{ id: "main-a", type: "main-a", bars: 4, repeat: 1, progression: [] }], loop: { mode: "off" }, metronome: false, countInBars: 0,
};
const performance = { instrumentId: "piano", mix: { gainDb: -3, pan: 0.2, mute: false }, notes: [{ key: 72, velocity: 100, startTick: 1920, endTick: 2100 }], inputName: "Đàn thử" };

describe("project file with a MIDI performance (R09)", () => {
  it("offers only pitched Core instruments for the performance", () => {
    const ids = performanceInstruments.map(instrument => instrument.id);
    expect(ids).toContain("piano");
    expect(ids).toContain("rhodes");
    expect(ids).not.toContain("standard");
    expect(ids).not.toContain("latin-percussion");
  });

  // R18: a schema 1 performance becomes one MIDI track holding one clip with the same notes; nothing is lost.
  it("an R07 project without a performance has no recording tracks", () => {
    const project = readProject(fileFormat(base));
    expect(project.recTracks).toEqual([]);
    expect(project.clips).toEqual([]);
  });

  it("reads a schema 1 performance as a MIDI track and clip, stores it and reads it back unchanged", () => {
    const project = readProject(fileFormat({ ...base, performance }));
    expect(project.schemaVersion).toBe(2);
    expect(project.recTracks).toHaveLength(1);
    expect(project.recTracks[0]).toMatchObject({ kind: "midi", instrumentId: "piano", mix: performance.mix });
    const clip = project.clips[0];
    expect(clip.kind === "midi" && clip.notes.map(note => [note.key, note.velocity, clip.startTick + note.startTick, clip.startTick + note.endTick]))
      .toEqual(performance.notes.map(note => [note.key, note.velocity, note.startTick, note.endTick]));
    const again = readProject(JSON.parse(JSON.stringify(storedProject(project as StudioProject))));
    expect(again.clips).toEqual(project.clips);
    expect(again.recTracks).toEqual(project.recTracks);
    // The written chords are untouched by the performance.
    expect(again.globalProgression).toEqual(project.globalProgression);
  });

  it("refuses a drum kit, an unknown instrument and broken notes", () => {
    expect(() => readProject(fileFormat({ ...base, performance: { ...performance, instrumentId: "standard" } }))).toThrow(/biểu diễn/);
    expect(() => readProject(fileFormat({ ...base, performance: { ...performance, instrumentId: "kazoo" } }))).toThrow(/biểu diễn/);
    expect(() => readProject(fileFormat({ ...base, performance: { ...performance, notes: [{ key: 72, velocity: 100, startTick: 10, endTick: 10 }] } }))).toThrow(/Nốt/);
    expect(() => readProject(fileFormat({ ...base, performance: { ...performance, mix: { gainDb: 40, pan: 0, mute: false } } }))).toThrow(/Mixer/);
  });
});

const fileFormat = (value: Record<string, unknown>) => value;
