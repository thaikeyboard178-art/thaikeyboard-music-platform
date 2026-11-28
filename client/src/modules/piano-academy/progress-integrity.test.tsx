// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import AcademyHome, { AcademyHomeContent } from "./academy-home";
import { createAcademyStores } from "./academy-storage";
import { getLessonCompletionStatus, lesson } from "./lesson-progress";
import { questions } from "./review-quiz";
import { firstLessonPath } from "./paths";

const key = "thaikeyboard:piano-academy:piano-course-book-1:lesson-01";
const answers = (points: number) =>
  questions.map((q, i) =>
    i < points ? q.correct : (q.correct + 1) % q.choices.length
  );

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

test("two stale clients marking different pages preserve both marks", () => {
  const tabA = createAcademyStores().progress;
  const tabB = createAcademyStores().progress;
  tabA.read();
  tabB.read();
  tabA.mark("page-05", true);
  tabB.mark("page-02", true);
  expect(tabA.read().pages["page-05"]?.status).toBe("completed");
  expect(tabB.read().pages["page-02"]?.status).toBe("completed");
  expect(tabA.read()).toEqual(tabB.read());
});

test("Home keeps learning available at 8/8 until the quiz passes and syncs across edits", () => {
  const stores = createAcademyStores();
  for (const page of lesson.pages) stores.progress.mark(page.id, true);
  render(<AcademyHomeContent />);
  expect(screen.queryByText("Đã hoàn thành")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(firstLessonPath + "?review=quiz");
  act(() => stores.quiz.submit(answers(7)));
  expect(screen.getByText("Đã hoàn thành")).toBeTruthy();
  act(() => {
    stores.quiz.submit(answers(6));
    stores.progress.mark("page-05", false);
  });
  expect(screen.queryByText("Đã hoàn thành")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(firstLessonPath + "?resume=1");
  act(() => stores.progress.mark("page-05", true));
  expect(screen.getByText("Đã hoàn thành")).toBeTruthy();
});

test.each([
  [8, 7, "completed"],
  [8, null, "quiz-required"],
  [8, 6, "quiz-required"],
  [7, 7, "in-progress"],
  [7, null, "in-progress"],
  [0, null, "not-started"],
])("computes %i pages and quiz score %s as %s", (count, points, expected) => {
  const stores = createAcademyStores();
  for (const page of lesson.pages.slice(0, count))
    stores.progress.mark(page.id, true);
  if (points !== null) stores.quiz.submit(answers(points));
  expect(
    getLessonCompletionStatus(stores.progress.read(), stores.quiz.read().result)
  ).toBe(expected);
});

test("projects old quiz scores repeatedly, keeps the original result and never accepts a different quiz version", () => {
  const prior = JSON.stringify({
    lessonId: lesson.id,
    quizVersion: 1,
    latestScore: 6,
    bestScore: 8,
    passed: true,
    latestAnswers: answers(6),
    lastAttemptAt: "2026-11-28T00:00:00.000Z",
  });
  localStorage.setItem(key + ":final-quiz:v1", prior);
  localStorage.setItem(
    key + ":final-quiz:v0",
    prior.replace('"quizVersion":1', '"quizVersion":0')
  );
  const store = createAcademyStores().quiz;
  expect(store.read().result).toMatchObject({
    latestScore: 6,
    bestScore: 8,
    passed: true,
  });
  store.submit(answers(5));
  expect(createAcademyStores().quiz.read().result).toMatchObject({
    latestScore: 5,
    bestScore: 8,
    passed: true,
  });
  expect(localStorage.getItem(key + ":final-quiz:v1")).toBe(prior);
  localStorage.removeItem(key + ":final-quiz:v1");
  expect(createAcademyStores().quiz.read().result?.bestScore).toBe(8);
  expect(localStorage.getItem(key + ":final-quiz:v0")).toContain(
    '"quizVersion":0'
  );
});

test("verified accounts switch scopes without adopting anyone else's local legacy history", async () => {
  const local = createAcademyStores();
  for (const page of lesson.pages) local.progress.mark(page.id, true);
  local.quiz.submit(answers(8));
  const accountA = createAcademyStores("account:user-A");
  accountA.progress.visit("page-05");
  accountA.progress.mark("page-05", true);
  let user: { id: string } | null = { id: "user-A" };
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ user }), {
          headers: { "Content-Type": "application/json" },
        })
    )
  );
  const view = render(<AcademyHome />);
  expect(await screen.findByText(/Đã học xong 1\/8/)).toBeTruthy();
  expect(createAcademyStores("account:user-A").quiz.read().result).toBeNull();
  user = { id: "user-B" };
  act(() => window.dispatchEvent(new Event("focus")));
  expect(await screen.findByRole("link", { name: "Bắt đầu học" })).toBeTruthy();
  view.unmount();
  render(<AcademyHome />);
  expect(await screen.findByRole("link", { name: "Bắt đầu học" })).toBeTruthy();
  expect(createAcademyStores("account:user-B").progress.read().pages).toEqual(
    {}
  );
  user = null;
  act(() => window.dispatchEvent(new Event("focus")));
  await waitFor(() => expect(screen.getByText("Đã hoàn thành")).toBeTruthy());
  expect(local.quiz.read().result?.passed).toBe(true);
});
