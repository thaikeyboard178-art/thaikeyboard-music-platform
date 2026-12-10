import { describe, expect, it } from "vitest";
import { parseChord, pitchClass } from "./chords";
import { chooseBassNote, chooseChordVoicing } from "./harmony";

const root = { trackId: "bass", tick: 0, velocity: 80, durationTicks: 600, kind: "bass", choice: "root-or-slash" } as const;

describe("arranger harmony", () => {
  it.each([
    ["C", [0, 4, 7]], ["Cm", [0, 3, 7]], ["Cdim", [0, 3, 6]], ["Caug", [0, 4, 8]],
    ["Csus2", [0, 2, 7]], ["Csus4", [0, 5, 7]], ["Cmaj7", [0, 4, 7, 11]],
    ["Cm7", [0, 3, 7, 10]], ["C7", [0, 4, 7, 10]], ["Cø7", [0, 3, 6, 10]],
    ["C7(b9)", [0, 4, 7, 10, 13]],
  ] as const)("keeps the chord formula for %s in both voicing shapes", (symbol, intervals) => {
    const chord = parseChord(symbol);
    expect(chord.degrees.map(d => d.semitones)).toEqual(intervals);
    for (const shape of ["close", "open"] as const) {
      const notes = chooseChordVoicing(chord, shape, [48, 84]);
      expect(notes.map(pitchClass).sort((a, b) => a - b)).toEqual(intervals.map(pitchClass).sort((a, b) => a - b));
    }
  });

  it("preserves the written symbol and transposes root and slash bass independently", () => {
    const slash = parseChord("F/A", 2);
    expect(slash).toMatchObject({ rawSymbol: "F/A", symbol: "G/B", root: 7, bass: 11 });
    expect(pitchClass(chooseBassNote(root, slash, [28, 43])!)).toBe(11);
    const outside = parseChord("C/D");
    expect(pitchClass(chooseBassNote({ ...root, choice: "degree", degree: "5" }, outside, [28, 43])!)).toBe(7); // R02: degree 5 keeps its function; only root events follow the slash
    expect(pitchClass(chooseBassNote(root, outside, [28, 43])!)).toBe(2);
    expect(chooseChordVoicing(outside, "close", [48, 84]).map(pitchClass)).not.toContain(2);
  });

  it("uses the chord's own fifth for an unqualified degree and requires a destination for approach notes", () => {
    const chord = parseChord("Caug");
    expect(pitchClass(chooseBassNote({ ...root, choice: "degree", degree: "5" }, chord, [28, 43])!)).toBe(8);
    const lead = { ...root, choice: "lead-to-next-bass" } as const;
    expect(chooseBassNote(lead, chord, [28, 43])).toBeUndefined();
    expect(pitchClass(chooseBassNote(lead, chord, [28, 43], 35, parseChord("C"))!)).toBe(11);
  });

  it.each(["Calt", "Bb13", "Cmystery", "C/H", "C//E", "C/E/F", ""])("rejects %j explicitly", symbol => {
    expect(() => parseChord(symbol)).toThrow("chưa được hỗ trợ");
  });
});
