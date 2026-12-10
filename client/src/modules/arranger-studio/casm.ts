import { casmChordDegrees, pitchClass, type Chord, type ChordDegree } from "./chords";

export interface CasmRegion {
  readonly ntr: number;
  readonly ntt: number;
  readonly bass: boolean;
  readonly highKey: number;
  readonly noteLimit: readonly [number, number];
  readonly rtr: number;
}

export interface CasmRule {
  readonly source: number;
  readonly destination: number;
  readonly roleLabel?: string;
  readonly ruleFormat?: string;
  readonly enabledRootBits: readonly number[];
  readonly enabledChordBits: readonly number[];
  readonly sourceRoot: number;
  readonly sourceChordType: number;
  readonly centralBounds: readonly [number, number];
  readonly regions: Readonly<Record<"low" | "central" | "high", CasmRegion>>;
}

export function pickCasmRegion(rule: CasmRule, midi: number): CasmRegion {
  const [low, high] = rule.centralBounds;
  return rule.regions[midi < low ? "low" : midi > high ? "high" : "central"];
}

export function isCasmEnabled(rule: CasmRule, chord?: Chord): boolean {
  return rule.enabledRootBits.includes(chord?.root ?? rule.sourceRoot) &&
    rule.enabledChordBits.includes(chord?.casmType ?? rule.sourceChordType);
}

export function sameCasmChord(a: Chord, b: Chord): boolean {
  return a.root === b.root && a.casmType === b.casmType && a.bass === b.bass;
}

export function unsupportedCasmRegion(region: CasmRegion): string | undefined {
  if (![0, 1].includes(region.ntr)) return `CASM NTR ${region.ntr} chưa hỗ trợ.`;
  if (![0, 1, 2].includes(region.ntt)) return `CASM NTT ${region.ntt} chưa hỗ trợ.`;
  if (![0, 1, 2, 3, 4].includes(region.rtr)) return `CASM RTR ${region.rtr} chưa hỗ trợ.`;
}

const within = (value: number, low: number, high: number) => Number.isInteger(value) && value >= low && value <= high;
const validLimits = ([low, high]: readonly [number, number]) => within(low, 0, high) && within(high, low, 127);

export function validateCasmRule(rule: CasmRule): void {
  if (!within(rule.source, 1, 16) || !within(rule.destination, 1, 16) || !within(rule.sourceRoot, 0, 11) ||
      !casmChordDegrees(rule.sourceChordType) || !validLimits(rule.centralBounds) ||
      !rule.enabledRootBits.every(bit => within(bit, 0, 11)) || !rule.enabledChordBits.every(bit => within(bit, 0, 33))) {
    throw new Error(`Thông tin CASM của kênh ${rule.source} không hợp lệ.`);
  }
  for (const region of Object.values(rule.regions)) {
    if (!validLimits(region.noteLimit) || !within(region.highKey, 0, 11) ||
        !within(region.ntr, 0, 127) || !within(region.ntt, 0, 127) || !within(region.rtr, 0, 127)) {
      throw new Error(`Vùng cao độ CASM của kênh ${rule.source} không hợp lệ.`);
    }
  }
}

function foldIntoLimits(midi: number, [low, high]: readonly [number, number]): number | undefined {
  if (midi < low) midi += 12 * Math.ceil((low - midi) / 12);
  if (midi > high) midi -= 12 * Math.ceil((midi - high) / 12);
  return midi >= low ? midi : undefined;
}

function nearestOctave(pitch: number, reference: number): number {
  return pitch + 12 * Math.round((reference - pitch) / 12);
}

function degreeNumber(degree: ChordDegree): string {
  return degree.label.replace(/^[b#]+/, "");
}

/** Root-fixed chord mode aligns an inversion with the source register, keeping each arpeggio/strum attack. */
function fixedInversion(input: readonly ChordDegree[], target: readonly ChordDegree[], rootOffset: number): number[] | undefined {
  if (input.length !== target.length || input.length < 2) return undefined;
  const classes = target.map(degree => pitchClass(rootOffset + degree.semitones)).sort((a, b) => a - b);
  if (new Set(classes).size !== classes.length) return undefined;
  let best: number[] | undefined;
  let cost = Infinity;
  for (let inversion = 0; inversion < classes.length; inversion++) {
    const pitches = classes.slice(inversion).concat(classes.slice(0, inversion).map(pitch => pitch + 12));
    for (const octave of [-24, -12, 0, 12]) {
      const candidate = pitches.map(pitch => pitch + octave);
      const distance = candidate.reduce((sum, pitch, i) => sum + Math.abs(pitch - input[i].semitones), 0);
      if (distance < cost) {
        best = candidate;
        cost = distance;
      }
    }
  }
  return best;
}

export function casmPitch(rule: CasmRule, region: CasmRegion, sourceMidi: number, chord: Chord): number | undefined {
  const unsupported = unsupportedCasmRegion(region);
  if (unsupported) throw new Error(unsupported);
  const anchor = region.bass && pitchClass(sourceMidi) === rule.sourceRoot ? chord.bass : chord.root;
  if (anchor === rule.sourceRoot && chord.casmType === rule.sourceChordType) return foldIntoLimits(sourceMidi, region.noteLimit);
  if (region.ntr === 1 && region.ntt === 0 && !region.bass) return foldIntoLimits(sourceMidi, region.noteLimit);
  const rootOffset = anchor - rule.sourceRoot;
  const shift = region.ntr === 0 && rootOffset !== 0 ? pitchClass(rootOffset) - (anchor > region.highKey ? 12 : 0) : rootOffset;
  let midi = sourceMidi + shift;
  if (region.ntt !== 0) {
    const sourceDegrees = casmChordDegrees(rule.sourceChordType)!;
    const pc = pitchClass(sourceMidi - rule.sourceRoot);
    const index = sourceDegrees.findIndex(degree => pitchClass(degree.semitones) === pc);
    const sourceDegree = sourceDegrees[index];
    if (sourceDegree) {
      const inversion = region.ntr === 1 && region.ntt === 2 && !region.bass
        ? fixedInversion(sourceDegrees, chord.degrees, rootOffset) : undefined;
      const targetDegree = chord.degrees.find(degree => degreeNumber(degree) === degreeNumber(sourceDegree));
      if (inversion) {
        midi = sourceMidi + inversion[index] - sourceDegree.semitones;
      } else if (targetDegree) {
        midi += targetDegree.semitones - sourceDegree.semitones;
      } else if (region.ntt === 2) {
        const alternatives = chord.degrees.map(degree => nearestOctave(anchor + degree.semitones, midi));
        midi = alternatives.reduce((closest, pitch) => Math.abs(pitch - midi) < Math.abs(closest - midi) ? pitch : closest);
      }
    }
  }
  if (region.ntr === 1 && (region.ntt !== 2 || region.bass)) midi = nearestOctave(midi, sourceMidi);
  return foldIntoLimits(midi, region.noteLimit);
}

export function casmRootOnBoundary(region: CasmRegion, heldMidi: number, chord: Chord): number | undefined {
  const root = region.bass ? chord.bass : chord.root;
  return foldIntoLimits(Math.floor(heldMidi / 12) * 12 + root, region.noteLimit);
}
