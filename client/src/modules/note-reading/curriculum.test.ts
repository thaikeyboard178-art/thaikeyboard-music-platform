import { expect, it } from "vitest";
import { levelExercise } from "./curriculum";
import type { NoteEvent } from "./types";

it.each([1, 2, 3, 4, 5, 6])("generates a balanced, playable Level %s deck without adjacent repeats", level => {
  for (const seed of [1, 4321, 91358]) {
    const groups: string[] = [];
    let previous: NoteEvent | undefined;
    for (let index = 1; index <= 60; index++) {
      const { note } = levelExercise(level, index, seed, previous);
      const { clef, diatonicPosition: position } = note;
      const inStaff = position >= 0 && position <= 8;
      if (level <= 3) expect(inStaff).toBe(true);
      if (level === 4 || level === 5) expect(inStaff).toBe(false);
      if (level === 1 || level === 4) expect(clef).toBe("treble");
      if (level === 2 || level === 5) expect(clef).toBe("bass");
      expect(position).toBeGreaterThanOrEqual(-8);
      expect(position).toBeLessThanOrEqual(16);
      expect(note.octave).toBeGreaterThanOrEqual(1);
      expect(note.octave).toBeLessThanOrEqual(7);
      expect(previous?.clef === clef && previous.diatonicPosition === position).toBe(false);
      groups.push(inStaff && level === 6 ? "staff" : clef);
      previous = note;
    }
    if (level === 3) expect(groups.filter(g => g === "bass")).toHaveLength(30);
    if (level === 6) for (const group of ["staff", "treble", "bass"])
      expect(groups.filter(g => g === group)).toHaveLength(20);
  }
});
