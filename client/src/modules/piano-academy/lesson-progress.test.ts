// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { createLessonProgressStore } from "./lesson-progress";
import { lessonOne as lesson } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { createReviewQuizStore } from "./review-quiz";
import { lessonOneQuiz } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/quiz";
const { questions } = lessonOneQuiz;

const bookId = "progress-book";
const lessonId = "progress-lesson";
const definition = {
  id: lessonId,
  bookId,
  chapterId: "chapter-01",
  storageCompatibility: "pa-10a" as const,
  pages: ["one", "two", "three", "four", "pending"].map((id, index) => ({
    pageNumber: index + 1,
    title: id,
    text: "",
    id,
    status: id === "pending" ? ("pending" as const) : ("available" as const),
  })),
};
const open = (access?: () => Storage) =>
  createLessonProgressStore(definition, "legacy", access);
const key = `thaikeyboard:piano-academy:${bookId}:${lessonId}`;
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

test("forward navigation, skip, review, backward and explicit marks retain their distinct meanings", () => {
  const store = open();
  store.visit("one");
  store.navigate("one", "two");
  store.navigate("two", "four");
  expect(
    Object.fromEntries(
      Object.entries(store.read().pages).map(([id, record]) => [
        id,
        record.status,
      ])
    )
  ).toEqual({
    one: "completed",
    two: "completed",
    three: "skipped",
    four: "in_progress",
  });
  expect(store.nextPage(store.read())).toBe("three");
  store.navigate("four", "three");
  store.navigate("three", "two");
  store.navigate("three", "four");
  expect(store.read().pages.three.status).toBe("skipped");
  store.mark("three", true);
  store.mark("two", false);
  store.navigate("one", "four");
  store.navigate("two", "four");
  store.navigate("four", "pending");
  expect(open().read().pages.two).toMatchObject({
    status: "in_progress",
    source: "manual",
  });
  expect(store.read().pages.three.status).toBe("completed");
  expect(store.read().pages.pending).toBeUndefined();
  store.mark("two", true);
  store.visit("one");
  expect(store.completedCount(store.read())).toBe(4);
});

function interleave(action: () => void, onSet?: (value: string) => void) {
  let ran = false;
  return new Proxy(localStorage, {
    get(target, name) {
      if (name === "setItem")
        return (key: string, value: string) => {
          onSet?.(value);
          if (!ran) {
            ran = true;
            action();
          }
          target.setItem(key, value);
        };
      const value = Reflect.get(target, name, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

test("writes that interleave before either operation is visible keep independent pages, skips and manual unmarks", () => {
  const tabB = open();
  const tabA = open(() => interleaved);
  const interleaved = interleave(() => tabB.mark("two", true));
  tabA.mark("four", true);
  expect(open().read().pages).toMatchObject({
    two: { status: "completed" },
    four: { status: "completed" },
  });

  const navigatesOnWrite = interleave(() => tabB.navigate("two", "four"));
  open(() => navigatesOnWrite).mark("four", false);
  expect(open().read().pages).toMatchObject({
    three: { status: "skipped" },
    four: { status: "in_progress", source: "manual" },
  });
  expect(tabA.read()).toEqual(tabB.read());

  const completesOnWrite = interleave(() => tabB.mark("four", true));
  open(() => completesOnWrite).navigate("one", "three");
  expect(open().read().pages).toMatchObject({
    four: { status: "completed" },
    three: { status: "skipped" },
  });
});

test("same-page writes with equal timestamps resolve by operation ID and repeated edits compact", () => {
  vi.spyOn(Date, "now").mockReturnValue(5000);
  const operations: Array<{
    id: string;
    time: number;
    changes: { value: string }[];
  }> = [];
  const observe = (value: string) => operations.push(JSON.parse(value));
  const tabB = open(() => interleave(() => {}, observe));
  const storage = interleave(() => tabB.mark("two", false), observe);
  const tabA = open(() => storage);
  tabA.mark("two", true);
  expect(operations[0].time).toBe(operations[1].time);
  const winner =
    operations[0].id > operations[1].id ? operations[0] : operations[1];
  expect(tabA.read().pages.two.status).toBe(winner.changes[0].value);
  expect(tabA.read()).toEqual(open().read());
  for (let i = 0; i < 50; i++) tabA.mark("two", i % 2 === 0);
  expect(
    Object.keys(localStorage).filter(key => key.includes(":progress:"))
  ).toHaveLength(1);
  expect(tabB.read().pages.two).toMatchObject({
    status: "in_progress",
    source: "manual",
  });
});

test.each([
  [1, { resumePageId: "two", completedPages: ["one"] }, {}],
  [
    2,
    {
      bookId,
      lastVisitedPageId: "two",
      completedPageIds: ["two", "removed"],
      passedExercisePageIds: ["one"],
    },
    { two: { status: "completed", source: "legacy" } },
  ],
  [
    3,
    {
      bookId,
      lastVisitedPageId: "two",
      pages: {
        two: { status: "completed" },
        three: { status: "skipped" },
        four: { status: "in_progress", source: "manual" },
        removed: { status: "completed" },
      },
      passedExercisePageIds: ["one"],
    },
    {
      two: { status: "completed", source: "legacy" },
      three: { status: "skipped" },
      four: { status: "in_progress", source: "manual" },
    },
  ],
])(
  "projects v%i repeatedly, preserves source bytes and ignores removed page IDs",
  (version, payload, pages) => {
    const original = JSON.stringify({ lessonId, ...payload });
    localStorage.setItem(key + ":v" + version, original);
    expect(open().read()).toMatchObject({
      lastVisitedPageId: "two",
      passedExercisePageIds: ["one"],
      pages,
    });
    expect(open().read().pages.removed).toBeUndefined();
    expect(open().read().pages.one).toBeUndefined();
    expect(open().read()).toEqual(open().read());
    const store = open();
    store.mark("two", false);
    store.navigate("two", "four");
    expect(open().read().pages.two).toMatchObject({
      status: "in_progress",
      source: "manual",
    });
    expect(localStorage.getItem(key + ":v" + version)).toBe(original);
  }
);

test("corrupt and incomplete records fall back safely without deletion", () => {
  localStorage.setItem(key + ":v3", "{");
  localStorage.setItem(key + ":v2", JSON.stringify({ bookId, lessonId }));
  localStorage.setItem(
    key + ":v1",
    JSON.stringify({
      lessonId,
      resumePageId: "removed",
      completedPages: ["one", null],
    })
  );
  expect(open().read()).toMatchObject({
    lastVisitedPageId: null,
    passedExercisePageIds: ["one"],
    pages: {},
  });
  expect(localStorage.getItem(key + ":v3")).toBe("{");
});

test("denied storage and a quota failure keep edits in session and never report saved until successful", () => {
  const session = open(() => {
    throw new DOMException("denied", "SecurityError");
  });
  session.mark("two", true);
  expect(session.read()).toMatchObject({
    saved: false,
    pages: { two: { status: "completed" } },
  });
  const broken = interleave(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  const store = open(() => broken);
  store.mark("four", true);
  expect(store.read()).toMatchObject({
    saved: false,
    pages: { four: { status: "completed" } },
  });
  expect(open().read().pages.four).toBeUndefined();
  store.mark("two", true);
  expect(open().read()).toMatchObject({
    saved: true,
    pages: { two: { status: "completed" }, four: { status: "completed" } },
  });
});

function guardedReads(shouldDeny: (key: string) => boolean) {
  return new Proxy(localStorage, {
    get(target, name) {
      if (name === "getItem")
        return (key: string) => {
          if (shouldDeny(key))
            throw new DOMException("denied", "SecurityError");
          return target.getItem(key);
        };
      const value = Reflect.get(target, name, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

test("a failed storage read keeps the last durable progress and retries edits alongside another tab's changes", () => {
  let denied = false;
  const storage = guardedReads(key => denied && key.includes(":progress:"));
  const tab = open(() => storage);
  const otherTab = open();

  otherTab.mark("four", true);
  expect(tab.read()).toMatchObject({
    saved: true,
    pages: { four: { status: "completed" } },
  });
  denied = true;
  expect(tab.read()).toMatchObject({
    saved: false,
    pages: { four: { status: "completed" } },
  });
  tab.mark("two", true);
  expect(tab.read()).toMatchObject({
    saved: false,
    pages: { four: { status: "completed" }, two: { status: "completed" } },
  });
  expect(otherTab.read().pages.two).toBeUndefined();
  otherTab.mark("three", true);

  denied = false;
  expect(tab.read().saved).toBe(false);
  tab.mark("one", true);
  expect(otherTab.read()).toMatchObject({
    saved: true,
    pages: {
      one: { status: "completed" },
      two: { status: "completed" },
      three: { status: "completed" },
      four: { status: "completed" },
    },
  });
  expect(tab.read()).toEqual(otherTab.read());
});

test("a failed legacy read preserves verified page history and quiz PASS while reporting storage unavailable", () => {
  const progressKey = key + ":v3";
  const quizKey =
    "thaikeyboard:piano-academy:piano-course-book-1:lesson-01:final-quiz:v1";
  const latestAnswers = questions.map(question => question.correct);
  const lastAttemptAt = "2026-11-28T00:00:00.000Z";
  localStorage.setItem(
    progressKey,
    JSON.stringify({
      bookId,
      lessonId,
      lastVisitedPageId: "four",
      pages: { four: { status: "completed", updatedAt: lastAttemptAt } },
    })
  );
  localStorage.setItem(
    quizKey,
    JSON.stringify({
      lessonId: lesson.id,
      quizVersion: 1,
      latestScore: 8,
      bestScore: 8,
      passed: true,
      lastAttemptAt,
      latestAnswers,
    })
  );
  let denied = false;
  const storage = guardedReads(
    key => denied && (key === progressKey || key === quizKey)
  );
  const tab = open(() => storage);
  const quiz = createReviewQuizStore(lesson, "legacy", () => storage);
  expect(tab.read()).toMatchObject({
    saved: true,
    lastVisitedPageId: "four",
    pages: { four: { status: "completed" } },
  });
  expect(quiz.read()).toMatchObject({ saved: true, result: { passed: true } });

  denied = true;
  expect(tab.read()).toMatchObject({
    saved: false,
    lastVisitedPageId: "four",
    pages: { four: { status: "completed" } },
  });
  expect(quiz.read()).toMatchObject({ saved: false, result: { passed: true } });
  const secondAttempt = latestAnswers.map((answer, index) =>
    index < 6 ? answer : (answer + 1) % questions[index].choices.length
  );
  quiz.submit(secondAttempt);
  expect(quiz.read()).toMatchObject({
    saved: false,
    result: { passed: true, latestScore: 6, bestScore: 8 },
  });

  denied = false;
  expect(tab.read().saved).toBe(true);
  expect(quiz.read()).toMatchObject({
    saved: true,
    result: { passed: true, latestScore: 6, bestScore: 8 },
  });
  expect(JSON.parse(localStorage.getItem(quizKey)!).latestScore).toBe(8);
});

test("an old tab overwriting the original v3 snapshot cannot erase imported page and exercise history", () => {
  const archived = JSON.stringify({
    bookId,
    lessonId,
    lastVisitedPageId: "two",
    pages: { one: { status: "completed" }, two: { status: "skipped" } },
    passedExercisePageIds: ["one"],
  });
  localStorage.setItem(key + ":v3", archived);
  open().visit("two");
  localStorage.setItem(
    key + ":v3",
    JSON.stringify({ bookId, lessonId, lastVisitedPageId: "four", pages: {} })
  );
  expect(open().read()).toMatchObject({
    lastVisitedPageId: "two",
    passedExercisePageIds: ["one"],
    pages: { one: { status: "completed" }, two: { status: "skipped" } },
  });
});
