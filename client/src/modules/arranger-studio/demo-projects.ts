import { acousticPop } from "./acoustic-pop";
import { PPQ, type Harmony, type MixerSettings, type Project, type Progression, type SectionInstance, type SectionProgression } from "./model";

export const musicCases = {
  A: { title: "Major", bars: [["C"], ["G"], ["Am"], ["F"]] },
  B: { title: "Minor", bars: [["Am"], ["F"], ["Dm"], ["E7"]] },
  C: { title: "Seventh & Slash", bars: [["Cmaj7"], ["G/B"], ["Am7"], ["F/A"]] },
  D: { title: "Altered Dominant", bars: [["Dm7"], ["G7(b9)"], ["Cm"], ["Cm"]] },
  E: { title: "Mid-bar Changes", bars: [["C", "Am7"], ["Dm7", "G7"]] },
} as const;
export type MusicCase = keyof typeof musicCases;

const usualSections: readonly SectionInstance[] = [
  { id: "intro", type: "intro" },
  { id: "verse", type: "main-a", bars: 4 },
  { id: "fill", type: "fill" },
  { id: "chorus", type: "main-b", bars: 4 },
  { id: "outro", type: "outro" },
];

export const defaultMixer: MixerSettings = {
  masterGainDb: -5,
  tracks: {
    piano: { gainDb: -7, pan: -0.16, mute: false, solo: false },
    bass: { gainDb: -7, pan: 0, mute: false, solo: false },
    drums: { gainDb: -5, pan: 0.08, mute: false, solo: false },
  },
};

export function progressionFromBars(bars: readonly (readonly string[])[]): Progression {
  return {
    bars: bars.length,
    changes: bars.flatMap((symbols, bar) => symbols.map((symbol, i) => ({
      bar, symbol, tickInBar: i * 4 * PPQ / symbols.length,
    }))),
  };
}

export function demoProject(key: MusicCase, mode: Harmony["mode"], alternate = false): Project {
  const { title, bars } = musicCases[key];
  const sections: readonly SectionInstance[] = alternate ? [
    usualSections[0], { ...usualSections[3], bars: 3 }, usualSections[2],
    { ...usualSections[1], bars: 5 }, { id: "reprise", type: "main-b", bars: 2 }, usualSections[4],
  ] : usualSections;
  const progressions: Record<string, SectionProgression> = {};
  if (mode === "section") {
    for (const instance of sections) {
      const count = instance.bars ?? acousticPop.sections[instance.type].patternBars;
      const offset = instance.type === "fill" ? bars.length - 1 : instance.type === "main-b" ? 2 : 0;
      const local = Array.from({ length: count }, (_, i) => bars[(offset + i) % bars.length]);
      if (instance.type === "outro") local[count - 1] = [bars[0][0]];
      progressions[instance.id] = { ...progressionFromBars(local), fit: "exact" };
    }
  }
  return {
    schemaVersion: 1, id: `test-${key}-${mode}`, revision: 1, title: `${key} · ${title}`,
    style: { id: acousticPop.id, revision: acousticPop.revision },
    tempoBpm: acousticPop.defaultTempoBpm, transposeSemitones: 0, sections, mixer: defaultMixer,
    harmony: mode === "global" ? { mode, progression: progressionFromBars(bars) } : { mode, progressions },
  };
}
