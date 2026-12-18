/**
 * MT-05V2.R20M · the projects of the "Section Chords" days, one per case that must survive the move to one harmony mode.
 * Test support only. The JSON files in fixtures/r20m/ are written from these builders (R20M_WRITE_FIXTURES=1) and then READ by the
 * tests, so what is checked is the stored file, not the builder.
 */
import { PPQ, type StudioStyle } from "../model";
import { testDocument } from "../style-library/test-support";
import { toPlaybackDocument, type PlaybackDocument } from "../style-library/model";
import { createProject, storedProject, textToBars, type StudioProject, type StudioSection } from "./project";

const allSections = { "main-a": "Main A", "fill-a": "Main B", "main-b": "Main B", "fill-b": "Main A", outro: "Main B" } as const;
export type FixtureMeter = readonly [number, number];

/** The test Style with every section type and a drum-only Intro; meter 4/4, 6/8 or 3/4. */
export function fixtureDocument(meter: FixtureMeter = [4, 4]): PlaybackDocument {
  const document = toPlaybackDocument(testDocument({ sections: allSections, meter }));
  const style: StudioStyle = { ...document.style, tracks: [...document.style.tracks, { id: "drums", role: "RHY", label: "Trống", instrumentId: "standard" }],
    sections: { ...document.style.sections, intro: { patternBars: 1, events: [{ kind: "hit", hit: "kick", trackId: "drums", tick: 0, durationTicks: PPQ, velocity: 90 }] } } };
  return { ...document, style };
}

export interface Fixture {
  readonly name: string;
  readonly what: string;
  readonly meter: FixtureMeter;
  readonly project: StudioProject;
}

const at = "2026-12-19T00:00:00.000Z";

function build(name: string, what: string, options: {
  meter?: FixtureMeter; transpose?: number; loop?: StudioProject["loop"]; global?: string;
  sections: readonly (Omit<StudioSection, "progression" | "id"> & { text?: string; id?: string })[];
}): Fixture {
  const meter = options.meter ?? [4, 4];
  const document = fixtureDocument(meter);
  const m = document.meta.meter;
  const base = createProject({ styleId: "style-fixture", revision: 1, categoryName: "Pop", document }, at, name);
  const sections = options.sections.map(({ text, id, ...rest }, index): StudioSection => ({ ...rest, id: id ?? `${rest.type}-${index + 1}`, progression: text ? textToBars(text, m) : [] }));
  const project: StudioProject = { ...base, id: `fixture-${name}`, harmonyMode: "section", transposeSemitones: options.transpose ?? 0,
    globalProgression: textToBars(options.global ?? "C | F | G | C", m), sections, ...(options.loop ? { loop: options.loop } : {}) };
  return { name, what, meter, project };
}

export const fixtures: readonly Fixture[] = [
  build("multi-chord-bar", "several chords in one bar", { sections: [{ type: "main-a", bars: 4, repeat: 1, text: "C, Am@3 | F, G@3 | Dm, Em@2, F@4 | G7" }] }),
  build("slash-chord", "slash chords", { sections: [{ type: "main-a", bars: 4, repeat: 1, text: "C | G/B, Am/C@3 | F/A | C/E, G/D@3" }] }),
  build("same-type-twice", "the same Section type three times with different chords", { sections: [
    { type: "main-a", bars: 4, repeat: 1, text: "C | F | G | C" }, { type: "main-b", bars: 4, repeat: 1, text: "Am | Dm | E7 | Am" }, { type: "main-a", bars: 4, repeat: 1, text: "F | G | Em | Am" }] }),
  build("loop-longer", "own loop longer than the bars that play (only the played part counts)", { sections: [
    { type: "main-a", bars: 2, repeat: 1, text: "C | F | G | Am | Dm | E7" }, { type: "main-b", bars: 3, repeat: 1, text: "Am | G | F | E | D | C" }] }),
  build("loop-shorter", "own loop shorter than the bars (it repeats), and a one-bar loop over three repeats", { sections: [
    { type: "main-a", bars: 7, repeat: 1, text: "C | Am | F" }, { type: "main-b", bars: 2, repeat: 3, text: "G7" }] }),
  build("intro-outro", "Intro (no harmony) and Outro", { sections: [
    { type: "intro", repeat: 1 }, { type: "main-a", bars: 4, repeat: 1, text: "C | Am | F | G" }, { type: "outro", repeat: 1, text: "C" }] }),
  build("fills", "Fill between Mains", { sections: [
    { type: "main-a", bars: 4, repeat: 1, text: "C | Am | F | G" }, { type: "fill-a", repeat: 1, text: "G7" }, { type: "main-b", bars: 4, repeat: 1, text: "F | G | Am | Em" }, { type: "fill-b", repeat: 1, text: "Dm" }] }),
  build("meter-6-8", "6/8", { meter: [6, 8], sections: [
    { type: "main-a", bars: 4, repeat: 1, text: "Am, E7@4 | Dm | Am, E7@4 | Am" }, { type: "main-b", bars: 2, repeat: 1, text: "F, G@4 | C" }], global: "Am | Dm" }),
  build("meter-3-4", "3/4", { meter: [3, 4], sections: [
    { type: "main-a", bars: 4, repeat: 1, text: "C | G, D@3 | Am | F" }, { type: "main-b", bars: 3, repeat: 2, text: "Em | Am | B7" }], global: "C | F" }),
  build("transpose-up", "transpose +5", { transpose: 5, sections: [{ type: "main-a", bars: 4, repeat: 1, text: "C | Am, F@3 | G7 | C" }, { type: "main-b", bars: 4, repeat: 1, text: "F | G/B | Am | G" }] }),
  build("transpose-down", "transpose -3", { transpose: -3, sections: [{ type: "main-a", bars: 4, repeat: 2, text: "C | Am | F | G" }] }),
  build("loop-song", "Loop on: whole song", { loop: { mode: "song" }, sections: [{ type: "main-a", bars: 4, repeat: 1, text: "C | Am | F | G" }, { type: "main-b", bars: 2, repeat: 1, text: "Dm | G" }] }),
  build("loop-section", "Loop on: one Section", { loop: { mode: "section", sectionId: "b" }, sections: [
    { id: "a", type: "main-a", bars: 4, repeat: 1, text: "C | Am | F | G" }, { id: "b", type: "main-b", bars: 2, repeat: 2, text: "Dm | G" }] }),
  build("continuous-repeat", "Section cut from Global (continuous harmony) with repeats", { sections: [
    { type: "main-a", bars: 2, repeat: 3, continuousHarmony: true, text: "C | Am | F | G | Dm" }, { type: "main-b", bars: 3, repeat: 1, continuousHarmony: true, text: "C | F | G" }] }),
  build("held-bars", "held bars (empty bars keep the chord)", { sections: [{ type: "main-a", bars: 4, repeat: 1, text: "C | % | % | G, Am@3" }, { type: "main-b", bars: 4, repeat: 1, text: "F | % | G | %" }] }),
  build("everything", "Intro, repeats, Fills, Outro, several chords per bar, slash chord, transpose 2, Loop", { transpose: 2, loop: { mode: "song" }, sections: [
    { type: "intro", repeat: 1 }, { type: "main-a", bars: 4, repeat: 2, text: "C, G/B@3 | Am | F, G@3 | C" }, { type: "fill-a", repeat: 1, text: "G7" },
    { type: "main-b", bars: 6, repeat: 1, text: "Am | Dm, E7@3 | Am" }, { type: "fill-b", repeat: 1, text: "E7" }, { type: "main-a", bars: 3, repeat: 1, text: "F | G | C" }, { type: "outro", repeat: 1, text: "C" }] }),
];

/** R20M1 · the case the independent check found: 1,035 bars (1,034 with harmony), the last bars break any short repeating cycle. */
const longSong = build("long-1035", "1,035 bars: Main A of 64 bars × 16, then Fill, Main A again, Fill, Main B, Outro (the sequence is longer than the old 1,024 limit and its tail breaks the cycle)", { sections: [
  { type: "intro", repeat: 1 },
  { type: "main-a", bars: 64, repeat: 16, text: "F | G | Am | F" }, { type: "fill-a", repeat: 1, text: "Bb" },
  { type: "main-a", bars: 3, repeat: 1, text: "Em | Am | Dm" }, { type: "fill-b", repeat: 1, text: "G7" },
  { type: "main-b", bars: 4, repeat: 1, text: "C | Am | F | G7" }, { type: "outro", repeat: 1, text: "C" }] });

/**
 * R20M1 · exactly the longest song the app's limits allow: 256 Sections × 64 bars × 16 repeats = 262,144 harmonic bars. Four different
 * four-bar loops are used in turn, so the song has no shorter cycle that could hide an error.
 */
const loops = ["C | F | G | Am", "Dm | G7 | Em | Am", "F | C/E | Dm | G", "Am | E7 | F | G"] as const;
const limitSong = build("limit-exact", "the longest song the limits allow: 256 Sections of 64 bars × 16 repeats = 262,144 bars", { sections:
  Array.from({ length: 256 }, (_, at) => ({ type: "main-a" as const, bars: 64, repeat: 16, text: loops[at % loops.length]! })) });

/** Fixtures whose old-code result is stored as hashes only (their event lists are too large to keep in a file). */
export const hashOnly: ReadonlySet<string> = new Set([limitSong.name]);
export const allFixtures: readonly Fixture[] = [...fixtures, longSong, limitSong];

export const fixtureFileName = (name: string) => `${name}.tkarranger.json`;
export const fixtureText = (fixture: Fixture, schemaVersion: 1 | 2 = 2) => {
  const stored: Record<string, unknown> = { ...storedProject(fixture.project) };
  if (schemaVersion === 1) { stored.schemaVersion = 1; delete stored.recTracks; delete stored.clips; }
  return JSON.stringify(stored, null, 1) + "\n";
};

/** Not a fixture file: this project could never play in Section mode (a Section without chords is an error there), see the test. */
export const unplayableBefore = build("section-without-chords", "a Section that never got chords", { global: "C | Am | F | G", sections: [
  { type: "main-a", bars: 4, repeat: 1, text: "Em | Am | Dm | G" }, { type: "main-b", bars: 4, repeat: 1 }] });
