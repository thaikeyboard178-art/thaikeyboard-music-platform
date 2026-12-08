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
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Router } from "wouter";
import PianoAcademy from "./index";
import { createAcademyStores } from "./academy-storage";
import { lessonOneDefinition } from "./lesson-one";
import { lessonTwoDefinition } from "./lesson-two";
import {
  createReadingPracticeStore,
  generateAlternatingSupplement,
  isAlternatingSupplement,
  generateSupplement,
  isSupplement,
} from "./reading-practice";
import { lessonPath } from "./paths";
import {
  practiceExercises,
  readingNotes,
  readingPitches,
  scoreOne,
  scoreTwo,
} from "./piano-reading-scores";

const audio = vi.hoisted(() => ({
  start: [] as Array<{ midi: number; at: number }>,
  release: [] as Array<{ midi: number; at: number }>,
  volume: vi.fn(),
}));

vi.mock("./piano-audio", () => ({
  PianoAudio: class {
    private held = new Map<number, { playing: boolean }>();
    setVolume = audio.volume;
    async press(midi: number) {
      const voice = { playing: false };
      this.held.set(midi, voice);
      await Promise.resolve();
      if (this.held.get(midi) !== voice) return "released";
      voice.playing = true;
      audio.start.push({ midi, at: performance.now() });
      return "playing";
    }
    release(midi: number) {
      if (this.held.get(midi)?.playing)
        audio.release.push({ midi, at: performance.now() });
      this.held.delete(midi);
    }
    silence() {
      for (const midi of this.held.keys()) this.release(midi);
    }
    dispose() {
      this.silence();
    }
  },
}));

const path = lessonPath(lessonTwoDefinition);
const panel = () => screen.getByRole("tabpanel");
const click = (name: string | RegExp) =>
  fireEvent.click(within(panel()).getByRole("button", { name }));
const tab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));
const action = (name: string) =>
  within(
    panel().closest("section.piano-reading")!
  ).getByRole<HTMLButtonElement>("button", { name });
const practiceClick = (name: string) => fireEvent.click(action(name));
const scoreSignature = () =>
  [...panel().querySelectorAll("[data-score-note]")].map(note => [
    note.getAttribute("data-pitch"),
    note.getAttribute("data-note-value"),
  ]);
const systems = () => [...panel().querySelectorAll("[data-system]")];
const pageText = (text: string) =>
  within(panel().closest("section.piano-reading")!).getByText(text);

beforeEach(() => {
  localStorage.clear();
  audio.start.length = 0;
  audio.release.length = 0;
  audio.volume.mockClear();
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

async function open(id?: string) {
  history.replaceState(null, "", path + (id ? "?page=" + id : ""));
  const view = render(
    <Router>
      <PianoAcademy />
    </Router>
  );
  await screen.findByRole("tablist", { name: "Nội dung luyện đọc Piano" });
  return view;
}

const melodies = [
  ["C4 C4", "C4", "D4 D4", "D4", "E4 E4", "D4", "D4 D4", "C4"],
  ["C4 D4", "E4", "D4 C4", "D4", "C4 E4", "D4", "E4 D4", "C4"],
];
const practiceMelodies = [
  melodies[1],
  ["E4 D4", "C4", "D4 E4", "C4", "C4 D4", "E4", "D4 C4", "C4"],
  ["C4 E4", "D4", "E4 C4", "D4", "D4 E4", "C4", "E4 D4", "C4"],
];
const fingers = { C4: "1", D4: "2", E4: "3", A3: "3", B3: "2" };

test.each([
  {
    score: scoreOne,
    id: "page-03",
    expected: melodies[0],
    tabName: "Bài tập",
  },
  ...practiceExercises.map(({ label, score }, index) => ({
    score,
    id: "page-04",
    expected: practiceMelodies[index],
    tabName: label,
  })),
])(
  "engraves and plays exact 2/4 bars for $tabName without retriggering half notes",
  async ({ score, id, expected, tabName }) => {
    await open(id);
    tab(tabName);
    expect(
      score.bars.map(bar => bar.map(([pitch]) => pitch).join(" "))
    ).toEqual(expected);
    expect(
      score.bars.map(bar =>
        bar.reduce<number>((sum, [, beats]) => sum + beats, 0)
      )
    ).toEqual(Array(8).fill(2));
    expect(score.bars.map(bar => bar.map(([, beats]) => beats))).toEqual([
      [1, 1],
      [2],
      [1, 1],
      [2],
      [1, 1],
      [2],
      [1, 1],
      [2],
    ]);
    expect(systems()).toHaveLength(1);
    expect(
      systems().map(system => system.querySelectorAll("[data-bar]").length)
    ).toEqual([8]);
    expect(panel().querySelectorAll(".reading-final-barline")).toHaveLength(1);
    expect(panel().querySelectorAll("[data-meter='2/4']")).toHaveLength(2);
    for (const system of systems()) {
      expect(
        system.querySelectorAll("[data-clef='bass'] .reading-staff-line")
      ).toHaveLength(5);
      expect(
        system.querySelector("[data-clef='bass'] [data-score-note]")
      ).toBeNull();
    }
    const scoreNotes = [...panel().querySelectorAll("[data-score-note]")];
    expect(scoreNotes.map(el => el.getAttribute("data-pitch"))).toEqual(
      readingNotes(score).map(note => note.pitch)
    );
    const svg = panel().querySelector("[data-staff-space]")!;
    const space = Number(svg.getAttribute("data-staff-space"));
    expect(space).toBeGreaterThanOrEqual(12);
    expect(scoreNotes.map(el => el.getAttribute("transform"))).toEqual(
      readingNotes(score).map(
        note =>
          `translate(0 ${6 * space - (readingPitches[note.pitch].step * space) / 2})`
      )
    );
    expect(panel().querySelectorAll("[data-staff-clef]")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /^Ô [15]–[48]$/ })).toBeNull();
    expect(panel().querySelectorAll("[data-ledger='C4']").length).toBe(
      scoreNotes.filter(el => el.getAttribute("data-pitch") === "C4").length
    );
    expect(
      panel().querySelectorAll("[data-note-value='half'] .reading-note-paper")
    ).toHaveLength(4);
    const fingerFor = (note: Element) =>
      note.parentElement?.querySelector(".reading-finger")?.textContent;
    expect(scoreNotes.map(fingerFor)).toEqual(
      readingNotes(score).map(note => fingers[note.pitch])
    );
    expect(
      panel().querySelector("[data-clef='bass'] .reading-finger")
    ).toBeNull();
    expect(
      within(panel()).getByText(
        "Tay phải: Đô dùng ngón 1, Rê dùng ngón 2, Mi dùng ngón 3."
      )
    ).toBeTruthy();

    vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
    await act(async () => {
      click("Nghe mẫu");
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(
      panel()
        .querySelector("[data-playing='true']")
        ?.getAttribute("data-score-note")
    ).toBe("0-0");
    click("Ẩn số ngón");
    expect(panel().querySelectorAll(".reading-finger")).toHaveLength(0);
    expect(panel().querySelectorAll("[data-score-note]")).toHaveLength(12);
    click("Hiện số ngón");
    let elapsed = 0;
    for (const [index, item] of readingNotes(score).entries()) {
      expect(audio.start[index]).toEqual({
        midi: readingPitches[item.pitch].midi,
        at: elapsed,
      });
      expect(
        panel()
          .querySelector("[data-playing='true']")
          ?.getAttribute("data-score-note")
      ).toBe(item.id);
      expect(
        panel().querySelector("[data-playing='true'] + .reading-finger")
          ?.textContent
      ).toBe(fingers[item.pitch]);
      expect(
        panel()
          .querySelector("[data-playing-bar]")
          ?.getAttribute("data-playing-bar")
      ).toBe(String(item.bar + 1));
      const duration = item.beats * 1000;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(duration - 1);
      });
      expect(audio.start).toHaveLength(index + 1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      elapsed += duration;
      expect(audio.release[index]).toEqual({
        midi: readingPitches[item.pitch].midi,
        at: elapsed,
      });
    }
    expect(panel().querySelector("[data-playing='true']")).toBeNull();
    expect(audio.start).toHaveLength(12);
    expect(elapsed).toBe(16000);
  }
);

test("stops on tab and page changes and keeps mute and the selected note independent of score playback", async () => {
  await open("page-04");
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
  await act(async () => click("Nghe mẫu"));
  expect(audio.start).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Tắt tiếng" }));
  expect(audio.volume).toHaveBeenLastCalledWith(0);
  await act(async () => {
    tab("Bài tập 02");
    await vi.advanceTimersByTimeAsync(3000);
  });
  expect(audio.start).toHaveLength(1);
  expect(audio.release).toHaveLength(1);
  await act(async () => {
    click(/Ô 2, nốt 1/);
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(
    panel().querySelector("[data-selected='true']")?.getAttribute("data-pitch")
  ).toBe("C4");
  expect(panel().querySelector("[data-playing='true']")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Trang trước" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2500);
  });
  expect(audio.start).toHaveLength(2);
  expect(audio.release).toHaveLength(2);
});

test("saves page 11 after its activities and page 12 only after three separate self-confirmations", async () => {
  const first = createAcademyStores(lessonOneDefinition).progress;
  first.mark("page-04", true);
  const earlier = first.read();
  const { progress } = createAcademyStores(lessonTwoDefinition);
  progress.mark("page-01", true);
  progress.passExercise("page-02");
  const view = await open("page-03");
  expect(progress.read().passedExercisePageIds).toEqual(["page-02"]);

  vi.useFakeTimers();
  await act(async () => {
    click("Nghe nốt đen");
    await vi.advanceTimersByTimeAsync(1000);
  });
  await act(async () => {
    click("Nghe nốt trắng");
    await vi.advanceTimersByTimeAsync(2000);
  });
  click("Nốt đen");
  expect(within(panel()).getByText("Chưa đúng. Bạn thử lại nhé.")).toBeTruthy();
  click("Nốt trắng");
  tab("Nhịp 2/4");
  click("1 phách");
  expect(progress.read().passedExercisePageIds).toEqual(["page-02"]);
  tab("Bài tập");
  await act(async () => {
    click(/Ô 1, nốt 1/);
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(pageText("Đã học xong trang này.")).toBeTruthy();
  expect(progress.read().pages["page-03"].status).toBe("completed");

  const help = within(panel()).getByRole("button", {
    name: "Vì sao nốt trắng kéo dài hai phách?",
  });
  help.focus();
  fireEvent.click(help);
  const modal = screen.getByRole("dialog");
  expect(within(modal).getByText(/chiếm trọn một ô nhịp/)).toBeTruthy();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(document.activeElement).toBe(help);

  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  expect(progress.read().passedExercisePageIds).toEqual(["page-02", "page-03"]);
  expect(
    within(panel()).getAllByText("Bạn nhớ đọc tên nốt nhạc trước khi đàn nhé!")
  ).toHaveLength(1);
  expect(practiceExercises[0].score).toBe(scoreTwo);
  expect(screen.getAllByRole("tab").map(item => item.textContent)).toEqual([
    "Bài tập 01",
    "Bài tập 02",
    "Bài tập 03",
    "Bài tập bổ sung",
  ]);
  expect(
    screen
      .getByRole("tab", { name: "Bài tập 01" })
      .getAttribute("aria-selected")
  ).toBe("true");
  click(/Ô 1, nốt 1/);
  click(/Ô 2, nốt 1/);
  await act(async () => {
    click("Nghe mẫu");
    await vi.advanceTimersByTimeAsync(16000);
  });
  expect(pageText("Đã xác nhận 0/3 bài")).toBeTruthy();
  expect(within(panel()).queryByText(/Chạm nốt|Câu tiếp theo/)).toBeNull();
  practiceClick("Tôi đã luyện tập");
  expect(action("Đã luyện").disabled).toBe(true);
  tab("Bài tập 02");
  expect(action("Tôi đã luyện tập").disabled).toBe(false);
  practiceClick("Tôi đã luyện tập");
  expect(pageText("Đã xác nhận 2/3 bài")).toBeTruthy();
  expect(progress.read().passedExercisePageIds).toEqual(["page-02", "page-03"]);
  vi.useRealTimers();
  view.unmount();

  const resumed = await open();
  await waitFor(() => expect(pageText("Đã xác nhận 2/3 bài")).toBeTruthy());
  expect(screen.getByText("Trang 12 / 16")).toBeTruthy();
  expect(action("Đã luyện").disabled).toBe(true);
  tab("Bài tập bổ sung");
  practiceClick("Tôi đã luyện bài này");
  expect(progress.read().passedExercisePageIds).toEqual(["page-02", "page-03"]);
  tab("Bài tập 02");
  expect(action("Đã luyện").disabled).toBe(true);
  tab("Bài tập 03");
  practiceClick("Tôi đã luyện tập");
  await waitFor(() => expect(pageText("Đã xác nhận 3/3 bài")).toBeTruthy());
  expect(progress.read().pages["page-04"].status).toBe("completed");
  expect(progress.read().pages["page-01"].status).toBe("completed");
  expect(first.read()).toEqual(earlier);
  resumed.unmount();

  await open();
  expect(pageText("Đã học xong trang này.")).toBeTruthy();
  expect(pageText("Đã xác nhận 3/3 bài")).toBeTruthy();
});

test("switching exercises cancels playback before the next note and starts the new score independently", async () => {
  await open("page-04");
  vi.useFakeTimers();
  await act(async () => {
    click("Nghe mẫu");
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(audio.start.map(note => note.midi)).toEqual([60]);
  tab("Bài tập 02");
  expect(panel().querySelector("[data-playing='true']")).toBeNull();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2500);
  });
  expect(audio.release.map(note => note.midi)).toEqual([60]);
  expect(audio.start).toHaveLength(1);
  await act(async () => {
    click("Nghe mẫu");
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(audio.start.map(note => note.midi)).toEqual([60, 64]);
  expect(pageText("Đã xác nhận 0/3 bài")).toBeTruthy();
});

test("generates valid 2/4 scores, validates stored records and avoids exact repeats", () => {
  let seed = 42;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let i = 0; i < 1000; i++) {
    const generated = generateSupplement(undefined, rng);
    expect(isSupplement(generated)).toBe(true);
    expect(generated.meter).toBe("2/4");
    expect(generated.bars).toHaveLength(8);
    for (const bar of generated.bars) {
      expect(bar.map(([, beats]) => beats)).toEqual(
        bar.length === 1 ? [2] : [1, 1]
      );
      for (const [pitch] of bar) expect(["C4", "D4", "E4"]).toContain(pitch);
    }
  }
  const first = generateSupplement(undefined, () => 0);
  expect(generateSupplement(first.bars, () => 0)).not.toEqual(first);
  expect(isSupplement({ ...first, generatorVersion: 2 })).toBe(false);
  expect(isSupplement({ ...first, meter: "3/4" })).toBe(false);
  expect(isSupplement({ ...first, bars: first.bars.slice(1) })).toBe(false);
  expect(
    isSupplement({ ...first, bars: [[["F4", 2]], ...first.bars.slice(1)] })
  ).toBe(false);
  expect(
    isSupplement({ ...first, bars: [[["C4", 1]], ...first.bars.slice(1)] })
  ).toBe(false);
});

test("retains legacy page completion and isolates independent confirmations by storage scope", async () => {
  const { progress } = createAcademyStores(lessonTwoDefinition);
  progress.passExercise("page-04");
  await open("page-04");
  expect(pageText("Đã học xong trang này.")).toBeTruthy();
  expect(pageText("Đã xác nhận 3/3 bài")).toBeTruthy();
  expect(action("Đã luyện").disabled).toBe(true);

  const storeA = createReadingPracticeStore("account:qa-a");
  const secondTabA = createReadingPracticeStore("account:qa-a");
  const storeB = createReadingPracticeStore("account:qa-b");
  storeA.confirm("exercise-01");
  secondTabA.confirm("exercise-02");
  storeA.openSupplement();
  expect(secondTabA.read().confirmed).toEqual(["exercise-01", "exercise-02"]);
  expect(secondTabA.read().random?.score).toEqual(storeA.read().random?.score);
  expect(storeB.read().confirmed).toEqual([]);
  expect(storeB.read().random).toBeNull();
});

test("restores the random score and its practiced flag, with confirmation before replacement", async () => {
  const initial = await open("page-04");
  tab("Bài tập bổ sung");
  const original = scoreSignature();
  expect(original.length).toBeGreaterThanOrEqual(8);
  expect(panel().querySelectorAll("[data-bar]")).toHaveLength(8);
  expect(
    panel().querySelector("[data-clef='bass'] [data-score-note]")
  ).toBeNull();
  click("Ẩn số ngón");
  expect(scoreSignature()).toEqual(original);
  click("Hiện số ngón");

  vi.useFakeTimers();
  await act(async () => {
    click("Nghe mẫu");
    await vi.advanceTimersByTimeAsync(0);
  });
  const expectedPitch = original[0][0] as keyof typeof readingPitches;
  expect(audio.start[0].midi).toBe(readingPitches[expectedPitch].midi);
  expect(
    panel().querySelector("[data-playing='true'] + .reading-finger")
      ?.textContent
  ).toBe(fingers[expectedPitch]);
  expect(
    panel()
      .querySelector("[data-playing-bar]")
      ?.getAttribute("data-playing-bar")
  ).toBe("1");
  click("Dừng");
  practiceClick("Tôi đã luyện bài này");
  vi.useRealTimers();

  initial.unmount();
  await open("page-04");
  tab("Bài tập bổ sung");
  expect(scoreSignature()).toEqual(original);
  expect(action("Đã luyện").disabled).toBe(true);
  practiceClick("Tạo bài mới");
  let dialog = screen.getByRole("dialog", { name: "Thay bài tập bổ sung?" });
  const cancel = within(dialog).getByRole("button", {
    name: "Giữ bài hiện tại",
  });
  expect(document.activeElement).toBe(cancel);
  fireEvent.click(cancel);
  expect(scoreSignature()).toEqual(original);
  expect(document.activeElement).toBe(action("Tạo bài mới"));
  practiceClick("Tạo bài mới");
  dialog = screen.getByRole("dialog", { name: "Thay bài tập bổ sung?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Tạo bài mới" }));
  expect(scoreSignature()).not.toEqual(original);
  expect(action("Tôi đã luyện bài này").disabled).toBe(false);
  tab("Bài tập 01");
  expect(pageText("Đã xác nhận 0/3 bài")).toBeTruthy();
});

const twoClefMelodies = [
  ["C4 C4", "C4", "C4 C4", "C4", "C4 C4", "C4", "C4 C4", "C4"],
  ["C4 D4", "C4 B3", "D4", "B3", "D4 C4", "B3 C4", "C4", "C4"],
  ["C4 E4", "C4 A3", "D4", "B3", "E4 D4", "A3 B3", "C4", "C4"],
];

const engravedNotes = (bar: number) => [
  ...panel().querySelectorAll(`[data-score-note^="${bar}-"]`),
];

test.each(twoClefMelodies.map((bars, index) => ({ bars, index })))(
  "page 16 keeps the exact measures and fingering of exercise $index in one system",
  async ({ bars, index }) => {
    await open("page-08");
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    expect(
      screen
        .getByRole("tab", { name: "Bài tập 01" })
        .getAttribute("aria-selected")
    ).toBe("true");
    tab("Bài tập 0" + (index + 1));
    expect(systems()).toHaveLength(1);
    expect(panel().querySelectorAll("[data-bar]")).toHaveLength(8);
    expect(panel().querySelectorAll("[data-staff-clef]")).toHaveLength(2);
    expect(panel().querySelectorAll("[data-meter]")).toHaveLength(2);
    const space = Number(
      panel()
        .querySelector("[data-staff-space]")
        ?.getAttribute("data-staff-space")
    );
    for (const [bar, expected] of bars.entries()) {
      const hand = bar % 2 === 0 ? "right" : "left";
      const staff = hand === "right" ? "treble" : "bass";
      const notes = engravedNotes(bar);
      expect(notes.map(n => n.getAttribute("data-pitch")).join(" ")).toBe(
        expected
      );
      expect(notes.map(n => n.getAttribute("data-beats"))).toEqual(
        notes.length === 2 ? ["1", "1"] : ["2"]
      );
      for (const note of notes) {
        const pitch = note.getAttribute(
          "data-pitch"
        ) as keyof typeof readingPitches;
        expect(note.closest("[data-clef]")?.getAttribute("data-clef")).toBe(
          staff
        );
        expect(note.getAttribute("data-hand")).toBe(hand);
        expect(note.nextElementSibling?.textContent).toBe(fingers[pitch]);
        if (pitch === "C4") {
          const bass = staff === "bass";
          const lines = note
            .closest("[data-clef]")!
            .querySelectorAll(".reading-staff-line");
          const line = Number(lines[bass ? 4 : 0].getAttribute("y1"));
          const head = Number(
            note.getAttribute("transform")?.match(/translate\(0 (.+)\)/)?.[1]
          );
          expect(head - line).toBeCloseTo(bass ? -space : space);
          expect(note.querySelector("[data-ledger=C4]")).toBeTruthy();
        }
      }
    }
  }
);

test("page 16 plays one note at a time and moves the highlight between the two staves", async () => {
  await open("page-08");
  const question = "Vì sao Đô4 xuất hiện ở hai vị trí khác nhau?";
  click(question);
  const dialog = screen.getByRole("dialog", { name: question });
  expect(
    within(dialog).getByText(/Cả hai đều là cùng một nốt Đô4/)
  ).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
  tab("Bài tập 03");

  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
  await act(async () => click("Nghe mẫu"));
  let elapsed = 0;
  for (const [bar, expected] of twoClefMelodies[2].entries()) {
    const pitches = expected.split(" ") as Array<keyof typeof readingPitches>;
    const duration = (2 / pitches.length) * 1000;
    for (const [index, pitch] of pitches.entries()) {
      const highlighted = panel().querySelector("[data-playing='true']");
      expect(highlighted?.getAttribute("data-score-note")).toBe(
        bar + "-" + index
      );
      expect(highlighted?.nextElementSibling?.textContent).toBe(fingers[pitch]);
      expect(
        panel()
          .querySelector("[data-playing-bar]")
          ?.getAttribute("data-playing-staff")
      ).toBe(bar % 2 === 0 ? "treble" : "bass");
      expect(audio.start.at(-1)).toEqual({
        midi: readingPitches[pitch].midi,
        at: elapsed,
      });
      expect(audio.start.length - audio.release.length).toBe(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(duration);
      });
      elapsed += duration;
    }
  }
  expect(elapsed).toBe(16000);
  expect(audio.start).toHaveLength(12);
  expect(audio.release).toHaveLength(12);
  expect(
    createAcademyStores(lessonTwoDefinition).progress.read()
      .passedExercisePageIds
  ).not.toContain("page-08");
});

test("validates 1,000 alternating scores and rejects swapped hands and out-of-range pitches", () => {
  let seed = 1602;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let i = 0; i < 1000; i++) {
    const score = generateAlternatingSupplement(undefined, rng);
    expect(isAlternatingSupplement(score)).toBe(true);
    expect(score.measures).toHaveLength(8);
    for (const [index, measure] of score.measures.entries()) {
      const right = index % 2 === 0;
      expect(measure.staff).toBe(right ? "treble" : "bass");
      expect(measure.hand).toBe(right ? "right" : "left");
      expect(measure.notes.map(([, beats]) => beats)).toEqual(
        measure.notes.length === 2 ? [1, 1] : [2]
      );
      const allowed = right ? ["C4", "D4", "E4"] : ["A3", "B3", "C4"];
      for (const [pitch] of measure.notes) expect(allowed).toContain(pitch);
    }
  }
  const first = generateAlternatingSupplement(undefined, () => 0);
  expect(generateAlternatingSupplement(first.measures, () => 0)).not.toEqual(
    first
  );
  expect(
    isAlternatingSupplement({
      ...first,
      measures: [...first.measures].reverse(),
    })
  ).toBe(false);
  expect(
    isAlternatingSupplement({
      ...first,
      measures: [
        { ...first.measures[0], notes: [["A3", 2]] },
        ...first.measures.slice(1),
      ],
    })
  ).toBe(false);
});

test("page 16 restores its independent random exercise and only three self-confirmations count", async () => {
  const { progress } = createAcademyStores(lessonTwoDefinition);
  const right = createReadingPracticeStore("legacy");
  const left = createReadingPracticeStore("legacy", true, "left");
  right.openSupplement();
  left.openSupplement();
  const originalRight = right.read();
  const originalLeft = left.read();
  const view = await open("page-08");
  click(/Ô 1, nốt 1/);
  expect(progress.read().passedExercisePageIds).toEqual([]);
  practiceClick("Tôi đã luyện tập");
  tab("Bài tập bổ sung");
  const original = scoreSignature();
  click("Ẩn số ngón");
  expect(scoreSignature()).toEqual(original);
  click("Hiện số ngón");
  practiceClick("Tôi đã luyện bài này");
  expect(progress.read().passedExercisePageIds).toEqual([]);
  practiceClick("Tạo bài mới");
  const dialog = screen.getByRole("dialog", { name: "Thay bài tập bổ sung?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Tạo bài mới" }));
  const replacement = scoreSignature();
  expect(replacement).not.toEqual(original);
  view.unmount();

  await open("page-08");
  expect(action("Đã luyện").disabled).toBe(true);
  tab("Bài tập bổ sung");
  expect(scoreSignature()).toEqual(replacement);
  tab("Bài tập 02");
  practiceClick("Tôi đã luyện tập");
  expect(progress.read().passedExercisePageIds).toEqual([]);
  tab("Bài tập 03");
  practiceClick("Tôi đã luyện tập");
  expect(progress.read().passedExercisePageIds).toEqual(["page-08"]);
  expect(right.read()).toEqual(originalRight);
  expect(left.read()).toEqual(originalLeft);
});
