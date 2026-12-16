/**
 * R18B · Simple Mode "Loop Length" (4, 8, 12 or 16 bars). The song is changed for real: the Main sections grow or shrink until the Timeline has exactly the
 * chosen number of bars, so the loop that plays and the Timeline that is drawn are the same length. Nothing is removed: no Section, chord or Fill is
 * dropped (chords of a Main that gets shorter stay in its loop and play again when it grows). When the length cannot be reached without removing
 * something, nothing changes and the reason is returned.
 */
import { defaultSections, describeTimeline, maxMainBars, sectionCapabilities, type SectionCapability, type StudioSection, type TimelineEntry } from "./project";
import type { StudioStyle } from "../model";

export const loopLengths = [4, 8, 12, 16] as const;
export type LoopLength = (typeof loopLengths)[number];

export type FitResult = { readonly sections: StudioSection[]; readonly error?: undefined } | { readonly error: string; readonly sections?: undefined };

export const isPracticeSection = (type: StudioSection["type"]) => type !== "intro" && type !== "outro";
export const isLoopLength = (bars: number): bars is LoopLength => loopLengths.some(length => length === bars);

export function fitLength(entries: readonly TimelineEntry[], capabilities: readonly SectionCapability[], bars: number, fixedMain?: string): FitResult {
  const total = entries.reduce((sum, entry) => sum + entry.bars, 0);
  if (total === bars) return { sections: entries.map(entry => entry.section) };
  const flexible = entries.filter(entry => entry.section.id !== fixedMain && capabilities.find(item => item.type === entry.section.type)?.flexible);
  if (!flexible.length) return { error: `There is no Main A or Main B to lengthen or shorten; add one, or change the Section lengths yourself.` };
  const fixed = total - flexible.reduce((sum, entry) => sum + entry.bars, 0);
  const room = bars - fixed;
  const minimum = flexible.reduce((sum, entry) => sum + entry.section.repeat, 0);
  if (room < minimum) return { error: `${bars} bars is too short for the Sections you have (they need at least ${fixed + minimum} bars). Remove a Section yourself if you want a shorter loop.` };
  // Search the bounded set of totals. A greedy adjustment can miss a valid result when Mains have different repeat counts.
  const weight = flexible.reduce((sum, entry) => sum + entry.bars, 0);
  let plans = new Map<number, { cost: number; lengths: readonly number[] }>([[0, { cost: 0, lengths: [] }]]);
  for (const entry of flexible) {
    const next = new Map<number, { cost: number; lengths: readonly number[] }>();
    const repeat = entry.section.repeat;
    const share = room * entry.bars / weight;
    for (const [used, plan] of plans) {
      for (let length = 1; length <= maxMainBars && used + length * repeat <= room; length += 1) {
        const total = used + length * repeat;
        const cost = plan.cost + (length * repeat - share) ** 2;
        if (cost < (next.get(total)?.cost ?? Infinity)) next.set(total, { cost, lengths: [...plan.lengths, length] });
      }
    }
    plans = next;
  }
  const plan = plans.get(room);
  if (!plan) return { error: `${bars} bars cannot be reached exactly with the repeats you set. Change a repeat count in the Section popup.` };
  const given = new Map(flexible.map((entry, index) => [entry.section.id, plan.lengths[index]]));
  return { sections: entries.map(entry => given.has(entry.section.id) ? { ...entry.section, bars: given.get(entry.section.id)! } : entry.section) };
}

export function practiceSections(style: StudioStyle): FitResult {
  const capabilities = sectionCapabilities(style);
  const sections = defaultSections(style, 8, "simple").filter(section => isPracticeSection(section.type));
  if (!sections.some(section => capabilities.some(item => item.type === section.type && item.flexible))) {
    return { error: "Simple Mode needs Main A or Main B in this Style." };
  }
  // Only the starting template may omit a Fill which is too long to leave space for a Main.
  const plan = fitLength(describeTimeline(style, sections), capabilities, 8);
  if (plan.sections) return plan;
  const mains = sections.filter(section => section.type === "main-a" || section.type === "main-b");
  return fitLength(describeTimeline(style, mains), capabilities, 8);
}
