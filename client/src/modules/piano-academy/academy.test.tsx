// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { test, expect, vi } from "vitest";
import PianoAcademy from "./index";
import { keys, frequency } from "./keyboard";

test("keyboard repeats two then three black keys with concert pitch", () => {
  expect(keys.filter(k => k.black).map(k => k.position)).toEqual([
    1, 2, 4, 5, 6, 8, 9, 11, 12, 13,
  ]);
  expect(keys.filter(k => !k.black)).toHaveLength(14);
  expect(frequency(69)).toBe(440);
  expect(frequency(60)).toBeCloseTo(261.626, 2);
});
test("both drawers, illustrated glossary, page turns and pitched key activation", () => {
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
    createOscillator() {
      const frequency = { value: 0 };
      return {
        frequency,
        connect: () => ({ connect: vi.fn() }),
        start: () => starts.push(frequency.value),
        stop,
      };
    }
    createGain() {
      return {
        connect: vi.fn(),
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
      };
    }
  }
  vi.stubGlobal("AudioContext", TestAudio);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const click = (s: string) =>
    act(() => host.querySelector<HTMLButtonElement>(s)!.click());
  try {
    act(() => root.render(<PianoAcademy />));
    expect(host.querySelector("dialog")!.open).toBe(false);
    const pianoKeys = host.querySelectorAll(".pa-key");
    pianoKeys.forEach(key => {
      act(() =>
        key.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
        )
      );
      act(() =>
        key.dispatchEvent(
          new KeyboardEvent("keyup", { key: "Enter", bubbles: true })
        )
      );
    });
    expect(starts).toEqual(keys.map(k => frequency(k.midi)));
    expect(stop).toHaveBeenCalledTimes(24);
    click(".concepts button");
    expect(host.querySelectorAll("dialog .marked")).toHaveLength(4);
    click('button[aria-label="Đóng"]');
    click(".bar button");
    expect(host.querySelectorAll("dialog button.pa-key")).toHaveLength(0);
    click("dialog .entry");
    expect(host.querySelectorAll("dialog button.pa-key")).toHaveLength(88);
    const popupKeys = Array.from(
      host.querySelectorAll<HTMLButtonElement>("dialog button.pa-key")
    );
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
      act(() =>
        key.dispatchEvent(
          new MouseEvent("pointerdown", { bubbles: true, button: 0 })
        )
      );
      act(() =>
        key.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }))
      );
      expect(starts.at(-1)).toBeCloseTo(440 * 2 ** ((midi - 69) / 12));
    }
    click('button[aria-label="Đóng"]');
    click("nav button");
    click(".entry");
    expect(host.querySelector("h1")!.textContent).toBe("Khám phá bàn phím");
    click('button[aria-label="Trang sau"]');
    expect(host.querySelector("h1")!.textContent).toBe(
      "1. Cấu tạo bàn phím Piano"
    );
    expect(starts).toHaveLength(112);
    expect(close).toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
