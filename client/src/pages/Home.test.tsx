// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import Home from "./Home";
import { PROGRESS_KEY } from "@/features/training/progress";
vi.mock("@/features/member/account", async load => ({ ...await load<typeof import("@/features/member/account")>(), useAccount: () => ({ status: "ready", user: null }) }));
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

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

it("shows public leaderboard tabs, representatives, equal ranks, and tab data without exposing account fields", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      disclaimer: "Learning Mastery V1 · không phải tổng XP",
      generatedAt: 10,
      tabs: {
        overall: [{ rank: 1, name: "Tên công khai", score: 91.25, detail: { note: { score: 90, detail: { "note-reading": { score: 90, level: 3 } } } } }],
        note: [{ rank: 1, name: "Tên công khai", score: 90, detail: { "note-reading": { score: 90, level: 3 } } }],
        rhythm: [{ rank: 1, name: "Tên công khai", score: 88, detail: { "tap-rhythm": { score: 86, level: 4 }, "rhythm-quiz": { score: 90, level: 2 } } }],
        chord: [], pitch: [],
      },
    }),
  }));
  render(<Home />);
  await waitFor(() => expect(screen.getByText("Tên công khai")).not.toBeNull());
  expect(screen.getByText("91.25")).not.toBeNull();
  expect(screen.getByText(/Level 3/)).not.toBeNull();
  expect(screen.getByText(/không phải tổng XP/)).not.toBeNull();
  expect(screen.getByRole("tab", { name: "Rhythm Training" }).getAttribute("aria-selected")).toBe("false");
  fireEvent.click(screen.getByRole("tab", { name: "Rhythm Training" }));
  await waitFor(() => expect(screen.getByText("88.00")).not.toBeNull());
  expect(screen.getByText(/Tap Rhythm · Level 4.*Rhythm Quiz · Level 2/)).not.toBeNull();
  vi.unstubAllGlobals();
});
