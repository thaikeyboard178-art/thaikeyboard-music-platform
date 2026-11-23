import { expect, it } from "vitest";
// @ts-expect-error Production Worker module is JavaScript.
import { examDeck, standardExamConfiguration } from "../worker/examDeck.js";
import { exams } from "../shared/scoring/v1.js";
import {
  QUIZ_QUESTION_BANK,
  scoredQuizCoverage,
} from "../client/src/modules/rhythm-training/quiz/questionBank";
import {
  generateScoredTap,
  scoredTapConfiguration,
} from "../client/src/modules/rhythm-training/exercises/scoredTap";
import { patternMetrics } from "../client/src/modules/rhythm-training/generation/generator";
import type { RhythmTrack } from "../client/src/modules/rhythm-training/types";

const cases = Object.entries(exams).flatMap(([exam, { levels }]) =>
  Array.from({ length: levels }, (_, i) => [exam, i + 1] as const)
);
const chordGroups = [
  ["major","minor"], ["diminished","augmented"], ["sus2","sus4"],
  ["dominant7","major7","minor7"], ["halfDiminished7","diminished7","minorMajor7"],
  ["dominant9","major9","minor9","dominant11","major11","minor11","dominant13","major13","minor13"],
];
const pitchGroups = [
  ["m2","M2","m3","M3"], ["P4","A4","d5","P5"], ["m6","M6","m7","M7","P8"],
  ["P1","P8"], ["M9","m10","P11","P12"],
];
const quizGroupCounts = [4, 3, 2, 4, 3, 3];

it.each(cases)("issues valid %s L%i assessment material", (exam, level) => {
  for (let sample = 0; sample < 32; sample++) {
    if (exam === "tap-rhythm") {
      const track = level as RhythmTrack;
      const config = scoredTapConfiguration(track);
      const exercise = generateScoredTap(track, `assessment-${sample}`);
      expect(exercise.assessmentVersion).toBe(1);
      expect(exercise.pattern.measures).toHaveLength(2);
      expect(exercise.pattern.meter).toEqual(config.meter);
      expect(exercise.pattern.tempo.pulseBpm).toBe(config.pulseBpm);
      const metrics = patternMetrics(exercise.pattern);
      if (level === 1) expect(metrics.restsPerBar.reduce((a,b)=>a+b,0)).toBeGreaterThan(0);
      if (level === 2) {
        const segments = exercise.pattern.measures.flatMap(bar => bar.segments);
        for (const kind of ["note", "rest"])
          expect(segments.some(s => s.duration.denominator === 8 && s.kind === kind)).toBe(true);
      }
      if (level === 3) expect(metrics).toMatchObject({hasDot: true, hasTie: true});
      if (level === 4) expect(metrics).toMatchObject({hasFine: true, hasSnap: true, hasSandwich: true});
      if (level === 6) expect(metrics).toMatchObject({hasQuarterTriplets: true, hasEighthTriplets: true});
      continue;
    }
    const config = standardExamConfiguration(exam, level);
    const deck = examDeck(exam, level, config);
    expect(deck).toHaveLength(10);
    for (const question of deck) {
      const choices = question.choices as {id: string; label: string}[];
      expect(choices.filter(c => c.id === question.correct)).toHaveLength(1);
      expect(new Set(choices.map(c => c.label)).size).toBe(choices.length);
    }
    if (exam.startsWith("chord-")) {
      const groups = new Set(deck.map((q: { correct: string }) => q.correct));
      expect([...groups]).toEqual(expect.arrayContaining(chordGroups[level-1]));
      if (exam === "chord-ear") {
        expect(deck.every((q: {choices: unknown[]; playback: unknown}) =>
          q.choices.length === 3 && JSON.stringify(q.playback) === JSON.stringify(config.playback))).toBe(true);
      }
    }
    if (exam === "note-reading") {
      expect(config.speedLimitSeconds).toBe(level === 6 ? 3 : 10);
      if (level === 3) expect(deck.filter((q: {note: {clef: string}}) => q.note.clef === "treble")).toHaveLength(5);
    }
    if (exam === "rhythm-quiz") {
      const bank = QUIZ_QUESTION_BANK[level];
      const byPrompt = new Map(bank.map(q => [q.prompt, q]));
      const skills = new Set(deck.map((q: {prompt: string}) => scoredQuizCoverage(byPrompt.get(q.prompt)!)).filter(Boolean));
      expect(skills.size).toBeGreaterThanOrEqual(quizGroupCounts[level-1]);
    }
    if (exam.startsWith("pitch-")) {
      const expected = exam === "pitch-visual" ? pitchGroups[level-1]
        : level === 1 ? ["Cao hơn","Thấp hơn","Bằng nhau"]
          : level === 3 ? ["P4","Tritone","P5"] : pitchGroups[level-2];
      const answers = deck.map((q: {correct: string}) => q.correct.split(" · ")[0]);
      expect(answers).toEqual(expect.arrayContaining(expected));
      if (exam === "pitch-ear") expect(deck.every((q: {spacing: number}) => q.spacing === 800)).toBe(true);
    }
  }
});
