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
import { AcademyStorage } from "./academy-storage";
import { lessonOneDefinition } from "./lesson-one";
import { FloatingWindow } from "./floating-window";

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
const pianoWindow = () => screen.getByRole("region", { name: "Piano" });
const pianoTool = () => within(pianoWindow());
const metronomeWindow = () => screen.getByRole("region", { name: "Metronome" });
const metronomeTool = () => within(metronomeWindow());
const page = () => screen.getByLabelText<HTMLSelectElement>("Chọn trang");
const article = () =>
  within(document.querySelector("article:not([hidden])") as HTMLElement);
const openTools = () => fireEvent.click(button("Công cụ"));
const openMetronome = () => {
  openTools();
  fireEvent.click(tool().getByRole("button", { name: "Metronome" }));
};
const openPiano = () => {
  openTools();
  fireEvent.click(tool().getByRole("button", { name: "Bàn phím ảo" }));
};
const hidePanel = () =>
  fireEvent.click(tool().getByRole("button", { name: "Đóng" }));
const play = async (label = "Phát", view = metronomeTool()) => {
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

test("the Tools menu stops lesson audio and the two metronomes hand off one clock", async () => {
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
  expect(screen.queryByRole("dialog")).toBeNull();
  await play();
  expect(
    TestAudio.instances.filter(instance => instance.clicks.length)
  ).toEqual([clock]);
  await advance(40);
  expect(
    metronomeWindow().querySelector(".tempo-count [aria-current]")?.textContent
  ).toBe("1");

  // The non-modal tool can give the clock back to the exercise.
  await play("Bắt đầu", article());
  expect(clock.clicks[1].disconnect).toHaveBeenCalledOnce();
  expect(metronomeTool().getByRole("button", { name: "Phát" })).toBeTruthy();
  await advance(40);
  expect(clock.clicks).toHaveLength(3);

  await play();
  expect(clock.clicks[2].disconnect).toHaveBeenCalledOnce();
  expect(article().getByRole("button", { name: "Bắt đầu" })).toBeTruthy();
  fireEvent.click(button("Đóng Metronome"));
  fireEvent.change(page(), { target: { value: "7" } });
  await advance(1200);
  expect(clock.clicks).toHaveLength(4);
  expect(
    TestAudio.instances.filter(instance => instance.clicks.length)
  ).toEqual([clock]);
});

test("both tools stay open and a minimized or covered metronome can be stopped", async () => {
  openPlayer();
  openMetronome();
  await play();
  fireEvent.click(button("Thu gọn Metronome"));
  expect(metronomeTool().queryByRole("slider")).toBeNull();
  expect(
    metronomeTool().getByRole("button", { name: "Dừng metronome" })
  ).toBeTruthy();
  openPiano();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(pianoWindow().style.zIndex).toBe("1");
  expect(metronomeWindow().style.zIndex).toBe("0");
  fireEvent.pointerDown(
    metronomeTool().getByRole("button", { name: "Mở rộng Metronome" })
  );
  expect(metronomeWindow().style.zIndex).toBe("1");
  fireEvent.change(page(), { target: { value: "1" } });
  expect(pianoWindow()).toBeTruthy();
  expect(
    metronomeTool().getByRole("button", { name: "Dừng metronome" })
  ).toBeTruthy();

  const [clock] = TestAudio.instances;
  await advance(1100);
  expect(clock.clicks).toHaveLength(2);
  openTools();
  fireEvent.click(tool().getByRole("button", { name: "Dừng metronome nổi" }));
  expect(document.activeElement).toBe(
    tool().getByRole("button", { name: "Đóng" })
  );
  hidePanel();
  expect(
    metronomeTool().queryByRole("button", { name: "Dừng metronome" })
  ).toBeNull();
  await advance(1200);
  expect(clock.clicks).toHaveLength(2);
  page().focus();
  fireEvent.click(button("Đóng Metronome"));
  expect(document.activeElement).toBe(button("Công cụ"));
});

test("one master level mutes metronome without changing tempo and restores the last audible value", async () => {
  const view = openPlayer();
  fireEvent.change(screen.getByRole("slider", { name: "Âm lượng tổng" }), {
    target: { value: "42" },
  });
  openMetronome();
  const bpm = metronomeTool().getByRole<HTMLInputElement>("slider", {
    name: "Tốc độ metronome (BPM)",
  });
  expect([bpm.min, bpm.max, bpm.value]).toEqual(["40", "208", "60"]);
  fireEvent.change(bpm, { target: { value: "208" } });
  expect(
    metronomeTool().getByRole<HTMLButtonElement>("button", {
      name: "Tăng 1 BPM",
    }).disabled
  ).toBe(true);
  fireEvent.click(metronomeTool().getByRole("button", { name: "Giảm 1 BPM" }));
  expect(bpm.value).toBe("207");
  await play();
  const [clock] = TestAudio.instances;
  const gain = clock.masters[0].gain;
  expect(gain.value).toBeCloseTo(0.42 * 0.26);
  const volume = screen.getByRole<HTMLInputElement>("slider", {
    name: "Âm lượng tổng",
  });
  fireEvent.change(volume, { target: { value: "0" } });
  expect(gain.value).toBe(0);
  expect(bpm.value).toBe("207");
  await advance(340);
  expect(clock.clicks).toHaveLength(2);
  fireEvent.click(button("Bật tiếng"));
  expect(volume.value).toBe("42");
  expect(gain.value).toBeCloseTo(0.42 * 0.26);
  await play("Dừng");
  await advance(1500);
  expect(clock.clicks).toHaveLength(2);

  fireEvent.click(button("Đóng Metronome"));
  openMetronome();
  expect(
    metronomeTool().getByRole<HTMLInputElement>("slider", {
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
  expect(metronomeTool().getByRole("button", { name: "Phát" })).toBeTruthy();
});

test("the sole Player volume controls live Piano and metronome gains together", async () => {
  openPlayer();
  openTools();
  expect(tool().queryByRole("slider", { name: "Âm lượng tổng" })).toBeNull();
  hidePanel();
  openPiano();
  openMetronome();
  await play();
  await act(async () => {
    fireEvent.keyDown(pianoTool().getByRole("button", { name: "Đô2" }), {
      key: "Enter",
    });
  });
  const [clock, piano] = TestAudio.instances;
  expect(clock.clicks.length).toBeGreaterThan(0);
  expect(piano.notes).toHaveLength(1);
  const volume = screen.getByRole<HTMLInputElement>("slider", {
    name: "Âm lượng tổng",
  });
  const expectLevel = (level: number) => {
    expect(clock.masters[0].gain.value).toBeCloseTo(level * 0.26);
    expect(piano.masters[0].gain.value).toBeCloseTo(level * 0.48);
  };
  for (const percent of [0, 100, 50]) {
    fireEvent.change(volume, { target: { value: String(percent) } });
    expectLevel(percent / 100);
  }
  fireEvent.click(button("Tắt tiếng"));
  expectLevel(0);
  fireEvent.click(button("Bật tiếng"));
  expectLevel(0.5);
  expect(volume.value).toBe("50");
});

test("the Piano retains settings and releases notes when minimized or closed", async () => {
  openPlayer();
  openPiano();
  fireEvent.click(button("Chuyển sang Piano gọn"));
  fireEvent.change(pianoTool().getByLabelText("Thu phóng"), {
    target: { value: "3" },
  });
  fireEvent.change(pianoTool().getByLabelText("Vùng đàn"), {
    target: { value: "7" },
  });
  fireEvent.click(pianoTool().getByRole("checkbox", { name: "Tên nốt" }));
  fireEvent.click(pianoTool().getByRole("button", { name: "3 phím đen" }));
  expect(pianoWindow().querySelectorAll(".pa-key")).toHaveLength(88);
  expect(pianoWindow().querySelectorAll(".black.marked")).toHaveLength(21);

  function hold(name: string) {
    const key = pianoTool().getByRole("button", { name });
    key.setPointerCapture = vi.fn();
    fireEvent(key, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    return key;
  }
  const volume = screen.getByRole<HTMLInputElement>("slider", {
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
  fireEvent.click(button("Thu gọn Piano"));
  expect(pianoWindow().querySelector(".pa-key")).toBeNull();
  expect(document.activeElement).toBe(button("Mở rộng Piano"));
  expect(piano.notes.every(note => note.stop.mock.calls.length === 1)).toBe(
    true
  );
  expect(piano.close).toHaveBeenCalledOnce();
  await act(async () => finish(freshResponse()));
  expect(piano.notes).toHaveLength(2);
  fireEvent.click(button("Mở rộng Piano"));
  expect(pianoWindow().querySelector(".pa-key.down")).toBeNull();
  fireEvent.click(button("Đóng Piano"));
  expect(
    (screen.getByRole("slider", { name: "Âm lượng tổng" }) as HTMLInputElement)
      .value
  ).toBe("0");
  fireEvent.click(button("Bật tiếng"));
  expect(
    (screen.getByRole("slider", { name: "Âm lượng tổng" }) as HTMLInputElement)
      .value
  ).toBe("36");

  openPiano();
  expect(pianoTool().getByLabelText<HTMLSelectElement>("Thu phóng").value).toBe(
    "3"
  );
  expect(pianoTool().getByLabelText<HTMLSelectElement>("Vùng đàn").value).toBe(
    "7"
  );
  expect(
    pianoTool().getByRole<HTMLInputElement>("checkbox", { name: "Tên nốt" })
      .checked
  ).toBe(true);
  expect(
    pianoTool()
      .getByRole("button", { name: "3 phím đen" })
      .getAttribute("aria-pressed")
  ).toBe("true");
  expect(pianoWindow().querySelector(".pa-key.down")).toBeNull();
});

test("Wide Piano starts at C2, preserves both mode regions, and retains the full keyboard", () => {
  openPlayer();
  openPiano();
  expect(pianoWindow().getAttribute("data-wide")).toBe("true");
  const region = () =>
    pianoTool().getByLabelText<HTMLSelectElement>("Vùng đàn");
  expect(region().value).toBe("2");
  expect(
    pianoWindow()
      .querySelector(".pa-key[tabindex='0']")
      ?.getAttribute("aria-label")
  ).toBe("Đô2");
  expect(pianoWindow().querySelectorAll(".pa-key.white")).toHaveLength(52);
  expect(pianoWindow().querySelectorAll(".pa-key.black")).toHaveLength(36);
  expect(pianoTool().getByRole("button", { name: "La0" })).toBeTruthy();
  expect(pianoTool().getByRole("button", { name: "Đô8" })).toBeTruthy();

  fireEvent.change(region(), { target: { value: "7" } });
  fireEvent.change(pianoTool().getByLabelText("Đánh dấu nhóm phím đen"), {
    target: { value: "3" },
  });
  fireEvent.click(button("Chuyển sang Piano gọn"));
  expect(region().value).toBe("4");
  expect(
    pianoTool()
      .getByRole("button", { name: "3 phím đen" })
      .getAttribute("aria-pressed")
  ).toBe("true");
  fireEvent.click(button("Chuyển sang Piano rộng"));
  fireEvent.click(button("Thu gọn Piano"));
  fireEvent.click(button("Mở rộng Piano"));
  expect(region().value).toBe("7");
  fireEvent.click(button("Đóng Piano"));
  openPiano();
  expect(pianoWindow().getAttribute("data-wide")).toBe("true");
  expect(region().value).toBe("7");
});

test("Metronome shows the right groups and unit and remembers them when reopened minimized", async () => {
  openPlayer();
  openMetronome();
  const meter =
    metronomeTool().getByLabelText<HTMLSelectElement>("Số chỉ nhịp");
  const bpm = metronomeTool().getByLabelText("Tốc độ metronome (BPM)");
  expect(meter.value).toBe("4/4");
  for (const [value, beats, dots, unit] of [
    ["2/4", 2, 0, "nốt đen"],
    ["3/4", 3, 0, "nốt đen"],
    ["4/4", 4, 0, "nốt đen"],
    ["3/8", 3, 0, "móc đơn"],
    ["6/8", 2, 6, "nốt đen chấm dôi"],
    ["9/8", 3, 9, "nốt đen chấm dôi"],
    ["12/8", 4, 12, "nốt đen chấm dôi"],
  ] as const) {
    fireEvent.change(meter, { target: { value } });
    expect(metronomeWindow().querySelectorAll("[data-beat]")).toHaveLength(
      beats
    );
    expect(
      metronomeWindow().querySelectorAll(".tool-subdivision i")
    ).toHaveLength(dots);
    expect(
      metronomeWindow().querySelector("[data-downbeat]")?.textContent
    ).toBe("1");
    expect(bpm.getAttribute("aria-valuetext")).toBe(`60 ${unit} mỗi phút`);
  }
  fireEvent.change(bpm, { target: { value: "93" } });
  await play();
  fireEvent.click(button("Thu gọn Metronome"));
  fireEvent.click(button("Đóng Metronome"));
  openMetronome();
  expect(metronomeTool().queryByLabelText("Số chỉ nhịp")).toBeNull();
  expect(
    metronomeTool().queryByRole("button", { name: "Dừng metronome" })
  ).toBeNull();
  fireEvent.click(button("Mở rộng Metronome"));
  expect(
    metronomeTool().getByLabelText<HTMLSelectElement>("Số chỉ nhịp").value
  ).toBe("12/8");
  expect(
    metronomeTool().getByLabelText<HTMLInputElement>("Tốc độ metronome (BPM)")
      .value
  ).toBe("93");
  expect(metronomeTool().getByRole("button", { name: "Phát" })).toBeTruthy();
});

test("Escape closes a focused floating tool before Focus Mode and restores the opener", async () => {
  openPlayer();
  const root = document.querySelector(".pa") as HTMLElement;
  fireEvent.keyDown(document.body, { key: "f" });
  expect(root.dataset.immersive).toBe("focus");
  openMetronome();
  expect(document.activeElement).toBe(
    metronomeTool().getByRole("button", { name: "Di chuyển Metronome" })
  );
  const slider = metronomeTool().getByRole("slider", {
    name: "Tốc độ metronome (BPM)",
  });
  slider.focus();
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  expect(page().value).toBe("0");

  await play();
  fireEvent.keyDown(slider, { key: "Escape" });
  expect(screen.queryByRole("region", { name: "Metronome" })).toBeNull();
  expect(document.activeElement).toBe(button("Công cụ"));
  expect(root.dataset.immersive).toBe("focus");

  openTools();
  fireEvent.click(tool().getByRole("button", { name: "Nhóm hai phím đen" }));
  const escape = () =>
    fireEvent(panel(), new Event("cancel", { cancelable: true }));
  escape();
  expect(panel().getAttribute("class")).toContain("tools");
  expect(document.activeElement).toBe(
    tool().getByRole("button", { name: "Nhóm hai phím đen" })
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
  fireEvent.click(button("Đóng Piano"));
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
  expect(metronomeTool().getByRole("button", { name: "Phát" })).toBeTruthy();
  await advance(1500);
  expect(clock.clicks).toHaveLength(1);

  await play();
  portrait = true;
  act(() => media.dispatchEvent(new Event("change")));
  expect(screen.queryByRole("region", { name: "Metronome" })).toBeNull();
  await advance(1500);
  expect(clock.clicks).toHaveLength(2);

  portrait = false;
  act(() => media.dispatchEvent(new Event("change")));
  expect(metronomeTool().getByRole("button", { name: "Phát" })).toBeTruthy();
  await play();
  fireEvent(window, new Event("pagehide"));
  expect(metronomeTool().getByRole("button", { name: "Phát" })).toBeTruthy();
  await advance(1500);
  expect(clock.clicks).toHaveLength(3);
});

test("pointer cancellation ends a drag, and keyboard movement clamps and resets position", () => {
  const props = {
    tool: "piano",
    bounds: null,
    minimized: false,
    front: true,
    onRaise: vi.fn(),
    onMinimize: vi.fn(),
    onClose: vi.fn(),
    children: "Piano content",
  } as const;
  const view = render(
    <div>
      <FloatingWindow {...props} open={false} />
    </div>
  );
  Object.defineProperties(view.container.firstElementChild, {
    clientWidth: { value: 500 },
    clientHeight: { value: 350 },
  });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(140);
  view.rerender(
    <div>
      <FloatingWindow {...props} open />
    </div>
  );
  const grip = button("Di chuyển Piano");
  grip.setPointerCapture = vi.fn();
  grip.hasPointerCapture = vi.fn(() => true);
  grip.releasePointerCapture = vi.fn();
  const position = () => [pianoWindow().style.left, pianoWindow().style.top];
  const pointer = (name: string, clientX: number, clientY: number) =>
    fireEvent(
      grip,
      Object.assign(new MouseEvent(name, { bubbles: true, clientX, clientY }), {
        pointerId: 22,
      })
    );

  expect(position()).toEqual(["0px", "210px"]);
  pointer("pointerdown", 5, 220);
  expect(grip.setPointerCapture).toHaveBeenCalledWith(22);
  pointer("pointermove", 800, -100);
  expect(position()).toEqual(["300px", "0px"]);
  pointer("pointercancel", 800, -100);
  expect(grip.releasePointerCapture).toHaveBeenCalledWith(22);
  pointer("pointermove", 150, 244);
  expect(position()).toEqual(["300px", "0px"]);

  fireEvent.keyDown(grip, { key: "ArrowLeft", shiftKey: true });
  expect(position()).toEqual(["252px", "0px"]);
  fireEvent.keyDown(grip, { key: "Home" });
  expect(position()).toEqual(["0px", "210px"]);

  view.rerender(
    <div>
      <FloatingWindow
        {...props}
        open
        bounds={{ x: 0, y: 0, width: 350, height: 210 }}
      />
    </div>
  );
  expect(position()).toEqual(["0px", "70px"]);
});

test("focus returns to Tools after the Academy finishes rechecking identity", async () => {
  const noMember = () => new Response(null, { status: 404 });
  fetchSample.mockResolvedValueOnce(noMember());
  await act(async () => {
    render(
      <AcademyStorage>
        <PianoAcademyPlayer lesson={lessonOneDefinition} />
      </AcademyStorage>
    );
  });
  openMetronome();
  const close = button("Đóng Metronome");
  let finish!: (response: Response) => void;
  fetchSample.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  act(() => {
    window.dispatchEvent(new Event("focus"));
    close.click();
  });
  expect(screen.getByRole("status").textContent).toContain("Đang mở dữ liệu");
  await act(async () => finish(noMember()));
  expect(screen.queryByRole("region", { name: "Metronome" })).toBeNull();
  expect(document.activeElement).toBe(button("Công cụ"));
});
