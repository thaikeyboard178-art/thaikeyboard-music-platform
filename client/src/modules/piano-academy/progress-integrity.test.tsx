// @vitest-environment jsdom
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import AcademyHome, { AcademyHomeContent } from "./academy-home";
import {
  AcademyStorage,
  createAcademyStores,
  useAcademyStorage,
} from "./academy-storage";
import { getLessonCompletionStatus } from "./lesson-progress";
import { lessonOne as lesson } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { lessonOneQuiz } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/quiz";
const { questions } = lessonOneQuiz;
import { firstLessonPath } from "./paths";
import { lessonPath } from "./paths";
import { lessonTwo } from "./curriculum/piano-course-book-1/chapter-01/lesson-02/content";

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
  const tabA = createAcademyStores(lesson).progress;
  const tabB = createAcademyStores(lesson).progress;
  tabA.read();
  tabB.read();
  tabA.mark("page-05", true);
  tabB.mark("page-02", true);
  expect(tabA.read().pages["page-05"]?.status).toBe("completed");
  expect(tabB.read().pages["page-02"]?.status).toBe("completed");
  expect(tabA.read()).toEqual(tabB.read());
});

test("Home keeps learning available at 8/8 until the quiz passes and syncs across edits", () => {
  const stores = createAcademyStores(lesson);
  for (const page of lesson.pages) stores.progress.mark(page.id, true);
  render(<AcademyHomeContent />);
  expect(screen.queryByText("Đã hoàn thành")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(firstLessonPath + "?review=quiz");
  act(() => stores.quiz.submit(answers(7)));
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(lessonPath(lessonTwo) + "?page=page-01");
  act(() => {
    stores.quiz.submit(answers(6));
    stores.progress.mark("page-05", false);
  });
  expect(screen.queryByText("Đã hoàn thành")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(firstLessonPath + "?page=page-05");
  act(() => stores.progress.mark("page-05", true));
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(lessonPath(lessonTwo) + "?page=page-01");
});

test.each([
  [8, 7, "completed"],
  [8, null, "quiz-required"],
  [8, 6, "quiz-required"],
  [7, 7, "in-progress"],
  [7, null, "in-progress"],
  [0, null, "not-started"],
])("computes %i pages and quiz score %s as %s", (count, points, expected) => {
  const stores = createAcademyStores(lesson);
  for (const page of lesson.pages.slice(0, count))
    stores.progress.mark(page.id, true);
  if (points !== null) stores.quiz.submit(answers(points));
  expect(
    getLessonCompletionStatus(
      lesson,
      stores.progress.read(),
      stores.quiz.read().result
    )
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
  const store = createAcademyStores(lesson).quiz;
  expect(store.read().result).toMatchObject({
    latestScore: 6,
    bestScore: 8,
    passed: true,
  });
  store.submit(answers(5));
  expect(createAcademyStores(lesson).quiz.read().result).toMatchObject({
    latestScore: 5,
    bestScore: 8,
    passed: true,
  });
  expect(localStorage.getItem(key + ":final-quiz:v1")).toBe(prior);
  localStorage.removeItem(key + ":final-quiz:v1");
  expect(createAcademyStores(lesson).quiz.read().result?.bestScore).toBe(8);
  expect(localStorage.getItem(key + ":final-quiz:v0")).toContain(
    '"quizVersion":0'
  );
});

test("verified accounts switch scopes without adopting anyone else's local legacy history", async () => {
  const local = createAcademyStores(lesson);
  for (const page of lesson.pages) local.progress.mark(page.id, true);
  local.quiz.submit(answers(8));
  const accountA = createAcademyStores(lesson, "account:user-A");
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
  const openFirstLesson = async () => {
    const group = await screen.findByRole("button", { name: /Bài 01.*01–08/ });
    fireEvent.click(group);
  };
  const view = render(<AcademyHome />);
  await openFirstLesson();
  expect(
    await screen.findByRole("link", { name: /Trang 05.*đã học xong/ })
  ).toBeTruthy();
  expect(
    createAcademyStores(lesson, "account:user-A").quiz.read().result
  ).toBeNull();
  user = { id: "user-B" };
  act(() => window.dispatchEvent(new Event("focus")));
  await openFirstLesson();
  expect(await screen.findByRole("link", { name: /Trang 05/ })).toBeTruthy();
  expect(
    screen.queryByRole("link", { name: /Trang 05.*đã học xong/ })
  ).toBeNull();
  expect(
    await screen.findByRole("link", { name: "Tiếp tục học" })
  ).toBeTruthy();
  view.unmount();
  render(<AcademyHome />);
  expect(
    (await screen.findByRole("link", { name: "Tiếp tục học" })).getAttribute(
      "href"
    )
  ).toBe(firstLessonPath + "?page=page-01");
  expect(
    createAcademyStores(lesson, "account:user-B").progress.read().pages
  ).toEqual({});
  user = null;
  act(() => window.dispatchEvent(new Event("focus")));
  await openFirstLesson();
  expect(
    await screen.findByRole("link", { name: /Trang 05.*đã học xong/ })
  ).toBeTruthy();
  expect(local.quiz.read().result?.passed).toBe(true);
});

function accountResponse(id: string) {
  return new Response(JSON.stringify({ user: { id } }), {
    headers: { "Content-Type": "application/json" },
  });
}

test("blocks the previous account view during a deferred identity check and keeps drafts for a confirmed same account", async () => {
  function Probe() {
    const { stores, progress } = useAcademyStorage(lesson);
    return (
      <>
        <output aria-label="Completed pages">
          {stores.progress.completedCount(progress)}
        </output>
        <input aria-label="Draft" />
      </>
    );
  }
  createAcademyStores(lesson, "account:deferred-A").progress.mark(
    "page-02",
    true
  );
  let resolveIdentity: (response: Response) => void = () => {};
  const deferred = () =>
    new Promise<Response>(resolve => {
      resolveIdentity = resolve;
    });
  const fetchMember = vi
    .fn()
    .mockResolvedValueOnce(accountResponse("deferred-A"))
    .mockImplementation(deferred);
  vi.stubGlobal("fetch", fetchMember);
  render(
    <AcademyStorage>
      <Probe />
    </AcademyStorage>
  );
  const completed = () =>
    screen.getByRole("status", { name: "Completed pages" });
  const draft = () =>
    screen.getByRole("textbox", { name: "Draft" }) as HTMLInputElement;
  await screen.findByRole("textbox", { name: "Draft" });
  expect(completed().textContent).toBe("1");
  fireEvent.change(draft(), { target: { value: "a draft" } });

  act(() => window.dispatchEvent(new Event("focus")));
  expect(screen.queryByRole("textbox", { name: "Draft" })).toBeNull();
  expect(screen.queryByRole("status", { name: "Completed pages" })).toBeNull();
  await act(async () => resolveIdentity(accountResponse("deferred-A")));
  expect(draft().value).toBe("a draft");

  act(() => window.dispatchEvent(new Event("focus")));
  expect(screen.queryByRole("textbox", { name: "Draft" })).toBeNull();
  await act(async () => resolveIdentity(accountResponse("deferred-B")));
  expect(completed().textContent).toBe("0");
  expect(draft().value).toBe("");
});

test("a later unverified session cannot inherit temporary work from before a verified account", async () => {
  function Probe() {
    const { stores, progress } = useAcademyStorage(lesson);
    return (
      <button onClick={() => stores.progress.mark("page-05", true)}>
        Completed {stores.progress.completedCount(progress)}
      </button>
    );
  }
  const fetchMember = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(accountResponse("verified-then-expired"))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetchMember);
  render(
    <AcademyStorage>
      <Probe />
    </AcademyStorage>
  );
  fireEvent.click(await screen.findByRole("button", { name: "Completed 0" }));
  expect(screen.getByRole("button", { name: "Completed 1" })).toBeTruthy();

  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(screen.getByRole("button", { name: "Completed 0" })).toBeTruthy();
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(screen.getByRole("button", { name: "Completed 0" })).toBeTruthy();
});
