// @vitest-environment jsdom
vi.mock("@/features/member/account", async (load) => {
  const actual = await load<typeof import("@/features/member/account")>();
  const guest = { status: "ready", user: null };
  return { ...actual, accountState: () => guest, useAccount: () => guest };
});
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NoteReadingPage from "./NoteReadingPage";
import { PREFERENCES_KEY } from "../services/preferences";

beforeEach(() => localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ autoAdvance: false, ledgerRange: { above: 1, below: 1 } })));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); });
Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { configurable: true, value: () => ({ measureText: (text: string) => ({ width: text.length * 8 }) }) });

describe("QA session UI regressions", () => {
  it("does not bypass piano pitch and octave selection with multiple-choice number shortcuts", async () => {
    const user = userEvent.setup();
    render(<NoteReadingPage />);
    await user.click(screen.getByRole("button", { name: /Piano ảo/ }));
    await user.click(screen.getByRole("button", { name: /Bắt đầu luyện/ }));
    await user.keyboard("1234567");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
    await user.click(screen.getAllByRole("button", { name: /Phím La thăng/ })[0]);
    expect((await screen.findByRole("status")).textContent).toContain("+0 điểm");
  });

  it("retains the current question during feedback, moves focus and rejects duplicate score", async () => {
    const user = userEvent.setup();
    render(<NoteReadingPage />);
    await user.click(screen.getByRole("button", { name: /Bắt đầu luyện/ }));
    expect(document.activeElement?.classList.contains("note-answer")).toBe(true);
    await user.keyboard("1");
    expect(screen.getByText("Câu 1 / 10")).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Câu tiếp/ }));
    const score = document.querySelector(".practice-runline")?.textContent;
    await user.keyboard("111");
    expect(document.querySelector(".practice-runline")?.textContent).toBe(score);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
    await user.click(screen.getByRole("button", { name: /Câu tiếp/ }));
    expect(screen.getByText("Câu 2 / 10")).not.toBeNull();
    expect(document.activeElement?.classList.contains("note-answer")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Về thiết lập" }));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Đọc nốt nhạc", level: 1 }));
    expect(document.querySelector('[aria-current="page"]')?.textContent).toBe("Đọc nốt");
  });

  it("locks Level 6 to three seconds and forces advance on timeout with auto-advance off", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
    const user = userEvent.setup();
    render(<NoteReadingPage />);
    await user.click(screen.getByRole("button", { name: "Level 6" }));
    expect(screen.getByText(/Cố định 3 giây/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "15 giây" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Bắt đầu luyện/ }));
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(screen.getByRole("status").textContent).toContain("+0 điểm");
    expect(await screen.findByText("Câu 2 / 10", {}, { timeout: 1800 })).toBeTruthy();
    expect(document.querySelector(".practice-timer")?.textContent).toBe("Còn 3 giây");
  });

  it("completes a ten-question session only after ten answers, stores aggregate progress and resets on retry", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    render(<NoteReadingPage />);
    await user.click(screen.getByRole("button", { name: "10 câu" }));
    await user.click(screen.getByRole("button", { name: /Bắt đầu luyện/ }));
    for (let index = 0; index < 10; index++) {
      await user.keyboard("1");
      if (index < 9) {
        expect(document.querySelector(".practice-results")).toBeNull();
        await user.click(screen.getByRole("button", { name: /Câu tiếp/ }));
      }
    }
    expect(screen.getByRole("status")).not.toBeNull();
    expect(document.querySelector(".practice-results")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Xem kết quả/ }));
    expect(screen.getByRole("heading", { name: "Kết quả luyện tập" })).not.toBeNull();
    const values = Object.fromEntries([...document.querySelectorAll(".practice-stats > div, .practice-score > div")].map(node => [node.querySelector("dt, span")?.textContent, Number.parseInt(node.querySelector("dd, strong")!.textContent!)]));
    expect(values["Chưa làm"]).toBe(0);
    expect(values["Đúng"] + values["Sai"]).toBe(10);
    expect(values["Điểm"]).toBe(values["Đúng"] * 10);
    expect(document.activeElement?.id).toBe("practice-result-title");
    const saved = JSON.parse(localStorage.getItem("thaikeyboard-music-training-progress-v1")!);
    expect(saved).toMatchObject({ sessionsCompleted: 1, questionsAnswered: 10, correctAnswers: values["Đúng"] });
    await user.click(screen.getByRole("button", { name: /Luyện lại/ }));
    expect(screen.getByText("0 điểm")).not.toBeNull();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
    expect(JSON.parse(localStorage.getItem("thaikeyboard-music-training-progress-v1")!).sessionsCompleted).toBe(1);
  });

  it("skips for free, ends early with the finished questions, and replays the same notes", async () => {
    const user = userEvent.setup();
    render(<NoteReadingPage />);
    await user.click(screen.getByRole("button", { name: "Hỗn hợp" }));
    await user.click(screen.getByRole("button", { name: /Bắt đầu luyện/ }));
    const shown = () => { const host = document.querySelector<HTMLElement>(".notation-host")!; return host.dataset.clef + host.dataset.position!; };
    const first = shown();
    expect(screen.getByText(/Câu này thuộc Level [1-5]/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Bỏ qua câu" }));
    const second = shown();
    expect(screen.getByText("Câu 2 / 10")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Kết thúc lượt" }));
    expect(document.querySelector(".practice-stats")?.textContent).toBe("Đúng0Sai0Bỏ qua1Chưa làm9");
    expect(document.querySelector("[data-result=accuracy] strong")?.textContent).toBe("—");
    await user.click(screen.getByRole("button", { name: "Luyện lại" }));
    expect(shown()).toBe(first);
    await user.click(screen.getByRole("button", { name: "Bỏ qua câu" }));
    expect(shown()).toBe(second);
  });
});
