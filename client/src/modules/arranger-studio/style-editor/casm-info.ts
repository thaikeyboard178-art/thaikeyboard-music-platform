/**
 * MT-05V2.R24B · Why a track can be silent (or fold its notes) in the Style Editor. READ-ONLY: it explains what the Engine does, it never changes
 * how the Engine plays.
 *
 * The Engine (arrangement.ts:202 and casm-events.ts:renderCasmNote) looks at the rule stored on EACH event of the Section it is playing and
 * skips the event when `isCasmEnabled(rule, chord)` is false (the chord's root bit or chord-type bit is not enabled). So the rule that matters
 * for a track is the one on the events of that track in the Section on screen. A Section where the track has no event yet falls back to the
 * rule a new note would take (`ruleForTrack`), because that is the rule the Engine will apply as soon as a note is drawn there.
 * A track is silent for a chord when EVERY distinct rule of the track in that Section refuses it. Octave folding (`foldIntoLimits`, casm.ts) uses
 * the `noteLimit` of the region the source pitch falls in.
 */
import { isCasmEnabled, pickCasmRegion, type CasmRule } from "../casm";
import { pitchClass, type Chord } from "../chords";
import { sectionTypes, styleSection, type StudioSectionType, type StudioStyle } from "../model";
import { pitchName } from "./drum-names";

/** Chord-type suffix by SFF chord-type bit (0–33), the order of chords.ts `casmQualities`. */
export const chordTypeSuffix: readonly string[] = ["", "6", "maj7", "maj7(#11)", "add9", "maj9", "6/9", "aug", "m", "m6", "m7", "m7b5", "madd9", "m9", "m11",
  "mMaj7", "mMaj9", "dim", "dim7", "7", "7sus4", "7b5", "9", "7#11", "7(13)", "7(b9)", "7(b13)", "7(#9)", "maj7aug", "7aug", "(1+8)", "5", "sus4", "sus2"];
const rootNames = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const chordTypeCount = chordTypeSuffix.length;

export const rootName = (root: number): string => rootNames[pitchClass(root)];
const distinct = (rules: readonly CasmRule[]): CasmRule[] => {
  const seen = new Set<string>();
  return rules.filter(rule => { const key = `${rule.enabledRootBits.join(",")}|${rule.enabledChordBits.join(",")}`; return seen.has(key) ? false : (seen.add(key), true); });
};

/** The distinct CASM rules the Engine applies to this track in this Section (empty: the track follows every chord). */
export function sectionTrackRules(style: StudioStyle, type: StudioSectionType, trackId: string): CasmRule[] {
  const own = (styleSection(style, type)?.events ?? []).flatMap(event => event.trackId === trackId && "rule" in event && event.rule ? [event.rule] : []);
  if (own.length) return distinct(own);
  for (const other of sectionTypes) {
    if (other === type) continue;
    const found = styleSection(style, other)?.events.find(event => event.trackId === trackId && event.kind === "casm-note");
    if (found && found.kind === "casm-note") return [found.rule];
  }
  return [];
}

export interface CasmRestriction {
  /** Chord-type bits that are enabled (empty list never occurs: a rule with no type plays nothing). */
  readonly types: readonly number[];
  readonly typesAll: boolean;
  readonly roots: readonly number[];
  readonly rootsAll: boolean;
}

export function restrictionOf(rules: readonly CasmRule[]): CasmRestriction | undefined {
  if (!rules.length) return undefined;
  const types = [...new Set(rules.flatMap(rule => rule.enabledChordBits.filter(bit => bit >= 0 && bit < chordTypeCount)))].sort((a, b) => a - b);
  const roots = [...new Set(rules.flatMap(rule => rule.enabledRootBits.map(pitchClass)))].sort((a, b) => a - b);
  const typesAll = types.length >= chordTypeCount, rootsAll = roots.length >= 12;
  return typesAll && rootsAll ? undefined : { types, typesAll, roots, rootsAll };
}

/** Does the track play with this chord in this Section? True when it has no rule. */
export function trackPlaysWith(rules: readonly CasmRule[], chord: Chord | undefined): boolean {
  return !rules.length || !chord || rules.some(rule => isCasmEnabled(rule, chord));
}

const listCap = 5;
const typeNames = (types: readonly number[]): string[] => types.map(bit => chordTypeSuffix[bit] || "maj");

export interface CasmWords {
  /** Short label at the head of the track, e.g. "Chỉ phát với hợp âm 7". Vietnamese text keys for the dictionary. */
  readonly label: string;
  readonly labelParams?: Readonly<Record<string, string>>;
  /** The whole list, for the tooltip. */
  readonly full: string;
}

/** The short label, from the real rule: a single chord type reads "hợp âm 7"; a longer list is cut with "…" (the tooltip holds the whole list). */
export function restrictionLabel(restriction: CasmRestriction): CasmWords {
  const names = typeNames(restriction.types);
  const shown = names.length > listCap ? [...names.slice(0, listCap), "…"] : names;
  if (!restriction.typesAll && restriction.rootsAll && names.length === 1 && restriction.types[0] === 19)
    return { label: "Chỉ phát với hợp âm 7", full: "7" };
  if (!restriction.typesAll) {
    const list = shown.join(", ");
    return { label: restriction.rootsAll ? "Chỉ phát với hợp âm {list}" : "Chỉ phát với hợp âm {list}, một số nốt gốc", labelParams: { list }, full: names.join(", ") };
  }
  const roots = restriction.roots.map(rootName);
  const list = (roots.length > listCap ? [...roots.slice(0, listCap), "…"] : roots).join(", ");
  return { label: "Chỉ phát với hợp âm gốc {list}", labelParams: { list }, full: roots.join(", ") };
}

/** Chords (written with the current chord's root) that make the track play, for the silent-track tooltip. */
export function playableExamples(restriction: CasmRestriction, chord: Chord): string[] {
  const root = restriction.rootsAll || restriction.roots.includes(chord.root) ? chord.root : restriction.roots[0] ?? chord.root;
  const types = restriction.typesAll ? [chord.casmType] : restriction.types;
  return typeNames(types).map(name => `${rootName(root)}${name}`);
}

export interface TrackCasm {
  readonly restriction?: CasmRestriction;
  readonly words?: CasmWords;
  /** True when the current chord does not make this track play. */
  readonly silent: boolean;
  /** A chord that would make it play, e.g. "C7" (for the hint after drawing a note). */
  readonly example?: string;
  readonly examples: readonly string[];
  readonly rootRefused: boolean;
}

export function trackCasm(style: StudioStyle, type: StudioSectionType, trackId: string, chord: Chord | undefined): TrackCasm {
  const rules = sectionTrackRules(style, type, trackId);
  const restriction = restrictionOf(rules);
  if (!restriction) return { silent: false, examples: [], rootRefused: false };
  const silent = !trackPlaysWith(rules, chord);
  const examples = chord ? playableExamples(restriction, chord) : [];
  return { restriction, words: restrictionLabel(restriction), silent, examples, ...(examples[0] ? { example: examples[0] } : {}), rootRefused: !!chord && !restriction.rootsAll && !restriction.roots.includes(chord.root) };
}

export interface FoldZone {
  /** Source pitches (inclusive) that the Engine moves by whole octaves. */
  readonly from: number;
  readonly to: number;
  /** Where they land. */
  readonly low: number;
  readonly high: number;
}

/**
 * The pitch bands outside the track's note limit, for the rule a new note would take. A pitch below `low` is lifted, above `high` lowered
 * (casm.ts foldIntoLimits). The region (low / central / high) is picked by the source pitch like the Engine does.
 */
export function foldZones(rule: CasmRule | undefined): FoldZone[] {
  if (!rule) return [];
  const zones: FoldZone[] = [];
  let open: FoldZone | undefined;
  for (let midi = 0; midi <= 127; midi++) {
    const [low, high] = pickCasmRegion(rule, midi).noteLimit;
    const outside = midi < low || midi > high;
    if (outside && open && open.low === low && open.high === high) open = { ...open, to: midi }, zones[zones.length - 1] = open;
    else if (outside) zones.push(open = { from: midi, to: midi, low, high });
    else open = undefined;
  }
  return zones;
}

export const zoneRange = (zone: FoldZone): string => `${pitchName(zone.low)}–${pitchName(zone.high)}`;
