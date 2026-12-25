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

it("shows public V2 leaderboard scores, mastered Levels, equal ranks, and no account fields", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      leaderboardVersion: 2,
      disclaimer: "Điểm được tính từ các Level đã thành thạo, có trọng số tăng theo độ khó.",
      generatedAt: 10,
      tabs: {
        overall: [{ rank: 1, name: "Tên công khai", score: 91.25, detail: { note: { score: 90, detail: { "note-reading": { score: 90, masteredLevels: [3], levelScores: [{ level: 3, masteryScore: 90, mastered: true }] } } } } }],
        note: [{ rank: 1, name: "Tên công khai", score: 90, detail: { "note-reading": { score: 90, masteredLevels: [3], levelScores: [{ level: 3, masteryScore: 90, mastered: true }] } } }],
        rhythm: [{ rank: 1, name: "Tên công khai", score: 88, detail: { "tap-rhythm": { score: 86, masteredLevels: [4], levelScores: [{ level: 4, masteryScore: 86, mastered: true }] }, "rhythm-quiz": { score: 90, masteredLevels: [2], levelScores: [{ level: 2, masteryScore: 90, mastered: true }] } } }],
        chord: [{ rank: 1, name: "Đồng hạng A", score: 80, detail: {} }, { rank: 1, name: "Đồng hạng B", score: 80, detail: {} }], pitch: [],
      },
    }),
  }));
  render(<Home />);
  await waitFor(() => expect(screen.getByText("Tên công khai")).not.toBeNull());
  expect(screen.getByText("91.25")).not.toBeNull();
  expect(screen.getByText(/L3 \(90%\)/)).not.toBeNull();
  expect(screen.getByText(/trọng số tăng theo độ khó/)).not.toBeNull();
  expect(screen.getByText("Điểm xếp hạng")).not.toBeNull();
  const picker = screen.getByRole("combobox", { name: "Bảng xếp hạng" }) as HTMLSelectElement;
  expect(picker.options).toHaveLength(5);
  expect(picker.selectedOptions[0].textContent).toBe("Điểm tổng hợp");
  fireEvent.change(picker, { target: { value: "rhythm" } });
  await waitFor(() => expect(screen.getByText("88.00")).not.toBeNull());
  expect(screen.getByText(/Gõ tiết tấu · L4 \(86%\).*Trắc nghiệm tiết tấu · L2 \(90%\)/)).not.toBeNull();
  fireEvent.change(picker, { target: { value: "note" } });
  expect(screen.getByText("90.00")).not.toBeNull();
  fireEvent.change(picker, { target: { value: "chord" } });
  expect(screen.getAllByLabelText("Hạng 1")).toHaveLength(2);
  fireEvent.change(picker, { target: { value: "pitch" } });
  expect(screen.getByText("Chưa có học viên đủ điều kiện")).not.toBeNull();
  fireEvent.change(picker, { target: { value: "overall" } });
  expect(screen.getByText("91.25")).not.toBeNull();
  vi.unstubAllGlobals();
});
