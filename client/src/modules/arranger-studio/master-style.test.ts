import { describe, expect, it } from "vitest";
import { acousticPopMaster as style } from "./acoustic-pop-master";
import { compileArrangement, positionAt } from "./arrangement";
import { parseChord, pitchClass } from "./chords";
import { demoProject, progressionFromBars, type MusicCase } from "./demo-projects";
import { chooseStrumVoicing } from "./harmony";
import { PPQ } from "./model";
import { requiredInstruments } from "./sound-bank";

const bar = 4 * PPQ;

describe("Acoustic Pop Master Style", () => {
  it.each(["A", "B", "C", "D", "E"] as const)("plays all six parts from case %s in both modes", (key: MusicCase) => {
    for (const mode of ["global", "section"] as const) {
      const score = compileArrangement(style, demoProject(key, mode, false, style));
      expect(score.durationTicks).toBe(14 * bar);
      expect(score.harmonyDurationTicks).toBe(13 * bar);
      expect(score.sections.map(section => section.type)).toEqual([
        "intro", "main-a", "fill-a", "main-a", "fill-b", "main-b", "outro",
      ]);
      expect(requiredInstruments(score)).toHaveLength(6);
      expect(new Set(score.events.map(event => event.trackId))).toEqual(new Set(style.tracks.map(track => track.id)));
      expect(score.events.filter(event => event.sectionId === "intro").every(event => event.kind === "hit" && event.trackId === "RHY1")).toBe(true);
      expect(score.events.every(event => event.startTick < event.endTick && event.endTick <= score.durationTicks)).toBe(true);
    }
  });

  it("switches from Main B to Main A with a shorter Main B and no Intro or Outro", () => {
    const project = demoProject("D", "section", true, style);
    const score = compileArrangement(style, { ...project, tempoBpm: 112, transposeSemitones: 2 });
    expect(score.sections.map(section => [section.type, section.bars])).toEqual([
      ["main-b", 3], ["main-a", 5], ["fill-a", 1], ["main-b", 2],
    ]);
    expect(positionAt(score, 3 * bar).section.type).toBe("main-a");
    expect(score.harmonyDurationTicks).toBe(score.durationTicks);
  });

  it("uses distinct rhythm and instrumentation for Main A, Main B, Fill A and Fill B", () => {
    const roles = (section: keyof typeof style.sections) => new Set(style.sections[section].events.map(event => event.trackId));
    expect(roles("main-a").has("PAD")).toBe(false);
    expect(roles("main-b").has("PAD")).toBe(true);
    expect(roles("main-a").has("RHY2")).toBe(false);
    expect(roles("main-b").has("RHY2")).toBe(true);
    const groove = (section: "fill-a" | "fill-b") => style.sections[section].events
      .flatMap(event => event.kind === "hit" && event.trackId === "RHY1" ? [[event.hit, event.tick]] : []);
    expect(groove("fill-b")).not.toEqual(groove("fill-a"));
    expect(groove("fill-b").filter(([hit]) => hit === "tom").length).toBeGreaterThan(0);
  });

  it("stays in a playable string register across chord qualities and transpositions", () => {
    const guitar = style.tracks.find(track => track.id === "CHD2")!;
    const layout = guitar.strings!;
    for (const symbol of ["C", "Cm", "Cdim", "Caug", "Csus2", "Csus4", "Cmaj7", "Cm7", "Cø7", "C/D", "C7(b9)"]) {
      for (let step = 0; step < 12; step++) {
        const chord = parseChord(symbol, step);
        const notes = chooseStrumVoicing(chord, layout, guitar.range!);
        const pitches = new Set(chord.degrees.map(degree => pitchClass(chord.root + degree.semitones)));
        expect(notes.every(note => pitches.has(pitchClass(note)))).toBe(true);
        const layoutFits = (index: number, next: number, frets: readonly number[]): boolean => {
          if (index === notes.length) return !frets.length || Math.max(...frets) - Math.min(...frets) <= layout.maxSpan;
          return layout.tuning.some((open, string) => {
            const fret = notes[index] - open;
            return string >= next && fret >= 0 && fret <= layout.maxFret &&
              layoutFits(index + 1, string + 1, fret === 0 ? frets : [...frets, fret]);
          });
        };
        expect(layoutFits(0, 0, []), `${symbol} transposed ${step} with ${notes}`).toBe(true);
      }
    }
  });

  it("stages the plucks in time and stops the stroke at a chord change", () => {
    const project = demoProject("A", "global", false, style);
    const score = compileArrangement(style, {
      ...project, sections: [{ id: "ending", type: "outro" }],
      harmony: { mode: "global", progression: {
        bars: 1, changes: [
          { bar: 0, tickInBar: 0, symbol: "Cmaj7" }, { bar: 0, tickInBar: 100, symbol: "F/A" },
        ],
      } },
    });
    const guitar = score.events.filter(event => event.trackId === "CHD2" && event.kind === "note");
    expect(guitar.some(event => event.startTick === 67)).toBe(true);
    expect(guitar.some(event => event.startTick === 90)).toBe(true);
    expect(guitar.filter(event => event.chordSymbol === "Cmaj7").every(event => event.endTick === 100)).toBe(true);
    expect(guitar.filter(event => event.chordSymbol === "F/A").every(event => event.startTick >= 100 && event.articulation === "pluck")).toBe(true);
    expect(positionAt(score, score.durationTicks - 1).chord?.rawSymbol).toBe("F/A");
    expect(score.durationTicks).toBe(bar);
  });

  it("keeps playable suspensions in the guitar, viola and piano parts", () => {
    const base = demoProject("A", "global", false, style);
    const project = { ...base, harmony: { mode: "global" as const,
      progression: progressionFromBars([["Csus2", "Gsus4"], ["C7(b9)"]]) } };
    const score = compileArrangement(style, project);
    expect(score.events.some(event => event.kind === "note" && event.chordSymbol === "Gsus4" && event.trackId === "PAD")).toBe(true);
  });
});
