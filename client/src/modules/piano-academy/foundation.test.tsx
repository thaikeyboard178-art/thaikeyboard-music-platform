// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  act,
  waitFor,
  within,
} from "@testing-library/react";
import { test, expect, vi, afterEach } from "vitest";
import { PianoAudio, sampleFor } from "./piano-audio";
import { LessonScreenControl } from "./lesson-screen";
import { KeyboardLesson } from "./keyboard-lesson";
import { OctaveCLesson } from "./octave-c-lesson";
import { PostureLesson } from "./posture-lesson";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function mockSound() {
  const start = vi.fn(),
    stop = vi.fn();
  const fetchMock = vi.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(10),
  }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "suspended";
      currentTime = 0;
      resume = async () => {};
      decodeAudioData = async () => ({});
      close = async () => {};
      createGain() {
        return {
          gain: { value: 0, setTargetAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
      createBufferSource() {
        return {
          playbackRate: { value: 1 },
          connect: (g: unknown) => g,
          start,
          stop,
        };
      }
    }
  );
  return { start, stop, fetchMock };
}
test("all 88 keys resolve to packaged recordings no more than one semitone from the root", () => {
  const roots = new Set<number>();
  for (let note = 21; note <= 108; note++) {
    const s = sampleFor(note);
    expect(s.url).toBeTruthy();
    expect(Math.abs(note - s.root)).toBeLessThanOrEqual(1);
    roots.add(s.root);
  }
  expect(roots.size).toBe(30);
});
test("gesture-only playback, concurrent voices, release during loading, cache and retry", async () => {
  const { start, stop, fetchMock } = mockSound();
  const piano = new PianoAudio(),
    loading = vi.fn();
  expect(fetchMock).not.toHaveBeenCalled();
  const abandoned = piano.press(21, loading);
  piano.release(21);
  await abandoned;
  expect(start).not.toHaveBeenCalled();
  await Promise.all([21, 60, 108].map(n => piano.press(n, loading)));
  expect(start).toHaveBeenCalledTimes(3);
  expect(fetchMock).toHaveBeenCalledTimes(3);
  piano.release(60);
  expect(stop).toHaveBeenCalledTimes(1);
  fetchMock.mockRejectedValueOnce(new Error("offline"));
  await expect(piano.press(54, loading)).rejects.toThrow("offline");
  await piano.press(54, loading);
  piano.dispose();
  expect(stop).toHaveBeenCalledTimes(4);
});
test("checks complete physical groups and keeps selection across orientation changes", async () => {
  mockSound();
  render(<KeyboardLesson openPiano={() => {}} explain={() => {}} />);
  async function choose(label: string) {
    await act(async () => {
      fireEvent.keyDown(screen.getByRole("button", { name: label }), {
        key: "Enter",
      });
      fireEvent.keyUp(screen.getByRole("button", { name: label }), {
        key: "Enter",
      });
    });
  }
  await choose("Đô♯3");
  await choose("Rê♯4");
  fireEvent.click(screen.getByText("Kiểm tra"));
  expect(screen.getByText(/Hãy chọn đủ/)).toBeTruthy();
  await choose("Rê♯4");
  await choose("Rê♯3");
  fireEvent(window, new Event("orientationchange"));
  fireEvent.click(screen.getByText("Kiểm tra"));
  expect(screen.getByText(/Đúng rồi/)).toBeTruthy();
  for (const label of ["Fa♯4", "Sol♯4", "La♯4"]) await choose(label);
  fireEvent.click(screen.getByText("Kiểm tra"));
  expect(screen.getByText("Hoàn thành hoạt động.")).toBeTruthy();
  fireEvent.click(screen.getByText("Thử lại"));
  expect(screen.getByText(/một nhóm 2/)).toBeTruthy();
});
test("fullscreen optional, gesture-only, denial recoverable and exit follows browser state", async () => {
  const el = document.createElement("div"),
    ref = { current: el };
  const show = vi
    .fn()
    .mockRejectedValueOnce(new Error("denied"))
    .mockResolvedValue(undefined);
  const exit = vi.fn();
  const request = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "requestFullscreen"
  );
  const set = (key: string, value: unknown) =>
    Object.defineProperty(document, key, { configurable: true, value });
  try {
    const ui = render(<LessonScreenControl container={ref} />);
    expect(screen.getByRole("button", { name: "Toàn màn hình" })).toBeTruthy();
    set("fullscreenEnabled", true);
    Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
      configurable: true,
      value: undefined,
    });
    ui.rerender(<LessonScreenControl container={ref} />);
    expect(screen.getByRole("button", { name: "Toàn màn hình" })).toBeTruthy();
    Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
      configurable: true,
      value: show,
    });
    ui.rerender(<LessonScreenControl container={ref} />);
    expect(show).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Toàn màn hình" }));
    const leaveFocus = await screen.findByRole("button", {
      name: "Thoát chế độ tập trung",
    });
    await waitFor(() => expect(el.dataset.immersive).toBe("focus"));
    fireEvent.click(leaveFocus);
    expect(show).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Toàn màn hình" }));
    await act(async () => {});
    set("fullscreenElement", el);
    set("exitFullscreen", exit);
    fireEvent(document, new Event("fullscreenchange"));
    fireEvent.click(
      screen.getByRole("button", { name: "Thoát toàn màn hình" })
    );
    expect(exit).toHaveBeenCalled();
  } finally {
    if (request)
      Object.defineProperty(
        HTMLElement.prototype,
        "requestFullscreen",
        request
      );
    else Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
    for (const k of [
      "fullscreenEnabled",
      "fullscreenElement",
      "exitFullscreen",
    ])
      Reflect.deleteProperty(document, k);
  }
});

test("page four uses one keyboard and preserves a capped, unlabelled answer across modes", async () => {
  mockSound();
  const complete = vi.fn();
  render(
    <OctaveCLesson
      title="Các nốt nhạc trên bàn phím Piano"
      intro=""
      active
      volume={1}
      onComplete={complete}
    />
  );
  const tab = (name: string) => screen.getByRole("tab", { name });
  const panel = () => screen.getByRole("tabpanel");
  const keyboard = () => panel().querySelector(".pa-keys")!;
  expect(keyboard().querySelectorAll(".pa-key")).toHaveLength(88);
  expect(keyboard().querySelectorAll(".chosen")).toHaveLength(8);
  fireEvent.click(tab("Thực hành"));
  const check = () =>
    screen.getByRole<HTMLButtonElement>("button", {
      name: "Kiểm tra",
    });
  expect(check().disabled).toBe(true);
  expect(keyboard().textContent).toBe("");
  async function play(midi: number) {
    const key = keyboard().querySelectorAll("button")[midi - 21];
    await act(async () => {
      fireEvent.keyDown(key, { key: "Enter" });
      fireEvent.keyUp(key, { key: "Enter" });
    });
  }
  await play(24);
  fireEvent.click(tab("Nghe âm vực"));
  expect(keyboard().querySelectorAll(".chosen")).toHaveLength(8);
  fireEvent.click(tab("Thực hành"));
  expect(keyboard().querySelectorAll(".chosen")).toHaveLength(1);
  for (const note of [36, 48, 60, 72, 84, 96, 108, 25]) await play(note);
  expect(keyboard().querySelectorAll(".chosen")).toHaveLength(8);
  expect(check().disabled).toBe(false);
  fireEvent.click(check());
  expect(within(panel()).getByText(/Chính xác!/)).toBeTruthy();
  expect(complete).toHaveBeenCalledTimes(1);
});

test("page five switches posture and hand illustrations and completes guided self-check only after all confirmations", () => {
  const complete = vi.fn();
  render(<PostureLesson completed={false} onComplete={complete} />);
  expect(
    screen.getByRole("img", { name: "Tư thế ngồi đúng nhìn từ bên" })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Cần điều chỉnh" }));
  expect(
    screen.getByRole("img", {
      name: "Tư thế gù lưng và ngồi quá sát đàn",
    })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Điểm tựa chân" }));
  expect(
    screen.getByRole("img", { name: "Bàn chân lơ lửng chưa có điểm tựa" })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Đúng · Góc chéo cao" }));
  expect(
    screen.getByRole("img", {
      name: "Minh họa đúng · góc chéo cao trên phím Piano",
    })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Cổ tay quá thấp" }));
  expect(
    screen.getByRole("img", {
      name: "Minh họa cổ tay quá thấp trên phím Piano",
    })
  ).toBeTruthy();

  const finish = screen.getByRole<HTMLButtonElement>("button", {
    name: "Hoàn tất kiểm tra tư thế",
  });
  expect(finish.disabled).toBe(true);
  for (const label of [
    "Tư thế ngồi thoải mái.",
    "Cánh tay và vai thả lỏng.",
    "Bàn tay cong tự nhiên.",
  ])
    fireEvent.click(screen.getByRole("button", { name: label }));
  expect(finish.disabled).toBe(false);
  fireEvent.click(finish);
  expect(screen.getByText("Em đã sẵn sàng bắt đầu luyện tập!")).toBeTruthy();
  expect(complete).toHaveBeenCalledTimes(1);
});
