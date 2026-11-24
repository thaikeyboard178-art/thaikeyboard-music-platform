import { exams, EXAM_LENGTH } from "../shared/scoring/v1.js";
import {
  levelExercise,
  NOTE_CURRICULUM_VERSION,
  NOTE_TIMES,
} from "../client/src/modules/note-reading/curriculum.ts";
import {
  createScoredQuizRun,
} from "../client/src/modules/rhythm-training/quiz/questionBank.ts";
import { defaultChordConfiguration } from "../client/src/modules/chord-recognition/configuration.ts";
import { generateChordQuestions } from "../client/src/modules/chord-recognition/generation/generator.ts";
import {
  defaults,
  generate,
  pools,
  shuffle,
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
      curriculumVersion: NOTE_CURRICULUM_VERSION,
      answerMethod: "multiple-choice",
      speedLimitSeconds: level === 6 ? 3 : null,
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
    const keys = ["answerMethod", "speedLimitSeconds", "autoAdvance"];
    const legacyKeys = ["clef", "ledgerAbove", "ledgerBelow", "answerMethod"];
    const legacy = exact(value, legacyKeys) ||
      exact(value, [...legacyKeys, "exerciseMode", "speedLimitSeconds", "autoAdvance"]);
    if (
      (!exact(value, keys) && !legacy &&
        !(exact(value, Object.keys(fallback)) &&
          value.curriculumVersion === NOTE_CURRICULUM_VERSION)) ||
      !oneOf(value.answerMethod, ["multiple-choice", "piano"]) ||
      ![...NOTE_TIMES, ...(legacy ? [8] : [])].includes(value.speedLimitSeconds ?? null) ||
      (Object.hasOwn(value, "autoAdvance") && typeof value.autoAdvance !== "boolean")
    )
      throw new RangeError("Cấu hình Đọc nốt không hợp lệ.");
    const speedLimitSeconds = legacy && value.exerciseMode !== "speed" ? null : value.speedLimitSeconds;
    return {
      ...fallback,
      answerMethod: value.answerMethod,
      speedLimitSeconds: level === 6 ? 3 : speedLimitSeconds === 8 ? 10 : speedLimitSeconds ?? null,
      autoAdvance: value.autoAdvance ?? fallback.autoAdvance,
    };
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
  // Older clients advance immediately and do not send a feedback preference.
  const configKeys = Object.keys(fallback);
  if (value && Object.hasOwn(value, "autoAdvance")) {
    if (typeof value.autoAdvance !== "boolean") throw new RangeError("Thiết lập tự động chuyển câu không hợp lệ.");
    configKeys.push("autoAdvance");
  }
  if (exam.startsWith("chord-")) {
    const c = value;
    const playbackKeys = ["mode", "direction", "spacingMs"];
    if (
      !exact(c, configKeys) ||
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

  if (
    !exact(p, configKeys) ||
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

export const ASSESSMENT_VERSION = 2;

export function standardExamConfiguration(exam, level, value) {
  if (value !== undefined &&
      (!(exact(value, ["autoAdvance"]) || (exam === "note-reading" && exact(value, ["autoAdvance","answerMethod"]) && oneOf(value.answerMethod, ["multiple-choice","piano"]))) || typeof value.autoAdvance !== "boolean"))
    throw new RangeError("Scored uses a fixed configuration.");
  const base = defaultExamConfiguration(exam, level);
  if (exam === "note-reading") base.answerMethod = value?.answerMethod ?? "multiple-choice";
  if (exam.startsWith("chord-")) {
    base.display = exam.endsWith("visual") ? "both" : "staff";
    base.replayLimit = 1;
    base.playback.spacingMs = 600;
  }
  if (exam.startsWith("pitch-")) {
    base.display = exam.endsWith("visual") ? "both" : "staff";
    base.replay = 1;
    if (exam === "pitch-ear") base.spacing = 800;
  }
  return { ...base, autoAdvance: value?.autoAdvance ?? true, assessmentVersion: ASSESSMENT_VERSION };
}

function noteGroups(level, note) {
  const position = note.diatonicPosition;
  const inStaff = position >= 0 && position <= 8;
  if (level === 6) return inStaff ? note.clef + "-staff" : note.clef + "-outside";
  if (level <= 3) return note.clef + "-" + (position % 2 === 0 ? "line" : "space");
  return (position < 0 ? "below" : "above") + "-" + (position % 2 === 0 ? "line" : "space");
}

function standardNotes(level) {
  const expectedGroups = level === 3 || level >= 4 ? 4 : 2;
  for (let attempt = 0; attempt < 128; attempt++) {
    let previous;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const notes = Array.from({length: EXAM_LENGTH}, (_, i) => {
      previous = levelExercise(level, i + 1, seed, previous).note;
      return previous;
    });
    if (new Set(notes.map(note => noteGroups(level, note))).size === expectedGroups) return notes;
  }
  throw new RangeError("Unable to generate the required note groups.");
}

function pitchPlan(exam, config, comparisonExtra) {
  const { level } = config;
  const ear = exam === "pitch-ear";
  let intervals;
  if (ear && level === 1) {
    const nonUnison = pools[1].filter(i => i !== 0);
    const extra = comparisonExtra ?? Math.floor(Math.random()*3);
    const up = shuffle(nonUnison).slice(0, 3+Number(extra===0)).map(interval => ({interval, sign: 1}));
    const down = shuffle(nonUnison).slice(0, 3+Number(extra===1)).map(interval => ({interval, sign: -1}));
    return shuffle([...up, ...down, ...Array.from({length: 3+Number(extra===2)}, () => ({interval: 0, sign: 1}))]);
  }
  if (level === 5) {
    const families = [[0], [1,2,3,4], [5,6,7,8], [9,10,11,12], [13]];
    intervals = families.flatMap(group => {
      const eligible = ear ? group.filter(i => i !== 7) : group;
      const bag = shuffle(eligible);
      return [bag[0], bag[1] ?? bag[0]];
    });
  } else {
    const eligible = pools[level].filter(i => !(ear && level === 3 && i === 7));
    const reordered = shuffle(eligible);
    intervals = Array.from({length: EXAM_LENGTH}, (_, i) => reordered[i % reordered.length]);
  }
  let directed = Math.random() < 0.5 ? 1 : -1;
  return shuffle(intervals.map(interval => {
    if (interval === 0) return {interval, sign: 1};
    const sign = directed;
    directed = -directed;
    return {interval, sign};
  }));
}

export function examDeck(exam, level, configuration, comparisonExtra) {
  const standard = configuration?.assessmentVersion === ASSESSMENT_VERSION;
  const config = standard ? configuration : validateExamConfiguration(exam, level, configuration);
  if (exam === "note-reading") {
    let previous;
    const seed = Math.floor(Math.random() * 2 ** 32);
    const notes = standard ? standardNotes(level) : Array.from({ length: EXAM_LENGTH }, (_, i) => {
      previous = levelExercise(level, i + 1, seed, previous).note;
      return previous;
    });
    return (standard ? shuffle(notes) : notes).map(note => {
      return {
        correct: note.letter,
        choices: standard ? shuffle([...noteChoices]) : noteChoices,
        prompt: "Nốt nào đang ở trên khuông nhạc?",
        note: {
          clef: note.clef,
          position: note.diatonicPosition,
        },
      };
    });
  }
  if (exam === "rhythm-quiz") {
    const bank = createScoredQuizRun(level);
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
    const chords = generateChordQuestions(
      config,
      crypto.getRandomValues(new Uint32Array(1))[0],
      undefined,
      standard ? letters : undefined
    );
    return (standard ? shuffle([...chords]) : chords).map(q => ({
      correct: q.correctAnswer.id,
      choices: q.choices,
      prompt: "Đây là loại hợp âm gì?",
      ...(mode === "ear"
        ? { audio: q.chord.pitches.map(p => p.midi), playback: q.playback }
        : { chord: q.chord.pitches, display: config.display }),
    }));
  }
  return generate(mode, config, standard ? pitchPlan(exam, config, comparisonExtra) : undefined).map(q => ({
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
export function publicQuestion({ choices, correct, explanation, grants, audio, ...stimulus }, protectedAudio=false) {
  return { ...stimulus, ...(audio ? protectedAudio ? { listening:true, plays:grants?.length ?? 0 } : {audio} : {}), choices: choices.map(c => c.label) };
}
