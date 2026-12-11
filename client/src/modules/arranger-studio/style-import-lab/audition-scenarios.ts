import { compileArrangement, type Arrangement } from "../arrangement";
import { PPQ, type Harmony, type MixerSettings, type Progression, type Project, type SectionInstance, type SectionProgression, type StudioSectionType, type Style } from "../model";
import { readProgressionText } from "../progression-text";

/**
 * R05 · Musical Audition. Everything that decides WHAT is played in an audition lives here, so the Lab panel and the offline
 * render tool run the same code. Nothing here changes a pattern: it only chooses sections, their order and the harmony laid over
 * them, then hands the result to the existing compiler.
 */

export interface AuditionProgression {
  readonly id: "A" | "B" | "C" | "D" | "E";
  readonly text: string;
  readonly covers: string;
}

/** The five progressions R05 §7 requires, spelled exactly as the owner wrote them. */
export const auditionProgressions: readonly AuditionProgression[] = [
  { id: "A", text: "C | G | Am | F", covers: "Major, minor" },
  { id: "B", text: "Am | F | Dm | E7", covers: "Minor, major, dominant 7" },
  { id: "C", text: "Cmaj7 | G/B | Am7 | F/A", covers: "Major 7, slash chord, minor 7" },
  { id: "D", text: "Dm7 | G7(b9) | Cm | Cm", covers: "Minor 7, altered dominant, minor, hold" },
  { id: "E", text: "C, Am7 | Dm7, G7", covers: "Two chords in one bar" },
];

export type HarmonyChoice = "global" | "section";
export type AuditionSectionType = Extract<StudioSectionType, "main-a" | "main-b" | "fill-a" | "fill-b">;

/** Order in which sections are played. Fills sit where a drummer would play them: at the end of a phrase. */
export const auditionSequences = {
  "main-a": { label: "Main A", steps: ["main-a"] },
  "main-b": { label: "Main B", steps: ["main-b"] },
  "fill-a": { label: "Fill A", steps: ["fill-a"] },
  "fill-b": { label: "Fill B", steps: ["fill-b"] },
  "a-fill-b": { label: "Main A → Fill A → Main B", steps: ["main-a", "fill-a", "main-b"] },
  "b-fill-a": { label: "Main B → Fill B → Main A", steps: ["main-b", "fill-b", "main-a"] },
  "all": { label: "Main A → Fill A → Main B → Fill B → Main A", steps: ["main-a", "fill-a", "main-b", "fill-b", "main-a"] },
} as const satisfies Record<string, { readonly label: string; readonly steps: readonly AuditionSectionType[] }>;
export type AuditionSequenceId = keyof typeof auditionSequences;

export interface AuditionRequest {
  readonly sequence: readonly AuditionSectionType[];
  readonly harmony: HarmonyChoice;
  /** The text of the whole progression. Global Mode lays it over the sections one after another. */
  readonly progressionText: string;
  /** Section Mode only. Overrides the text of one step (by index) with the administrator's own chords. */
  readonly sectionTexts?: Readonly<Record<number, string>>;
  readonly tempoBpm?: number;
  readonly mixer: MixerSettings;
}

export interface AuditionPlan {
  readonly project: Project;
  readonly score: Arrangement;
  /** What each step plays, for the report: the instance, the progression text it received and the bars it filled. */
  readonly steps: readonly { readonly id: string; readonly type: AuditionSectionType; readonly bars: number; readonly harmonyText: string }[];
}

export const instanceId = (type: AuditionSectionType, index: number) => `${type}-${index + 1}`;

function parse(text: string, style: Style): Progression {
  return readProgressionText(text, PPQ * 4 * style.meter.numerator / style.meter.denominator, PPQ * 4 / style.meter.denominator);
}

/**
 * Section Mode needs the administrator's chords for every harmonic section. When the administrator typed none for a step, the
 * step takes what a player would expect from a whole-progression text: a main section plays the whole progression and a fill
 * plays the LAST bar of it (the turnaround into the next section). Both rules are explicit so the report can state them.
 */
function sectionProgression(text: string, type: AuditionSectionType, bars: number, style: Style): SectionProgression {
  const whole = parse(text, style);
  if (type.startsWith("main")) return { ...whole, fit: whole.bars === bars ? "exact" : "repeat" };
  const last = whole.bars - 1;
  const changes = whole.changes.filter(change => change.bar === last).map(change => ({ ...change, bar: 0 }));
  return { bars: 1, changes, fit: bars === 1 ? "exact" : "repeat" };
}

export function planAudition(style: Style, request: AuditionRequest): AuditionPlan {
  if (!request.sequence.length) throw new Error("Chọn ít nhất một section để nghe.");
  const sections: SectionInstance[] = request.sequence.map((type, index) => ({ id: instanceId(type, index), type }));
  const steps = sections.map((section, index) => {
    const type = request.sequence[index];
    const pattern = style.schemaVersion === 2 ? style.sections[type] : undefined;
    if (!pattern || !pattern.events.length) throw new Error(`${type} chưa có dữ liệu để nghe. Gán section nguồn trước.`);
    const text = request.harmony === "section" ? request.sectionTexts?.[index] ?? request.progressionText : request.progressionText;
    return { id: section.id, type, bars: pattern.patternBars, harmonyText: text };
  });
  const harmony: Harmony = request.harmony === "global"
    ? { mode: "global", progression: parse(request.progressionText, style) }
    : { mode: "section", progressions: Object.fromEntries(steps.map(step => [step.id, sectionProgression(step.harmonyText, step.type, step.bars, style)])) };
  const project: Project = {
    schemaVersion: 1, id: "musical-audition", revision: 1, title: "Musical audition", style: { id: style.id, revision: style.revision },
    tempoBpm: request.tempoBpm ?? style.defaultTempoBpm, transposeSemitones: 0, sections, harmony, mixer: request.mixer,
  };
  return { project, score: compileArrangement(style, project), steps };
}

/** One line per bar with the chord that sounds there, so a listener can follow the page. */
export function chordsByBar(score: Arrangement): { readonly bar: number; readonly section: string; readonly chords: readonly string[] }[] {
  return Array.from({ length: Math.round(score.durationTicks / score.barTicks) }, (_, bar) => {
    const from = bar * score.barTicks;
    const to = from + score.barTicks;
    const section = score.sections.find(item => from >= item.startTick && from < item.endTick)?.id ?? "";
    const chords = score.chords.filter(span => span.startTick < to && span.endTick > from).map(span => span.chord.rawSymbol);
    return { bar: bar + 1, section, chords };
  });
}
