import { lessonStorageKey, type LessonMetadata } from "./lesson-definition";
import { createProgressJournal } from "./progress-storage";

export type QuizResult = {
  bookId: string;
  chapterId: string;
  quizId: string;
  lessonId: string;
  quizVersion: number;
  latestScore: number;
  bestScore: number;
  passed: boolean;
  lastAttemptAt: string;
  latestAnswers: number[];
};

export function createReviewQuizStore(
  lesson: LessonMetadata,
  scope = "legacy",
  access: () => Storage = () => localStorage,
  persistent = true
) {
  if (lesson.completionPolicy.type === "all-pages") {
    return {
      read: () => ({ result: null, saved: true }),
      submit: (_answers: number[]) => {},
    };
  }
  const {
    id: quizId,
    version: quizVersion,
    passingScore,
    questions,
  } = lesson.completionPolicy.quiz;
  const key =
    lessonStorageKey(lesson) +
    ":" +
    encodeURIComponent(quizId) +
    ":v" +
    quizVersion;
  function score(answers: number[]) {
    return questions.filter(
      (question, index) => answers[index] === question.correct
    ).length;
  }

  function validAnswers(value: unknown): value is number[] {
    return (
      Array.isArray(value) &&
      value.length === questions.length &&
      value.every(
        (answer, index) =>
          Number.isInteger(answer) &&
          answer >= 0 &&
          answer < questions[index].choices.length
      )
    );
  }

  const journal = createProgressJournal(
    key + ":ops-v1:" + scope + ":",
    change =>
      change.target === "latest"
        ? change.priority === 0 && validAnswers(change.value)
        : change.target === "best" &&
          Number.isInteger(change.priority) &&
          change.priority >= 0 &&
          change.priority <= questions.length &&
          change.value === change.priority,
    access,
    persistent
  );

  let lastLegacy: QuizResult | null = null;

  function legacy() {
    if (
      lesson.storageCompatibility !== "pa-10a" ||
      scope !== "legacy" ||
      !persistent
    )
      return { result: null, saved: true };
    try {
      lastLegacy = parseLegacy(access().getItem(key));
      return { result: lastLegacy, saved: true };
    } catch {
      return { result: lastLegacy, saved: false };
    }
  }

  function parseLegacy(raw: string | null): QuizResult | null {
    try {
      const value = JSON.parse(raw ?? "null");
      if (
        value?.lessonId !== lesson.id ||
        value.quizVersion !== quizVersion ||
        !validAnswers(value.latestAnswers) ||
        value.latestScore !== score(value.latestAnswers) ||
        !Number.isInteger(value.bestScore) ||
        value.bestScore < value.latestScore ||
        value.bestScore > questions.length ||
        value.passed !== value.bestScore >= passingScore ||
        !Number.isFinite(Date.parse(value.lastAttemptAt))
      )
        return null;
      return {
        ...value,
        bookId: lesson.bookId,
        chapterId: lesson.chapterId,
        quizId,
      };
    } catch {
      return null;
    }
  }

  return {
    read() {
      const { registers, saved } = journal.read();
      const { result: previous, saved: legacySaved } = legacy();
      const latest = registers.get("latest");
      const best = registers.get("best");
      let result = previous;
      if (latest && validAnswers(latest.value)) {
        const latestScore = score(latest.value);
        const bestScore = Math.max(
          latestScore,
          previous?.bestScore ?? 0,
          best?.priority ?? 0
        );
        result = {
          bookId: lesson.bookId,
          chapterId: lesson.chapterId,
          lessonId: lesson.id,
          quizId,
          quizVersion,
          latestScore,
          bestScore,
          passed: bestScore >= passingScore,
          lastAttemptAt: new Date(latest.operation.time).toISOString(),
          latestAnswers: latest.value,
        };
      }
      return { result, saved: saved && legacySaved };
    },
    submit(answers: number[]) {
      if (!validAnswers(answers)) return;
      const best = Math.max(score(answers), legacy().result?.bestScore ?? 0);
      journal.append([
        { target: "latest", priority: 0, value: answers },
        { target: "best", priority: best, value: best },
      ]);
    },
  };
}
