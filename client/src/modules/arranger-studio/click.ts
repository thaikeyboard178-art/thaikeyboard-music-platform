import type { PlaybackSchedule } from "./schedule";

/** Metronome and count-in of the player (R07). Both are off unless the screen turns them on. */
export interface ClickOptions {
  readonly metronome: boolean;
  /** Whole bars of clicks before the music starts when Play is pressed (not on seek, loop or tempo changes). */
  readonly countInBars: number;
}

export const noClicks: ClickOptions = { metronome: false, countInBars: 0 };

export interface Click {
  /** Elapsed ticks of the run (the schedule's own clock), not song ticks. */
  readonly elapsed: number;
  readonly accent: boolean;
}

/**
 * The pulse a player counts: the denominator unit (quarters in 3/4 and 4/4), or the dotted beat in compound meters (6/8, 9/8, 12/8),
 * which is how a keyboard metronome counts them.
 */
export function pulseTicks(meter: { readonly numerator: number; readonly denominator: number }, unitTicks: number): number {
  const compound = meter.denominator === 8 && meter.numerator > 3 && meter.numerator % 3 === 0;
  return compound ? unitTicks * 3 : unitTicks;
}

/** Clicks between two elapsed ticks [from, to) of a run, following the run's loop. The first pulse of a bar is accented. */
export function clicksBetween(schedule: Pick<PlaybackSchedule, "startTick" | "firstLength" | "loop">, from: number, to: number, pulse: number, barTicks: number): Click[] {
  const clicks: Click[] = [];
  const segment = (offset: number, songStart: number, length: number) => {
    const low = Math.max(from, offset);
    const high = Math.min(to, offset + length);
    if (high <= low) return;
    let song = Math.ceil((songStart + low - offset) / pulse) * pulse;
    for (let elapsed = offset + song - songStart; elapsed < high; song += pulse, elapsed += pulse) {
      clicks.push({ elapsed, accent: song % barTicks === 0 });
    }
  };
  segment(0, schedule.startTick, schedule.firstLength);
  const loop = schedule.loop;
  if (loop && to > schedule.firstLength) {
    const length = loop.endTick - loop.startTick;
    const firstCycle = Math.max(0, Math.floor((from - schedule.firstLength) / length));
    for (let cycle = firstCycle; schedule.firstLength + cycle * length < to; cycle++) segment(schedule.firstLength + cycle * length, loop.startTick, length);
  }
  return clicks;
}
