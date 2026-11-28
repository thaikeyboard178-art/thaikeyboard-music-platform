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
  start: vi.fn(async () => {}),
  stop: vi.fn(),
}));

vi.mock("./tempo-metronome", () => ({ useTempoMetronome: engine.use }));

let beat: number | null;
let running: boolean;

beforeEach(() => {
  vi.clearAllMocks();
  beat = null;
  running = false;
  engine.stop.mockImplementation(() => {
    running = false;
    beat = null;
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

test("guides the hand and exercise choices, highlights all nine steps once and retains setup", () => {
  const view = render(<TempoLesson active volume={0.5} />);
  tab("Thực hành năm nốt");
  const select = () =>
    within(main()).getByRole<HTMLSelectElement>("combobox", {
      name: "Bài tập",
    });
  const right = [
    [60, 1],
    [62, 2],
    [64, 3],
    [65, 4],
    [67, 5],
  ];
  const left = [
    [48, 5],
    [50, 4],
    [52, 3],
    [53, 2],
    [55, 1],
  ];
  expect(sequence()).toEqual(right);
  expect(useOptions().beats).toBe(5);
  expect(main().querySelectorAll(".pa-key.white")).toHaveLength(8);
  expect(main().querySelectorAll(".pa-key.black")).toHaveLength(5);
  fireEvent.change(select(), { target: { value: "down" } });
  expect(sequence()).toEqual([...right].reverse());
  fireEvent.click(button("Tay trái"));
  expect(sequence()).toEqual([...left].reverse());
  fireEvent.change(select(), { target: { value: "both" } });
  const both = [...left, ...left.slice(0, -1).reverse()];
  expect(sequence()).toEqual(both);
  expect(useOptions().beats).toBe(9);
  expect(within(main()).getByRole("button", { name: "Đô3" })).toBeTruthy();
  expect(within(main()).getByRole("button", { name: "Sol3" })).toBeTruthy();
  expect(within(main()).queryByRole("button", { name: "Sol4" })).toBeNull();

  fireEvent.click(button("Phát"));
  running = true;
  for (let index = 0; index < both.length; index++) {
    beat = index;
    view.rerender(<TempoLesson active volume={0.5} />);
    const markers = [...main().querySelectorAll(".tempo-note")];
    expect(
      markers.filter(node => node.getAttribute("aria-current") === "step")
    ).toEqual([markers[index]]);
  }
  const finish = useOptions().onEnd;
  running = false;
  beat = null;
  act(() => finish());
  expect(within(main()).getByText("Đã hết lượt luyện.")).toBeTruthy();
  tab("Nghe phách đều");
  tab("Thực hành năm nốt");
  expect(select().value).toBe("both");
  expect(button("Tay trái").getAttribute("aria-pressed")).toBe("true");
  expect(sequence()).toEqual(both);
});
