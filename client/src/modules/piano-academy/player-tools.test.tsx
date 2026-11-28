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
import { PianoAcademyPlayer } from "./index";
import { lessonOneDefinition } from "./lesson-one";

function fakeVoice() {
  return {
    start: vi.fn<(at?: number) => void>(),
    stop: vi.fn<(at?: number) => void>(),
    disconnect: vi.fn(),
    connect: <T,>(node: T) => node,
  };
}

class TestAudio {
  static instances: TestAudio[] = [];
  state = "running";
  close = vi.fn(async () => {});
  decodeAudioData = async () => ({});
  destination = {};
  masters = [] as ReturnType<TestAudio["createGain"]>[];
  clicks = [] as ReturnType<typeof fakeVoice>[];
  notes = [] as ReturnType<typeof fakeVoice>[];
  private epoch = Date.now();

  constructor() {
    TestAudio.instances.push(this);
  }

  get currentTime() {
    return (Date.now() - this.epoch) / 1000;
  }

  createGain() {
    const gain = {
      value: 1,
      setTargetAtTime: vi.fn((level: number) => {
        gain.value = level;
      }),
      setValueAtTime: vi.fn((level: number) => {
        gain.value = level;
      }),
      exponentialRampToValueAtTime: vi.fn(),
    };
    const node = { gain, connect: <T,>(next: T) => next, disconnect: vi.fn() };
    this.masters.push(node);
    return node;
  }

  createOscillator() {
    const click = { ...fakeVoice(), frequency: { value: 0 } };
    this.clicks.push(click);
    return click;
  }

  createBufferSource() {
    const note = { ...fakeVoice(), playbackRate: { value: 1 } };
    this.notes.push(note);
    return note;
  }
}

const fetchSample = vi.fn<typeof fetch>();
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const panel = () => screen.getByRole<HTMLDialogElement>("dialog");
const tool = () => within(panel());
const page = () => screen.getByLabelText<HTMLSelectElement>("Chọn trang");
const article = () =>
  within(document.querySelector("article:not([hidden])") as HTMLElement);
const openTools = () => fireEvent.click(button("Công cụ"));
const openMetronome = () => {
  openTools();
  fireEvent.click(tool().getByRole("button", { name: "Metronome" }));
};
const hidePanel = () =>
  fireEvent.click(tool().getByRole("button", { name: "Đóng" }));
const play = async (label = "Phát", view = tool()) => {
  await act(async () =>
    fireEvent.click(view.getByRole("button", { name: label }))
  );
};
const advance = async (ms: number) => {
  await act(async () => vi.advanceTimersByTimeAsync(ms));
};
const freshResponse = () => new Response(new Uint8Array([1, 2, 3]));
const openPlayer = () =>
  render(<PianoAcademyPlayer lesson={lessonOneDefinition} />);

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  TestAudio.instances = [];
  fetchSample.mockReset().mockImplementation(async () => freshResponse());
  vi.stubGlobal("fetch", fetchSample);
  vi.stubGlobal("AudioContext", TestAudio);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  HTMLElement.prototype.scrollTo = vi.fn();
  localStorage.clear();
  history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "fullscreenElement");
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

test("an open tool stops the lesson click and sample, takes ownership on the same clock, and never resumes the lesson", async () => {
  openPlayer();
  fireEvent.change(page(), { target: { value: "6" } });
  fireEvent.click(article().getByRole("tab", { name: "Thực hành năm nốt" }));
  await play("Bắt đầu", article());
  await advance(40);
  const clock = TestAudio.instances.find(instance => instance.clicks.length)!;
  const piano = TestAudio.instances.find(instance => instance.notes.length)!;
  expect(clock.clicks).toHaveLength(1);
  expect(piano.notes).toHaveLength(1);

  openTools();
  expect(tool().queryByText("Chưa khả dụng")).toBeNull();
  for (const hidden of ["Nghe mẫu", "Nhật ký bài học", "Nhận xét giáo viên"])
    expect(tool().queryByText(hidden, { exact: true })).toBeNull();
  expect(clock.clicks[0].disconnect).toHaveBeenCalledOnce();
  expect(piano.notes[0].stop).toHaveBeenCalledOnce();
  await advance(1600);
  expect(clock.clicks).toHaveLength(1);
  expect(piano.notes).toHaveLength(1);

  fireEvent.click(tool().getByRole("button", { name: "Metronome" }));
  await play();
  expect(
    TestAudio.instances.filter(instance => instance.clicks.length)
  ).toEqual([clock]);
  await advance(40);
  expect(
    panel().querySelector(".tempo-count [aria-current]")?.textContent
  ).toBe("1");
  fireEvent.click(tool().getByRole("button", { name: "Về Công cụ" }));
  expect(clock.clicks.at(-1)?.disconnect).toHaveBeenCalledOnce();
  hidePanel();
  expect(article().getByRole("button", { name: "Bắt đầu" })).toBeTruthy();
  await advance(1600);
  expect(clock.clicks).toHaveLength(2);
  await play("Bắt đầu", article());
  expect(clock.clicks).toHaveLength(3);

  fireEvent.change(page(), { target: { value: "7" } });
  await advance(1200);
  expect(clock.clicks).toHaveLength(3);
});

test("one master level mutes metronome without changing tempo and restores the last audible value", async () => {
  const view = openPlayer();
  fireEvent.change(screen.getByRole("slider", { name: "Âm lượng tổng" }), {
    target: { value: "42" },
  });
  openMetronome();
  const bpm = tool().getByRole<HTMLInputElement>("slider", {
    name: "Tốc độ metronome (BPM)",
  });
  expect([bpm.min, bpm.max, bpm.value]).toEqual(["40", "208", "60"]);
  fireEvent.change(bpm, { target: { value: "208" } });
  expect(
    tool().getByRole<HTMLButtonElement>("button", { name: "Tăng 1 BPM" })
      .disabled
  ).toBe(true);
  fireEvent.click(tool().getByRole("button", { name: "Giảm 1 BPM" }));
  expect(bpm.value).toBe("207");
  await play();
  const [clock] = TestAudio.instances;
  const gain = clock.masters[0].gain;
  expect(gain.value).toBeCloseTo(0.42 * 0.26);
  const volume = tool().getByRole<HTMLInputElement>("slider", {
    name: "Âm lượng tổng",
  });
  fireEvent.change(volume, { target: { value: "0" } });
  expect(gain.value).toBe(0);
  expect(bpm.value).toBe("207");
  await advance(340);
  expect(clock.clicks).toHaveLength(2);
  fireEvent.click(tool().getByRole("button", { name: "Bật tiếng" }));
  expect(volume.value).toBe("42");
  expect(gain.value).toBeCloseTo(0.42 * 0.26);
  await play("Dừng");
  await advance(1500);
  expect(clock.clicks).toHaveLength(2);

  hidePanel();
  openMetronome();
  expect(
    tool().getByRole<HTMLInputElement>("slider", {
      name: "Tốc độ metronome (BPM)",
    }).value
  ).toBe("207");
  await play();
  const count = clock.clicks.length;
  view.unmount();
  expect(clock.close).toHaveBeenCalledOnce();
  await advance(800);
  expect(clock.clicks).toHaveLength(count);
  openPlayer();
  openMetronome();
  expect(tool().getByRole("button", { name: "Phát" })).toBeTruthy();
});

test("the popup retains settings and releases two notes and pending playback on close", async () => {
  openPlayer();
  openTools();
  fireEvent.click(tool().getByRole("button", { name: "Bàn phím ảo" }));
  fireEvent.change(tool().getByLabelText("Thu phóng"), {
    target: { value: "3" },
  });
  fireEvent.change(tool().getByLabelText("Vùng đàn"), {
    target: { value: "7" },
  });
  fireEvent.click(tool().getByRole("checkbox", { name: "Tên nốt" }));
  fireEvent.click(tool().getByRole("button", { name: "3 phím đen" }));
  expect(panel().querySelectorAll(".pa-key")).toHaveLength(88);
  expect(panel().querySelectorAll(".black.marked")).toHaveLength(21);

  function hold(name: string) {
    const key = tool().getByRole("button", { name });
    key.setPointerCapture = vi.fn();
    fireEvent(key, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    return key;
  }
  const volume = tool().getByRole<HTMLInputElement>("slider", {
    name: "Âm lượng tổng",
  });
  fireEvent.change(volume, { target: { value: "36" } });
  await act(async () => {
    hold("Đô4");
    hold("Mi4");
  });
  const [piano] = TestAudio.instances;
  expect(piano.notes).toHaveLength(2);
  expect(piano.masters[0].gain.value).toBeCloseTo(0.36 * 0.48);
  fireEvent.change(volume, { target: { value: "0" } });
  expect(piano.masters[0].gain.value).toBe(0);

  let finish!: (response: Response) => void;
  fetchSample.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  act(() => hold("Sol4"));
  hidePanel();
  expect(piano.notes.every(note => note.stop.mock.calls.length === 1)).toBe(
    true
  );
  expect(piano.close).toHaveBeenCalledOnce();
  await act(async () => finish(freshResponse()));
  expect(piano.notes).toHaveLength(2);
  expect(
    (screen.getByRole("slider", { name: "Âm lượng tổng" }) as HTMLInputElement)
      .value
  ).toBe("0");
  fireEvent.click(button("Bật tiếng"));
  expect(
    (screen.getByRole("slider", { name: "Âm lượng tổng" }) as HTMLInputElement)
      .value
  ).toBe("36");

  openTools();
  fireEvent.click(tool().getByRole("button", { name: "Bàn phím ảo" }));
  expect((tool().getByLabelText("Thu phóng") as HTMLSelectElement).value).toBe(
    "3"
  );
  expect((tool().getByLabelText("Vùng đàn") as HTMLSelectElement).value).toBe(
    "7"
  );
  expect(
    (tool().getByRole("checkbox", { name: "Tên nốt" }) as HTMLInputElement)
      .checked
  ).toBe(true);
  expect(
    tool()
      .getByRole("button", { name: "3 phím đen" })
      .getAttribute("aria-pressed")
  ).toBe("true");
  expect(panel().querySelector(".pa-key.down")).toBeNull();
});

test("Escape unwinds the tool, menu and Focus Mode with the right focus targets", async () => {
  openPlayer();
  const root = document.querySelector(".pa") as HTMLElement;
  fireEvent.keyDown(document.body, { key: "f" });
  expect(root.dataset.immersive).toBe("focus");
  openMetronome();
  expect(document.activeElement).toBe(
    tool().getByRole("button", { name: "Đóng" })
  );
  const slider = tool().getByRole("slider", { name: "Tốc độ metronome (BPM)" });
  slider.focus();
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  expect(page().value).toBe("0");

  await play();
  const escape = () =>
    fireEvent(panel(), new Event("cancel", { cancelable: true }));
  escape();
  expect(panel().getAttribute("class")).toContain("tools");
  expect(document.activeElement).toBe(
    tool().getByRole("button", { name: "Metronome" })
  );
  expect(root.dataset.immersive).toBe("focus");
  escape();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(button("Công cụ"));
  expect(root.dataset.immersive).toBe("focus");
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(root.dataset.immersive).toBeUndefined();
  await advance(1000);
  expect(TestAudio.instances[0].clicks).toHaveLength(1);

  fireEvent.keyDown(document.body, { key: "ArrowRight" });
  const inlinePopup = article().getByRole("button", {
    name: "Bàn phím 88 phím",
  });
  fireEvent.click(inlinePopup);
  hidePanel();
  expect(document.activeElement).toBe(inlinePopup);
  openTools();
  fireEvent.click(
    tool().getByRole("checkbox", { name: "Dùng phím tắt của Player" })
  );
  hidePanel();
  fireEvent.keyDown(document.body, { key: "ArrowRight" });
  expect(page().value).toBe("1");
});

test("rotation, native fullscreen exit, and pagehide cancel scheduled playback", async () => {
  const media = new EventTarget() as MediaQueryList;
  let portrait = false;
  Object.defineProperty(media, "matches", { get: () => portrait });
  vi.stubGlobal("matchMedia", () => media);
  let fullscreen: Element | null = null;
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => fullscreen,
  });

  openPlayer();
  const root = document.querySelector(".pa") as HTMLElement;
  fullscreen = root;
  fireEvent(document, new Event("fullscreenchange"));
  expect(root.dataset.immersive).toBe("native");
  openMetronome();
  await play();
  const [clock] = TestAudio.instances;
  fullscreen = null;
  fireEvent(document, new Event("fullscreenchange"));
  expect(root.dataset.immersive).toBeUndefined();
  expect(screen.queryByRole("dialog")).toBeNull();
  await advance(1500);
  expect(clock.clicks).toHaveLength(1);

  openMetronome();
  await play();
  portrait = true;
  act(() => media.dispatchEvent(new Event("change")));
  expect(screen.queryByRole("dialog")).toBeNull();
  await advance(1500);
  expect(clock.clicks).toHaveLength(2);

  portrait = false;
  act(() => media.dispatchEvent(new Event("change")));
  openMetronome();
  await play();
  fireEvent(window, new Event("pagehide"));
  expect(screen.queryByRole("dialog")).toBeNull();
  await advance(1500);
  expect(clock.clicks).toHaveLength(3);
});
