// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest";
import { createLessonProgressStore } from "./lesson-progress";

const bookId = "progress-book";
const lessonId = "progress-lesson";
const pages = ["one", "two", "three", "four", "pending"].map(id => ({
  id,
  status: id === "pending" ? "pending" : "available",
}));
const store = createLessonProgressStore(bookId, { id: lessonId, pages });

afterEach(() => localStorage.clear());

test("forward navigation completes the source, skips only unfinished content and preserves history on review", () => {
  let progress = store.visit(store.read(), "one");
  progress = store.navigate(progress, "two");
  progress = store.navigate(progress, "four");
  expect(
    Object.fromEntries(
      Object.entries(progress.pages).map(([id, record]) => [id, record.status])
    )
  ).toEqual({
    one: "completed",
    two: "completed",
    three: "skipped",
    four: "in_progress",
  });
  expect(store.nextPage(progress)).toBe("three");
  progress = store.navigate(progress, "three");
  expect(progress.pages.four.status).toBe("in_progress");
  progress = store.navigate(progress, "four");
  expect(progress.pages.three.status).toBe("completed");
  progress = store.navigate(progress, "pending");
  expect(progress.pages.pending).toBeUndefined();
  expect(store.status(progress)).toBe("waiting");
  expect(store.nextPage(progress)).toBeUndefined();
  progress = store.visit(progress, "one");
  expect(store.completedCount(progress)).toBe(4);
});

test("migrates manual marks without turning exercise passes into completion and keeps an explicit unmark after reload", () => {
  localStorage.setItem(
    `thaikeyboard:piano-academy:${bookId}:${lessonId}:v2`,
    JSON.stringify({
      bookId,
      lessonId,
      lastVisitedPageId: "two",
      completedPageIds: ["two", "pending"],
      passedExercisePageIds: ["one"],
      updatedAt: "2026-11-27T00:00:00.000Z",
    })
  );
  let progress = store.read();
  expect(progress.passedExercisePageIds).toEqual(["one"]);
  expect(store.completedCount(progress)).toBe(1);
  expect(progress.pages.one).toBeUndefined();
  progress = store.mark(progress, "two", false);
  store.write(progress);
  expect(store.visit(store.read(), "two").pages.two.status).toBe("in_progress");
  expect(store.nextPage(store.read())).toBe("one");
});
