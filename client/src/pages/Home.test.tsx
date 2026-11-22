// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import Home from "./Home";
import { PROGRESS_KEY } from "@/features/training/progress";
vi.mock("@/features/member/account", async load => ({ ...await load<typeof import("@/features/member/account")>(), useAccount: () => ({ status: "ready", user: null }) }));
afterEach(() => { cleanup(); localStorage.clear(); });

it("places the labeled Mi4 landing illustration on the treble bottom staff line", () => {
  render(<Home />);
  const lines = [...document.querySelectorAll(".hero-staff-lines line")];
  const bottom = Math.max(...lines.map(line => Number(line.getAttribute("y1"))));
  expect(lines).toHaveLength(5);
  expect(Number(document.querySelector(".hero-notehead")?.getAttribute("cy"))).toBe(bottom);
  expect(document.querySelector(".hero-note-name")?.textContent).toBe("Mi₄");
});

it("shows real Note Reading, Tap Rhythm and Chord actions", () => {
  render(<Home />);
  const notes = screen.getByRole("article", { name: "Đọc nốt nhạc" });
  expect(within(notes).getByRole("link", {}).getAttribute("href")).toBe("/note-reading");
  const rhythm = screen.getByRole("article", { name: "Luyện tiết tấu" });
  expect(within(rhythm).getByRole("link", {}).getAttribute("href")).toBe("/rhythm-training");
  expect(within(rhythm).queryByText("Coming Soon")).toBeNull();
  expect(screen.getByRole("article", { name: "Luyện cao độ và quãng nhạc" }).querySelector("a")?.pathname).toBe("/pitch-interval");
  for (const name of ["Nhận diện hợp âm"]) {
    const card = screen.getByRole("article", { name });
    expect(within(card).queryByText("Coming Soon")).toBeNull();
    expect(within(card).getByRole("link", {}).getAttribute("href")).toBe("/chord-recognition");
    expect(within(card).queryByRole("button")).toBeNull();
  }
});

it("preserves legacy totals but does not present them as invented per-module progress", () => {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({ sessionsCompleted: 2, questionsAnswered: 20, correctAnswers: 15, lastSessionId: "legacy" }));
  render(<Home />);
  const summary = screen.getByLabelText("Tiến trình luyện tập tổng hợp");
  expect(summary.textContent).toContain("20");
  expect(summary.textContent).toContain("2 lượt hoàn thành");
  expect(summary.textContent).toContain("75%");
  for (const card of screen.getAllByRole("article")) expect(card.contains(summary)).toBe(false);
});

it("remains usable with corrupted progress data", () => {
  localStorage.setItem(PROGRESS_KEY, "invalid-json");
  render(<Home />);
  expect(screen.queryByLabelText("Tiến trình luyện tập tổng hợp")).toBeNull();
  expect(screen.getByRole("heading", { name: "Chọn một bài học" })).not.toBeNull();
});
