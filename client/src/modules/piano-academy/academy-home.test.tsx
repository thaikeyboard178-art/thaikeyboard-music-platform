// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { TrainingRouter } from "@/App";
import { academyPath, firstLessonPath } from "./paths";
import { createAcademyStores } from "./academy-storage";
import { lessonOne as lesson } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 404 }))
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it.each(["Khóa học", "Khám phá khóa học", "Bắt đầu học"])(
  "opens Academy via %s and returns to the platform",
  async name => {
    const route = memoryLocation({ path: "/" });
    render(
      <Router hook={route.hook}>
        <TrainingRouter />
      </Router>
    );
    const entry = screen.getByRole("link", { name });
    expect(entry.getAttribute("href")).toBe(academyPath);
    if (name === "Khóa học") {
      fireEvent.click(screen.getByRole("button", { name: "Mở menu bài học" }));
      expect(
        screen
          .getByRole("button", { name: "Đóng menu bài học" })
          .getAttribute("aria-expanded")
      ).toBe("true");
      const nav = within(
        screen.getByRole("navigation", { name: "Điều hướng" })
      );
      expect(
        nav.getAllByRole("link").map(el => el.textContent?.trim())
      ).toEqual([
        "Trang chủ",
        "Khóa học",
        "Đọc nốt",
        "Tiết tấu",
        "Hợp âm",
        "Cao độ",
      ]);
    }
    fireEvent.click(entry);
    await screen.findByRole("heading", {
      name: "Căn bản nhập môn",
    });
    expect(screen.getAllByText("Sắp ra mắt")).toHaveLength(3);
    const contents = within(
      screen.getByRole("navigation", { name: "Mục lục sách" })
    );
    expect(
      contents.getByRole("button", { name: /Bài 01.*01–08/ })
    ).toBeTruthy();
    expect(
      contents.getByRole("button", { name: /Bài 02.*09–16/ })
    ).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Tiếp tục học" })).toHaveLength(
      1
    );
    fireEvent.click(
      screen.getByRole("link", { name: /Trang chủ Music Platform/ })
    );
    expect(
      await screen.findByRole("heading", { name: /Học nhạc cùng/ })
    ).toBeTruthy();
  }
);
it("opens the existing first lesson from its published book", async () => {
  const route = memoryLocation({ path: academyPath });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: vi.fn(),
  });
  try {
    render(
      <Router hook={route.hook}>
        <TrainingRouter />
      </Router>
    );
    const start = await screen.findByRole("link", { name: "Tiếp tục học" });
    expect(start.getAttribute("href")).toBe(firstLessonPath + "?page=page-01");
    fireEvent.click(start);
    expect(
      await screen.findByRole("heading", { name: "Khám phá đàn Piano" })
    ).toBeTruthy();
  } finally {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  }
});

it("uses the missing page if a quiz link becomes stale before the Player opens", async () => {
  const { progress } = createAcademyStores(lesson);
  for (const page of lesson.pages) progress.mark(page.id, true);
  progress.visit("page-08");
  const route = memoryLocation({ path: academyPath });
  const dialog = HTMLDialogElement.prototype;
  Object.defineProperty(dialog, "close", {
    configurable: true,
    value: vi.fn(),
  });
  try {
    render(
      <Router hook={route.hook} searchHook={route.searchHook}>
        <TrainingRouter />
      </Router>
    );
    const quizLink = await screen.findByRole("link", { name: "Tiếp tục học" });
    expect(quizLink.getAttribute("href")).toBe(
      firstLessonPath + "?review=quiz"
    );
    // Simulate the already rendered link being followed after a second tab unmarks a page.
    progress.mark("page-03", false);
    route.navigate(firstLessonPath + "?review=quiz");
    const picker = await screen.findByRole("combobox", { name: "Chọn trang" });
    expect((picker as HTMLSelectElement).value).toBe("2");
  } finally {
    Reflect.deleteProperty(dialog, "close");
  }
});

it("starts the Book accordion closed and only exposes the links in the expanded lesson", async () => {
  const route = memoryLocation({ path: academyPath });
  const progress = createAcademyStores(lesson).progress;
  progress.mark("page-01", true);
  progress.visit("page-02");
  render(
    <Router hook={route.hook}>
      <TrainingRouter />
    </Router>
  );
  const toc = within(
    await screen.findByRole("navigation", { name: "Mục lục sách" })
  );
  const first = toc.getByRole("button", { name: /Bài 01.*01–08/ });
  const second = toc.getByRole("button", { name: /Bài 02.*09–16/ });
  expect(first.getAttribute("aria-expanded")).toBe("false");
  expect(second.getAttribute("aria-expanded")).toBe("false");
  expect(toc.queryAllByRole("link")).toHaveLength(0);

  first.focus();
  expect(document.activeElement).toBe(first);
  fireEvent.click(first);
  expect(first.getAttribute("aria-expanded")).toBe("true");
  expect(toc.getAllByRole("link")).toHaveLength(8);
  expect(
    toc.getByRole("link", { name: /Trang 01.*đã học xong/ }).textContent
  ).toContain("✓");
  expect(
    toc.getByRole("link", { name: /Trang 02/ }).getAttribute("aria-current")
  ).toBe("page");

  fireEvent.click(second);
  expect(first.getAttribute("aria-expanded")).toBe("false");
  expect(second.getAttribute("aria-expanded")).toBe("true");
  expect(toc.getAllByRole("link")).toHaveLength(8);
  expect(
    toc.getByRole("link", { name: /Trang 10/ }).getAttribute("href")
  ).toMatch(/lesson-02\?page=page-02$/);
  expect(
    toc.getByRole("link", { name: /Trang 16/ }).getAttribute("href")
  ).toMatch(/lesson-02\?page=page-08$/);

  fireEvent.click(second);
  expect(toc.queryAllByRole("link")).toHaveLength(0);
  expect(
    screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")
  ).toBe(firstLessonPath + "?page=page-02");
});
