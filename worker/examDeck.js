import { exams, EXAM_LENGTH } from "../shared/scoring/v1.js";
import {
  generateDailyExercises,
  generateExercise,
} from "../client/src/modules/note-reading/services/exercises.ts";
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

const exact = (value, keys) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const oneOf = (value, choices) => choices.includes(value);

export function defaultExamConfiguration(exam, level) {
  if (exam === "note-reading")
    return {
      clef: level === 1 ? "treble" : level === 2 ? "bass" : "mixed",
      ledgerAbove: Math.max(0, level - 3),
      ledgerBelow: Math.max(0, level - 3),
      answerMethod: "multiple-choice",
      exerciseMode: "challenge",
      speedLimitSeconds: null,
      autoAdvance: true,
    };
  if (exam === "rhythm-quiz")
    return { track: level, questionCount: EXAM_LENGTH, autoAdvance: true };
  if (exam.startsWith("chord-"))
    return {
      ...defaultChordConfiguration(exams[exam].mode),
      level,
      questionCount: EXAM_LENGTH,
    };
  const mode = exams[exam].mode;
  return {
    ...defaults,
    level: mode === "visual" ? level + 1 : level,
    count: EXAM_LENGTH,
  };
}

export function validateExamConfiguration(exam, level, value) {
  const fallback = defaultExamConfiguration(exam, level);
  if (value === undefined) return fallback;
  if (exam === "note-reading") {
    if (
      (!exact(value, Object.keys(fallback)) &&
        !exact(value, [
          "clef",
          "ledgerAbove",
          "ledgerBelow",
          "answerMethod",
        ])) ||
      !oneOf(value.clef, ["treble", "bass", "mixed"]) ||
      ![value.ledgerAbove, value.ledgerBelow].every(
        n => Number.isInteger(n) && n >= 0 && n <= 4
      ) ||
      !oneOf(value.answerMethod, ["multiple-choice", "piano"]) ||
      !["free", "challenge", "speed", "daily"].includes(
        value.exerciseMode ?? fallback.exerciseMode
      ) ||
      ![null, 3, 5, 8].includes(value.speedLimitSeconds ?? null) ||
      (Object.hasOwn(value, "autoAdvance") &&
        typeof value.autoAdvance !== "boolean")
    )
      throw new RangeError("Cấu hình Đọc nốt không hợp lệ.");
    return { ...fallback, ...value };
  }
  if (exam === "rhythm-quiz") {
    if (
      (!exact(value, ["track", "questionCount"]) &&
        (!exact(value, ["track", "questionCount", "autoAdvance"]) ||
          typeof value.autoAdvance !== "boolean")) ||
      value.track !== level ||
      value.questionCount !== EXAM_LENGTH
    )
      throw new RangeError("Cấu hình Rhythm Quiz không hợp lệ.");
    return { ...fallback, ...value };
  }
  if (exam.startsWith("chord-")) {
    const c = value;
    const playbackKeys = ["mode", "direction", "spacingMs"];
    if (
      !exact(c, Object.keys(fallback)) ||
      !exact(c.playback, playbackKeys) ||
      c.method !== exams[exam].mode ||
      c.level !== level ||
      c.questionCount !== EXAM_LENGTH ||
      !oneOf(c.answerMode, ["quality", "full"]) ||
      typeof c.inversions !== "boolean" ||
      !oneOf(c.display, ["staff", "piano", "both"]) ||
      ![3, 4, 5].includes(c.register) ||
      !oneOf(c.playback.mode, ["melody", "harmony", "both"]) ||
      !oneOf(c.playback.direction, ["ascending", "descending", "random"]) ||
      !Number.isFinite(c.playback.spacingMs) ||
      c.playback.spacingMs < 150 ||
      c.playback.spacingMs > 1000 ||
      ![1, 3, null].includes(c.replayLimit)
    )
      throw new RangeError("Cấu hình hợp âm không hợp lệ.");
    return { ...c, playback: { ...c.playback } };
  }
  const p = value;
  const expectedLevel = exams[exam].mode === "visual" ? level + 1 : level;
  const keys = Object.keys(fallback);
  if (
    !exact(p, keys) ||
    p.level !== expectedLevel ||
    p.count !== EXAM_LENGTH ||
    !oneOf(p.register, ["low", "middle", "high", "random"]) ||
    !oneOf(p.direction, ["up", "down", "random"]) ||
    !oneOf(p.display, ["staff", "piano", "both"]) ||
    !oneOf(p.clef, ["treble", "bass"]) ||
    !oneOf(p.playback, ["melody", "harmony", "both"]) ||
    !Number.isInteger(p.spacing) ||
    p.spacing < 150 ||
    p.spacing > 1000 ||
    ![0, 1, 3].includes(p.replay) ||
    [p.directed, p.relative, p.chromatic].some(x => typeof x !== "boolean") ||
    (exam === "pitch-ear" &&
      p.playback === "harmony" &&
      (p.relative || p.level === 1 || p.directed))
  )
    throw new RangeError("Cấu hình cao độ và quãng không hợp lệ.");
  return { ...p };
}

export function examDeck(exam, level, configuration) {
  const config = validateExamConfiguration(exam, level, configuration);
  if (exam === "note-reading") {
    let previous;
    const ledgerRange = {
      above: config.ledgerAbove,
      below: config.ledgerBelow,
    };
    const range =
      config.ledgerAbove || config.ledgerBelow ? "extended" : "staff";
    const daily =
      config.exerciseMode === "daily"
        ? generateDailyExercises(
            new Intl.DateTimeFormat("sv-SE", {
              timeZone: "Asia/Ho_Chi_Minh",
            }).format(new Date()),
            config.clef,
            range,
            EXAM_LENGTH,
            ledgerRange
          )
        : null;
    return Array.from({ length: EXAM_LENGTH }, (_, i) => {
      const { note } =
        daily?.[i] ??
        generateExercise({
          clef: config.clef,
          range:
            config.ledgerAbove || config.ledgerBelow ? "extended" : "staff",
          ledgerRange: { above: config.ledgerAbove, below: config.ledgerBelow },
          index: i + 1,
          exerciseId: "exam-" + i,
          previous,
        });
      previous = note;
      return {
        correct: note.letter,
        choices: noteChoices,
        prompt: "Nốt nào đang ở trên khuông nhạc?",
        note: {
          clef: note.clef,
          position: note.diatonicPosition,
        },
      };
    });
  }
  if (exam === "rhythm-quiz") {
    let remaining = EXAM_LENGTH;
    const bank = [];
    // Levels with a short bank keep every question from that Level and
    // fill the fixed-length exam using prerequisite Levels.
    // Level 6 keeps its simple-meter prerequisites after the Level 5/6 swap.
    for (let track = level; track >= 1 && remaining; track--) {
      if (level === 6 && track === 5) continue;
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
    return generateChordQuestions(
      config,
      crypto.getRandomValues(new Uint32Array(1))[0]
    ).map(q => ({
      correct: q.correctAnswer.id,
      choices: q.choices,
      prompt: "Đây là loại hợp âm gì?",
      ...(mode === "ear"
        ? { audio: q.chord.pitches.map(p => p.midi), playback: q.playback }
        : { chord: q.chord.pitches, display: config.display }),
    }));
  }
  return generate(mode, {
    ...config,
  }).map(q => ({
    correct: q.answer,
    choices: q.choices.map(label => ({ id: label, label })),
    prompt:
      q.kind === "comparison"
        ? "Nốt B so với nốt A thế nào?"
        : q.kind === "relative"
          ? "Nốt đích là nốt nào?"
          : "Đây là quãng gì?",
    ...(mode === "ear"
      ? {
          audio: q.midi,
          playback: {
            mode: config.playback,
            direction: q.midi[0] > q.midi[1] ? "descending" : "ascending",
            spacingMs: config.spacing,
          },
          ...(q.kind === "relative"
            ? { reference: q.first.name + q.first.octave }
            : {}),
          spacing: config.spacing,
          replay: config.replay,
        }
      : {
          pair: [q.first, q.second],
          display: config.display,
          clef: config.clef,
        }),
  }));
}

// Option identifiers can be semantic in the question bank. Use neutral indices
// on the wire so answer metadata and future items stay on the server.
export function publicQuestion({ choices, correct, explanation, ...stimulus }) {
  return { ...stimulus, choices: choices.map(c => c.label) };
}
