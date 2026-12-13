import { describe, expect, it } from "vitest";
import { acceptanceFixtures, funkPopRockFixture } from "../ai-style/fixtures";
import { sectionTypes, styleSection, type StudioStyle } from "../model";
import type { Playback } from "../style-library/document";
import { drumName, isBlackKey, pitchName, sortDrumLanes } from "./drum-names";
import { buildStyleView, laneLabel, playheadIn, selectionScope } from "./model";

const playback = (style: StudioStyle, defaultChords = "C | Am | F | G"): Playback => ({
  meta: { name: style.title, meter: style.meter, defaultTempoBpm: style.defaultTempoBpm } as unknown as Playback["meta"],
  style, mixer: { masterGainDb: -9, tracks: {} }, defaultChords,
});

describe("R16D · Style Editor view model reads the Engine, not a copy", () => {
  it("source notes are the Style's own events, one per stored event in the first loop", () => {
    const view = buildStyleView(playback(funkPopRockFixture));
    for (const type of sectionTypes) {
      const stored = styleSection(funkPopRockFixture, type)!;
      for (const track of funkPopRockFixture.tracks) {
        const first = view.sections[type].tracks[track.id].source.filter(note => note.loop === 0);
        expect(first.length, `${type}/${track.id}`).toBe(stored.events.filter(event => event.trackId === track.id).length);
      }
    }
  });

  it("real notes are exactly the Engine's scheduled events for that section", () => {
    const view = buildStyleView(playback(funkPopRockFixture));
    for (const type of ["main-a", "main-b", "fill-a", "outro"] as const) {
      const section = view.sections[type];
      expect(section.error).toBeUndefined();
      const scheduled = section.score!.events;
      expect(Object.values(section.tracks).reduce((sum, track) => sum + track.real.length, 0)).toBe(scheduled.length);
      for (const event of scheduled) {
        const note = section.tracks[event.trackId].real.find(item => item.key === `${type}/${event.trackId}#${event.id}`)!;
        expect([note.startTick, note.endTick, note.velocity]).toEqual([event.startTick, event.endTick, event.velocity]);
        if (event.kind === "note") expect([note.midi, note.chord]).toEqual([event.midi, event.chordSymbol]);
      }
    }
  });

  it("drum tracks list sound names (lanes), pitched tracks have a pitch range", () => {
    const view = buildStyleView(playback(funkPopRockFixture));
    const drums = view.tracks.find(track => track.id === "DRM")!;
    expect(drums.kind).toBe("drum");
    expect(drums.lanes.map(laneLabel)).toEqual(expect.arrayContaining(["Kick", "Snare", "Hi-hat đóng"]));
    expect(drums.lanes.indexOf("snare")).toBeLessThan(drums.lanes.indexOf("kick"));
    const bass = view.sections["main-a"].tracks.BASS;
    expect(view.tracks.find(track => track.id === "BASS")!.kind).toBe("pitched");
    expect(bass.pitchRange![0]).toBeGreaterThanOrEqual(funkPopRockFixture.tracks.find(track => track.id === "BASS")!.range![0]);
    expect(bass.real.every(note => note.midi !== undefined && note.chord)).toBe(true);
  });

  it("changing the chords changes the real notes and leaves the source untouched", () => {
    const a = buildStyleView(playback(funkPopRockFixture), { chords: "C | Am | F | G" });
    const b = buildStyleView(playback(funkPopRockFixture), { chords: "E | C#m | A | B" });
    expect(JSON.stringify(b.sections["main-a"].tracks.BASS.source)).toBe(JSON.stringify(a.sections["main-a"].tracks.BASS.source));
    expect(b.sections["main-a"].tracks.BASS.real.map(note => note.midi)).not.toEqual(a.sections["main-a"].tracks.BASS.real.map(note => note.midi));
    expect(b.sections["main-a"].chords.map(span => span.symbol)).toEqual(["E", "C#m", "A", "B"]);
  });

  it("a section the Engine cannot realise keeps its source and reports why", () => {
    const view = buildStyleView(playback(funkPopRockFixture), { chords: "C | Hx9 | F | G" });
    expect(view.sections["main-a"].error).toBeTruthy();
    expect(view.sections["main-a"].tracks.BASS.source.length).toBeGreaterThan(0);
    expect(view.sections["main-a"].tracks.BASS.real).toEqual([]);
  });

  it("works for every acceptance fixture and links real notes to source notes", () => {
    for (const { style } of acceptanceFixtures) {
      const view = buildStyleView(playback(style));
      const section = view.sections["main-a"];
      for (const track of Object.values(section.tracks)) for (const note of track.real) {
        if (note.sourceKey) expect(track.source.some(source => source.key === note.sourceKey)).toBe(true);
      }
      expect(Object.values(section.tracks).some(track => track.real.length > 0)).toBe(true);
    }
  });

  it("the Engine's playhead maps to a section and a tick inside it", () => {
    const view = buildStyleView(playback(funkPopRockFixture));
    const score = view.sections["main-b"].score!;
    expect(playheadIn(score, 0)).toEqual({ type: "main-b", localTick: 0 });
    expect(playheadIn(score, view.barTicks + 100)).toEqual({ type: "main-b", localTick: view.barTicks + 100 });
  });

  it("an edit scope names a section, a track and the source events, for future editing and per-track AI requests", () => {
    const view = buildStyleView(playback(funkPopRockFixture));
    const note = view.sections["main-a"].tracks.BASS.source[2];
    expect(selectionScope("s1", { sectionType: "main-a" }, view)).toEqual({ styleId: "s1", sectionType: "main-a" });
    expect(selectionScope("s1", { sectionType: "main-a", trackId: "BASS", noteKey: note.key }, view)).toEqual({ styleId: "s1", sectionType: "main-a", trackId: "BASS", eventIndexes: [note.eventIndex] });
  });
});

describe("R16D · names", () => {
  it("names drum sounds and orders lanes like a drum editor", () => {
    expect(drumName("hi-hat-closed")).toBe("Hi-hat đóng");
    expect(drumName("dance-snare")).toBe("Snare");
    expect(drumName("bongo-high")).toBe("Bongo cao");
    expect(sortDrumLanes(["kick", "snare", "crash", "hi-hat-closed"])).toEqual(["crash", "hi-hat-closed", "snare", "kick"]);
    expect(pitchName(60)).toBe("C4");
    expect(isBlackKey(61)).toBe(true);
  });
});
