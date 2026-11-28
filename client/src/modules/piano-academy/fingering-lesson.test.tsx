// @vitest-environment jsdom
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { FingeringLesson } from "./fingering-lesson";
import { sampleFor } from "./piano-audio";

const fingerNames = [
  "Ngón cái",
  "Ngón trỏ",
  "Ngón giữa",
  "Ngón áp út",
  "Ngón út",
];
const sides = ["Tay trái", "Tay phải"];
const keyNames = ["Đô", "Rê", "Mi", "Fa", "Sol"];
const keyOffsets = [0, 2, 4, 5, 7];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const panel = () => within(screen.getByRole("tabpanel"));
const tab = (name: string) => screen.getByRole("tab", { name });
const selectTab = (name: string) => fireEvent.click(tab(name));

function guideHand(side: string) {
  const caption = panel().getByText(side, { exact: true });
  return within(caption.closest("figure")!);
}

test("numbers the thumb through the little finger on each hand and keeps the selected finger across learning tabs", () => {
  render(<FingeringLesson active volume={0.5} />);
  expect(tab("Số ngón tay").getAttribute("aria-selected")).toBe("true");
  for (const side of sides) {
    const hand = guideHand(side);
    expect(hand.getAllByRole("button")).toHaveLength(5);
    fingerNames.forEach((finger, index) => {
      const marker = hand.getByRole("button", { name: finger });
      expect(marker.textContent?.trim()).toBe(String(index + 1));
    });
  }
  fireEvent.click(
    guideHand("Tay trái").getByRole("button", { name: "Ngón cái" })
  );
  expect(
    guideHand("Tay trái")
      .getByRole("button", { name: "Ngón cái" })
      .getAttribute("aria-pressed")
  ).toBe("true");
  selectTab("Vị trí trên đàn");
  expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  selectTab("Số ngón tay");
  expect(
    guideHand("Tay trái")
      .getByRole("button", { name: "Ngón cái" })
      .getAttribute("aria-pressed")
  ).toBe("true");
});

test("places each finger on its white key and plays the corresponding sample for both octaves", async () => {
  const fetchPiano = vi.fn(async (_url: string) => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(10),
  }));
  const playedRates: number[] = [];
  vi.stubGlobal("fetch", fetchPiano);
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      currentTime = 0;
      decodeAudioData = async () => ({});
      close = async () => {};
      createGain() {
        return {
          gain: { value: 0, setTargetAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
      createBufferSource() {
        const playbackRate = { value: 1 };
        return {
          playbackRate,
          connect: (node: unknown) => node,
          start: () => playedRates.push(playbackRate.value),
          stop: vi.fn(),
        };
      }
    }
  );

  render(<FingeringLesson active volume={0.5} />);
  selectTab("Vị trí trên đàn");

  for (const { side, base, octave, order } of [
    { side: "Tay phải", base: 60, octave: 4, order: [1, 2, 3, 4, 5] },
    { side: "Tay trái", base: 48, octave: 3, order: [5, 4, 3, 2, 1] },
  ]) {
    fireEvent.click(panel().getByRole("button", { name: side }));
    const current = screen.getByRole("tabpanel");
    const notes = keyOffsets.map(offset => base + offset);
    expect(current.querySelectorAll(".pa-key.white")).toHaveLength(8);
    expect(current.querySelectorAll(".pa-key.black")).toHaveLength(5);
    expect(
      Array.from(current.querySelectorAll(".fingering-key-label"), label => [
        Number(label.getAttribute("data-midi")),
        Number(label.getAttribute("data-finger")),
      ])
    ).toEqual(notes.map((note, index) => [note, order[index]]));
    for (const [index, note] of notes.entries()) {
      const key = panel().getByRole("button", {
        name: `${keyNames[index]}${octave}`,
      });
      const before = playedRates.length;
      await act(async () => {
        fireEvent.keyDown(key, { key: "Enter" });
      });
      await waitFor(() => expect(playedRates).toHaveLength(before + 1));
      expect(playedRates.at(-1)).toBeCloseTo(sampleFor(note).rate, 8);
      expect(fetchPiano.mock.calls.flat()).toContain(sampleFor(note).url);
      fireEvent.keyUp(key, { key: "Enter" });
    }
  }
});

test("checks an unnumbered finger, keeps answers across tabs and orientation, and asks about both hands", () => {
  render(<FingeringLesson active volume={0.5} />);
  const coords = (el: HTMLElement) => `${el.style.left}/${el.style.top}`;
  const guide = new Map(
    sides.map(side => [
      side,
      new Map(
        fingerNames.map((finger, index) => [
          coords(guideHand(side).getByRole("button", { name: finger })),
          String(index + 1),
        ])
      ),
    ])
  );
  for (const markers of guide.values()) expect(markers.size).toBe(5);
  selectTab("Kiểm tra số ngón tay");
  function question() {
    const figure = screen
      .getByRole("tabpanel")
      .querySelector(".fingering-quiz-hand")!;
    const marker = figure.querySelector<HTMLElement>(".fingering-target")!;
    const side = figure.querySelector("figcaption")?.textContent?.trim() ?? "";
    expect(figure.querySelectorAll("button")).toHaveLength(0);
    expect(figure.textContent).not.toMatch(/\d/);
    const answer = guide.get(side)?.get(coords(marker));
    expect(answer).toMatch(/^[1-5]$/);
    return { side, answer: answer! };
  }
  const button = (name: string) =>
    panel().getByRole<HTMLButtonElement>("button", { name });
  const first = question();
  expect(button("Kiểm tra").disabled).toBe(true);
  const wrong = first.answer === "1" ? "2" : "1";
  fireEvent.click(button(wrong));
  selectTab("Số ngón tay");
  selectTab("Kiểm tra số ngón tay");
  fireEvent(window, new Event("orientationchange"));
  expect(question()).toEqual(first);
  expect(button(wrong).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Kiểm tra"));
  expect(
    panel().getByText("Hãy quan sát lại cách đánh số từ ngón cái.")
  ).toBeTruthy();

  const hands = new Set([first.side]);
  let previous = first;
  for (let index = 0; index < 9; index++) {
    fireEvent.click(button("Thử lại"));
    const next = question();
    expect(next).not.toEqual(previous);
    expect(button("Kiểm tra").disabled).toBe(true);
    hands.add(next.side);
    fireEvent.click(button(next.answer));
    fireEvent.click(button("Kiểm tra"));
    expect(panel().getByText("Chính xác!")).toBeTruthy();
    previous = next;
  }
  expect(hands).toEqual(new Set(sides));
});
