// @vitest-environment jsdom
import React from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { MetronomeMeter } from "./metronome-meters";
import {
  createMetronomeTransport,
  MetronomeTransportContext,
  useTempoMetronome,
} from "./tempo-metronome";

type FakeClick = {
  frequency: { value: number };
  start: ReturnType<typeof vi.fn<(at: number) => void>>;
  stop: ReturnType<typeof vi.fn<(at: number) => void>>;
  disconnect: ReturnType<typeof vi.fn>;
};

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state = "running";
  destination = {};
  clicks: FakeClick[] = [];
  targetGain = vi.fn();
  instantGain = vi.fn();
  close = vi.fn(async () => {});
  private epoch = Date.now();

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  get currentTime() {
    return (Date.now() - this.epoch) / 1000;
  }

  createGain() {
    return {
      gain: {
        value: 1,
        setValueAtTime: this.instantGain,
        exponentialRampToValueAtTime: vi.fn(),
        setTargetAtTime: this.targetGain,
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
  }

  createOscillator() {
    const source = {
      frequency: { value: 0 },
      connect: (next: unknown) => next,
      disconnect: vi.fn(),
      start: vi.fn<(at: number) => void>(),
      stop: vi.fn<(at: number) => void>(),
    };
    this.clicks.push(source);
    return source;
  }
}

const initial = { active: true, bpm: 60, volume: 0.75 };
const getAudio = () => FakeAudioContext.instances[0];
const starts = () =>
  getAudio().clicks.map(click => click.start.mock.calls[0][0]);

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  FakeAudioContext.instances = [];
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

test.each([40, 60, 65, 70, 75, 80, 85, 90, 95, 100, 208])(
  "uses one Web Audio clock to place clicks at exactly %i BPM and count past four",
  async bpm => {
    const onBeat = vi.fn();
    const { result } = renderHook(() =>
      useTempoMetronome({ ...initial, bpm, onBeat })
    );
    expect(FakeAudioContext.instances).toHaveLength(0);
    await act(async () => result.current.start());
    expect(result.current.playing).toBe(true);
    expect(starts()).toHaveLength(1);
    expect(result.current.beat).toBeNull();
    advance(20);
    expect(onBeat).not.toHaveBeenCalled();
    advance(20);
    expect(result.current.beat).toBe(0);
    advance(Math.ceil((60 / bpm) * 4000));
    expect(onBeat.mock.calls.map(([index]) => (index % 4) + 1)).toEqual([
      1, 2, 3, 4, 1,
    ]);
    const times = starts();
    expect(times).toHaveLength(5);
    for (let index = 1; index < times.length; index++) {
      expect(times[index] - times[index - 1]).toBeCloseTo(60 / bpm, 12);
    }
    act(() => result.current.stop());
    advance(2000);
    expect(result.current.beat).toBeNull();
    expect(result.current.playing).toBe(false);
    expect(starts()).toHaveLength(5);
  }
);

test.each([
  ["2/4", 2],
  ["3/4", 3],
  ["4/4", 4],
  ["3/8", 3],
  ["6/8", 2],
  ["9/8", 3],
  ["12/8", 4],
] as const)(
  "%s at 60 BPM schedules %i main beats per bar with only the downbeat accented",
  async (meter, beats) => {
    const onBeat = vi.fn();
    const { result } = renderHook(() =>
      useTempoMetronome({ ...initial, meter, onBeat })
    );
    await act(async () => result.current.start());
    advance(2 * beats * 1000 + 40);
    const times = starts();
    expect(times).toHaveLength(2 * beats + 1);
    for (let index = 1; index < times.length; index++)
      expect(times[index] - times[index - 1]).toBeCloseTo(1, 12);
    const accents = getAudio().clicks.flatMap((click, index) =>
      click.frequency.value > 1250 ? [index] : []
    );
    expect(accents).toEqual([0, beats, 2 * beats]);
    expect(onBeat.mock.calls.flat()).toHaveLength(times.length);
    expect(vi.getTimerCount()).toBe(1);
    act(() => result.current.stop());
    advance(2000);
    expect(starts()).toEqual(times);
  }
);

test("changing to a meter with the same number of main beats cancels queued audio and starts at a new downbeat", async () => {
  const { result, rerender } = renderHook(useTempoMetronome, {
    initialProps: { ...initial, meter: "2/4" as MetronomeMeter },
  });
  await act(async () => result.current.start());
  advance(940);
  expect(starts()).toHaveLength(2);
  const canceled = getAudio().clicks[1];
  expect(canceled.start.mock.calls[0][0]).toBeGreaterThan(0.94);
  await act(async () => rerender({ ...initial, meter: "6/8" }));
  expect(canceled.disconnect).toHaveBeenCalledOnce();
  expect(canceled.stop).toHaveBeenLastCalledWith(0.94);
  expect(result.current.beat).toBeNull();
  expect(result.current.playing).toBe(true);
  expect(getAudio().clicks[2].frequency.value).toBe(1680);
  advance(1060);
  expect(result.current.beat).toBe(1);
  expect(starts()[3] - starts()[2]).toBeCloseTo(1, 12);
  expect(vi.getTimerCount()).toBe(1);
  expect(FakeAudioContext.instances).toHaveLength(1);

  act(() => result.current.stop());
  const count = starts().length;
  rerender({ ...initial, meter: "9/8" });
  advance(2500);
  expect(starts()).toHaveLength(count);
  expect(vi.getTimerCount()).toBe(0);
});

test("retimes on the same clock, cancels a click already in the lookahead and follows Player mute", async () => {
  const { result, rerender } = renderHook(useTempoMetronome, {
    initialProps: initial,
  });
  await act(async () => result.current.start());
  const [first] = starts();
  advance(250);
  rerender({ ...initial, bpm: 100 });
  advance(290);
  const [, oldNext] = starts();
  expect(oldNext - first).toBeCloseTo(0.6, 12);
  rerender({ ...initial, bpm: 80, volume: 0 });
  expect(getAudio().clicks[1].disconnect).toHaveBeenCalledOnce();
  expect(getAudio().clicks[1].stop).toHaveBeenLastCalledWith(0.54);
  expect(getAudio().instantGain).toHaveBeenLastCalledWith(0, 0.54);
  advance(220);
  expect(result.current.beat).toBe(0);
  expect(starts()[2] - first).toBeCloseTo(0.75, 12);
  advance(40);
  expect(result.current.beat).toBe(1);
  rerender({ ...initial, bpm: 80, volume: 0.4 });
  expect(getAudio().targetGain).toHaveBeenLastCalledWith(
    0.4 * 0.26,
    0.8,
    0.015
  );
  expect(FakeAudioContext.instances).toHaveLength(1);
});

test("keeps the visual count on the output clock rather than the lookahead clock", async () => {
  class OutputAudioContext extends FakeAudioContext {
    getOutputTimestamp() {
      return {
        contextTime: this.currentTime - 0.05,
        performanceTime: performance.now(),
      };
    }
  }
  vi.stubGlobal("AudioContext", OutputAudioContext);
  const { result } = renderHook(() => useTempoMetronome(initial));
  await act(async () => result.current.start());
  advance(60);
  expect(result.current.beat).toBeNull();
  advance(20);
  expect(result.current.beat).toBe(0);
});

test("emits all five practice clicks and ends one interval after the last", async () => {
  const onEnd = vi.fn();
  const onBeat = vi.fn();
  const { result } = renderHook(() =>
    useTempoMetronome({ ...initial, bpm: 100, beats: 5, onEnd, onBeat })
  );
  await act(async () => result.current.start());
  advance(2500);
  expect(starts()).toHaveLength(5);
  expect(onBeat.mock.calls.flat()).toEqual([0, 1, 2, 3, 4]);
  expect(result.current.beat).toBe(4);
  expect(onEnd).not.toHaveBeenCalled();
  advance(550);
  expect(result.current.playing).toBe(false);
  expect(result.current.beat).toBeNull();
  expect(onEnd).toHaveBeenCalledOnce();
  advance(3000);
  expect(starts()).toHaveLength(5);
  expect(onEnd).toHaveBeenCalledOnce();
});

test("deactivation and hidden visibility cancel pending clicks and unmount closes the audio context", async () => {
  const { result, rerender, unmount } = renderHook(useTempoMetronome, {
    initialProps: initial,
  });
  await act(async () => result.current.start());
  rerender({ ...initial, active: false });
  advance(2000);
  expect(result.current.playing).toBe(false);
  expect(getAudio().clicks[0].disconnect).toHaveBeenCalledOnce();
  expect(starts()).toHaveLength(1);
  rerender(initial);
  await act(async () => result.current.start());
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  advance(2000);
  expect(result.current.playing).toBe(false);
  expect(starts()).toHaveLength(2);
  unmount();
  expect(getAudio().close).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

test("a canceled async audio unlock cannot start a second clock", async () => {
  let unlock!: () => void;
  class SuspendedAudioContext extends FakeAudioContext {
    state = "suspended";
    resume() {
      return new Promise<void>(resolve => {
        unlock = () => {
          this.state = "running";
          resolve();
        };
      });
    }
  }
  vi.stubGlobal("AudioContext", SuspendedAudioContext);
  const { result } = renderHook(() => useTempoMetronome(initial));
  let waiting: Promise<void> | undefined;
  act(() => {
    waiting = result.current.start();
  });
  expect(result.current.playing).toBe(true);
  act(() => result.current.stop());
  await act(async () => {
    unlock();
    await waiting;
  });
  expect(result.current.playing).toBe(false);
  expect(starts()).toHaveLength(0);
  await act(async () => result.current.start());
  expect(starts()).toHaveLength(1);
});

test("waits for in-gesture sample preparation, ignores duplicate starts and cancels a pending start", async () => {
  let ready!: () => void;
  const prepare = vi.fn(
    () =>
      new Promise<void>(resolve => {
        ready = resolve;
      })
  );
  const onStop = vi.fn();
  const { result, rerender } = renderHook(useTempoMetronome, {
    initialProps: { ...initial, onStop },
  });
  let first: Promise<void> | undefined;
  act(() => {
    first = result.current.start(prepare);
  });
  await act(async () => result.current.start(prepare));
  expect(prepare).toHaveBeenCalledOnce();
  advance(2000);
  expect(starts()).toHaveLength(0);
  rerender({ ...initial, active: false, onStop });
  expect(onStop).toHaveBeenCalledOnce();
  await act(async () => {
    ready();
    await first;
  });
  expect(result.current.playing).toBe(false);
  expect(starts()).toHaveLength(0);

  rerender({ ...initial, onStop });
  await act(async () => result.current.start(async () => {}));
  expect(starts()).toHaveLength(1);
  act(() => result.current.stop());
  advance(2000);
  expect(starts()).toHaveLength(1);
  expect(onStop).toHaveBeenCalledTimes(2);
});

test("the Player shares one audio context and one running timer, including handoff during a pending sample load", async () => {
  const transport = createMetronomeTransport();
  const lessonStopped = vi.fn();
  const toolStopped = vi.fn();
  const { result, unmount } = renderHook(
    () => ({
      lesson: useTempoMetronome({ ...initial, onStop: lessonStopped }),
      tools: useTempoMetronome({ ...initial, bpm: 208, onStop: toolStopped }),
    }),
    {
      wrapper: ({ children }) => (
        <MetronomeTransportContext.Provider value={transport}>
          {children}
        </MetronomeTransportContext.Provider>
      ),
    }
  );
  let loading!: () => void;
  let canceled!: Promise<void>;
  act(() => {
    canceled = result.current.lesson.start(
      () =>
        new Promise<void>(resolve => {
          loading = resolve;
        })
    );
  });
  expect(result.current.lesson.playing).toBe(true);
  await act(async () => result.current.tools.start());
  expect(result.current.lesson.playing).toBe(false);
  expect(lessonStopped).toHaveBeenCalledOnce();
  expect(result.current.tools.playing).toBe(true);
  expect(vi.getTimerCount()).toBe(1);
  await act(async () => {
    loading();
    await canceled;
  });
  expect(starts()).toHaveLength(1);
  await act(async () => result.current.lesson.start());
  expect(toolStopped).toHaveBeenCalledOnce();
  expect(getAudio().clicks[0].disconnect).toHaveBeenCalledOnce();
  expect(result.current.tools.playing).toBe(false);
  expect(result.current.lesson.playing).toBe(true);
  expect(FakeAudioContext.instances).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(1);
  act(() => window.dispatchEvent(new Event("blur")));
  expect(vi.getTimerCount()).toBe(0);
  expect(result.current.lesson.playing).toBe(false);
  unmount();
  transport.dispose();
  expect(getAudio().close).toHaveBeenCalledOnce();
});
