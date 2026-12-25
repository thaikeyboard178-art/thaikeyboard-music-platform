import { PracticeActions, PracticeCountSelector, PracticeFeedback, PracticeOptions, PracticeProgress, PracticeResults } from "@/features/training/PracticeView";
import { LevelSelector, QuestionCount, SettingsLayout, SettingsToggle, StartButton } from "@/features/settings/Settings";
import { LearningSetup, ModeStatus, XPResultView } from "@/features/scoring/LearningMode";
import { capturePracticeOwner, savePractice } from "@/features/member/savePractice";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { RhythmQuizNotation, RhythmQuizPrompt, RhythmQuizPhraseStaff } from "../quiz/RhythmQuizNotation";
import {
  createQuizRun,
  DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT,
  getAvailableQuizQuestionCount,
  QUIZ_TRACKS,
  RHYTHM_QUIZ_QUESTION_COUNTS,
  type QuizQuestion,
  type QuizTrack,
} from "../quiz/questionBank";
import {
  advanceRhythmQuizSession,
  createRhythmQuizSession,
  finishRhythmQuizSession,
  skipRhythmQuizQuestion,
  submitRhythmQuizAnswer,
  type RhythmQuizSession,
} from "../quiz/session";
import "../quiz/rhythm-quiz.css";

export type RhythmQuizScreenState =
  | "select"
  | "quiz"
  | "summary"
  | "technical-error";

import { AUTO_ADVANCE_DELAY_MS } from "@/features/training/useAutoAdvance";

type RhythmQuizScreenProps = {
  resumeConfiguration?: Record<string, unknown> | null;
  screen?: RhythmQuizScreenState;
  onScreenChange?: (screen: RhythmQuizScreenState) => void;
};

export default function RhythmQuizScreen({
  resumeConfiguration,
  screen: controlledScreen,
  onScreenChange,
}: RhythmQuizScreenProps) {
  const [selectedTrack, setSelectedTrack] = useState<QuizTrack>(1);
  const [selectedQuestionCount, setSelectedQuestionCount] =
    useState<number>(DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT);
  const [autoNext, setAutoNext] = useState(true);
  const [localScreen, setLocalScreen] =
    useState<RhythmQuizScreenState>("select");
  const screen = controlledScreen ?? localScreen;
  const setScreen = useCallback(
    (nextScreen: RhythmQuizScreenState) => {
      if (onScreenChange) onScreenChange(nextScreen);
      else setLocalScreen(nextScreen);
    },
    [onScreenChange]
  );
  const [session, setSession] = useState<RhythmQuizSession | null>(null);
  const [questions, setQuestions] = useState<readonly QuizQuestion[]>([]);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [runNumber, setRunNumber] = useState(0);
  const [technicalError, setTechnicalError] = useState<string | null>(null);
  const memberOwner = useRef<Promise<string | null>>(Promise.resolve(null));
  const memberId = useRef<string | null>(null);
  const answers = useRef<Record<string, string>>({});
  useEffect(() => {
    if (!resumeConfiguration) return;
    if (resumeConfiguration.learningMode === "scored") return;
    const track = QUIZ_TRACKS.find(item => item.id === resumeConfiguration.track)?.id;
    const count = resumeConfiguration.questionCount;
    if (track === undefined || typeof count !== "number" || !Number.isInteger(count) ||
        !(RHYTHM_QUIZ_QUESTION_COUNTS.some(n => n === count) || count === getAvailableQuizQuestionCount(track)) ||
        count <= 0 || count > getAvailableQuizQuestionCount(track)) return;
    setSelectedTrack(track);
    setSelectedQuestionCount(count);
    if (typeof resumeConfiguration.autoNext === "boolean") setAutoNext(resumeConfiguration.autoNext);
  }, [resumeConfiguration]);
  const questionStartedAt = useRef(Date.now());
  const skipLockRef = useRef(false);
  const advanceLockRef = useRef<string | null>(null);

  React.useEffect(() => {
    skipLockRef.current = false;
  }, [session]);

  const startRun = useCallback(
    (
      track = selectedTrack,
      nextRun = runNumber + 1,
      questionCount: number = selectedQuestionCount,
      replay?: readonly QuizQuestion[]
    ) => {
      const deck = replay ?? createQuizRun(track, undefined, questionCount);
      setSelectedTrack(track);
      memberOwner.current = capturePracticeOwner();
      memberId.current = crypto.randomUUID();
      answers.current = {};
      setQuestions(deck);
      setSession(createRhythmQuizSession(track, deck, nextRun));
      setSelectedOptionId(null);
      advanceLockRef.current = null;
      setRunNumber(nextRun);
      setTechnicalError(null);
      questionStartedAt.current = Date.now();
      setScreen("quiz");
    },
    [runNumber, selectedQuestionCount, selectedTrack, setScreen]
  );

  const onNotationFailure = useCallback(
    (message: string) => {
      setTechnicalError(message);
      setScreen("technical-error");
      // Rendering errors terminate the attempt without submitting a learner answer.
    },
    [setScreen]
  );

  const chooseAnswer = (optionId: string) => {
    if (!session || selectedOptionId !== null || session.hasAnsweredCurrent)
      return;
    answers.current[session.currentExercise.id] = optionId;
    setSelectedOptionId(optionId);
    setSession(
      submitRhythmQuizAnswer(
        session,
        { questionId: session.currentExercise.id, optionId },
        Date.now() - questionStartedAt.current
      )
    );
  };

  const advance = useCallback(() => {
    if (!session?.hasAnsweredCurrent) return;
    const answeredQuestionId = session.currentExercise.id;
    if (advanceLockRef.current === answeredQuestionId) return;
    advanceLockRef.current = answeredQuestionId;
    if (session.completedAt !== null) {
      setScreen("summary");
      return;
    }
    const nextQuestion = questions[session.seenQuestionIds.length];
    if (!nextQuestion) {
      advanceLockRef.current = null;
      setScreen("technical-error");
      setTechnicalError(
        "Không tìm thấy câu tiếp theo; lượt Quiz chưa được hoàn tất hoặc tính sai."
      );
      return;
    }
    const advanced = advanceRhythmQuizSession(session, nextQuestion);
    if (advanced === session) {
      advanceLockRef.current = null;
      setScreen("technical-error");
      setTechnicalError("Không thể chuyển sang câu Quiz kế tiếp an toàn.");
      return;
    }
    setSession(advanced);
    setSelectedOptionId(null);
    questionStartedAt.current = Date.now();
  }, [questions, session, setScreen]);

  useEffect(() => {
    if (!autoNext || screen !== "quiz" || !session?.hasAnsweredCurrent) return;
    const timer = window.setTimeout(
      advance,
      AUTO_ADVANCE_DELAY_MS
    );
    return () => window.clearTimeout(timer);
  }, [autoNext, advance, screen, session]);

  const skipQuestion = () => {
    if (!session || skipLockRef.current || selectedOptionId !== null) return;
    skipLockRef.current = true;
    const currentIndex = session.runQuestionIds.indexOf(
      session.currentExercise.id
    );
    const nextQuestion = questions[currentIndex + 1] ?? null;
    const skipped = skipRhythmQuizQuestion(session, nextQuestion, Date.now());
    if (skipped === session) {
      skipLockRef.current = false;
      setTechnicalError("Không thể bỏ qua câu hiện tại một cách an toàn.");
      setScreen("technical-error");
      return;
    }
    setSession(skipped);
    setSelectedOptionId(null);
    if (skipped.completedAt !== null) setScreen("summary");
    else questionStartedAt.current = Date.now();
  };

  function finishRun() {
    if (!session || session.completedAt !== null) return;
    setSession(finishRhythmQuizSession(session));
    setScreen("summary");
  }

  function persistQuiz(current: RhythmQuizSession, status: "completed" | "ended-early") {
    if (!memberId.current) return;
    const id = memberId.current;
    memberId.current = null;
    const seen = new Set(current.seenQuestionIds);
    void savePractice({
      id, module: "rhythm-training", mode: "rhythm-quiz", level: String(selectedTrack),
      startedAt: current.startedAt, completedAt: current.completedAt ?? Date.now(), status,
      total: current.runQuestionIds.length, answered: current.questionsAnswered,
      correct: current.correctAnswers, skipped: current.skippedQuestionIds.length,
      score: current.questionsAnswered ? current.accuracy : null, scoringVersion: "rhythm-quiz-accuracy-v1",
      configuration: { rhythmLevelOrder: 2, learningMode: "practice", track: selectedTrack, questionCount: current.runQuestionIds.length, autoNext },
      details: {
        points: current.totalScore,
        answers: questions.filter(q => seen.has(q.id)).map(q => ({
          id: q.id, prompt: q.prompt, answer: q.options.find(o => o.id === q.correctOptionId)?.label,
          choice: q.options.find(o => o.id === answers.current[q.id])?.label ?? null,
          skipped: current.skippedQuestionIds.includes(q.id),
        })),
      },
    }, memberOwner.current);
  }
  useEffect(() => {
    if (!session || session.completedAt === null) return;
    const done = session.questionsAnswered + session.skippedQuestionIds.length;
    if (done) persistQuiz(session, done === session.runQuestionIds.length ? "completed" : "ended-early");
  }, [session]);
  const currentQuestion = session?.currentExercise ?? null;
  const availableQuestionCount = getAvailableQuizQuestionCount(selectedTrack);
  const questionCountAvailable =
    selectedQuestionCount > 0 && availableQuestionCount >= selectedQuestionCount;
  const processedQuestionCount = session
    ? session.questionsAnswered + session.skippedQuestionIds.length
    : 0;
  const last = session ? session.seenQuestionIds.length === session.runQuestionIds.length : false;

  return (
    <div className="rhythm-quiz-app">
          {screen === "select" && (
            <LearningSetup exam="rhythm-quiz" onPracticeStart={() => startRun()}
              settings={{ level: typeof selectedTrack === "number" ? selectedTrack : 0,
                configuration: { track: typeof selectedTrack === "number" ? selectedTrack : 1, questionCount: 10, autoAdvance: autoNext } }}
              resume={resumeConfiguration?.learningMode === "scored" ? { exam: resumeConfiguration.exam, level: Number(resumeConfiguration.level) } : undefined}>
              {actions => <SettingsLayout label="Thiết lập trắc nghiệm tiết tấu">
                <h2>Trắc nghiệm tiết tấu</h2>
                <LevelSelector label="Level" value={selectedTrack}
                  options={QUIZ_TRACKS.filter(track => !actions.scored || typeof track.id === "number")
                    .map(track => ({ value: track.id, label: track.title, description: track.description }))}
                  onChange={track => {
                    setSelectedTrack(track);
                    if (actions.scored) return;
                    const available = getAvailableQuizQuestionCount(track);
                    setSelectedQuestionCount(previous => {
                      if (previous >= 5 && previous <= available) return previous;
                      if (available < 5) return available;
                      return available >= DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT ? DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT : 5;
                    });
                  }} />
                {actions.scored && typeof selectedTrack !== "number" && <p>Chọn Level 1–6 để chấm điểm. Hỗn hợp dành cho Luyện tập.</p>}
                <SettingsToggle label="Tự động chuyển câu tiếp theo" checked={autoNext} onChange={setAutoNext} />
                <QuestionCount scored={actions.scored}>
                  <PracticeCountSelector value={selectedQuestionCount} onChange={setSelectedQuestionCount} />
                </QuestionCount>
                <StartButton actions={actions} disabled={!actions.scored && !questionCountAvailable} />
              </SettingsLayout>}
            </LearningSetup>
          )}

          {screen === "quiz" && session && currentQuestion && <ModeStatus mode="practice" />}
          {screen === "quiz" && session && currentQuestion && (
            <section
              className="practice-panel"
              aria-labelledby="rhythm-quiz-question"
              aria-live="polite"
              data-question-id={currentQuestion.id}
              data-question-track={String(currentQuestion.track)}
            >
              <PracticeProgress name="Trắc nghiệm tiết tấu" level={selectedTrack} sourceLevel={currentQuestion.track}
                number={session.runQuestionIds.indexOf(currentQuestion.id) + 1} total={questions.length}
                done={processedQuestionCount} correct={session.correctAnswers} />
              <h2 id="rhythm-quiz-question" className="practice-question">
                <RhythmQuizPrompt prompt={currentQuestion.prompt} />
              </h2>
              {!currentQuestion.notation && <RhythmQuizPhraseStaff prompt={currentQuestion.prompt} onRenderError={onNotationFailure} />}
              {currentQuestion.notation && (
                <RhythmQuizNotation
                  notation={currentQuestion.notation}
                  onRenderError={onNotationFailure}
                />
              )}
              <PracticeOptions options={currentQuestion.options} chosenId={selectedOptionId}
                correctId={currentQuestion.correctOptionId} answered={selectedOptionId !== null} onChoose={chooseAnswer} />
              {session.hasAnsweredCurrent && (
                <PracticeFeedback correct={!!session.lastAnswerCorrect} auto={autoNext} last={last}
                  answer={currentQuestion.options.find(option => option.id === currentQuestion.correctOptionId)!.label}
                  explanation={currentQuestion.explanation} />
              )}
              <PracticeActions answered={session.hasAnsweredCurrent} last={last}
                onNext={advance} onSkip={skipQuestion} onFinish={finishRun} />
            </section>
          )}

          {screen === "summary" && <XPResultView />}
          {screen === "summary" && session && (
            <PracticeResults name="Trắc nghiệm tiết tấu" level={selectedTrack}
              total={session.runQuestionIds.length} correct={session.correctAnswers}
              incorrect={session.incorrectAnswers} skipped={session.skippedQuestionIds.length}
              rows={questions.filter(q => session.seenQuestionIds.includes(q.id)).map(q => {
                const choiceId = answers.current[q.id];
                return {
                  prompt: q.prompt, explanation: q.explanation,
                  answer: q.options.find(o => o.id === q.correctOptionId)?.label,
                  choice: q.options.find(o => o.id === choiceId)?.label,
                  status: session.skippedQuestionIds.includes(q.id) ? "skipped"
                    : !choiceId ? "unanswered"
                    : choiceId === q.correctOptionId ? "correct" : "incorrect",
                };
              })}
              onReplay={() => startRun(selectedTrack, runNumber + 1, questions.length, questions)}
              onNew={() => startRun(selectedTrack, runNumber + 1)}
              onSetup={() => setScreen("select")} />
          )}

          {screen === "technical-error" && (
            <section className="rhythm-quiz-technical" role="alert">
              <h1 className="rhythm-quiz-heading">
                Không thể hiển thị câu hỏi
              </h1>
              <p>
                Lỗi dựng khuông nhạc là lỗi kỹ thuật; câu này không bị chấm sai
                và lượt chưa tạo tổng kết.
              </p>
              {technicalError && (
                <p>
                  <small>{technicalError}</small>
                </p>
              )}
              <div className="rhythm-quiz-action-row">
                <button
                  type="button"
                  className="rhythm-quiz-primary"
                  onClick={() => startRun(selectedTrack, runNumber + 1)}
                >
                  Thử lại
                </button>
                <button
                  type="button"
                  className="rhythm-quiz-secondary"
                  onClick={() => setScreen("select")}
                >
                  Về thiết lập
                </button>
              </div>
            </section>
          )}
    </div>
  );
}
