import { DEFAULT_PRACTICE_QUESTION_COUNT, isPracticeQuestionCount, MIXED_LEVEL, PracticeActions, PracticeFeedback, PracticeProgress, PracticeResults, type PracticeLevel } from "@/features/training/PracticeView";
import { exams } from "@shared/scoring/v1.js";
import { LearningSetup, ModeStatus, XPResultView } from "@/features/scoring/LearningMode";
import { capturePracticeOwner, savePractice } from "@/features/member/savePractice";
import { accountState } from "@/features/member/account";
import { takeResume } from "@/features/member/resume";
import { useCallback, useEffect, useRef, useState } from "react";
import React from "react";
import { Check } from "lucide-react";
import { TrainingModuleFrame } from "@/app/TrainingModuleFrame";
import { recordCompletedResult } from "@/features/training/progress";
import { advanceSession, advanceSessionWithoutAnswer, createTrainingSession, submitSessionAnswer, toTrainingResult } from "@/features/training/session";
import type { TrainingSession } from "@/features/training/session";
import { ExerciseSetup, type SetupValues } from "../components/ExerciseSetup";
import { VirtualPiano } from "../components/VirtualPiano";
import { midiPitch, NOTE_LETTERS, NOTE_SOLFEGE } from "../notation/musicTheory";
import { VexFlowStaff } from "../notation/VexFlowStaff";
import { describePosition, levelExercise, levelOfNote, mixedExercise, NOTE_CURRICULUM_VERSION, NOTE_TIMES } from "../curriculum";
import { readPracticePreferences, savePracticePreferences } from "../services/preferences";
import { useAutoAdvance } from "@/features/training/useAutoAdvance";
import { noteReadingModule } from "../module";
import type { NoteAnswer, NoteExercise } from "../types";

const DEFAULT_SETUP: SetupValues = {
  answerMethod: "multiple-choice",
  questionCount: DEFAULT_PRACTICE_QUESTION_COUNT,
  speedLimitSeconds: null,
  autoAdvance: true,
};

type NoteReview = { index: number; note: string; answer: string | null; correct: boolean; skipped?: boolean; explanation: string };

export default function NoteReadingPage() {
  const [setup, setSetup] = useState<SetupValues>(() => {
    const preferences = readPracticePreferences();
    return { ...DEFAULT_SETUP, autoAdvance: preferences.autoAdvance };
  });
  const [session, setSession] = useState<TrainingSession<NoteExercise> | null>(null);
  const sessionRef = useRef<TrainingSession<NoteExercise> | null>(null);
  const [resultVisible, setResultVisible] = useState(false);
  const resultVisibleRef = useRef(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [submittedAnswer, setSubmittedAnswer] = useState<NoteAnswer | null>(null);
  const sessionStartRef = useRef(0);
  const memberOwner = useRef<Promise<string | null>>(Promise.resolve(null));
  const recentAnswers = useRef<NoteReview[]>([]);
  function rememberAnswer(exercise: NoteExercise, answer: NoteAnswer | null, correct: boolean, skipped = false) {
    const name = (note: NoteExercise["note"] | NoteAnswer) => note.letter + (note.accidental === "sharp" ? "♯" : note.accidental === "flat" ? "♭" : "") + note.octave;
    recentAnswers.current.push({ index: exercise.index, note: name(exercise.note), answer: answer && name(answer), correct, ...(skipped && { skipped }), explanation: describePosition(exercise.note) + "." });
  }
  const [examLevel, setExamLevel] = useState<PracticeLevel>(1);
  const [scoredResume, setScoredResume] = useState<{exam: unknown; level: number}>();
  useEffect(() => {
    const saved = takeResume("note-reading");
    if (!saved) return;
    const level = Number(saved.level);
    if(saved.configuration.learningMode==="scored"){
      setScoredResume({exam:saved.configuration.exam,level});return;
    }
    if (saved.level === MIXED_LEVEL) setExamLevel(MIXED_LEVEL);
    else if (Number.isInteger(level) && level >= 1 && level <= 6) setExamLevel(level);
    const settings=saved.configuration;
    if (settings) {
      const { answerMethod, speedLimitSeconds, autoAdvance, questionCount } = settings;
      setSetup(previous => ({
        ...previous,
        answerMethod: answerMethod === "piano" ? "piano" : "multiple-choice",
        speedLimitSeconds: NOTE_TIMES.find(seconds => seconds === speedLimitSeconds) ?? null,
        autoAdvance: typeof autoAdvance === "boolean" ? autoAdvance : previous.autoAdvance,
        questionCount: isPracticeQuestionCount(questionCount) ? questionCount : previous.questionCount,
      }));
    }

  }, []);
  const seedRef = useRef(0);
  const savedSessionRef = useRef<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  const timeLimit = examLevel === 6 ? 3 : setup.speedLimitSeconds;
  const currentExercise = session?.currentExercise;
  const currentNote = currentExercise?.note;
  const complete = Boolean(session && session.completedAt !== null && resultVisible);
  const total = setup.questionCount;
  const last = currentExercise?.index === total;
  const skipped = recentAnswers.current.filter(row => row.skipped).length;
  const remainingMs = timeLimit === null ? null : Math.max(0, timeLimit * 1000 - elapsedMs);
  const resultLabel = session?.hasAnsweredCurrent ? (session.lastAnswerCorrect ? "correct" : "incorrect") : null;
  const timedOut = Boolean(session?.hasAnsweredCurrent) && recentAnswers.current.at(-1)?.answer === null;
  const makeExercise = useCallback((index: number, previous?: NoteExercise["note"]) => examLevel === MIXED_LEVEL
    ? mixedExercise(index, seedRef.current, previous)
    : levelExercise(examLevel, index, seedRef.current, previous), [examLevel]);

  const updateSession = useCallback((next: TrainingSession<NoteExercise> | null) => {
    // Synchronous identity/answer guards also cover multiple events in one render.
    sessionRef.current = next;
    setSession(next);
  }, []);

  function startSession(replay = false) {
    if (!replay) seedRef.current = Math.floor(Math.random() * 2 ** 32);
    const firstExercise = makeExercise(1);
    const created = createTrainingSession({
      moduleId: noteReadingModule.id,
      mode: timeLimit !== null ? "speed" : "challenge",
      // Skipped questions count towards the run, so the page decides when it ends.
      plannedQuestions: null,
      sessionId: `note-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`,
      startedAt: Date.now(),
    }, firstExercise);
    cancelAutoAdvance();
    resultVisibleRef.current = false;
    setResultVisible(false);
    memberOwner.current = capturePracticeOwner();
    recentAnswers.current = [];
    updateSession(created);
    setSubmittedAnswer(null);
    sessionStartRef.current = performance.now();
    setElapsedMs(0);
    savedSessionRef.current = null;
  }

  function record(answered: TrainingSession<NoteExercise>) {
    updateSession(answered.currentExercise.index === total ? { ...answered, completedAt: Date.now() } : answered);
  }

  function showResult(finished: TrainingSession<NoteExercise>) {
    cancelAutoAdvance();
    updateSession(finished);
    resultVisibleRef.current = true;
    setResultVisible(true);
  }

  function skipQuestion() {
    const current = sessionRef.current;
    if (!current || current.hasAnsweredCurrent || current.completedAt !== null) return;
    rememberAnswer(current.currentExercise, null, false, true);
    if (current.currentExercise.index === total) return showResult({ ...current, completedAt: Date.now() });
    updateSession(advanceSessionWithoutAnswer(current, makeExercise(current.currentExercise.index + 1, current.currentExercise.note)));
    setSubmittedAnswer(null);
    sessionStartRef.current = performance.now();
    setElapsedMs(0);
  }

  function submitAnswer(answer: NoteAnswer) {
    const current = sessionRef.current;
    if (!current || current.hasAnsweredCurrent || current.completedAt !== null || resultVisibleRef.current) return;
    if (current.sessionId !== session?.sessionId || current.currentExercise.id !== currentExercise?.id) return;
    const isCorrect = noteReadingModule.validateAnswer(current.currentExercise, answer);
    const spent = Math.max(0, performance.now() - sessionStartRef.current);
    if (timeLimit !== null && spent >= timeLimit * 1000) return;
    rememberAnswer(current.currentExercise, answer, isCorrect);
    setSubmittedAnswer(answer);
    record(submitSessionAnswer(current, isCorrect, spent, 10, Date.now()));
    setElapsedMs(spent);
  }

  function chooseMultipleChoice(letter: (typeof NOTE_LETTERS)[number]) {
    if (!currentNote) return;
    const answer: NoteAnswer = { letter, octave: currentNote.octave, accidental: "natural", pitchValue: midiPitch(letter, currentNote.octave) };
    submitAnswer(answer);
  }

  const nextExercise = useCallback((expectedSessionId?: string, expectedExerciseId?: string) => {
    const current = sessionRef.current;
    if (!current || !current.hasAnsweredCurrent || resultVisibleRef.current) return;
    if ((expectedSessionId && current.sessionId !== expectedSessionId) || (expectedExerciseId && current.currentExercise.id !== expectedExerciseId)) return;
    cancelAutoAdvance();
    if (current.completedAt !== null) {
      resultVisibleRef.current = true;
      setResultVisible(true);
      return;
    }
    const next = makeExercise(current.currentExercise.index + 1, current.currentExercise.note);
    updateSession(advanceSession(current, next));
    setSubmittedAnswer(null);
    sessionStartRef.current = performance.now();
    setElapsedMs(0);
  }, [makeExercise, updateSession]);

  const cancelAutoAdvance = useAutoAdvance({
    sessionId: session?.sessionId,
    exerciseId: currentExercise?.id,
    answered: Boolean(session?.hasAnsweredCurrent),
    active: Boolean(session && !resultVisible),
    enabled: setup.autoAdvance || timedOut,
    onAdvance: nextExercise,
  });

  function stopSession() {
    const current = sessionRef.current;
    if (current) showResult({ ...current, completedAt: current.completedAt ?? Date.now() });
  }

  function returnToSetup() {
    cancelAutoAdvance();
    updateSession(null);
    resultVisibleRef.current = false;
    setResultVisible(false);
    setSubmittedAnswer(null);
    setElapsedMs(0);
  }

  useEffect(() => {
    savePracticePreferences({ ...readPracticePreferences(), autoAdvance: setup.autoAdvance });
  }, [setup.autoAdvance]);

  useEffect(() => {
    if (!session || complete || session.hasAnsweredCurrent) return;
    const tick = () => {
      const current = sessionRef.current;
      if (!current || current.sessionId !== session.sessionId || current.currentExercise.id !== session.currentExercise.id || current.hasAnsweredCurrent || current.completedAt !== null) return;
      const value = performance.now();
      const elapsed = Math.max(0, value - sessionStartRef.current);
      setElapsedMs(elapsed);
      if (timeLimit !== null && elapsed >= timeLimit * 1000) {
        rememberAnswer(current.currentExercise, null, false);
        record(submitSessionAnswer(current, false, timeLimit * 1000, 10, Date.now()));
      }
    };
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [session?.sessionId, session?.currentExercise.id, session?.hasAnsweredCurrent, session?.completedAt, complete, timeLimit]);

  useEffect(() => {
    if (!session || session.completedAt === null || savedSessionRef.current === session.sessionId) return;
    const result = toTrainingResult(session);
    if (!result) return;
    savedSessionRef.current = session.sessionId;
    const done = recentAnswers.current.length;
    if (!done) return;
    void memberOwner.current.then(owner => {
      const current = accountState();
      if (!owner && current.status === "ready" && !current.user) recordCompletedResult(result);
    });
    void savePractice({
      id: result.sessionId, module: "note-reading", mode: result.mode, level: String(examLevel),
      startedAt: result.startedAt, completedAt: result.completedAt,
      status: done < total ? "ended-early" : "completed",
      total, answered: result.totalQuestions,
      correct: result.correctAnswers, skipped: done - result.totalQuestions, score: result.totalQuestions ? result.accuracy : null,
      scoringVersion: "note-accuracy-v1", configuration: { ...setup, learningMode: "practice", curriculumVersion: NOTE_CURRICULUM_VERSION, speedLimitSeconds: timeLimit },
      details: { points: result.totalScore, averageResponseTimeMs: result.averageResponseTimeMs, recentAnswers: recentAnswers.current.slice(-100) },
    }, memberOwner.current);
  }, [session?.completedAt, session?.sessionId, session?.questionsAnswered, session?.correctAnswers]);

  useEffect(() => {
    if (!session || session.hasAnsweredCurrent || complete || setup.answerMethod !== "multiple-choice") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || !(event.key >= "1" && event.key <= "7")) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      event.preventDefault();
      chooseMultipleChoice(NOTE_LETTERS[Number(event.key) - 1]);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session?.sessionId, session?.currentExercise.id, session?.hasAnsweredCurrent, complete, setup.answerMethod, currentNote]);

  useEffect(() => {
    const selector = !session ? "h1" : complete ? "#practice-result-title" : session.hasAnsweredCurrent ? "[data-practice-next]" : setup.answerMethod === "piano" ? ".piano-scroll" : ".note-answer";
    mainRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }, [session?.sessionId, session?.currentExercise.id, session?.hasAnsweredCurrent, complete, setup.answerMethod]);

  return (
    <TrainingModuleFrame
      moduleId={noteReadingModule.id}
      title="Đọc nốt nhạc"
      description="Nhận diện nốt trên khuông nhạc với khóa Sol và khóa Fa."
      stage={!session ? "setup" : complete ? "result" : "practice"}
      mainRef={mainRef}
      actions={session && !complete && (
        <div className="training-heading-actions">
          <button type="button" className="training-secondary" onClick={returnToSetup}>Về thiết lập</button>
        </div>
      )}
    >
        {!session ? (
          <>
            <LearningSetup resume={scoredResume} exam="note-reading" onPracticeStart={() => startSession()}
              settings={{ level: examLevel === MIXED_LEVEL ? 1 : examLevel, configuration: { answerMethod: setup.answerMethod, speedLimitSeconds: timeLimit, autoAdvance: setup.autoAdvance } }}>
              {actions => <ExerciseSetup value={setup} onChange={setSetup} level={examLevel} setLevel={setExamLevel} levels={exams["note-reading"].levels} actions={actions} />}
            </LearningSetup>
          </>
        ) : complete ? (
          <>
            <XPResultView />
            <PracticeResults name="Note Reading" level={examLevel} total={total} correct={session.correctAnswers}
              incorrect={session.incorrectAnswers} skipped={skipped}
              rows={recentAnswers.current.map(r => ({
                number: r.index, answer: r.note, choice: r.answer ?? (r.skipped ? null : "Hết giờ"),
                status: r.skipped ? "skipped" : r.correct ? "correct" : "incorrect", explanation: r.explanation,
              }))}
              onReplay={() => startSession(true)} onNew={() => startSession()} onSetup={returnToSetup} />
          </>
        ) : currentExercise && currentNote ? (
          <>
            <ModeStatus mode="practice" />
            <section className="practice-panel note-practice" aria-label="Bài luyện đọc nốt">
              <PracticeProgress name="Note Reading" level={examLevel} sourceLevel={levelOfNote(currentNote)}
                number={currentExercise.index} total={total} done={recentAnswers.current.length} correct={session.correctAnswers}
                aside={remainingMs !== null && <span className="practice-timer">{`Còn ${Math.ceil(remainingMs / 1000)} giây`}</span>} />
              <h2 className="practice-question">Nốt nào đang ở trên khuông nhạc?</h2>
              <div className="practice-stage">
                <VexFlowStaff note={currentNote} revealAnswer={Boolean(resultLabel)} feedback={resultLabel} />
              </div>
              {setup.answerMethod === "multiple-choice" ? (
                <div className="note-answer-grid" role="group" aria-label="Chọn một trong bảy nốt tự nhiên">
                  {NOTE_LETTERS.map((letter, index) => <button key={letter} type="button" className={`note-answer ${session.hasAnsweredCurrent && letter === currentNote.letter ? "answer-is-correct" : ""} ${session.hasAnsweredCurrent && session.lastAnswerCorrect === false && submittedAnswer?.letter === letter ? "answer-selected-wrong" : ""}`} onClick={() => chooseMultipleChoice(letter)} disabled={session.hasAnsweredCurrent} aria-label={`${NOTE_SOLFEGE[letter]} (${letter})`}><span className="answer-number">{index + 1}</span><strong>{NOTE_SOLFEGE[letter]}</strong>{session.hasAnsweredCurrent && letter === currentNote.letter && <Check size={17} />}</button>)}
                </div>
              ) : <VirtualPiano target={currentNote} disabled={session.hasAnsweredCurrent} lastAnswer={submittedAnswer} lastAnswerCorrect={session.lastAnswerCorrect} onAnswer={submitAnswer} />}
              {session.hasAnsweredCurrent && (
                <PracticeFeedback correct={!!session.lastAnswerCorrect} title={timedOut ? "Hết giờ" : undefined}
                  answer={`${NOTE_SOLFEGE[currentNote.letter]} (${currentNote.letter}${currentNote.octave})`}
                  explanation={`${describePosition(currentNote)}: ${NOTE_SOLFEGE[currentNote.letter]} (${currentNote.letter}${currentNote.octave}).`}
                  auto={setup.autoAdvance || timedOut} last={last} />
              )}
              <PracticeActions answered={session.hasAnsweredCurrent} last={last}
                onNext={() => nextExercise()} onSkip={skipQuestion} onFinish={stopSession} />
            </section>
          </>
        ) : null}
    </TrainingModuleFrame>
  );
}
