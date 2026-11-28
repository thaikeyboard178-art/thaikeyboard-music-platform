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
      name: "Hành trình học Piano của bạn",
    });
    expect(screen.getAllByText("Sắp ra mắt")).toHaveLength(3);
    expect(screen.getAllByRole("link")).toHaveLength(2);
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
    const lesson = await screen.findByRole("link", {
      name: "Bắt đầu học",
    });
    expect(lesson.getAttribute("href")).toBe(firstLessonPath);
    fireEvent.click(lesson);
    expect(
      await screen.findByRole("heading", { name: "Khám phá đàn Piano" })
    ).toBeTruthy();
  } finally {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  }
});
