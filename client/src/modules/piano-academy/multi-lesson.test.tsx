// @vitest-environment jsdom
import React, { useEffect, useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Router, Link } from "wouter";
import PianoAcademy from "./index";
import { AcademyHomeContent } from "./academy-home";
import { createAcademyStores } from "./academy-storage";
import { getLessonCompletionStatus } from "./lesson-progress";
import { createLessonRegistry, lessonRegistry } from "./lesson-registry";
import { lessonOneDefinition as first } from "./lesson-one";
import { lessonPath } from "./paths";
import type { LessonDefinition, PageRendererProps } from "./lesson-definition";

const cleanupAudio = vi.fn();
function FixturePage({ page, active }: PageRendererProps) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (active) return () => cleanupAudio(page.id);
  }, [active, page.id]);
  return (
    <>
      <h1>{page.title}</h1>
      <button onClick={() => setCount(count + 1)}>
        Fixture state: {count}
      </button>
    </>
  );
}

const fixture: LessonDefinition = {
  ...first,
  id: "lesson-02-fixture",
  homeTitle: "Fixture ngoài giáo trình",
  playerTitle: "Fixture ba trang",
  tocLabel: "Mục lục fixture",
  storageCompatibility: undefined,
  discoveryPageId: undefined,
  completionPolicy: { type: "all-pages" },
  pages: [3, 1, 2].map(pageNumber => ({
    id: "page-0" + pageNumber,
    pageNumber,
    status: "available",
    className: "fixture-page",
    title: "Fixture trang " + pageNumber,
    text: "",
    Render: FixturePage,
  })),
};
const draft = {
  ...fixture,
  id: "lesson-03-draft",
  visibility: "draft",
  homeTitle: "Bài nháp",
} as const;
const registry = createLessonRegistry([first, fixture, draft]);
const registered = registry.resolve(lessonPath(fixture))!;
const legacyKey = "thaikeyboard:piano-academy:piano-course-book-1:lesson-01";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 404 }))
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  HTMLElement.prototype.scrollTo = vi.fn();
  cleanupAudio.mockClear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

test("published lookup resolves stable paths, sorts pages, rejects draft and excludes the test fixture from the real registry", () => {
  expect(registry.resolve(lessonPath(first) + "/")?.pages).toHaveLength(8);
  expect(registered.pages.map(page => page.id)).toEqual([
    "page-01",
    "page-02",
    "page-03",
  ]);
  expect(registry.resolve(lessonPath(draft))).toBeUndefined();
  expect(
    registry.resolve("/piano-academy/book-1/chapter-01/lesson-missing")
  ).toBeUndefined();
  expect(lessonRegistry.published.map(lesson => lesson.id)).toEqual([
    first.id,
    "lesson-02",
  ]);
  expect(lessonRegistry.resolve(lessonPath(fixture))).toBeUndefined();
});

test.each([
  [() => [fixture, fixture], /Duplicate lesson/],
  [() => [{ ...fixture, pages: [] }], /Empty lesson/],
  [
    () => [
      {
        ...fixture,
        pages: [
          fixture.pages[0],
          { ...fixture.pages[1], id: fixture.pages[0].id },
        ],
      },
    ],
    /duplicate page ID/,
  ],
  [
    () => [
      {
        ...fixture,
        pages: [
          fixture.pages[0],
          { ...fixture.pages[1], pageNumber: fixture.pages[0].pageNumber },
        ],
      },
    ],
    /duplicate page order/,
  ],
  [
    () => [{ ...first, pages: first.pages.slice(0, 7) }],
    /Invalid completion quiz/,
  ],
] satisfies [() => LessonDefinition[], RegExp][])(
  "invalid registrations fail at startup",
  (definitions, error) => {
    expect(() => createLessonRegistry(definitions())).toThrow(error);
  }
);

test("reused IDs across chapters or books isolate manual marks, skips, resume and quiz versions", () => {
  const { progress, quiz } = createAcademyStores(first);
  const tab = createAcademyStores(registered);
  const sameIds = createAcademyStores({
    ...registered,
    chapterId: "chapter-02",
  });
  const otherBook = createAcademyStores({ ...registered, bookId: "book-2" });
  progress.mark("page-05", true);
  tab.progress.mark("page-01", true);
  tab.progress.navigate("page-01", "page-03");
  expect(progress.read().pages["page-01"]).toBeUndefined();
  expect(tab.progress.read().pages["page-02"].status).toBe("skipped");
  expect(tab.progress.read().pages["page-05"]).toBeUndefined();
  tab.progress.mark("page-01", false);
  expect(
    createAcademyStores(registered).progress.read().lastVisitedPageId
  ).toBe("page-03");
  expect(
    createAcademyStores(registered).progress.read().pages["page-01"].status
  ).toBe("in_progress");
  expect(sameIds.progress.read().pages).toEqual({});
  expect(otherBook.progress.read().pages).toEqual({});
  for (const page of registered.pages) tab.progress.mark(page.id, true);
  expect(
    getLessonCompletionStatus(
      registered,
      tab.progress.read(),
      tab.quiz.read().result
    )
  ).toBe("completed");

  const policy = first.completionPolicy;
  if (policy.type !== "all-pages-and-quiz")
    throw new Error("Expected Lesson 01 quiz");
  const alternate = {
    ...registered,
    completionPolicy: {
      type: "all-pages-and-quiz",
      pageId: "page-03",
      quiz: {
        ...policy.quiz,
        passingScore: 1,
        questions: policy.quiz.questions.slice(0, 1),
      },
    },
  } satisfies LessonDefinition;
  const alternateStore = createAcademyStores(alternate);
  alternateStore.quiz.submit([policy.quiz.questions[0].correct]);
  expect(alternateStore.quiz.read().result?.passed).toBe(true);
  expect(quiz.read().result).toBeNull();
  const nextVersion = {
    ...alternate,
    completionPolicy: {
      ...alternate.completionPolicy,
      quiz: { ...alternate.completionPolicy.quiz, version: 2 },
    },
  };
  expect(createAcademyStores(nextVersion).quiz.read().result).toBeNull();
  expect(alternateStore.quiz.read().result?.passed).toBe(true);
});

test("reads existing v4 progress and quiz under their original namespaces", () => {
  const policy = first.completionPolicy;
  if (policy.type !== "all-pages-and-quiz")
    throw new Error("Expected Lesson 01 quiz");
  const op = (id: string, changes: object[]) =>
    JSON.stringify({ id, time: 100, changes });
  localStorage.setItem(
    legacyKey + ":v4:account:user-a:progress:old",
    op("old", [
      { target: "manual/page-01", priority: 0, value: "completed" },
      { target: "auto/page-03", priority: 1, value: "skipped" },
    ])
  );
  localStorage.setItem(
    legacyKey + ":final-quiz:v1:ops-v1:account:user-a:old",
    op("old", [
      {
        target: "latest",
        priority: 0,
        value: policy.quiz.questions.map(q => q.correct),
      },
      { target: "best", priority: 8, value: 8 },
    ])
  );
  const { progress, quiz } = createAcademyStores(first, "account:user-a");
  expect(progress.read().pages).toMatchObject({
    "page-01": { status: "completed" },
    "page-03": { status: "skipped" },
  });
  expect(quiz.read().result).toMatchObject({
    passed: true,
    bestScore: 8,
    latestScore: 8,
  });
  expect(
    createAcademyStores(registered, "account:user-a").progress.read().pages
  ).toEqual({});
});

test("unknown and draft lessons or pages return to Home and write no progress", () => {
  const view = () =>
    render(
      <Router>
        <PianoAcademy registry={registry} />
      </Router>
    );
  for (const [url, name] of [
    [lessonPath(draft), "Không tìm thấy bài học"],
    ["/piano-academy/book-1/chapter-01/missing", "Không tìm thấy bài học"],
    [lessonPath(fixture) + "?page=page-08", "Không tìm thấy trang học"],
  ]) {
    history.replaceState(null, "", url);
    const screenView = view();
    expect(screen.getByRole("heading", { name })).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Về Piano Academy" })
        .getAttribute("href")
    ).toBe("/piano-academy");
    expect(localStorage.length).toBe(0);
    screenView.unmount();
  }
});

test("shared Player resolves three pages, scopes TOC and state, and handles browser back/forward and remount", async () => {
  history.replaceState(null, "", lessonPath(first) + "?page=page-08");
  const app = () =>
    render(
      <Router>
        <Link href={lessonPath(fixture)}>Open fixture</Link>
        <PianoAcademy registry={registry} />
      </Router>
    );
  const view = app();
  const picker = () => screen.getByRole("combobox", { name: "Chọn trang" });
  const next = () =>
    screen.getByRole("button", { name: "Trang sau" }) as HTMLButtonElement;
  await screen.findByText("Trang 08 / 11");
  expect(next().disabled).toBe(false);
  await waitFor(() => expect(window.location.search).toBe(""));
  fireEvent.click(screen.getByRole("link", { name: "Open fixture" }), {
    button: 0,
  });
  expect(window.location.pathname).toBe(lessonPath(fixture));
  await screen.findByText("Trang 09 / 11");
  expect(
    (screen.getByRole("button", { name: "Trang trước" }) as HTMLButtonElement)
      .disabled
  ).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Fixture state: 0" }));
  fireEvent.click(screen.getByRole("button", { name: "Mục lục" }));
  expect(
    within(screen.getByRole("dialog"))
      .getByText("Mục lục fixture")
      .closest("details")?.open
  ).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: "Trang 11 — Fixture trang 3" })
  );
  expect(screen.getByText("Trang 11 / 11")).toBeTruthy();
  expect(next().disabled).toBe(true);
  expect(cleanupAudio).toHaveBeenCalledWith("page-01");
  act(() => history.back());
  await screen.findByText("Trang 08 / 11");
  expect(cleanupAudio).toHaveBeenCalledWith("page-03");
  act(() => history.forward());
  await screen.findByText("Trang 11 / 11");
  fireEvent.change(picker(), { target: { value: "8" } });
  expect(screen.getByRole("button", { name: "Fixture state: 0" })).toBeTruthy();
  fireEvent.change(picker(), { target: { value: "9" } });
  view.unmount();
  app();
  await screen.findByText("Trang 10 / 11");
  expect(createAcademyStores(first).progress.read().lastVisitedPageId).toBe(
    "page-08"
  );
  expect(
    createAcademyStores(registered).progress.read().pages["page-02"].status
  ).toBe("skipped");
});

test("Home resumes the current lesson in a book with differently sized lessons", async () => {
  const fixtureStore = createAcademyStores(registered);
  fixtureStore.progress.visit("page-01");
  render(<AcademyHomeContent lessons={[first, registered, draft]} />);
  const fixtureGroup = screen.getByRole("button", {
    name: `${fixture.tocLabel} (09–11)`,
  });
  expect(fixtureGroup.getAttribute("aria-expanded")).toBe("false");
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(lessonPath(fixture) + "?page=page-01");
  fireEvent.click(fixtureGroup);
  expect(
    screen.getByRole("link", { name: "Trang 11 — Fixture trang 3" })
  ).toBeTruthy();
  act(() => {
    for (const p of registered.pages) fixtureStore.progress.mark(p.id, true);
  });
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
    ).toBe(lessonPath(first) + "?page=page-01")
  );
});
