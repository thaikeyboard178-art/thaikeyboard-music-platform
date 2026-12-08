// @vitest-environment jsdom
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { FingeringLesson } from "./fingering-lesson";
import { Keyboard } from "./keyboard";
import { PostureLesson } from "./posture-lesson";

const audio = vi.hoisted(() => ({
  press: vi.fn(async (_note: number) => "playing"),
  release: vi.fn(),
  silence: vi.fn(),
  dispose: vi.fn(),
  setVolume: vi.fn(),
}));

vi.mock("./piano-audio", () => ({
  PianoAudio: class {
    press = audio.press;
    release = audio.release;
    silence = audio.silence;
    dispose = audio.dispose;
    setVolume = audio.setVolume;
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

test("goes directly to the checklist and restores the chosen illustration and confirmations", () => {
  const complete = vi.fn();
  render(<PostureLesson completed={false} onComplete={complete} />);
  const seat = screen.getByRole("tab", { name: "Tư thế toàn thân" });
  const hand = screen.getByRole("tab", { name: "Bàn tay & ngón tay" });
  seat.focus();
  fireEvent.keyDown(seat, { key: "End" });
  expect(document.activeElement).toBe(hand);
  expect(hand.getAttribute("aria-selected")).toBe("true");
  const top = button("Đúng · Từ trên");
  fireEvent.click(top);
  const jump = button("Tự kiểm tra tư thế");
  fireEvent.click(jump);
  expect(document.activeElement?.id).toBe("posture-check-title");
  const first = button("Tư thế ngồi thoải mái.");
  fireEvent.click(first);
  fireEvent.click(button("Về hướng dẫn tư thế"));
  expect(document.activeElement).toBe(jump);
  expect(top.getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(jump);
  expect(first.getAttribute("aria-pressed")).toBe("true");
  const finish = button("Hoàn tất kiểm tra tư thế");
  expect(finish.disabled).toBe(true);
  fireEvent.click(button("Cánh tay và vai thả lỏng."));
  fireEvent.click(button("Bàn tay cong tự nhiên."));
  fireEvent.click(finish);
  expect(complete).toHaveBeenCalledOnce();
});

test("each hand and finger has a number-free equivalent question and retry focuses the next prompt", () => {
  render(<FingeringLesson quizOnly active volume={0.75} />);
  const names = ["ngón cái", "ngón trỏ", "ngón giữa", "ngón áp út", "ngón út"];
  const seen = new Set<string>();
  const answers = within(
    screen.getByRole("group", { name: "Chọn số ngón tay" })
  );
  const question = () => screen.getByText(/được đánh dấu\.$/);
  for (let i = 0; i < 10; i++) {
    const questionText = question().textContent!;
    expect(questionText).toMatch(
      /^Tay (phải|trái) — ngón (cái|trỏ|giữa|áp út|út) được đánh dấu\.$/
    );
    expect(questionText).not.toMatch(/\d/);
    seen.add(questionText);
    const marker = document.querySelector<HTMLElement>(".fingering-target")!;
    expect(marker.getAttribute("aria-hidden")).toBe("true");
    expect(marker.parentElement?.querySelector("img")?.alt).toBe("");
    const finger =
      names.indexOf(
        questionText.split(" — ")[1].replace(" được đánh dấu.", "")
      ) + 1;
    const x = Number.parseFloat(marker.style.left);
    const right = questionText.startsWith("Tay phải");
    expect(x).toBeCloseTo(
      right
        ? [8.3, 30.9, 56.4, 76.7, 92.9][finger - 1]
        : 100 - [8.3, 30.9, 56.4, 76.7, 92.9][finger - 1],
      3
    );
    const check = button("Kiểm tra");
    expect(check.disabled).toBe(true);
    fireEvent.click(
      answers.getByRole("button", { name: String((finger % 5) + 1) })
    );
    check.focus();
    fireEvent.click(check);
    expect(screen.getByRole("status").textContent).toMatch(/Hãy quan sát lại/);
    expect(document.activeElement).toBe(check);
    fireEvent.click(answers.getByRole("button", { name: String(finger) }));
    fireEvent.click(check);
    expect(screen.getByRole("status").textContent).toBe("Chính xác!");
    fireEvent.click(button("Thử lại"));
    expect(document.activeElement).toBe(question());
    expect(check.disabled).toBe(true);
  }
  expect(seen.size).toBe(10);
});

test("full keyboards use one roving tab stop and focus navigation releases held keys", async () => {
  const ui = render(<Keyboard group={0} full focusNote={60} />);
  const keys = within(
    screen.getByRole("group", { name: /88 phím/ })
  ).getAllByRole<HTMLButtonElement>("button");
  const tabStops = () => keys.filter(key => key.tabIndex === 0);
  expect(keys).toHaveLength(88);
  expect(tabStops()).toEqual([keys[39]]);
  act(() => tabStops()[0].focus());
  fireEvent.keyDown(document.activeElement!, { key: "Home" });
  expect(keys[0].ariaLabel).toBe("La0");
  expect(document.activeElement).toBe(keys[0]);
  await act(async () => fireEvent.keyDown(keys[0], { key: "Enter" }));
  expect(audio.press).toHaveBeenCalledWith(21, expect.any(Function));
  audio.release.mockClear();
  for (const [index, key] of keys.entries()) {
    expect(tabStops()).toEqual([key]);
    expect(document.activeElement).toBe(key);
    if (index + 1 < keys.length) fireEvent.keyDown(key, { key: "ArrowRight" });
  }
  expect(audio.release).toHaveBeenCalledWith(21);
  expect(keys[87].ariaLabel).toBe("Đô8");
  fireEvent.keyDown(keys[87], { key: "PageDown" });
  expect(document.activeElement).toBe(keys[75]);
  fireEvent.keyDown(keys[75], { key: "End" });
  expect(document.activeElement).toBe(keys[87]);
  ui.rerender(<Keyboard group={0} full focusNote={24} />);
  expect(tabStops()).toEqual([keys[3]]);
});
