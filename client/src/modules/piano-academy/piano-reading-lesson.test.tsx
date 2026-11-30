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
const practiceButton = (name: string) =>
  within(
    screen.getByRole("group", { name: "Chọn và xác nhận bài tập" })
  ).getByRole<HTMLButtonElement>("button", { name });
const practiceClick = (name: string) => fireEvent.click(practiceButton(name));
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
const fingers = { C4: "1", D4: "2", E4: "3" };

test.each([
  {
    score: scoreOne,
    id: "page-03",
    expected: melodies[0],
    tabName: "Bài mẫu 01",
    exercise: undefined,
  },
  {
    score: scoreTwo,
    id: "page-04",
    expected: melodies[1],
    tabName: "Bài mẫu 02",
    exercise: undefined,
  },
  ...practiceExercises.map(({ label, score }, index) => ({
    score,
    id: "page-04",
    expected: practiceMelodies[index],
    tabName: "Tự luyện",
    exercise: label,
  })),
])(
  "engraves and plays exact 2/4 bars for $tabName $exercise without retriggering half notes",
  async ({ score, id, expected, tabName, exercise }) => {
    await open(id);
    tab(tabName);
    if (exercise) practiceClick(exercise);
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
    expect(systems()).toHaveLength(2);
    expect(
      systems().map(system => system.querySelectorAll("[data-bar]").length)
    ).toEqual([4, 4]);
    expect(panel().querySelectorAll(".reading-final-barline")).toHaveLength(1);
    expect(panel().querySelectorAll("[data-meter='2/4']")).toHaveLength(4);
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
    expect(scoreNotes.map(el => el.getAttribute("transform"))).toEqual(
      readingNotes(score).map(
        note => `translate(0 ${92 - readingPitches[note.pitch].step * 8})`
      )
    );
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
  vi.useFakeTimers();
  await act(async () => {
    click("Nghe mẫu");
    await vi.advanceTimersByTimeAsync(0);
  });
  fireEvent.click(screen.getByRole("button", { name: "Tắt tiếng" }));
  expect(audio.volume).toHaveBeenLastCalledWith(0);
  await act(async () => {
    tab("Tự luyện");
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
  ).toBe("E4");
  expect(panel().querySelector("[data-playing='true']")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Trang trước" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2500);
  });
  expect(audio.start).toHaveLength(2);
  expect(audio.release).toHaveLength(2);
});

test("saves page 11 after its activities and page 12 after exploration and three separate self-confirmations", async () => {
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
  tab("Bài mẫu 01");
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
  tab("Tự luyện");
  expect(
    within(panel()).getAllByText("Bạn nhớ đọc tên nốt nhạc trước khi đàn nhé!")
  ).toHaveLength(1);
  expect(practiceExercises[0].score).toBe(scoreTwo);
  expect(
    screen.getAllByRole("button", { name: /^Bài tập 0[1-3]$/ })
  ).toHaveLength(3);
  click(/Ô 1, nốt 1/);
  click(/Ô 2, nốt 1/);
  expect(pageText("Đã xác nhận 0/3 bài")).toBeTruthy();
  expect(within(panel()).queryByText(/Chạm nốt|Câu tiếp theo/)).toBeNull();
  practiceClick("Tôi đã luyện tập");
  expect(practiceButton("Tôi đã luyện tập").disabled).toBe(true);
  practiceClick("Bài tập 02");
  expect(practiceButton("Tôi đã luyện tập").disabled).toBe(false);
  practiceClick("Tôi đã luyện tập");
  practiceClick("Bài tập 01");
  expect(practiceButton("Tôi đã luyện tập").disabled).toBe(true);
  expect(pageText("Đã xác nhận 2/3 bài")).toBeTruthy();
  expect(progress.read().passedExercisePageIds).toEqual(["page-02", "page-03"]);
  practiceClick("Bài tập 03");
  practiceClick("Tôi đã luyện tập");
  expect(pageText("Đã xác nhận 3/3 bài")).toBeTruthy();
  expect(progress.read().passedExercisePageIds).toEqual(["page-02", "page-03"]);
  await act(async () => {
    click("Nghe mẫu");
    await vi.advanceTimersByTimeAsync(16000);
  });
  expect(progress.read().passedExercisePageIds).toEqual(["page-02", "page-03"]);
  tab("Bài mẫu 02");
  await act(async () => {
    click(/Ô 1, nốt 1/);
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(progress.read().pages["page-04"].status).toBe("completed");
  expect(progress.read().pages["page-01"].status).toBe("completed");
  expect(first.read()).toEqual(earlier);
  vi.useRealTimers();
  view.unmount();
  await open();
  await waitFor(() => expect(pageText("Đã học xong trang này.")).toBeTruthy());
  expect(screen.getByText("Trang 12 / 16")).toBeTruthy();
  tab("Tự luyện");
  expect(pageText("Đã xác nhận 0/3 bài")).toBeTruthy();
  expect(pageText("Đã học xong trang này.")).toBeTruthy();
});

test("switching exercises cancels playback before the next note and starts the new score independently", async () => {
  await open("page-04");
  tab("Tự luyện");
  vi.useFakeTimers();
  await act(async () => {
    click("Nghe mẫu");
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(audio.start.map(note => note.midi)).toEqual([60]);
  practiceClick("Bài tập 02");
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
