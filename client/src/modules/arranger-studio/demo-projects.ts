import { acousticPop } from "./acoustic-pop";
import { mixForTrack, PPQ, styleSection, usesHarmony, type Harmony, type MixerSettings, type Project, type Progression, type SectionInstance, type SectionProgression, type Style } from "./model";

export const musicCases = {
  A: { title: "Major", bars: [["C"], ["G"], ["Am"], ["F"]] },
  B: { title: "Minor", bars: [["Am"], ["F"], ["Dm"], ["E7"]] },
  C: { title: "Seventh & Slash", bars: [["Cmaj7"], ["G/B"], ["Am7"], ["F/A"]] },
  D: { title: "Altered Dominant", bars: [["Dm7"], ["G7(b9)"], ["Cm"], ["Cm"]] },
  E: { title: "Mid-bar Changes", bars: [["C", "Am7"], ["Dm7", "G7"]] },
} as const;
export type MusicCase = keyof typeof musicCases;

const prototypeSections: readonly SectionInstance[] = [
  { id: "intro", type: "intro" },
  { id: "verse", type: "main-a", bars: 4 },
  { id: "fill", type: "fill" },
  { id: "chorus", type: "main-b", bars: 4 },
  { id: "outro", type: "outro" },
];
const studioSections: readonly SectionInstance[] = [
  { id: "intro", type: "intro" },
  { id: "verse", type: "main-a", bars: 4 },
  { id: "fill", type: "fill-a" },
  { id: "verse-return", type: "main-a", bars: 2 },
  { id: "lift", type: "fill-b" },
  { id: "chorus", type: "main-b", bars: 4 },
  { id: "outro", type: "outro" },
];
const studioAlternate: readonly SectionInstance[] = [
  { id: "chorus", type: "main-b", bars: 3 }, { id: "verse", type: "main-a", bars: 5 },
  { id: "fill", type: "fill-a" }, { id: "reprise", type: "main-b", bars: 2 },
];

export function demoMixer(style: Style): MixerSettings {
  const initialMix: MixerSettings = { masterGainDb: -5, tracks: {} };
  return { ...initialMix, tracks: Object.fromEntries(style.tracks.map(track => [track.id, mixForTrack(initialMix, track)])) };
}

export function progressionFromBars(bars: readonly (readonly string[])[]): Progression {
  return {
    bars: bars.length,
    changes: bars.flatMap((symbols, bar) => symbols.map((symbol, i) => ({
      bar, symbol, tickInBar: i * 4 * PPQ / symbols.length,
    }))),
  };
}

export function demoProject(key: MusicCase, mode: Harmony["mode"], alternate = false, style: Style = acousticPop): Project {
  const { title, bars } = musicCases[key];
  const sections: readonly SectionInstance[] = style.schemaVersion === 1
    ? alternate ? [
      prototypeSections[0], { ...prototypeSections[3], bars: 3 }, prototypeSections[2],
      { ...prototypeSections[1], bars: 5 }, { id: "reprise", type: "main-b", bars: 2 }, prototypeSections[4],
    ] : prototypeSections
    : alternate ? studioAlternate : studioSections;
  const progressions: Record<string, SectionProgression> = {};
  let harmonicBar = 0;
  if (mode === "section") {
    for (const instance of sections) {
      if (!usesHarmony(style, instance.type)) continue;
      const count = instance.bars ?? styleSection(style, instance.type)!.patternBars;
      const offset = style.schemaVersion === 1
        ? instance.type === "fill" ? bars.length - 1 : instance.type === "main-b" ? 2 : 0
        : harmonicBar + (instance.type === "main-b" ? 1 : 0);
      const local = Array.from({ length: count }, (_, i) => bars[(offset + i) % bars.length]);
      if (style.schemaVersion === 1 && instance.type === "outro") local[count - 1] = [bars[0][0]];
      progressions[instance.id] = { ...progressionFromBars(local), fit: "exact" };
      harmonicBar += count;
    }
  }
  return {
    schemaVersion: 1, id: `test-${key}-${mode}`, revision: 1, title: `${key} · ${title}`,
    style: { id: style.id, revision: style.revision },
    tempoBpm: style.defaultTempoBpm, transposeSemitones: 0, sections, mixer: demoMixer(style),
    harmony: mode === "global" ? { mode, progression: progressionFromBars(bars) } : { mode, progressions },
  };
}
