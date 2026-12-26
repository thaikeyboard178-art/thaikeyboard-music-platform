import type { RhythmMeter, RhythmPattern } from "../types";
import { segmentDurationToTicks } from "./durations";
import { deriveMeter } from "./meters";

const QUARTER = 480;
/** Lengths one plain or dotted note can show: sixteenth up to whole. */
const ONE_NOTE = new Set([120, 240, 360, 480, 720, 960, 1440, 1920]);

/** The beat a learner sees: a quarter, an eighth in 3/8, a dotted quarter in 6/8 and 9/8. */
function beatTicks(meter: RhythmMeter): number {
  if (meter.denominator !== 8) return QUARTER;
  return meter.numerator === 3 ? 240 : 720;
}

/**
 * Textbooks write one note wherever one note can show the length. Inside a bar
 * a tie is needed only when no single note has that length, or when a single
 * note would hide a beat the reader has to see.
 */
export function sustainNeedsTie(
  meter: RhythmMeter,
  start: number,
  length: number
): boolean {
  if (!ONE_NOTE.has(length)) return true;
  const beat = beatTicks(meter);
  const end = start + length;
  // A sound that begins between beats and carries over into a later beat.
  if (start % beat !== 0)
    return end > (Math.floor(start / beat) + 1) * beat;
  // A long note may cover the middle of the bar only from the first beat.
  if (meter.denominator === 4 && meter.numerator === 4)
    return start > 0 && start < 960 && end > 960;
  if (beat === 720)
    return length > beat && length % beat !== 0;
  return false;
}

/** Whether the second note of a tie starts on a beat of the bar. */
export const tieJoinsOnBeat = (meter: RhythmMeter, offset: number) =>
  offset % beatTicks(meter) === 0;

/** True when a tie only cuts up a sound that one note would show. */
export function hasPointlessTie(pattern: RhythmPattern): boolean {
  const { measureTicks } = deriveMeter(pattern.meter);
  const beat = beatTicks(pattern.meter);
  const groups = new Map<string, { start: number; length: number }[]>();
  let absolute = 0;
  for (const measure of pattern.measures)
    for (const segment of measure.segments) {
      const length = segmentDurationToTicks(segment);
      if (segment.tieGroupId !== undefined) {
        const members = groups.get(segment.tieGroupId) ?? [];
        members.push({ start: absolute, length });
        groups.set(segment.tieGroupId, members);
      }
      absolute += length;
    }
  for (const members of groups.values()) {
    // The joins show where the bar or the beat falls; a join anywhere else is noise.
    if (members.slice(1).some(({ start }) => start % measureTicks % beat !== 0))
      return true;
    const start = members[0].start;
    const end = members.at(-1)!.start + members.at(-1)!.length;
    const crossesBar =
      Math.floor(start / measureTicks) !== Math.floor((end - 1) / measureTicks);
    if (!crossesBar && !sustainNeedsTie(pattern.meter, start % measureTicks, end - start))
      return true;
  }
  return false;
}
