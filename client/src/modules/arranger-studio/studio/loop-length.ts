/**
 * R18B · Simple Mode "Loop Length" (4, 8, 12 or 16 bars). The song is changed for real: the Main sections grow or shrink until the Timeline has exactly the
 * chosen number of bars, so the loop that plays and the Timeline that is drawn are the same length. Nothing is removed: no Section, chord or Fill is
 * dropped (chords of a Main that gets shorter stay in its loop and play again when it grows). When the length cannot be reached without removing
 * something, nothing changes and the reason is returned.
 */
import { maxMainBars, type SectionCapability, type StudioSection, type TimelineEntry } from "./project";

export const loopLengths = [4, 8, 12, 16] as const;
export type LoopLength = (typeof loopLengths)[number];

export type FitResult = { readonly sections: StudioSection[]; readonly error?: undefined } | { readonly error: string; readonly sections?: undefined };

export function fitLength(entries: readonly TimelineEntry[], capabilities: readonly SectionCapability[], bars: number): FitResult {
  const total = entries.reduce((sum, entry) => sum + entry.bars, 0);
  if (total === bars) return { sections: entries.map(entry => entry.section) };
  const flexible = entries.filter(entry => capabilities.find(item => item.type === entry.section.type)?.flexible);
  if (!flexible.length) return { error: `There is no Main A or Main B to lengthen or shorten; add one, or change the Section lengths yourself.` };
  const fixed = total - flexible.reduce((sum, entry) => sum + entry.bars, 0);
  const room = bars - fixed;
  const minimum = flexible.reduce((sum, entry) => sum + entry.section.repeat, 0);
  if (room < minimum) return { error: `${bars} bars is too short for the Sections you have (they need at least ${fixed + minimum} bars). Remove a Section yourself if you want a shorter loop.` };
  // Every Main starts with one bar per pass, then bars go one at a time to the Main that is furthest below its share (its current share of the Mains).
  const weight = flexible.reduce((sum, entry) => sum + entry.bars, 0);
  const given = new Map(flexible.map(entry => [entry.section.id, 1]));
  let left = room - minimum;
  for (;;) {
    let best: TimelineEntry | undefined;
    let bestGap = -Infinity;
    for (const entry of flexible) {
      const now = given.get(entry.section.id)!;
      if (entry.section.repeat > left || now >= maxMainBars) continue;
      const gap = room * entry.bars / weight - now * entry.section.repeat;
      if (gap > bestGap) { bestGap = gap; best = entry; }
    }
    if (!best) break;
    given.set(best.section.id, given.get(best.section.id)! + 1);
    left -= best.section.repeat;
  }
  if (left !== 0) return { error: `${bars} bars cannot be reached exactly with the repeats you set. Change a repeat count in the Section popup.` };
  return { sections: entries.map(entry => given.has(entry.section.id) ? { ...entry.section, bars: given.get(entry.section.id)! } : entry.section) };
}
