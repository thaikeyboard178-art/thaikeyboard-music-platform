/**
 * MT-05V2.R20M · ONE harmony mode.
 *
 * Until R20L a project could keep its chords per Section ("Section Chords") or as one loop ("Global Chords"). The project owner
 * decided on 19/12 that only one mode stays: one chord sequence for the whole song. This module is the ONLY place that knows how
 * an old Section project becomes that single sequence. It is pure: same input, same output, no storage, no clock, no randomness.
 *
 * What "the same" means: the sequence built here is as long as the harmonic part of the whole song (Intro takes no harmony, so it
 * takes no bars). When the engine plays it in Global mode it produces exactly the chord spans, and so exactly the events and the
 * exported MIDI bytes, that the old Section mode produced. The tests prove it for every kind of project listed in
 * harmony-upgrade.test.ts, by compiling the old project with the old Section path and the upgraded project, then comparing.
 *
 * R20M1: there is NO way back to Section mode. compileProject refuses a project that still keeps chords per Section, so what the Chord
 * Track, the popups, Quick Entry, the Transport and the exports show is always the sequence that compiles. The reference for the tests
 * is the stored result of the old code (fixtures/r20m/golden.json), not a second playing path.
 */
import { chordWindow, describeTimeline, maxBarsInProgression, type ChordBar, type StudioProject, type StudioSection } from "./project";
import type { StudioStyle } from "../model";

/** True for a project read from an old file or storage that still keeps its chords per Section. */
export const hasSectionHarmony = (project: Pick<StudioProject, "harmonyMode">): boolean => project.harmonyMode === "section";

const copyBar = (bar: ChordBar): ChordBar => ({ chords: bar.chords.map(chord => ({ symbol: chord.symbol, position: chord.position })) });

const sameBar = (a: ChordBar, b: ChordBar) =>
  a.chords.length === b.chords.length && a.chords.every((chord, at) => chord.symbol === b.chords[at]!.symbol && chord.position === b.chords[at]!.position);

/**
 * The chords that every harmonic bar of the song plays under the OLD Section rules, in song order, one entry per bar:
 * each pass of each Section starts its own loop at its first bar (or, for a Section copied from Global, from the window of the
 * loop it was cut from); a loop shorter than the pass repeats, a loop longer than the pass is cut to what actually plays;
 * a Section that never got chords takes the window of the old Global loop, as Section Mode did when it was switched on.
 */
export function sectionHarmonyBars(project: StudioProject, style: StudioStyle): ChordBar[] {
  const timeline = describeTimeline(style, project.sections);
  const song: ChordBar[] = [];
  let harmonicBar = 0;
  for (const entry of timeline) {
    if (!entry.harmony) continue;
    const { section } = entry;
    const passBars = Math.max(1, Math.floor(entry.bars / section.repeat));
    for (let pass = 0; pass < section.repeat; pass += 1) {
      let source: readonly ChordBar[];
      if (section.progression.length === 0) {
        source = chordWindow(project.globalProgression, harmonicBar + pass * passBars, Math.min(passBars, project.globalProgression.length));
      } else {
        source = section.continuousHarmony ? chordWindow(section.progression, pass * passBars, passBars) : section.progression;
      }
      for (let at = 0; at < passBars; at += 1) song.push(source.length ? copyBar(source[at % source.length]!) : { chords: [] });
    }
    harmonicBar += entry.bars;
  }
  return song;
}

const withoutSectionChords = (sections: readonly StudioSection[]): StudioSection[] =>
  sections.map(({ continuousHarmony: _gone, ...section }) => ({ ...section, progression: [] }));

/**
 * Old Section project → the single harmony mode, losing no chord. A project already in the single mode is returned as it is (the same
 * object). The Style is needed because the number of bars of a Section and whether it has harmony come from the Style.
 *
 * ALWAYS converts (R20M1): the sequence is the full list from `sectionHarmonyBars`, chord for chord, never shortened and never given up.
 * 1. No Section has harmony (a drum-only song): only the mode changes; the old Global loop is kept as it was.
 * 2. Otherwise the sequence is as long as the harmonic part of the song.
 * Every project an older version could create fits `maxBarsInProgression` (see project.ts). A sequence longer than that can only come
 * from a hand-edited file or a Style that does not exist in the app's limits; `harmonyTooLong` tells, and the Studio then opens the
 * project read-only instead of showing or saving anything different from what would play.
 */
export function upgradeToSingleHarmony(project: StudioProject, style: StudioStyle): StudioProject {
  if (!hasSectionHarmony(project)) return project;
  const song = sectionHarmonyBars(project, style);
  if (!song.length) return { ...project, harmonyMode: "global", sections: withoutSectionChords(project.sections) };
  return { ...project, harmonyMode: "global", globalProgression: song, sections: withoutSectionChords(project.sections) };
}

/** True when a converted sequence is beyond every limit the app allows (hand-edited data). Such a project is shown read-only and cannot be saved. */
export const harmonyTooLong = (project: Pick<StudioProject, "globalProgression">): boolean => project.globalProgression.length > maxBarsInProgression;

/**
 * The whole undo/redo history of an open project moved to the single mode, step for step (no step is dropped, none is added).
 * Returns the very same object when nothing changed, so a React state update with it does nothing.
 */
export function upgradeHistory<H extends { past: (StudioProject | undefined)[]; present: StudioProject | undefined; future: (StudioProject | undefined)[] }>(history: H, style: StudioStyle): H {
  const needs = (project: StudioProject | undefined): project is StudioProject => !!project && hasSectionHarmony(project);
  if (!needs(history.present) && !history.past.some(needs) && !history.future.some(needs)) return history;
  const up = (project: StudioProject | undefined) => project && upgradeToSingleHarmony(project, style);
  const past = history.past.map(up);
  const present = up(history.present);
  const future = history.future.map(up);
  const same = present === history.present && past.every((project, at) => project === history.past[at]) && future.every((project, at) => project === history.future[at]);
  return same ? history : { ...history, past, present, future };
}

/** True when any step of an (already upgraded) history is too long for the single sequence. */
export const historyTooLong = (history: { past: (StudioProject | undefined)[]; present: StudioProject | undefined; future: (StudioProject | undefined)[] }): boolean =>
  [history.present, ...history.past, ...history.future].some(project => !!project && harmonyTooLong(project));
