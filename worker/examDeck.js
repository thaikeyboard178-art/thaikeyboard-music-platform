import { exams, EXAM_LENGTH } from "../shared/scoring/v1.js";
import { generateExercise } from "../client/src/modules/note-reading/services/exercises.ts";
import {
  createQuizRun,
  getAvailableQuizQuestionCount,
} from "../client/src/modules/rhythm-training/quiz/questionBank.ts";
import { defaultChordConfiguration } from "../client/src/modules/chord-recognition/configuration.ts";
import { generateChordQuestions } from "../client/src/modules/chord-recognition/generation/generator.ts";
import {
  defaults,
  generate,
} from "../client/src/modules/pitch-interval/theory.ts";

const letters = ["C", "D", "E", "F", "G", "A", "B"];
const solfege = ["Đô", "Rê", "Mi", "Fa", "Sol", "La", "Si"];
const noteChoices = letters.map((id, i) => ({ id, label: solfege[i] }));

export function examDeck(exam, level) {
  if (exam === "note-reading") {
    const clef = level === 1 ? "treble" : level === 2 ? "bass" : "mixed";
    const extra = Math.max(0, level - 3);
    let previous;
    return Array.from({ length: EXAM_LENGTH }, (_, i) => {
      const { note } = generateExercise({
        clef,
        range: "staff",
        ledgerRange: { above: extra, below: extra },
        index: i + 1,
        exerciseId: "exam-" + i,
        previous,
      });
      previous = note;
      return {
        correct: note.letter,
        choices: noteChoices,
        prompt: "Nốt nào đang ở trên khuông nhạc?",
        note: { clef: note.clef, position: note.diatonicPosition },
      };
    });
  }
  if (exam === "rhythm-quiz") {
    let remaining = EXAM_LENGTH;
    const bank = [];
    // Levels with a short bank keep every question from that Level and
    // fill the fixed-length exam using prerequisite Levels.
    for (let track = level; track >= 1 && remaining; track--) {
      const count = Math.min(remaining, getAvailableQuizQuestionCount(track));
      if (count) bank.push(...createQuizRun(track, undefined, count));
      remaining -= count;
    }
    if (new Set(bank.map(q => q.id)).size !== bank.length)
      throw Error("Rhythm Quiz contains duplicate questions.");
    return bank.map(q => ({
      correct: q.correctOptionId,
      choices: q.options,
      prompt: q.prompt,
      notation: q.notation,
      explanation: q.explanation,
    }));
  }
  const mode = exams[exam].mode;
  if (exam.startsWith("chord-")) {
    const config = { ...defaultChordConfiguration(mode), level };
    return generateChordQuestions(
      config,
      crypto.getRandomValues(new Uint32Array(1))[0]
    ).map(q => ({
      correct: q.correctAnswer.id,
      choices: q.choices,
      prompt: "Đây là loại hợp âm gì?",
      ...(mode === "ear"
        ? { audio: q.chord.pitches.map(p => p.midi) }
        : { chord: q.chord.pitches }),
    }));
  }
  return generate(mode, {
    ...defaults,
    level: mode === "visual" ? level + 1 : level,
  }).map(q => ({
    correct: q.answer,
    choices: q.choices.map(label => ({ id: label, label })),
    prompt:
      q.kind === "comparison"
        ? "Nốt B so với nốt A thế nào?"
        : "Đây là quãng gì?",
    ...(mode === "ear" ? { audio: q.midi } : { pair: [q.first, q.second] }),
  }));
}

// Option identifiers can be semantic in the question bank. Use neutral indices
// on the wire so answer metadata and future items stay on the server.
export function publicQuestion({ choices, correct, explanation, ...stimulus }) {
  return { ...stimulus, choices: choices.map(c => c.label) };
}
