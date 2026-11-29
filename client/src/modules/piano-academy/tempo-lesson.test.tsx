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
import { TempoLesson } from "./tempo-lesson";

const engine = vi.hoisted(() => ({
  use: vi.fn(),
  start: vi.fn(async (prepare?: () => Promise<unknown>) => {
    await prepare?.();
  }),
  stop: vi.fn(),
}));
const sample = vi.hoisted(() => ({
  press: vi.fn(async (_midi: number) => "playing"),
  release: vi.fn(),
  silence: vi.fn(),
  dispose: vi.fn(),
  setVolume: vi.fn(),
}));

vi.mock("./tempo-metronome", () => ({ useTempoMetronome: engine.use }));
vi.mock("./piano-audio", () => ({
  PianoAudio: class {
    press = sample.press;
    release = sample.release;
    silence = sample.silence;
    dispose = sample.dispose;
    setVolume = sample.setVolume;
  },
}));

let beat: number | null;
let running: boolean;

beforeEach(() => {
  vi.clearAllMocks();
  beat = null;
  running = false;
  engine.stop.mockImplementation(() => {
    running = false;
    beat = null;
    useOptions()?.onStop?.();
  });
  engine.use.mockImplementation(() => ({
    playing: running,
    beat,
    error: null,
    start: engine.start,
    stop: engine.stop,
  }));
});

afterEach(cleanup);

const main = () => screen.getByRole("tabpanel");
const tab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));
const useOptions = () => engine.use.mock.calls.at(-1)?.[0];
const config = (values: Record<string, unknown>) =>
  expect(useOptions()).toEqual(expect.objectContaining(values));
const button = (name: string) =>
  within(main()).getByRole<HTMLButtonElement>("button", { name });

function sequence() {
  return Array.from(
    main().querySelectorAll<HTMLElement>(".tempo-note"),
    note => [Number(note.dataset.midi), Number(note.dataset.finger)]
  );
}

test("starts/stops the listening activity and cycles exactly 1–2–3–4–1", () => {
  const lesson = <TempoLesson active volume={0.5} />;
  const view = render(lesson);
  config({ active: true, bpm: 60, volume: 0.5 });
  expect(useOptions().beats).toBeUndefined();
  const count = () =>
    Array.from(main().querySelectorAll(".tempo-count [data-beat]"), node =>
      node.getAttribute("data-beat")
    );
  expect(count()).toEqual(["1", "2", "3", "4"]);
  fireEvent.click(button("Phát"));
  expect(engine.start).toHaveBeenCalledTimes(1);

  running = true;
  for (const [step, expected] of ["1", "2", "3", "4", "1"].entries()) {
    beat = step;
    view.rerender(<TempoLesson active volume={0.5} />);
    expect(
      main()
        .querySelector(".tempo-count [aria-current=step]")
        ?.getAttribute("data-beat")
    ).toBe(expected);
  }
  fireEvent.click(button("Dừng"));
  expect(engine.stop).toHaveBeenCalledTimes(1);
});

test("bounds the speed at 60–100 in 5 BPM steps and preserves it between activities", () => {
  const view = render(<TempoLesson active volume={0.5} />);
  tab("Điều chỉnh tốc độ");
  const slider = within(main()).getByRole<HTMLInputElement>("slider", {
    name: "Tốc độ (BPM)",
  });
  expect([slider.min, slider.max, slider.step, slider.value]).toEqual([
    "60",
    "100",
    "5",
    "60",
  ]);
  expect(button("Giảm 5 BPM").disabled).toBe(true);
  for (let bpm = 65; bpm <= 100; bpm += 5) {
    fireEvent.click(button("Tăng 5 BPM"));
    expect(slider.value).toBe(String(bpm));
    config({ bpm });
  }
  expect(button("Tăng 5 BPM").disabled).toBe(true);
  fireEvent.click(button("Giảm 5 BPM"));
  expect(slider.value).toBe("95");

  running = true;
  beat = 0;
  view.rerender(<TempoLesson active volume={0.5} />);
  const stops = engine.stop.mock.calls.length;
  fireEvent.change(slider, { target: { value: "85" } });
  config({ bpm: 85 });
  expect(button("Dừng")).toBeTruthy();
  tab("Nghe phách đều");
  expect(button("Dừng")).toBeTruthy();
  expect(engine.stop).toHaveBeenCalledTimes(stops);

  view.rerender(<TempoLesson active={false} volume={0} />);
  config({ active: false, volume: 0, bpm: 85 });
});

test.each([
  ["Tay phải", [60, 62, 64, 65, 67], [1, 2, 3, 4, 5]],
  ["Tay trái", [48, 50, 52, 53, 55], [5, 4, 3, 2, 1]],
])(
  "%s loops in eight beats and plays nine in one-shot",
  async (hand, pitches, fingers) => {
    const view = render(<TempoLesson active volume={0.5} />);
    tab("Thực hành năm nốt");
    const select = () =>
      within(main()).getByRole<HTMLSelectElement>("combobox", {
        name: "Bài tập",
      });
    expect(main().querySelectorAll(".pa-key.white")).toHaveLength(8);
    expect(main().querySelectorAll(".pa-key.black")).toHaveLength(5);
    fireEvent.click(button(hand));
    fireEvent.change(select(), { target: { value: "both" } });
    const up = pitches.map((midi, index) => [midi, fingers[index]]);
    const both = [...up, ...up.slice(0, -1).reverse()];
    const loop = both.slice(0, -1);
    expect(sequence()).toEqual(both);
    expect(within(main()).getByText("(Đô)")).toBeTruthy();
    expect(useOptions().beats).toBeUndefined();
    expect(main().querySelectorAll(".tempo-rest")).toHaveLength(0);

    await act(async () => fireEvent.click(button("Bắt đầu")));
    expect(sample.release.mock.calls.flat()).toEqual(pitches);
    sample.press.mockClear();
    running = true;
    for (let index = 0; index < 17; index++) {
      beat = index;
      view.rerender(<TempoLesson active volume={0.5} />);
      await act(async () => useOptions().onBeat(index));
      const markers = [...main().querySelectorAll(".tempo-note")];
      expect(
        markers.filter(node => node.getAttribute("aria-current") === "step")
      ).toEqual([markers[index % 8]]);
      expect(
        main().querySelector(".tempo-count [aria-current=step]")?.textContent
      ).toBe(String((index % 4) + 1));
    }
    expect(sample.press.mock.calls.map(([midi]) => midi)).toEqual(
      [...loop, ...loop, loop[0]].map(([midi]) => midi)
    );
    expect(
      within(main()).getByText("Đô kết vòng trước và mở vòng mới.")
    ).toBeTruthy();
    expect(button("Dừng")).toBeTruthy();
    fireEvent.click(within(main()).getByRole("checkbox", { name: "Loop" }));
    expect(useOptions().beats).toBe(9);
    await act(async () => fireEvent.click(button("Bắt đầu")));
    sample.press.mockClear();
    running = true;
    for (let index = 0; index < 9; index++) {
      beat = index;
      view.rerender(<TempoLesson active volume={0.5} />);
      await act(async () => useOptions().onBeat(index));
    }
    expect(sample.press.mock.calls.map(([midi]) => midi)).toEqual(
      both.map(([midi]) => midi)
    );
    expect(
      main()
        .querySelector(".tempo-note:last-child")
        ?.getAttribute("aria-current")
    ).toBe("step");
    act(() => {
      engine.stop();
      useOptions().onEnd();
    });
    expect(button("Bắt đầu")).toBeTruthy();
    expect(within(main()).getByText("Đã hết lượt luyện.")).toBeTruthy();
    tab("Nghe phách đều");
    tab("Thực hành năm nốt");
    expect(select().value).toBe("both");
    expect(button(hand).getAttribute("aria-pressed")).toBe("true");
    expect(
      (
        within(main()).getByRole("checkbox", {
          name: "Loop",
        }) as HTMLInputElement
      ).checked
    ).toBe(false);
    expect(sequence()).toEqual(both);
  }
);

test.each([
  ["up", [60, 62, 64, 65, 67]],
  ["down", [67, 65, 64, 62, 60]],
])(
  "loops %s with three silent Piano beats and stops cleanly",
  async (drill, notes) => {
    const view = render(<TempoLesson active volume={0.5} />);
    tab("Thực hành năm nốt");
    fireEvent.change(
      within(main()).getByRole("combobox", { name: "Bài tập" }),
      { target: { value: drill } }
    );
    expect(main().querySelectorAll(".tempo-rest")).toHaveLength(3);
    await act(async () => fireEvent.click(button("Bắt đầu")));
    sample.press.mockClear();
    running = true;
    for (let index = 0; index < 17; index++) {
      beat = index;
      view.rerender(<TempoLesson active volume={0.5} />);
      const before = sample.press.mock.calls.length;
      await act(async () => useOptions().onBeat(index));
      const resting = index % 8 >= 5;
      expect(sample.press.mock.calls.length - before).toBe(resting ? 0 : 1);
      expect(
        main().querySelector(".tempo-rest[aria-current=step]") !== null
      ).toBe(resting);
      expect(main().querySelector(".tempo-keyboard .chosen") !== null).toBe(
        !resting
      );
      expect(
        main().querySelector(".tempo-count [aria-current=step]")?.textContent
      ).toBe(String((index % 4) + 1));
    }
    expect(sample.press.mock.calls.map(([midi]) => midi)).toEqual([
      ...notes,
      ...notes,
      notes[0],
    ]);
    sample.silence.mockClear();
    fireEvent.click(button("Dừng"));
    expect(sample.silence).toHaveBeenCalledOnce();
    sample.press.mockClear();
    await act(async () => useOptions().onBeat(17));
    expect(sample.press).not.toHaveBeenCalled();
  }
);
