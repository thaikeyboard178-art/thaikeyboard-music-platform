import { describe, expect, it } from "vitest";
import { compileArrangement, positionAt } from "../../arrangement";
import { progressionFromBars } from "../../demo-projects";
import { PPQ, type StudioStyle } from "../../model";
import imported from "./style.json";

const style = imported as StudioStyle;
const progression = progressionFromBars([["Cmaj7"], ["Am7"], ["Dm7"], ["G7"]]);
const compile = (sections: readonly ("main-a" | "main-b")[]) => compileArrangement(style, {
  schemaVersion: 1, id: "test", title: "Funk source MIDI", revision: 1, style,
  tempoBpm: 95, transposeSemitones: 0, sections: sections.map(type => ({ id: type, type, bars: 4 })),
  harmony: { mode: "global", progression }, mixer: { masterGainDb: -5, tracks: {} },
});

describe("imported Funk Pop Rock mains", () => {
  it.each(["main-a", "main-b"] as const)("keeps the Cmaj7 source MIDI timing in %s while adapting pitches", type => {
    const score = compile([type]);
    expect(score.durationTicks).toBe(16 * PPQ);
    expect(score.sections).toHaveLength(1);
    expect([0, 4, 8, 12].map(beat => positionAt(score, beat * PPQ).chord?.symbol))
      .toEqual(["Cmaj7", "Am7", "Dm7", "G7"]);
    const source = style.sections[type].events.filter(event => event.trackId === "CHD1");
    const adapted = score.events.filter(event => event.trackId === "CHD1");
    expect(adapted.map(({ startTick, endTick, velocity, articulation }) => [startTick, endTick, velocity, articulation]))
      .toEqual(source.map(({ tick, durationTicks, velocity, articulation }) => [tick, tick + durationTicks, velocity, articulation]));
    expect(adapted.some(event => event.kind === "note" && event.chordSymbol === "Dm7" && event.midi % 12 === 5)).toBe(true);
  });
  it("gives Main B a longer guitar gate and a response from the sixth track", () => {
    const score = compile(["main-a", "main-b"]);
    expect(new Set(score.events.map(event => event.trackId)).size).toBe(6);
    const meanGate = (id: string) => {
      const guitar = score.events.filter(e => e.sectionId === id && e.trackId === "CHD1");
      return guitar.reduce((sum, note) => sum + note.endTick - note.startTick, 0) / guitar.length;
    };
    expect(meanGate("main-b")).toBeGreaterThan(meanGate("main-a") * 1.8);
    expect(score.events.filter(event => event.trackId === "PAD").every(event => event.sectionId === "main-b")).toBe(true);
    expect((["intro", "fill-a", "fill-b", "outro"] as const).map(type => style.sections[type].events.length))
      .toEqual([0, 0, 0, 0]);
  });
});
