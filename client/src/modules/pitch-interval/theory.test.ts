import { generateMixed } from "./theory";
import { describe, it, expect } from "vitest";
import {
  defaults,
  generate,
  theory,
  pitch,
  transpose,
  noteName,
} from "./theory";
describe("Interval curriculum", () => {
  for (const mode of ["visual", "ear"] as const)
    for (let level = 1; level <= 6; level++)
      it(mode + " level " + level, () => {
        const qs = generate(mode, { ...defaults, level, count: 20 });
        for (const [i, q] of qs.entries()) {
          expect(Math.abs(q.second.midi - q.first.midi)).toBe(q.semitones);
          expect(q.choices.filter(c => c === q.answer)).toHaveLength(1);
          expect(new Set(q.choices).size).toBe(q.choices.length);
          expect(q.midi.every(n => n >= 24 && n <= 108)).toBe(true);
          if (i) expect(q.midi).not.toEqual(qs[i - 1].midi);
          if (level === 6) expect(q.number).toBeGreaterThan(8);
          if (level === 3 && q.semitones === 6)
            expect(q.answer).toContain(mode === "ear" ? "Tritone" : q.symbol);
        }
      });
  it("spells compound intervals and both tritones", () => {
    const root = pitch(28);
    expect(
      [6, 7, 14, 15, 16, 17, 18, 19, 20, 21].map(i => noteName(transpose(root, i, 1)))
    ).toEqual(["F♯4", "G♭4", "D♭5", "D5", "E♭5", "E5", "F5", "G5", "A♭5", "A5"]);
    for (const [i, row] of theory.entries())
      expect(root.midi - transpose(root, i, -1).midi).toBe(row[1]);
  });
  it("keeps staff questions within two ledger lines in both clefs, without E♯, B♯, C♭ or F♭", () => {
    const staff = { treble: [57, 84], bass: [36, 64] } as const;
    for (const clef of ["treble", "bass"] as const)
      for (const direction of ["up", "down", "random"])
        for (let level = 2; level <= 6; level++)
          for (const q of generate("visual", { ...defaults, clef, direction, level, count: 20 }))
            for (const p of [q.first, q.second]) {
              // One semitone of slack for an accidental on the outermost note.
              expect(p.midi, noteName(p)).toBeGreaterThanOrEqual(staff[clef][0] - 3);
              expect(p.midi, noteName(p)).toBeLessThanOrEqual(staff[clef][1] + 3);
              expect(["E♯", "B♯", "C♭", "F♭"]).not.toContain(p.name);
            }
  });
  it("asks each Level 3 ear interval equally often with four choices", () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 6; i++)
      for (const q of generate("ear", { ...defaults, level: 3, count: 10 })) {
        expect(q.choices).toHaveLength(4);
        counts[q.answer] = (counts[q.answer] ?? 0) + 1;
      }
    expect(Object.keys(counts)).toHaveLength(3);
    expect(counts.Tritone).toBeLessThanOrEqual(24);
  });
  it("covers eight compound intervals at Level 6", () => {
    const qs = generate("ear", { ...defaults, level: 6, count: 20 });
    expect(new Set(qs.map(q => q.symbol)).size).toBe(8);
  });
  it("audible and keyboard-only questions accept one tritone name", () => {
    for (const q of generate("visual", {
      ...defaults,
      display: "piano",
      level: 3,
    }))
      if (q.semitones === 6) expect(q.answer).toBe("Tritone");
    expect(() =>
      generate("ear", { ...defaults, playback: "harmony" })
    ).toThrow();
  });
  it("distinguishes reference-based identification and single tone bonus", () => {
    for (const q of generate("ear", { ...defaults, relative: true }))
      expect(q.reference).toEqual(q.first);
    for (const q of generate("bonus", defaults)) {
      expect(q.level).toBeNull();
      expect(q.reference).toBeNull();
      expect(q.second.midi).toBe(q.first.midi);
      expect(q.first.accidental).toBe(0);
    }
  });
});

it("uses La4 before each target in Relative Pitch and scores the target", () => {
  for (const chromatic of [true, false]) {
    const questions = generate("bonus", { ...defaults, relative: true, count: 20, chromatic });
    for (const [i, q] of questions.entries()) {
      expect(q.reference?.midi).toBe(69);
      expect(q.first.midi).toBe(69);
      expect(q.kind).toBe("relative");
      expect(q.answer.split("/")).toContain(q.second.name);
      expect(q.semitones).toBe(Math.abs(q.second.midi - 69));
      expect(q.second.octave).toBe(4);
      if (!chromatic) expect(q.second.accidental).toBe(0);
      if (i) expect(q.second.midi).not.toBe(questions[i - 1].second.midi);
    }
  }
});

it("compares natural notes on the staff at Visual Level 1", () => {
  const answers = new Set<string>();
  for (let run = 0; run < 20; run++)
    for (const q of generate("visual", { ...defaults, level: 1, count: 10 })) {
      const delta = q.second.midi - q.first.midi;
      expect(q.kind).toBe("comparison");
      expect([q.first.accidental, q.second.accidental]).toEqual([0, 0]);
      expect(q.answer).toBe(delta > 0 ? "Cao hơn" : delta < 0 ? "Thấp hơn" : "Bằng nhau");
      answers.add(q.answer);
    }
  expect(answers.size).toBe(3);
});
it("mixes the Levels evenly and leaves comparison out of harmony", () => {
  for (const mode of ["visual", "ear"] as const)
    for (const count of [5, 10, 20, 30, 50])
      for (const playback of ["melody", "harmony"] as const) {
        const deck = generateMixed(mode, { ...defaults, count, playback });
        const from = mode === "ear" && playback === "harmony" ? 2 : 1;
        const shares = [1, 2, 3, 4, 5, 6].slice(from - 1).map(level => deck.filter(q => q.level === level).length);
        expect(deck).toHaveLength(count);
        expect(shares.reduce((a, b) => a + b, 0)).toBe(count);
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
      }
});
