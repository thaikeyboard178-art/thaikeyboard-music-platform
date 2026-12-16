import { PPQ } from "../model";
import {
  clipEndTick,
  newTrackId,
  maxNotesPerClip,
  type Clip,
  type AudioClip,
  type MidiClip,
} from "./tracks";
import type { PerformanceNote as Note } from "./performance";
export const bound = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export const grids = [
  "bar",
  "2",
  "4",
  "8",
  "16",
  "32",
  "2T",
  "4T",
  "8T",
  "16T",
  "32T",
];
export function gridTicks(value: string, bar: number) {
  return value === "bar"
    ? bar
    : ((4 * PPQ) / parseInt(value)) * (value.endsWith("T") ? 2 / 3 : 1);
}
export const snap = (tick: number, step: number) =>
  step ? Math.round(tick / step) * step : tick;
export function quantized(
  n: Note,
  offset: number,
  step: number,
  strength: number
) {
  const startTick = Math.max(
    0,
    n.startTick +
      ((snap(n.startTick + offset, step) - offset - n.startTick) * strength) /
        100
  );
  return { ...n, startTick, endTick: startTick + (n.endTick - n.startTick) };
}
export function withNotes(c: MidiClip, notes: readonly Note[]): MidiClip {
  if (notes.length > maxNotesPerClip) return c;
  return {
    ...c,
    notes,
    lengthTicks: notes.reduce(
      (len, n) => Math.max(len, n.endTick),
      c.lengthTicks
    ),
  };
}
export const offset = (c: AudioClip) => c.offsetFrames ?? 0;
export const sourceLength = (c: AudioClip) => c.sourceFrames ?? c.frames;
// Fade anchors are source frames. Splitting through a ramp must not restart it.
export function audioSlice(
  c: AudioClip,
  first: number,
  last: number,
  spt: number
): AudioClip {
  const begin = bound(Math.round(first), 0, sourceLength(c) - 1);
  const end = bound(Math.round(last), begin + 1, sourceLength(c));
  return {
    ...c,
    sourceFrames: sourceLength(c),
    offsetFrames: begin,
    frames: end - begin,
    startTick: Math.max(
      0,
      c.startTick + (begin - offset(c)) / c.sampleRate / spt
    ),
  };
}
export function audioData(c: AudioClip, source: Float32Array) {
  const start = offset(c),
    view = source.subarray(start, start + c.frames);
  if (!c.fadeIn && !c.fadeOut && !c.gainDb && !c.muted) return view;
  const gain = c.muted ? 0 : 10 ** ((c.gainDb ?? 0) / 20);
  return view.map(
    (s, i) =>
      s *
      gain *
      (c.fadeIn
        ? bound((start + i - c.fadeIn.at) / c.fadeIn.length, 0, 1)
        : 1) *
      (c.fadeOut
        ? bound((c.fadeOut.at - start - i - 1) / c.fadeOut.length, 0, 1)
        : 1)
  );
}
export function resize(
  c: Clip,
  left: boolean,
  tick: number,
  spt: number
): Clip {
  const end = clipEndTick(c, spt);
  if (c.kind === "audio") {
    const frame =
      offset(c) +
      Math.round((Math.max(0, tick) - c.startTick) * spt * c.sampleRate);
    return left
      ? audioSlice(
          c,
          Math.min(frame, offset(c) + c.frames - 1),
          offset(c) + c.frames,
          spt
        )
      : audioSlice(c, offset(c), frame, spt);
  }
  const a = left ? bound(tick, 0, end - 1) : c.startTick,
    b = left ? end : Math.max(a + 1, tick);
  const notes = c.notes.flatMap(n => {
    const startTick = Math.max(0, n.startTick + c.startTick - a),
      endTick = Math.min(b - a, n.endTick + c.startTick - a);
    return endTick > startTick ? [{ ...n, startTick, endTick }] : [];
  });
  return { ...c, notes, startTick: a, lengthTicks: b - a };
}
export function split(c: Clip, tick: number, spt: number): Clip[] {
  const min = c.kind === "midi" ? 1 : 0.5 / c.sampleRate / spt;
  if (tick - c.startTick < min || clipEndTick(c, spt) - tick < min) return [c];
  const left = resize(c, false, tick, spt),
    right = resize(c, true, tick, spt);
  if (left.kind === "audio" && c.kind === "audio" && left.frames >= c.frames)
    return [c];
  return [left, { ...right, id: newTrackId("clp") }];
}
export function glue(selected: Clip[], spt: number): Clip | undefined {
  const [first, ...rest] = [...selected].sort(
    (a, b) => a.startTick - b.startTick
  );
  if (!first || !rest.length) return;
  let merged = first;
  for (const next of rest) {
    if (next.trackId !== first.trackId) return;
    if (merged.kind === "midi" && next.kind === "midi") {
      if (merged.notes.length + next.notes.length > maxNotesPerClip) return;
      const d = next.startTick - first.startTick;
      merged = {
        ...merged,
        lengthTicks: Math.max(merged.lengthTicks, d + next.lengthTicks),
        notes: [
          ...merged.notes,
          ...next.notes.map(n => ({
            ...n,
            startTick: d + n.startTick,
            endTick: d + n.endTick,
          })),
        ],
      };
    } else if (merged.kind === "audio" && next.kind === "audio") {
      if (
        merged.assetId !== next.assetId ||
        merged.sampleRate !== next.sampleRate ||
        merged.tempoBpm !== next.tempoBpm ||
        Math.abs(clipEndTick(merged, spt) - next.startTick) > 0.001 ||
        offset(merged) + merged.frames !== offset(next) ||
        !!merged.muted !== !!next.muted ||
        (merged.gainDb ?? 0) !== (next.gainDb ?? 0) ||
        JSON.stringify([merged.fadeIn, merged.fadeOut]) !==
          JSON.stringify([next.fadeIn, next.fadeOut])
      )
        return;
      merged = { ...merged, frames: merged.frames + next.frames };
    } else return;
  }
  return merged;
}

export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
  gesture?: number;
}
export function remember<T>(
  h: HistoryState<T>,
  next: T,
  gesture?: number
): HistoryState<T> {
  if (h.present === next) return h;
  return {
    present: next,
    past:
      gesture && gesture === h.gesture
        ? h.past
        : [...h.past.slice(-99), h.present],
    gesture,
    future: [],
  };
}
export function travel<T>(h: HistoryState<T>, redo: boolean): HistoryState<T> {
  const stack = redo ? h.future : h.past;
  if (!stack.length) return h;
  return {
    present: stack[stack.length - 1],
    past: redo ? [...h.past, h.present] : stack.slice(0, -1),
    future: redo ? stack.slice(0, -1) : [...h.future, h.present],
  };
}
