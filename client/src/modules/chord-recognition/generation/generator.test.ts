import { defaultChordConfiguration } from "../configuration";
import { describe, expect, it } from "vitest";
import type { ChordConfiguration } from "../types";
import { eligibleQualities } from "../curriculum/levels";
import { createChord } from "../theory/chords";
import { generateChordQuestions } from "./generator";

function configuration(level: ChordConfiguration["level"], overrides: Partial<ChordConfiguration> = {}): ChordConfiguration {
  return {
    method: "visual",
    level,
    questionCount: 20,
    answerMode: level % 2 === 0 ? "full" : "quality",
    inversions: level >= 3,
    display: "both",
    register: (level % 3 + 3) as 3 | 4 | 5,
    playback: { mode: "both", direction: "random", spacingMs: 350 },
    replayLimit: 3,
    ...overrides,
  };
}

function pcSet(question: ReturnType<typeof generateChordQuestions>[number]): string {
  return [...new Set(question.chord.pitches.map(({ midi }) => ((midi % 12) + 12) % 12))].sort((a, b) => a - b).join(",");
}

describe("seeded chord question generation", () => {
  it.each([1, 2, 3, 4, 5, 6] as const)("generates a diverse canonical 20-question Level %i set with selected-tier content", (level) => {
    const config = configuration(level);
    const questions = generateChordQuestions(config, 2700 + level, 20);
    expect(questions).toHaveLength(20);
    expect(questions.every((question) => question.level === level && question.method === config.method)).toBe(true);
    expect(questions.some((question) => eligibleQualities(level).find(({ id }) => id === question.chord.quality)?.level === level)).toBe(true);
    expect(new Set(questions.map(({ signature }) => signature)).size).toBe(20);
    expect(new Set(questions.map(({ id }) => id)).size).toBe(20);

    for (const question of questions) {
      expect(question.signature).toBe(question.chord.signature);
      expect(question.chord.root.name.length).toBeGreaterThan(0);
      expect(eligibleQualities(level).some(({ id }) => id === question.chord.quality)).toBe(true);
      expect(question.chord.tones.length).toBe(question.chord.intervals.length);
      expect(question.chord.pitchClasses).toEqual([...new Set(question.chord.tones.map(({ pitchClass }) => pitchClass))].sort((a, b) => a - b));
      expect(question.chord.pitches.every(({ midi }) => midi >= 24 && midi <= 108)).toBe(true);
      expect(question.correctAnswer.id).toBe(config.answerMode === "quality" ? question.chord.quality : `${question.chord.root.name}|${question.chord.quality}`);
      expect(question.choices.some(({ id }) => id === question.correctAnswer.id)).toBe(true);
      expect(new Set(question.choices.map(({ id }) => id)).size).toBe(question.choices.length);
      expect(Object.isFrozen(question)).toBe(true);
      expect(Object.isFrozen(question.chord.pitches)).toBe(true);
    }
    for (let i = 1; i < questions.length; i += 1) {
      expect(questions[i].signature).not.toBe(questions[i - 1].signature);
      expect(pcSet(questions[i])).not.toBe(pcSet(questions[i - 1]));
    }
  });

  it("is exactly deterministic for equal seed/config and differs when the seed changes", () => {
    const config = configuration(6, { answerMode: "full", register: 4, inversions: true });
    const first = generateChordQuestions(config, 12345, 30);
    const again = generateChordQuestions(config, 12345, 30);
    const changed = generateChordQuestions(config, 12346, 30);
    expect(again).toEqual(first);
    expect(changed.map(({ id }) => id)).not.toEqual(first.map(({ id }) => id));
  });

  it("shuffles choices deterministically so the correct answer is not leaked by position", () => {
    const config = configuration(4, { answerMode: "quality", inversions: false });
    const first = generateChordQuestions(config, 6012, 20);
    const again = generateChordQuestions(config, 6012, 20);
    const positions = first.map(({ choices, correctAnswer }) => choices.findIndex(({ id }) => id === correctAnswer.id));
    expect(positions).toEqual(again.map(({ choices, correctAnswer }) => choices.findIndex(({ id }) => id === correctAnswer.id)));
    expect(new Set(positions).size).toBeGreaterThan(1);
  });

  it.each([1, 2, 3, 4, 5, 6] as const)("gives Ear Level %i exactly three distinct, same-size choices on the same root", level => {
    for (const answerMode of ["quality", "full"] as const) {
      const questions = generateChordQuestions(configuration(level, { method: "ear", answerMode }), 317, 30);
      for (const q of questions) {
        expect(q.choices).toHaveLength(3);
        expect(q.choices.filter(c => c.id === q.correctAnswer.id)).toHaveLength(1);
        const chords = q.choices.map(c => {
          const [root, id] = answerMode === "full" ? c.id.split("|") : [q.chord.root.name, c.id];
          expect(root).toBe(q.chord.root.name);
          return createChord(root, id as typeof q.chord.quality, { octave: 4 });
        });
        expect(new Set(chords.map(c => c.pitchClasses.join(","))).size).toBe(3);
        expect(chords.every(c => c.pitches.length === q.chord.pitches.length)).toBe(true);
        if (level === 1) {
          expect(["major", "minor"]).toContain(q.chord.quality);
          expect(chords.map(c => c.quality)).toEqual(expect.arrayContaining(["major", "minor"]));
        }
        const size = q.chord.pitches.length;
        if (size >= 5) {
          const family = ({ 5: "9", 6: "11", 7: "13" } as Record<number,string>)[size];
          expect(chords.map(c => c.quality).sort()).toEqual(["dominant", "major", "minor"].map(name => name + family));
        }
      }
    }
  });

  it("gives Level 1 quality mode exactly two real choices", () => {
    const questions = generateChordQuestions(configuration(1, { answerMode: "quality", inversions: false }), 7, 20);
    expect(questions.every(({ choices }) => choices.length === 2)).toBe(true);
    expect(questions.every(({ choices }) => choices.every(({ id }) => ["major", "minor"].includes(id)))).toBe(true);
  });

  it("keeps quality-mode distractors musically non-equivalent at the displayed root", () => {
    const config = configuration(6, { answerMode: "quality" });
    const questions = generateChordQuestions(config, 736, 30);
    for (const question of questions) {
      const correctSet = pcSet(question);
      for (const answer of question.choices) {
        if (answer.id === question.correctAnswer.id) continue;
        const candidate = createChord(question.chord.root.name, answer.id as never, { octave: config.register });
        const candidateSet = [...new Set(candidate.pitches.map(({ midi }) => ((midi % 12) + 12) % 12))].sort((a, b) => a - b).join(",");
        expect(candidateSet).not.toBe(correctSet);
      }
    }
  });

  it("uses same-root full-name distractors and excludes pitch-set-equivalent chords", () => {
    for (const level of [2, 4, 5, 6] as const) {
      const questions = generateChordQuestions(configuration(level, { answerMode: "full", inversions: true }), 8840 + level, 20);
      for (const question of questions) {
        expect(question.choices.every(({ id }) => id.split("|")[0] === question.chord.root.name)).toBe(true);
        const correctSet = pcSet(question);
        for (const { id } of question.choices) {
          if (id === question.correctAnswer.id) continue;
          const [root, quality] = id.split("|");
          const distractor = createChord(root, quality as never, { octave: configuration(level).register });
          const distractorSet = [...new Set(distractor.pitches.map(({ midi }) => ((midi % 12) + 12) % 12))].sort((a, b) => a - b).join(",");
          expect(distractorSet).not.toBe(correctSet);
        }
      }
    }
  });

  it.each([3, 4, 5, 6] as const)("does not let Visual Level %i be solved by counting notes", level => {
    const size = (id: string) => eligibleQualities(6).find(quality => quality.id === id)!.intervals.length;
    for (let seed = 1; seed <= 20; seed += 1) {
      for (const q of generateChordQuestions(configuration(level, { answerMode: "quality" }), seed, 20)) {
        expect(q.choices).toHaveLength(4);
        const sameSize = q.choices.filter(({ id }) => id !== q.correctAnswer.id && size(id) === size(q.correctAnswer.id));
        expect(sameSize.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("never asks for an inversion that is also another chord on its bass note", () => {
    for (const method of ["visual", "ear"] as const) for (const level of [3, 4, 5, 6] as const) {
      const questions = generateChordQuestions(configuration(level, { method, answerMode: "quality", inversions: true }), 41 + level, 120);
      expect(questions.some(q => q.chord.inversion > 0)).toBe(true);
      for (const q of questions.filter(q => q.chord.inversion > 0)) {
        const others = eligibleQualities(6).map(quality => createChord(q.chord.bass.name, quality.id, { octave: 4 }).pitchClasses.join(","));
        expect(others, q.chord.symbol).not.toContain(pcSet(q));
      }
    }
  });

  it("snapshots playback", () => {
    const config = configuration(2, { questionCount: 30 });
    const questions = generateChordQuestions(config, 9);
    expect(questions).toHaveLength(30);
    expect(questions[0].playback).toEqual(config.playback);
    expect(questions[0].playback).not.toBe(config.playback);
    expect(Object.isFrozen(questions[0].playback)).toBe(true);
  });

  it.each([3, 4, 5] as const)("keeps 20-question Level 6 sets inside the supported MIDI range in register %i", (register) => {
    const questions = generateChordQuestions(configuration(6, { register, answerMode: "full", inversions: true }), 5220 + register, 20);
    expect(questions).toHaveLength(20);
    for (const question of questions) {
      expect(question.chord.pitches.every(({ midi }) => midi >= 24 && midi <= 108)).toBe(true);
    }
  });

  it("rejects malformed runtime configuration, seeds, and counts without fallback", () => {
    expect(() => generateChordQuestions(configuration(1, { level: 0 as never }), 1)).toThrow(RangeError);
    expect(() => generateChordQuestions(configuration(1, { register: 2 as never }), 1)).toThrow(RangeError);
    expect(() => generateChordQuestions(configuration(1, { playback: { mode: "harmony", direction: "ascending", spacingMs: 1 } }), 1)).toThrow(RangeError);
    expect(() => generateChordQuestions(configuration(1), 1.25)).toThrow(RangeError);
    expect(() => generateChordQuestions(configuration(1), 1, 0)).toThrow(RangeError);
    expect(() => generateChordQuestions(configuration(1), 1, 10_001)).toThrow(RangeError);
  });

  it.each([5, 10, 20, 30, 50])("mixes all six Levels evenly in a %i-question run", questionCount => {
    for (const method of ["visual", "ear"] as const) {
      const config = { ...defaultChordConfiguration(method), level: "mixed" as const, questionCount };
      const questions = generateChordQuestions(config, 7);
      const shares = [1, 2, 3, 4, 5, 6].map(level => questions.filter(q => q.level === level).length);
      expect(questions).toHaveLength(questionCount);
      expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
      expect(new Set(questions.map(q => q.id)).size).toBe(questionCount);
      for (const q of questions) expect(q.choices.filter(c => c.id === q.correctAnswer.id)).toHaveLength(1);
    }
  });
});
