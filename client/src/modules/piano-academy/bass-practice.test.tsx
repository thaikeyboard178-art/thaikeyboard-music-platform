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
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Router } from "wouter";
import PianoAcademy from "./index";
import { createAcademyStores } from "./academy-storage";
import { lessonTwoDefinition } from "./lesson-two";
import { lessonPath } from "./paths";
import {
  createReadingPracticeStore,
  generateSupplement,
  isSupplement,
} from "./reading-practice";

const audio = vi.hoisted(() => ({
  attacks: [] as { midi: number; at: number }[],
  releases: [] as { midi: number; at: number }[],
}));
vi.mock("./piano-audio", () => ({
  PianoAudio: class {
    held = new Set<number>();
    setVolume() {}
    async press(midi: number) {
      this.held.add(midi);
      await Promise.resolve();
      if (!this.held.has(midi)) return "released";
      audio.attacks.push({ midi, at: performance.now() });
      return "playing";
    }
    release(midi: number) {
      if (this.held.delete(midi) && audio.attacks.at(-1)?.midi === midi)
        audio.releases.push({ midi, at: performance.now() });
    }
    silence() {
      for (const midi of this.held) this.release(midi);
    }
    dispose() {
      this.silence();
    }
  },
}));

const url = lessonPath(lessonTwoDefinition);
const panel = () => screen.getByRole("tabpanel");
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const tab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));
const progress = () => createAcademyStores(lessonTwoDefinition).progress.read();

const pitches = ["C3", "D3", "E3", "F3", "G3", "A3", "B3", "C4"];
const names = ["Đô", "Rê", "Mi", "Fa", "Sol", "La", "Si", "Đô"];
const midi = [48, 50, 52, 53, 55, 57, 59, 60];

beforeEach(() => {
  localStorage.clear();
  audio.attacks.length = 0;
  audio.releases.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 404 }))
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  HTMLElement.prototype.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, "", "/");
});

async function open(page: 13 | 14 | 15) {
  history.replaceState(null, "", url + "?page=page-0" + (page - 8));
  const view = render(
    <Router>
      <PianoAcademy />
    </Router>
  );
  await screen.findByText("Trang " + page + " / 16");
  await screen.findByRole("heading", { level: 1 });
  return view;
}

test("page 13 explores all eight bass notes, quizzes both rounds and keeps completion after reload", async () => {
  const view = await open(13);
  expect(screen.getAllByRole("tab").map(el => el.textContent)).toEqual([
    "Khám phá 8 nốt",
    "Tìm tên nốt",
    "Tìm vị trí nốt",
  ]);
  const svg = panel().querySelector("svg[data-staff]")!;
  expect(
    svg.querySelector("[data-staff-clef=bass]")?.getAttribute("transform")
  ).toMatch(/^translate\(0 54\)/);
  expect(
    [...svg.querySelectorAll("ellipse[data-staff-note]")].map(el =>
      Number(el.getAttribute("cy"))
    )
  ).toEqual([78, 70, 62, 54, 46, 38, 30, 22]);
  const ledger = svg.querySelectorAll("[data-staff-ledger]");
  expect(ledger).toHaveLength(1);
  expect(ledger[0].getAttribute("data-staff-ledger")).toBe("10");
  for (const [i, pitch] of pitches.entries()) {
    await act(async () => click(names[i] + " · " + pitch));
    expect(audio.attacks.at(-1)?.midi).toBe(midi[i]);
    const piano = panel().querySelector<HTMLElement>(
      ".treble-explore-keyboard"
    )!;
    expect(
      within(piano)
        .getByRole("button", { name: names[i] + pitch[1] })
        .getAttribute("aria-pressed")
    ).toBe("true");
  }
  click("Tên trên khuông");
  expect(svg.querySelectorAll(".pa-staff-caption")).toHaveLength(0);
  expect(progress().passedExercisePageIds).not.toContain("page-05");

  tab("Tìm tên nốt");
  const nameOrder = [0, 3, 6, 1, 4, 7, 2, 5];
  expect(
    panel().querySelector("[data-staff-note]")?.getAttribute("data-staff-note")
  ).toBe("3");
  expect(panel().querySelector(".pa-staff-caption")).toBeNull();
  for (const [q, i] of nameOrder.entries()) {
    await act(async () => click(i === 0 ? "Đô3" : i === 7 ? "Đô4" : names[i]));
    if (q < 7) click("Câu tiếp theo");
  }
  expect(screen.getByText("Đã trả lời đúng cả 8 câu.")).toBeTruthy();
  expect(progress().passedExercisePageIds).not.toContain("page-05");

  tab("Tìm vị trí nốt");
  expect(panel().querySelector("[data-staff-note]")).toBeNull();
  click("Vị trí trên khuông A");
  click("Vì sao?");
  const explanation = screen.getByRole("dialog");
  expect(within(explanation).getByText(/dòng thứ tư/)).toBeTruthy();
  fireEvent.click(within(explanation).getByRole("button", { name: "Đóng" }));
  for (const [q, i] of [3, 7, 0, 5, 2, 6, 4, 1].entries()) {
    await act(async () =>
      click("Vị trí trên khuông " + String.fromCharCode(65 + i))
    );
    if (q < 7) click("Câu tiếp theo");
  }
  expect(progress().passedExercisePageIds).toEqual(["page-05"]);
  view.unmount();
  await open(13);
  expect(screen.getByText("Bạn đã hoàn thành trang này.")).toBeTruthy();
});

const melodies = [
  ["C4 C4", "C4", "B3 B3", "B3", "A3 A3", "B3", "B3 B3", "C4"],
  ["C4 B3", "A3", "B3 C4", "B3", "C4 A3", "B3", "A3 B3", "C4"],
  ["A3 B3", "C4", "B3 A3", "C4", "C4 B3", "A3", "B3 C4", "C4"],
  ["C4 A3", "B3", "A3 C4", "B3", "B3 A3", "C4", "A3 B3", "C4"],
];
const fingers: Record<string, string> = { C4: "1", B3: "2", A3: "3" };
const steps: Record<string, number> = { C4: 10, B3: 9, A3: 8 };
const notes = () => [
  ...document.querySelectorAll("article:not([hidden]) [data-score-note]"),
];
const signature = () =>
  notes().map(el => [
    el.getAttribute("data-pitch"),
    el.getAttribute("data-beats"),
  ]);

test.each(melodies.map((bars, index) => ({ bars, index })))(
  "engraves the exact left-hand score $index on the bass staff",
  async ({ bars, index }) => {
    await open(index === 0 ? 14 : 15);
    if (index !== 0) tab("Bài tập 0" + index);
    const score = notes();
    expect(score.map(el => el.getAttribute("data-pitch"))).toEqual(
      bars.flatMap(bar => bar.split(" "))
    );
    expect(score.map(el => Number(el.getAttribute("data-beats")))).toEqual(
      bars.flatMap(bar => (bar.includes(" ") ? [1, 1] : [2]))
    );
    expect(
      document.querySelectorAll("article:not([hidden]) [data-meter='2/4']")
    ).toHaveLength(2);
    const space = Number(
      document
        .querySelector("article:not([hidden]) [data-staff-space]")!
        .getAttribute("data-staff-space")
    );
    for (const el of score) {
      const pitch = el.getAttribute("data-pitch")!;
      const staff = el.closest("[data-clef]")!;
      expect(staff.getAttribute("data-clef")).toBe("bass");
      const baseline = Number(
        staff.querySelector(".reading-staff-line")!.getAttribute("y1")
      );
      expect(el.getAttribute("transform")).toBe(
        `translate(0 ${baseline - (steps[pitch] * space) / 2})`
      );
      expect(!!el.querySelector("[data-ledger]")).toBe(pitch === "C4");
      expect(el.nextElementSibling?.textContent).toBe(fingers[pitch]);
      expect(el.querySelector(".reading-stem")?.getAttribute("y2")).toBe(
        String(space * (51 / 16))
      );
    }
  }
);

test("page 14 holds half notes once for two beats and completes only on self-confirmation", async () => {
  const view = await open(14);
  expect(
    screen.getByText(
      "Đặt ngón cái tay trái lên Đô4, ngón trỏ lên Si3 và ngón giữa lên La3."
    )
  ).toBeTruthy();
  await act(async () => click(/Ô 1, nốt 1/));
  expect(progress().passedExercisePageIds).not.toContain("page-06");
  audio.attacks.length = 0;
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
  await act(async () => click("Nghe mẫu"));
  for (const [index, [pitch, duration]] of signature().entries()) {
    const midi = ({ A3: 57, B3: 59, C4: 60 } as Record<string, number>)[pitch!];
    expect(audio.attacks[index]?.midi).toBe(midi);
    expect(
      notes().filter(el => el.getAttribute("data-playing") === "true")
    ).toEqual([notes()[index]]);
    expect(notes()[index].nextElementSibling?.textContent).toBe(
      fingers[pitch!]
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Number(duration) * 1000 - 1);
    });
    expect(audio.attacks).toHaveLength(index + 1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
  }
  expect(audio.attacks).toHaveLength(12);
  expect(progress().passedExercisePageIds).not.toContain("page-06");
  click("Tôi đã luyện tập");
  expect(progress().passedExercisePageIds).toEqual(["page-06"]);
  vi.useRealTimers();
  view.unmount();
  await open(14);
  expect((button("Đã luyện") as HTMLButtonElement).disabled).toBe(true);
});

test("page 15 saves left random separately, restores it and requires its own three confirmations", async () => {
  const right = createReadingPracticeStore("legacy");
  right.openSupplement();
  right.confirm("exercise-01");
  const savedRight = right.read();
  const view = await open(15);
  expect(screen.getAllByRole("tab")).toHaveLength(4);
  click("Tôi đã luyện tập");
  tab("Bài tập bổ sung");
  const original = signature();
  expect(original.length).toBeGreaterThanOrEqual(8);
  expect(
    original.every(
      ([pitch]) => pitch === "A3" || pitch === "B3" || pitch === "C4"
    )
  ).toBe(true);
  click("Tôi đã luyện bài này");
  click("Tạo bài mới");
  const dialog = screen.getByRole("dialog", { name: "Thay bài tập bổ sung?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Tạo bài mới" }));
  const replacement = signature();
  expect(replacement).not.toEqual(original);
  expect(right.read()).toEqual(savedRight);
  expect(progress().passedExercisePageIds).toEqual([]);
  view.unmount();
  await open(15);
  expect((button("Đã luyện") as HTMLButtonElement).disabled).toBe(true);
  tab("Bài tập bổ sung");
  expect(signature()).toEqual(replacement);
  tab("Bài tập 02");
  click("Tôi đã luyện tập");
  expect(progress().passedExercisePageIds).toEqual([]);
  tab("Bài tập 03");
  click("Tôi đã luyện tập");
  expect(progress().passedExercisePageIds).toEqual(["page-07"]);
  expect(right.read()).toEqual(savedRight);
});

test("left supplement validation accepts only the bass practice range and eight complete 2/4 bars", () => {
  for (let i = 0; i < 1000; i++) {
    const score = generateSupplement(undefined, Math.random, "left");
    expect(isSupplement(score, "left")).toBe(true);
    expect(
      score.bars.every(
        bar =>
          bar.reduce<number>((sum, [, duration]) => sum + duration, 0) === 2
      )
    ).toBe(true);
  }
  const a = generateSupplement(undefined, () => 0, "left");
  const b = generateSupplement(undefined, () => 0.4, "right");
  expect(isSupplement(a, "right")).toBe(false);
  expect(isSupplement(b, "left")).toBe(false);
});
