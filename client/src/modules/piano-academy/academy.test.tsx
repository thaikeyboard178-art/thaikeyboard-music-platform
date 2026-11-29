// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { test, expect, vi } from "vitest";
import { PianoAcademyPlayer as PianoAcademy } from "./index";
import { lessonOneDefinition } from "./lesson-one";
import { keys, frequency, teachingKeys } from "./keyboard";

import { sampleFor } from "./piano-audio";

test("keyboard repeats two then three black keys with concert pitch", () => {
  expect(keys.filter(k => k.black).map(k => k.position)).toEqual([
    1, 2, 4, 5, 6, 8, 9, 11, 12, 13,
  ]);
  expect(keys.filter(k => !k.black)).toHaveLength(14);
  expect(frequency(69)).toBe(440);
  expect(frequency(60)).toBeCloseTo(261.626, 2);
});
test("both drawers, illustrated glossary, page turns and pitched key activation", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const dialog = HTMLDialogElement.prototype;
  dialog.showModal = function () {
    this.open = true;
  };
  dialog.close = function () {
    this.open = false;
  };
  HTMLElement.prototype.scrollTo = vi.fn();
  const starts: number[] = [];
  const stop = vi.fn(),
    close = vi.fn(async () => {});
  class TestAudio {
    resume = async () => {};
    close = close;
    currentTime = 0;
    state = "running";
    decodeAudioData = async () => ({});
    createBufferSource() {
      const playbackRate = { value: 0 };
      return {
        playbackRate,
        connect: (gain: unknown) => gain,
        start: () => starts.push(playbackRate.value),
        stop,
        disconnect: vi.fn(),
      };
    }
    createGain() {
      return {
        connect: vi.fn(),
        gain: { value: 1, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn() },
        disconnect: vi.fn(),
      };
    }
  }
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(2),
    }))
  );
  vi.stubGlobal("AudioContext", TestAudio);
  localStorage.clear();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const click = (s: string) =>
    act(() => host.querySelector<HTMLButtonElement>(s)!.click());
  try {
    act(() => root.render(<PianoAcademy lesson={lessonOneDefinition} />));
    expect(host.querySelector("dialog")!.open).toBe(false);
    click('button[aria-label="Trang sau"]');
    const pianoKeys = host.querySelectorAll("article:not([hidden]) .pa-key");
    for (const key of Array.from(pianoKeys)) {
      await act(async () => {
        key.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
        );
      });
      act(() =>
        key.dispatchEvent(
          new KeyboardEvent("keyup", { key: "Enter", bubbles: true })
        )
      );
    }
    expect(starts).toEqual(teachingKeys.map(k => sampleFor(k.midi).rate));
    expect(stop).toHaveBeenCalledTimes(36);
    click(".counts button");
    expect(host.querySelectorAll("dialog .marked")).toHaveLength(4);
    click('button[aria-label="Đóng"]');
    click('button[aria-label="Công cụ"]');
    expect(host.querySelectorAll("dialog button.pa-key")).toHaveLength(0);
    click("dialog .entry");
    expect(host.querySelector("dialog")!.open).toBe(false);
    const popupKeys = Array.from(
      host.querySelectorAll<HTMLButtonElement>(
        '[data-floating-tool="piano"] button.pa-key'
      )
    );
    expect(popupKeys).toHaveLength(88);
    expect(popupKeys.filter(k => k.classList.contains("white"))).toHaveLength(
      52
    );
    expect(popupKeys.filter(k => k.classList.contains("black"))).toHaveLength(
      36
    );
    expect(popupKeys[0].ariaLabel).toBe("La0");
    expect(popupKeys[87].ariaLabel).toBe("Đô8");
    let whites = 0;
    for (const [index, key] of popupKeys.entries()) {
      const midi = index + 21;
      const sharp = [1, 3, 6, 8, 10].includes(midi % 12);
      expect(parseFloat(key.style.left)).toBeCloseTo(
        ((whites - (sharp ? 0.3 : 0)) * 100) / 52
      );
      if (!sharp) whites++;
      key.setPointerCapture = vi.fn();
      await act(async () => {
        key.dispatchEvent(
          new MouseEvent("pointerdown", { bubbles: true, button: 0 })
        );
      });
      act(() =>
        key.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }))
      );
      expect(starts.at(-1)).toBeCloseTo(sampleFor(midi).rate);
    }
    click('button[aria-label="Đóng Piano"]');
    click("nav button");
    click(".entry");
    expect(host.querySelector("article:not([hidden]) h1")!.textContent).toBe(
      "01. Khám phá đàn Piano"
    );
    click('button[aria-label="Trang sau"]');
    expect(host.querySelector("article:not([hidden]) h1")!.textContent).toBe(
      "02. Cấu tạo bàn phím Piano"
    );
    const prev = 'button[aria-label="Trang trước"]';
    const next = 'button[aria-label="Trang sau"]';
    const position = () =>
      host.querySelector<HTMLSelectElement>(".page-picker select")!
        .selectedIndex + 1;
    const key = (target: Element, value: string, ctrlKey = false) =>
      act(() => {
        target.dispatchEvent(
          new KeyboardEvent("keydown", { key: value, bubbles: true, ctrlKey })
        );
      });
    const sharp = host.querySelector<HTMLButtonElement>(
      '.keyboard-groups-page button[aria-label="Đô♯3"]'
    )!;
    key(sharp, "ArrowRight");
    key(host.querySelector("select")!, "ArrowRight");
    key(document.body, "ArrowRight", true);
    expect(position()).toBe(2);
    const selected = sharp.getAttribute("aria-pressed");
    click(prev);
    expect(host.querySelector<HTMLButtonElement>(prev)!.disabled).toBe(true);
    for (let n = 2; n <= 8; n++) {
      key(document.body, "ArrowRight");
      expect(position()).toBe(n);
      if (n === 5) {
        expect(
          host.querySelector("article:not([hidden]) h1")!.textContent
        ).toBe("05. Tư thế ngồi và cách đặt bàn tay");
        expect(
          host.querySelector(
            'article:not([hidden]) img[alt="Tư thế ngồi đúng nhìn từ bên"]'
          )
        ).toBeTruthy();
      }
      if (n === 6)
        expect(
          host.querySelector("article:not([hidden]) h1")!.textContent
        ).toBe("06. Số ngón tay và vị trí đặt tay ban đầu");
      if (n === 7) {
        expect(
          host.querySelector("article:not([hidden]) h1")!.textContent
        ).toBe("07. Nhịp và tốc độ luyện tập");
        expect(
          host.querySelector(".lesson-completion button")!.textContent
        ).toBe("Đánh dấu đã học xong");
      }
      if (n === 8) {
        expect(
          host.querySelector("article:not([hidden]) h1")!.textContent
        ).toBe("08. Tổng kết bài học");
        expect(
          host.querySelector(".lesson-completion button")!.textContent
        ).toBe("Đánh dấu đã học xong");
        click("nav button");
        expect(
          host.querySelector(
            '.entry[aria-label="Trang 07 — Nhịp và tốc độ luyện tập, đã học xong"] .lesson-page-symbol'
          )?.textContent
        ).toBe("✓");
        expect(
          host.querySelector('.entry[aria-current="page"]')?.textContent
        ).toBe("Trang 08 — Tổng kết bài học");
        click('button[aria-label="Đóng"]');
      }
    }
    expect(host.querySelector<HTMLButtonElement>(next)!.disabled).toBe(true);
    for (let n = 7; n >= 1; n--) {
      key(document.body, "ArrowLeft");
      expect(position()).toBe(n);
      if (n === 2) {
        expect(
          host.querySelector('.keyboard-groups-page button[aria-label="Đô♯3"]')
        ).toBe(sharp);
        expect(sharp.getAttribute("aria-pressed")).toBe(selected);
      }
    }
    click(next);
    click(next);
    expect(host.querySelector("article:not([hidden]) h1")!.textContent).toBe(
      "03. Bảy nốt nhạc và quy luật lặp lại"
    );
    expect(host.querySelectorAll(".natural-repeat .white")).toHaveLength(22);
    expect(host.querySelectorAll(".natural-repeat .black")).toHaveLength(15);
    expect(host.querySelectorAll(".natural-repeat .white.chosen")).toHaveLength(
      4
    );
    const pageThreeKeys = ["Phím trắng 5", "Phím trắng 8", "Phím trắng 12"].map(
      note =>
        host.querySelector<HTMLButtonElement>(
          `.natural-practice button[aria-label="${note}"]`
        )!
    );
    for (const [index, note] of pageThreeKeys.entries()) {
      await act(async () => {
        note.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
        );
      });
      act(() =>
        note.dispatchEvent(
          new KeyboardEvent("keyup", { key: "Enter", bubbles: true })
        )
      );
      expect(note.getAttribute("aria-pressed")).toBe("true");
      expect(starts.at(-1)).toBeCloseTo(sampleFor([64, 67, 71][index]).rate);
    }
    click(prev);
    click(next);
    expect(
      pageThreeKeys.every(note => note.getAttribute("aria-pressed") === "true")
    ).toBe(true);
    click(".natural-check");
    expect(host.querySelector(".natural-result")!.textContent).toContain(
      "Chính xác"
    );
    click(prev);
    click(prev);
    click('button[aria-label="Công cụ"]');
    key(document.body, "ArrowRight");
    expect(position()).toBe(1);
    click('button[aria-label="Đóng"]');
    key(document.body, "m");
    expect(host.querySelector('button[aria-label="Bật tiếng"]')).toBeTruthy();
    expect(starts).toHaveLength(127);
    expect(close).toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    localStorage.clear();
  }
});
