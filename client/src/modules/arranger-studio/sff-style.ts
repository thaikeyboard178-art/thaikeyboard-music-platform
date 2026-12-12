import { pickCasmRegion, unsupportedCasmRegion, type CasmRule } from "./casm";
import type { Arrangement } from "./arrangement";
import { PPQ, sectionTypes, type PatternEvent, type Ref, type StudioSectionType, type StudioStyle, type StyleSection, type StyleTrack, type TrackMix } from "./model";
import referencePlan from "./style-authoring/import-plans/funk-pop-rock-reference.json";
import voiceCheckPack from "./style-authoring/voice-check/sample-pack.json";
import { validateStyle } from "./style";
import { drumKeyEntry, resolveDrumKey, type DrumKeyResolution, type DrumKeyStatus, type KeyConfidence, type KeyLayout } from "./drum-key-map";

type VoiceTriple = readonly (number | null)[];

export interface SffSourceTrack {
  readonly selector: string;
  readonly sourceChannel: number;
  readonly trackName?: string | null;
  readonly sourceName?: string;
  readonly bankAndProgram0: readonly VoiceTriple[];
  readonly destinationChannels?: readonly number[];
  readonly roleLabels?: readonly string[];
  readonly voices?: readonly (string | null)[];
  readonly controllerEvents?: Readonly<Record<string, number>>;
  readonly midiRange?: readonly [number, number];
}

export interface SffNote {
  readonly track: number;
  readonly channel: number;
  readonly start: number;
  readonly end: number;
  readonly pitch: number;
  readonly velocity: number;
  readonly articulation?: string;
}

export interface SffControl {
  readonly track: number;
  readonly channel: number;
  readonly tick: number;
  readonly kind: string;
  readonly number?: number;
  readonly value: number;
}

export interface SffSourceSection {
  readonly name: string;
  readonly startTick: number;
  readonly endTick: number;
  readonly bars: number;
  readonly meter: readonly [number, number];
  readonly bpm: number;
  readonly timingChanges?: readonly { readonly tick: number; readonly field: string; readonly value: number | readonly number[] }[];
  readonly tracks: readonly SffSourceTrack[];
  readonly casm: { readonly rules: readonly CasmRule[]; readonly unsupportedRules: readonly string[] };
  readonly notes?: readonly SffNote[];
  readonly controls?: readonly SffControl[];
  readonly carryIn?: number;
  readonly carryOut?: number;
  readonly sysexCount?: number;
}

export interface SffSource {
  readonly format: string;
  readonly ppq: number;
  readonly sha256: string;
  readonly sections: readonly SffSourceSection[];
  readonly warnings: readonly string[];
  readonly playbackAuthorized?: boolean;
}

export type SectionMapping = Partial<Readonly<Record<StudioSectionType, string>>>;
export type DrumKeyMapping = Readonly<Record<string, string | null>>;

export interface SffTrackSettings {
  readonly instrumentId?: string;
  readonly mix?: Partial<TrackMix>;
  readonly drumMap?: DrumKeyMapping;
  readonly allowArticulationFallback?: boolean;
  readonly allowOutOfRange?: boolean;
  /**
   * R14: play a drum track that falls below {@link drumPlayableThreshold} with the share of notes that DO sound, and warn. Without it such a
   * track is blocked. Automatic processing sets it (true); a strict caller leaves it off. A track with no sounding note at all stays blocked.
   */
  readonly allowPartialDrums?: boolean;
}

export interface SffLabTrack {
  readonly id: string;
  readonly selector: string;
  readonly sourceChannel: number;
  readonly destinationChannels: readonly number[];
  readonly sourceVoice: string;
  readonly sourcePrograms: readonly string[];
  readonly sourceBank: string;
  readonly sourceFamily: string | null;
  readonly sourceKitKey: string;
  readonly suggestedInstrumentId: string | null;
  readonly compatibleInstruments: readonly string[];
  readonly midiKeys: readonly number[];
  readonly midiRange?: readonly [number, number];
  readonly articulations: readonly string[];
  readonly role: string;
  readonly mix: TrackMix;
  readonly kind: "pitched" | "drum";
}

interface ImportSample {
    readonly id?: string;
    readonly hit?: string;
    readonly rootMidi?: number;
    readonly articulation?: string;
    readonly lowVelocity: number;
    readonly highVelocity: number;
}

interface ImportInstrument {
  readonly family?: string;
  readonly kind?: "pitched" | "drum";
  readonly keyRange?: readonly [number, number];
  /** R15 · General MIDI programs the preset is meant to stand for. Absent in older packs. */
  readonly gmPrograms?: readonly number[];
  /** R16B · Timbre group of the preset (bass, nylon-guitar, organ, ...). A mapping never leaves it for a wider-range preset. */
  readonly group?: string;
  readonly role?: string;
  readonly samples: readonly ImportSample[];
}

export interface PackForImport extends Ref {
  readonly instruments?: Readonly<Record<string, ImportInstrument>>;
}

interface SffCompilePlan {
  readonly sections: SectionMapping;
  readonly tracks?: Readonly<Record<string, SffTrackSettings>>;
  readonly soundPack?: PackForImport;
  readonly title?: string;
}

interface TrackChoiceContext {
  readonly track: SffSourceTrack;
  readonly section: SffSourceSection;
  readonly rule?: CasmRule;
  readonly notes: readonly SffNote[];
}

interface TrackChoice {
  readonly id: string;
  readonly entries: readonly TrackChoiceContext[];
  readonly voice: string;
  readonly bank: string;
  /** How MIDI keys are named. Every drum track has one (R14): an unrecognised kit program still gets the General MIDI table. */
  readonly layout?: KeyLayout;
  /** The source is a General MIDI drum channel without a bank (not a Yamaha 127 bank). */
  readonly gmKit?: boolean;
  /** Why the kit is only approximately known, for the report. */
  readonly kitNote?: string;
  readonly kind: SffLabTrack["kind"];
  readonly mix: TrackMix;
  readonly midiKeys: readonly number[];
  readonly midiRange?: readonly [number, number];
}

const voiceNames: Readonly<Record<string, string>> = referencePlan.voiceCatalog;
const stageVoices: Readonly<Record<string, string>> = referencePlan.voiceMap.byBank;
const byName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const introPattern = /^intro\b/;
const endingPattern = /^(ending|outro)\b/;

/** Intro and Ending candidates of a file, one bar first (the engine plays them as one bar), then the shortest. */
function oneBarFirst(source: SffSource, pattern: RegExp, preferred: readonly string[]): string | undefined {
  const candidates = source.sections.filter(section => pattern.test(byName(section.name)));
  const order = (section: SffSourceSection) => [section.bars === 1 ? 0 : 1, section.bars, preferred.indexOf(byName(section.name)) < 0 ? 99 : preferred.indexOf(byName(section.name))];
  return [...candidates].sort((x, y) => { const [a, b] = [order(x), order(y)]; return a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!; })[0]?.name;
}

/** Suggestions can be edited per file. The approved reference mapping is selected by checksum. */
export function suggestSectionMapping(source: SffSource): SectionMapping {
  const sections = source.sections.map(section => ({ section, key: byName(section.name) }));
  // R16B · Intro/Outro: the engine plays them as ONE bar, so a file's own one-bar Intro/Ending is used when it has one; otherwise the
  // closing/opening bar prepared by withDerivedSections (a real bar of the file, never an arbitrary cut) is chosen.
  const intro = oneBarFirst(source, introPattern, ["intro", "intro a"]);
  const outro = oneBarFirst(source, endingPattern, ["ending", "ending a", "outro"]);
  if (source.sha256 === referencePlan.sourceSha256) return { ...referencePlan.sectionMap, ...(intro ? { intro } : {}), ...(outro ? { outro } : {}) };
  const first = (...labels: string[]) => sections.find(({ key }) => labels.includes(key))?.section.name;
  const mains = sections.filter(({ key }) => /^main\b/.test(key)).map(({ section }) => section.name);
  const fills = sections.filter(({ key }) => /^fill\b/.test(key)).map(({ section }) => section.name);
  const firstMain = first("main a", "verse", "verse a", "verse 1") ?? mains[0];
  const firstFill = first("fill a", "fill in aa", "turn a") ?? fills[0];
  return {
    intro,
    "main-a": firstMain,
    "main-b": first("chorus", "verse b", "verse 2") ?? mains.find(name => name !== firstMain),
    "fill-a": firstFill,
    "fill-b": first("turn b") ?? fills.find(name => name !== firstFill),
    outro,
  };
}

/**
 * R16B · An Intro or Ending longer than one bar cannot be played as the engine's one-bar Intro/Outro, and cutting it anywhere would
 * break the music. The bar that carries the section's FUNCTION is taken whole instead: the LAST sounding bar of an Ending (the closing
 * cadence and the final hit) and the LAST sounding bar of an Intro (the lead-in that lands on the Main downbeat). Every note that starts in
 * that bar is kept with its own timing and velocity; a note that sounds into it from the bar before is not retimed (it is counted in
 * `carryIn` and reported). The derived section is added next to the original, named after it; the file's own sections stay untouched.
 * A section that already has a one-bar sibling is left alone, and the function is idempotent.
 */
export function withDerivedSections(source: SffSource): SffSource {
  const added: SffSourceSection[] = [];
  for (const pattern of [introPattern, endingPattern]) {
    const family = source.sections.filter(section => pattern.test(byName(section.name)));
    if (!family.length || family.some(section => section.bars === 1)) continue;
    const base = [...family].sort((x, y) => x.bars - y.bars)[0]!;
    if (base.notes === undefined || base.timingChanges?.length || (base.endTick - base.startTick) % base.bars) continue;
    const barTicks = (base.endTick - base.startTick) / base.bars;
    // The last bar that actually sounds: an Ending that rings out silently should still give its closing music, not an empty bar.
    let bar = base.bars - 1;
    while (bar > 0 && !base.notes.some(note => note.start >= base.startTick + bar * barTicks && note.start < base.startTick + (bar + 1) * barTicks)) bar -= 1;
    const startTick = base.startTick + bar * barTicks;
    const endTick = startTick + barTicks;
    const name = `${base.name} · ô cuối`;
    if (source.sections.some(section => section.name === name)) continue;
    const notes = base.notes.filter(note => note.start >= startTick && note.start < endTick);
    const carried = base.notes.filter(note => note.start < startTick && note.end > startTick).length;
    added.push({ ...base, name, startTick, endTick, bars: 1, notes,
      controls: base.controls?.filter(control => control.tick >= startTick && control.tick < endTick),
      carryIn: carried || undefined });
  }
  return added.length ? { ...source, sections: [...source.sections, ...added] } : source;
}

function mappedSections(source: SffSource, mapping: SectionMapping) {
  return sectionTypes.flatMap(kind => {
    const name = mapping[kind];
    if (!name) return [];
    const matches = source.sections.filter(section => section.name === name);
    if (matches.length !== 1) throw new Error(`Section “${name}” bị thiếu hoặc trùng tên.`);
    return [{ kind, section: matches[0]! }];
  });
}

function voiceKey(track: SffSourceTrack): string {
  return track.bankAndProgram0.map(triple => triple.map(part => part ?? "-").join("/")).join("+") || "-/-/-";
}

function selectorOf({ track, channel }: { readonly track: number; readonly channel: number }) {
  return `${track}:${channel}`;
}

function variantTrackId(source: SffSource) {
  const voices = new Map<string, Set<string>>();
  for (const section of source.sections) {
    for (const track of section.tracks) {
      const keys = voices.get(track.selector) ?? new Set<string>();
      keys.add(voiceKey(track));
      voices.set(track.selector, keys);
    }
  }
  return (track: SffSourceTrack) => (voices.get(track.selector)?.size ?? 0) > 1
    ? `${track.selector}@${voiceKey(track)}` : track.selector;
}

function inGroups<T extends { readonly track: number; readonly channel: number }>(events: readonly T[]) {
  const bySelector = new Map<string, T[]>();
  for (const event of events) {
    const key = selectorOf(event);
    const group = bySelector.get(key) ?? [];
    group.push(event);
    bySelector.set(key, group);
  }
  return bySelector;
}

function staticMix({ track, section, notes }: TrackChoiceContext, warnings: Set<string>): TrackMix {
  const defaults = new Map([[7, 127], [10, 64], [11, 127]]);
  const prefix = `${section.name} · ${track.selector}`;
  const controls = (section.controls ?? []).filter(control => selectorOf(control) === track.selector);
  const firstAttack = notes.reduce((tick, note) => Math.min(tick, note.start), Infinity);
  const setupEnd = notes.length ? firstAttack : section.startTick;
  if (!section.controls) {
    for (const name of Object.keys(track.controllerEvents ?? {})) {
      if (!/^CC(?:7|10|11)$/.test(name)) warnings.add(`${prefix}: chưa phát ${name}.`);
    }
  }
  for (const control of controls) {
    if (control.kind !== "cc") {
      if (control.kind !== "program") warnings.add(`${prefix}: chưa phát ${control.kind}.`);
      continue;
    }
    const number = control.number;
    if (number === undefined || number === 0 || number === 32) continue;
    if (!defaults.has(number)) {
      warnings.add(`${prefix}: chưa phát CC${number}.`);
    } else if (control.tick <= setupEnd) {
      defaults.set(number, control.value);
    } else if (defaults.get(number) !== control.value) {
      warnings.add(`${prefix}: CC${number} động chưa được áp dụng trong lúc phát.`);
    }
  }
  const level = defaults.get(7)! * defaults.get(11)! / (127 * 127);
  const pan = defaults.get(10)!;
  return { gainDb: level === 0 ? -60 : Math.max(-60, 20 * Math.log10(level)), pan: (pan - 64) / (pan > 64 ? 63 : 64), mute: level === 0, solo: false };
}

function trackChoices(source: SffSource, sections: readonly SffSourceSection[], warnings: Set<string>) {
  const idFor = variantTrackId(source);
  const groups = new Map<string, TrackChoiceContext[]>();
  const seen = new Set<SffSourceSection>();
  for (const section of sections) {
    if (seen.has(section)) continue;
    seen.add(section);
    const notesByTrack = inGroups(section.notes ?? []);
    for (const track of section.tracks) {
      const id = idFor(track);
      const entries = groups.get(id) ?? [];
      entries.push({ section, track, rule: section.casm.rules.find(rule => rule.source === track.sourceChannel), notes: notesByTrack.get(track.selector) ?? [] });
      groups.set(id, entries);
    }
  }
  return [...groups].map(([id, entries]): TrackChoice => {
    entries.sort((a, b) => a.section.startTick - b.section.startTick);
    const { track, section } = entries[0]!;
    const bank = voiceKey(track);
    const [msb, lsb, program] = track.bankAndProgram0[0] ?? [];
    const gmKit = track.sourceChannel === 10 && (msb == null || msb === 0) && (lsb == null || lsb === 0) && (program == null || program === 0);
    const rhythmLabel = track.roleLabels?.some(label => /^(rhy(?:thm)?|drums?|perc)/i.test(label));
    const kind = gmKit || msb === 127 || msb === 126 || rhythmLabel ? "drum" : "pitched";
    // R14: MSB 127 is a drum kit and MSB 126 is SFX, whatever the program. Only 127/0/27 has a layout of its own; a kit program the
    // project does not know still gets the General MIDI table and a warning, never "no mapping at all".
    const layout: KeyLayout | undefined = kind !== "drum" ? undefined : msb === 126 ? "sfx" : bank === "127/0/27" ? "dance" : "gm";
    const knownKit = bank === "127/0/0" || bank === "127/0/27" || gmKit;
    const kitNote = kind !== "drum" ? undefined : msb === 126 ? `bank ${bank} là hiệu ứng (SFX), không phải kit trống.`
      : msb === 127 && !knownKit ? `kit ${bank} chưa có trong danh mục kit đã biết; dùng bố cục phím GM mở rộng.`
      : msb !== 127 && !gmKit ? `track nhịp điệu dùng voice ${bank}, không phải kit trống; dùng bố cục phím GM mở rộng.` : undefined;
    const voice = voiceNames[bank] || track.voices?.filter(Boolean).join(", ") || (gmKit ? "GM Standard Kit" : track.sourceName || "Voice chưa định danh");
    const mix = staticMix(entries[0]!, warnings);
    for (const entry of entries.slice(1)) {
      const next = staticMix(entry, warnings);
      if (next.gainDb !== mix.gainDb || next.pan !== mix.pan || next.mute !== mix.mute) {
        warnings.add(`${id}: CC7/10/11 khác giữa các section. Bản ghép dùng thiết lập tại “${section.name}”.`);
      }
    }
    const midiKeys = [...new Set(entries.flatMap(entry => entry.notes.map(note => note.pitch)))].sort((a, b) => a - b);
    const metadataKeys = entries.flatMap(entry => entry.track.midiRange ?? []);
    const range = midiKeys.length ? midiKeys : metadataKeys;
    const midiRange = range.length ? [Math.min(...range), Math.max(...range)] as const : undefined;
    return { id, entries, voice, bank, kind, layout, gmKit, kitNote, mix, midiKeys, midiRange };
  });
}

function sourceDrumSound(choice: TrackChoice, pitch: number): string | undefined {
  return choice.layout ? drumKeyEntry(choice.layout, pitch)?.id : undefined;
}

export interface DrumSound {
  readonly key: string;
  readonly label: string;
  readonly hit?: string;
  readonly rootMidi?: number;
  readonly articulation?: string;
  readonly velocity: number;
}

function drumKey(sample: ImportSample): string | undefined {
  if (sample.hit !== undefined) return sample.articulation ? `${sample.hit}:${sample.articulation}` : sample.hit;
  if (sample.rootMidi !== undefined) return `@${sample.articulation ?? sample.id ?? sample.rootMidi}`;
}

function instrumentKind(instrument: ImportInstrument) {
  if (instrument.kind) return instrument.kind;
  // The older guitar bank also has a muted rake hit; Dance Kit's pitched vinyl requires an articulation.
  const pitched = instrument.samples.some(sample => sample.rootMidi !== undefined && sample.articulation === undefined);
  return !pitched && instrument.samples.some(sample => sample.hit !== undefined) ? "drum" : "pitched";
}

function getInstrument(pack: PackForImport, id: string): ImportInstrument | undefined {
  return pack.instruments && Object.hasOwn(pack.instruments, id) ? pack.instruments[id] : undefined;
}

export function describeDrumSounds(pack: PackForImport, instrumentId: string): readonly DrumSound[] {
  const instrument = getInstrument(pack, instrumentId);
  if (!instrument || instrumentKind(instrument) !== "drum") return [];
  const choices = new Map<string, DrumSound>();
  for (const sample of instrument.samples) {
    const key = drumKey(sample);
    if (key === undefined || choices.has(key)) continue;
    const label = (sample.hit ?? sample.articulation ?? sample.id ?? `MIDI ${sample.rootMidi}`).replaceAll("-", " ");
    choices.set(key, { key, label: sample.hit && sample.articulation ? `${label} · ${sample.articulation}` : label,
      hit: sample.hit, rootMidi: sample.rootMidi, articulation: sample.articulation,
      velocity: Math.round((sample.lowVelocity + sample.highVelocity) / 2) });
  }
  return [...choices.values()];
}

function sourceKitKey(choice: TrackChoice, sourceSha256: string): string {
  if (choice.gmKit) return "gm-standard";
  return choice.bank === "-/-/-" ? `unknown-${sourceSha256}-${choice.id}` : choice.bank;
}

/** `null` is the administrator's explicit "skip this key"; `undefined` is a key nothing could be found for. */
function keyTarget(resolution: DrumKeyResolution): string | null | undefined {
  return resolution.manual && resolution.status === "skipped" ? null : resolution.target;
}

function resolveKey(choice: TrackChoice, midi: number, available: readonly DrumSound[], map?: DrumKeyMapping): DrumKeyResolution {
  return resolveDrumKey(choice.layout ?? "gm", midi, available, map);
}

export function describeDrumKeys(source: SffSource, mapping: SectionMapping | undefined, trackId: string,
  instrumentId: string, pack: PackForImport, drumMap?: DrumKeyMapping) {
  const selected = mapping ? mappedSections(source, mapping).map(({ section }) => section) : source.sections;
  const choice = trackChoices(source, selected, new Set()).find(row => row.id === trackId);
  if (!choice || choice.kind !== "drum") return [];
  const available = describeDrumSounds(pack, instrumentId);
  return choice.midiKeys.map(midi => ({ midi, sourceLabel: sourceDrumSound(choice, midi)?.replaceAll("-", " ") ?? "Chưa định danh",
    targetKey: keyTarget(resolveKey(choice, midi, available, drumMap)) }));
}

const familyByInstrument: Readonly<Record<string, string>> = {
  piano: "Piano", organ: "Organ", guitar: "Electric Guitar", bass: "Bass", standard: "Drums", dance: "Drums",
};

/** The General MIDI family of a melodic program (0–127). The family is a property of the PROGRAM, not of the bank variant. */
export function gmFamilyOfProgram(pc: number): string | null {
  if (pc < 0 || pc > 127) return null;
  if (pc < 4) return "Piano";
  if (pc < 8) return "Electric Piano";
  if (pc < 16) return "Chromatic Percussion";
  if (pc < 24) return "Organ";
  if (pc < 26) return "Acoustic Guitar";
  if (pc < 32) return "Electric Guitar";
  if (pc < 40) return "Bass";
  if (pc < 52) return "Strings";
  if (pc < 55) return "Choir";
  if (pc < 56) return null;
  if (pc < 64) return "Brass";
  if (pc < 80) return "Woodwind";
  if (pc < 104) return "Synth";
  if (pc < 112) return "Ethnic";
  if (pc < 120) return "Percussive";
  return "Sound FX";
}

/**
 * Instrument family of a track (R14). Drums are `Drums`. A melodic voice takes the family of its program number for ANY LSB: Yamaha
 * styles almost always select a variant voice (LSB 107–123), which is still the same instrument family. `byBank` is only an exact
 * override of that rule (a bank the project has approved a specific timbre for), never a global table of the whole library.
 */
function sourceFamily(choice: TrackChoice): string | null {
  if (choice.kind === "drum") return "Drums";
  const exact = familyByInstrument[stageVoices[choice.bank]];
  if (exact) return exact;
  const [msb, , pc] = choice.entries[0]!.track.bankAndProgram0[0] ?? [];
  if (pc == null || msb === 127 || msb === 126) return null;
  return gmFamilyOfProgram(pc);
}

function compatibleInstruments(choice: TrackChoice, pack: PackForImport): string[] {
  return Object.entries(pack.instruments ?? {}).filter(([, instrument]) => instrumentKind(instrument) === choice.kind).map(([id]) => id);
}

/** The GM program a melodic track asks for, or null for drum kits / SFX kits that carry no program meaning. */
function sourceProgram(choice: TrackChoice): number | null {
  const [msb, , pc] = choice.entries[0]!.track.bankAndProgram0[0] ?? [];
  return pc == null || msb === 127 || msb === 126 ? null : pc;
}

/**
 * R15 · How well a preset fits a melodic voice in MUSICAL FUNCTION, not in note coverage. The program number decides first
 * (a Steel Guitar program gets a steel preset, a French Horn program a horn); the GM family of the preset's own programs is the
 * next best; the coarse family name is the last. Ties keep pack order, so the original presets win wherever they were already right.
 */
export function functionScore(instrument: ImportInstrument, id: string, program: number | null, family: string): number {
  let score = 0;
  if (program !== null && instrument.gmPrograms?.includes(program)) score += 1000 + (instrument.gmPrograms[0] === program ? 50 : 0);
  // A guitar program asks for a rhythm/comping guitar, not an oscillator lead that merely lists the same program.
  if (program !== null && program >= 24 && program < 32 && instrument.role === "lead") score -= 30;
  // R16B · the timbre GROUP of the program (bass, nylon guitar, organ, saxophone, ...) comes before the coarse family.
  if (program !== null && instrument.group && timbreGroupsOfProgram(program).includes(instrument.group)) score += 400;
  if (family && instrument.gmPrograms?.some(candidate => byName(gmFamilyOfProgram(candidate) ?? "") === family)) score += 200;
  if (family && byName(instrument.family ?? familyByInstrument[id] ?? "") === family) score += 100;
  return score;
}

/**
 * R16B · The Sound Library groups that can honestly stand for a General MIDI program. A preset outside these groups is never chosen
 * for the program, however wide its key range: a timbre of the wrong kind is worse than a shifted sample of the right kind.
 * An empty list means the library has no such timbre (sound effects), which is reported, not covered with a piano.
 */
export function timbreGroupsOfProgram(pc: number): readonly string[] {
  if (pc < 0 || pc > 127) return [];
  if (pc < 4) return pc === 2 ? ["acoustic-piano", "electric-piano"] : ["acoustic-piano"];
  if (pc < 8) return ["electric-piano"];
  if (pc < 16) return ["chromatic-percussion"];
  if (pc === 21) return ["accordion"];
  if (pc === 22) return ["organ"];
  if (pc < 24) return ["organ", "accordion"];
  if (pc === 24) return ["nylon-guitar"];
  if (pc === 25) return ["steel-guitar"];
  if (pc < 29) return ["electric-guitar-clean"];
  if (pc < 32) return ["overdrive-lead"];
  if (pc < 40) return ["bass"];
  if (pc === 46) return ["plucked-strings", "strings"];
  if (pc === 47) return [];
  if (pc < 52) return pc >= 50 ? ["strings", "synth-pad"] : ["strings"];
  if (pc < 55) return ["synth-pad"];
  if (pc === 55) return ["brass"];
  if (pc < 64) return ["brass"];
  if (pc < 68) return ["saxophone"];
  if (pc < 80) return ["woodwind"];
  if (pc < 88) return pc === 84 || pc === 85 ? ["overdrive-lead", "synth-lead"] : ["synth-lead"];
  if (pc < 96) return ["synth-pad"];
  if (pc < 104) return ["synth-pad", "synth-lead"];
  if (pc < 107) return ["steel-guitar", "plucked-strings"];
  if (pc === 107) return ["plucked-strings"];
  if (pc === 108) return ["chromatic-percussion"];
  if (pc === 109 || pc === 111) return ["woodwind"];
  if (pc === 110) return ["strings"];
  if (pc < 120) return ["chromatic-percussion", "percussion"];
  return [];
}

function defaultInstrument(choice: TrackChoice, pack: PackForImport) {
  const exact = choice.kind === "drum" ? stageVoices[choice.bank] ?? (choice.layout === "dance" ? "dance" : choice.layout === "gm" ? "standard" : undefined)
    : stageVoices[choice.bank];
  if (exact && (!pack.instruments || getInstrument(pack, exact))) return exact;
  const family = byName(sourceFamily(choice) ?? "");
  const program = choice.kind === "drum" ? null : sourceProgram(choice);
  if (!family && program === null) return null;
  let best: string | null = null;
  let bestScore = 0;
  for (const [id, instrument] of Object.entries(pack.instruments ?? {})) {
    if (instrumentKind(instrument) !== choice.kind) continue;
    const score = functionScore(instrument, id, program, family);
    if (score > bestScore) { best = id; bestScore = score; }
  }
  // R16B · a program the library has no timbre group for gets NO instrument (reported by the caller), not whatever matched a coarse name.
  const grouped = Object.values(pack.instruments ?? {}).some(instrument => instrument.group);
  return grouped && program !== null && bestScore < 400 ? null : best;
}

export function describeSffTracks(source: SffSource, mapping?: SectionMapping, pack: PackForImport = voiceCheckPack): SffLabTrack[] {
  const selected = mapping ? mappedSections(source, mapping).map(({ section }) => section) : source.sections;
  return trackChoices(source, selected, new Set()).map(choice => {
    const { id, voice, kind, entries, mix, midiKeys } = choice;
    const { track } = entries[0]!;
    const destinations = new Set<number>();
    for (const entry of entries) {
      for (const rule of entry.section.casm.rules) {
        if (rule.source === track.sourceChannel) destinations.add(rule.destination);
      }
    }
    const roles = [...new Set(entries.flatMap(entry => entry.track.roleLabels ?? []))].join(", ");
    return { id, kind, selector: track.selector, sourceChannel: track.sourceChannel,
      destinationChannels: [...destinations].sort((a, b) => a - b), sourceVoice: voice,
      sourcePrograms: track.bankAndProgram0.map(triple => triple.map(part => part ?? "–").join("/")),
      role: roles || (kind === "drum" ? "RHY" : "COMPO"), sourceBank: choice.bank, sourceFamily: sourceFamily(choice), sourceKitKey: sourceKitKey(choice, source.sha256),
      midiKeys, midiRange: choice.midiRange, mix,
      articulations: [...new Set(entries.flatMap(entry => entry.notes.flatMap(note => note.articulation ? [note.articulation] : []))
        .concat(choice.layout === "dance" && (midiKeys.includes(26) || !midiKeys.length) ? ["vinyl"] : []))],
      suggestedInstrumentId: defaultInstrument(choice, pack), compatibleInstruments: compatibleInstruments(choice, pack) };
  });
}

type UsableSound = { kind: "hit"; hit: string; articulation?: string } | { kind: "note"; midi: number; fixedMidi?: true; articulation?: string };
type SoundChoice = { sound?: UsableSound; error?: string; warnings: readonly string[]; velocityScale?: number };

function noteSound(note: SffNote, choice: TrackChoice, config: SffTrackSettings, instrumentId: string, pack: PackForImport,
  available: readonly DrumSound[]): SoundChoice {
  const instrument = getInstrument(pack, instrumentId);
  // R16B · A velocity with no layer of its own uses the nearest layer (as the sound bank does), so no note is dropped or rejected for it.
  const atVelocity = (_sample: ImportSample) => true;
  const warnings: string[] = [];
  if (choice.kind === "drum") {
    const resolution = resolveKey(choice, note.pitch, available, config.drumMap);
    if (resolution.manual && resolution.status === "skipped") return { warnings: [`Bỏ qua MIDI ${note.pitch} theo drum mapping.`] };
    // A key nothing can play is reported once per track by the coverage report, not once per note, and never stops the others.
    if (resolution.status === "skipped" || resolution.target === undefined) return { warnings: [] };
    const output = resolution.target;
    const target = available.find(sound => sound.key === output);
    if (!target || !instrument?.samples.some(sample => drumKey(sample) === output && atVelocity(sample))) {
      if (resolution.manual) return { error: `Drum mapping MIDI ${note.pitch} → ${output} không có mẫu ở velocity ${note.velocity} trong ${instrumentId}.`, warnings };
      return { warnings: [`${instrumentId}: MIDI ${note.pitch} → ${output} không có lớp mẫu ở velocity ${note.velocity}; bỏ qua nốt này.`] };
    }
    const sound: UsableSound = target.hit !== undefined ? { kind: "hit", hit: target.hit, articulation: target.articulation }
      : { kind: "note", midi: target.rootMidi!, articulation: target.articulation, fixedMidi: true };
    return { sound, warnings, ...(resolution.velocityScale === undefined ? {} : { velocityScale: resolution.velocityScale }) };
  }

  const range = instrument?.keyRange;
  if (range && (note.pitch < range[0] || note.pitch > range[1])) {
    const warning = `${instrumentId}: MIDI ${note.pitch} nằm ngoài âm vực ${range.join("–")}.`;
    if (!config.allowOutOfRange) return { error: `${warning} Chọn âm sắc khác hoặc cho phép dời mẫu ngoài âm vực.`, warnings };
    warnings.push(warning);
  }
  let articulation = note.articulation;
  if (instrument && !instrument.samples.some(sample => sample.rootMidi !== undefined && sample.articulation === articulation && atVelocity(sample))) {
    const warning = `${instrumentId}: không có mẫu ${articulation ?? "thường"} ở velocity ${note.velocity}.`;
    if (!articulation || !config.allowArticulationFallback || !instrument.samples.some(sample => sample.rootMidi !== undefined &&
      sample.articulation === undefined && atVelocity(sample))) {
      return { error: `${warning} Chọn âm sắc khác hoặc xác nhận dùng mẫu thường nếu có.`, warnings };
    }
    warnings.push(`${warning} Dùng mẫu thường theo lựa chọn.`);
    articulation = undefined;
  }
  return { sound: { kind: "note", midi: note.pitch, articulation }, warnings };
}

/** A drum track whose playable share of notes falls below this is blocked (R14 owner decision 1: proposed default 70%). */
export const drumPlayableThreshold = 0.7;

export interface DrumKeyCoverage {
  readonly midi: number;
  /** Canonical hit name of the source key, or "Chưa định danh" outside the layout. */
  readonly label: string;
  readonly confidence?: KeyConfidence;
  readonly status: DrumKeyStatus;
  readonly target?: string;
  readonly via?: string;
  readonly notes: number;
  readonly manual?: boolean;
}

export interface TrackCoverage {
  readonly trackId: string;
  readonly voice: string;
  readonly kind: "pitched" | "drum";
  readonly instrumentId?: string;
  readonly family: string | null;
  readonly layout?: KeyLayout;
  readonly kitNote?: string;
  readonly notes: number;
  /** Notes that sound (exact, alias, substitute, or pitched with an instrument). Notes the administrator skipped on purpose are excluded. */
  readonly playable: number;
  readonly fraction: number;
  readonly blocked: boolean;
  /** Below the threshold: blocked, or playing partially because the administrator (or automatic processing) allowed it. */
  readonly belowThreshold: boolean;
  readonly muted: boolean;
  readonly keys: readonly DrumKeyCoverage[];
  /** What was decided or is missing, in plain language. Empty when everything maps exactly. */
  readonly messages: readonly string[];
  /** The text of the error that stops a compile, when `blocked` or no instrument can be chosen. */
  readonly error?: string;
}

function noteCounts(choice: TrackChoice): Map<number, number> {
  const counts = new Map<number, number>();
  for (const entry of choice.entries) for (const note of entry.notes) counts.set(note.pitch, (counts.get(note.pitch) ?? 0) + 1);
  return counts;
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;
const plural = (count: number) => `${count} nốt`;

function drumCoverage(choice: TrackChoice, instrumentId: string, pack: PackForImport, config: SffTrackSettings): TrackCoverage {
  const available = describeDrumSounds(pack, instrumentId);
  const counts = noteCounts(choice);
  const keys: DrumKeyCoverage[] = [...counts].sort((a, b) => a[0] - b[0]).map(([midi, notes]) => {
    const resolution = resolveKey(choice, midi, available, config.drumMap);
    const entry = choice.layout ? drumKeyEntry(choice.layout, midi) : undefined;
    return { midi, label: entry?.id ?? "Chưa định danh", status: resolution.status, notes,
      ...(resolution.confidence ? { confidence: resolution.confidence } : {}), ...(resolution.target !== undefined ? { target: resolution.target } : {}),
      ...(resolution.via ? { via: resolution.via } : {}), ...(resolution.manual ? { manual: true } : {}) };
  });
  const counted = keys.filter(key => !(key.manual && key.status === "skipped"));
  const notes = counted.reduce((sum, key) => sum + key.notes, 0);
  const playable = counted.filter(key => key.status !== "skipped").reduce((sum, key) => sum + key.notes, 0);
  const fraction = notes ? playable / notes : 1;
  const muted = config.mix?.mute ?? choice.mix.mute;
  const belowThreshold = !muted && fraction < drumPlayableThreshold;
  // R15 (owner decision 1): the 70% threshold only warns. A track is blocked only when no note at all can sound.
  const blocked = belowThreshold && playable === 0;
  const messages: string[] = [];
  if (choice.kitNote) messages.push(choice.kitNote);
  const substituted = keys.filter(key => key.status === "substituted");
  if (substituted.length) messages.push(`thay thế cùng họ trong ${instrumentId}: ${substituted.map(key => `${key.midi} ${key.label} → ${key.via} (${plural(key.notes)})`).join("; ")}.`);
  const skipped = keys.filter(key => key.status === "skipped" && !key.manual);
  if (skipped.length) {
    messages.push(`bỏ qua ${plural(skipped.reduce((sum, key) => sum + key.notes, 0))} ở ${skipped.length} phím không có mẫu trong ${instrumentId}: ${skipped.map(key =>
      `${key.midi} ${key.label}${key.confidence === "convention" ? " (quy ước GM2/XG, xác nhận bằng Data List)" : ""} · ${plural(key.notes)}`).join("; ")}.`);
  }
  if (belowThreshold && !blocked) messages.push(`chỉ phát được ${playable}/${notes} nốt (${percent(fraction)}, dưới ngưỡng ${percent(drumPlayableThreshold)}): phần còn lại bị bỏ qua. Chọn bộ khác hoặc gán phím trong Thiết lập nâng cao để đủ tiếng.`);
  const first = skipped[0];
  const error = blocked && first ? `MIDI ${first.midi} chưa có drum mapping cho ${instrumentId}. Chọn tiếng hoặc bỏ qua key này. Track chỉ phát được ${playable}/${notes} nốt `
    + `(${percent(fraction)}, ngưỡng ${percent(drumPlayableThreshold)}). Key chưa phát được: ${skipped.map(key => `${key.midi} ${key.label} (${plural(key.notes)})`).join(", ")}.` : undefined;
  return { trackId: choice.id, voice: choice.voice, kind: "drum", instrumentId, family: "Drums", layout: choice.layout, kitNote: choice.kitNote,
    notes, playable, fraction, blocked, belowThreshold, muted, keys, messages, ...(error ? { error } : {}) };
}

function pitchedCoverage(choice: TrackChoice, instrumentId: string | undefined, pack: PackForImport, config: SffTrackSettings): TrackCoverage {
  const notes = [...noteCounts(choice).values()].reduce((sum, count) => sum + count, 0);
  const family = sourceFamily(choice);
  const muted = config.mix?.mute ?? choice.mix.mute;
  const messages: string[] = [];
  if (!instrumentId) {
    const wanted = family ?? choice.voice;
    messages.push(`thiếu mẫu cho họ ${wanted}: Sound Library chưa có âm sắc cùng họ. Chọn âm sắc thay thế hoặc tắt tiếng track.`);
    return { trackId: choice.id, voice: choice.voice, kind: "pitched", family, notes, playable: 0, fraction: notes ? 0 : 1, blocked: !muted && notes > 0, belowThreshold: !muted && notes > 0, muted, keys: [], messages,
      ...(!muted && notes > 0 ? { error: `Chọn instrument thay thế cho ${choice.voice}.` } : {}) };
  }
  const [msb] = choice.entries[0]!.track.bankAndProgram0[0] ?? [];
  if (family && msb != null && msb !== 0 && msb !== 121 && !stageVoices[choice.bank]) {
    messages.push(`họ nhạc cụ ${family} ước lượng theo số chương trình (bank MSB ${msb}).`);
  }
  void pack;
  return { trackId: choice.id, voice: choice.voice, kind: "pitched", instrumentId, family, notes, playable: notes, fraction: 1, blocked: false, belowThreshold: false, muted, keys: [], messages };
}

/** Coverage of ONE track by ONE instrument, with every key listed. Used to choose a kit and to explain the choice. */
export function describeTrackCoverage(source: SffSource, mapping: SectionMapping | undefined, trackId: string, instrumentId: string,
  pack: PackForImport, config: SffTrackSettings = {}): TrackCoverage | undefined {
  const selected = mapping ? mappedSections(source, mapping).map(({ section }) => section) : source.sections;
  const choice = trackChoices(source, selected, new Set()).find(row => row.id === trackId);
  if (!choice) return undefined;
  const instrument = getInstrument(pack, instrumentId);
  if (!instrument || instrumentKind(instrument) !== choice.kind) return undefined;
  return choice.kind === "drum" ? drumCoverage(choice, instrumentId, pack, config) : pitchedCoverage(choice, instrumentId, pack, config);
}

export interface StyleCoverage {
  readonly tracks: readonly TrackCoverage[];
  readonly notes: number;
  readonly playable: number;
  readonly fraction: number;
  /** Every problem of the whole Style in one list, prefixed by track. Never just the first. */
  readonly messages: readonly string[];
}

/** One scan of the whole Style (R14 preflight): per track kit, layout, key → status, share of playable notes; per voice family and instrument. */
export function describeStyleCoverage(source: SffSource, mapping: SectionMapping | undefined, options?: Pick<SffCompilePlan, "soundPack" | "tracks">): StyleCoverage {
  const selected = mapping ? mappedSections(source, mapping).map(({ section }) => section) : source.sections;
  const pack = options?.soundPack ?? voiceCheckPack;
  const tracks = trackChoices(source, selected, new Set()).map(choice => {
    const config = options?.tracks?.[choice.id] ?? {};
    const planned = planInstrument(choice, options?.tracks, pack);
    return choice.kind === "drum" && planned.id ? drumCoverage(choice, planned.id, pack, config)
      : pitchedCoverage(choice, planned.id && instrumentKind(getInstrument(pack, planned.id) ?? { samples: [] }) === choice.kind ? planned.id : undefined, pack, config);
  });
  const notes = tracks.reduce((sum, track) => sum + track.notes, 0);
  const playable = tracks.reduce((sum, track) => sum + track.playable, 0);
  const messages = tracks.flatMap(track => track.messages.map(message => `${track.trackId} · ${track.voice}: ${message}`));
  return { tracks, notes, playable, fraction: notes ? playable / notes : 1, messages };
}

function planInstrument(choice: TrackChoice, trackSettings: Readonly<Record<string, SffTrackSettings>> | undefined, pack: PackForImport) {
  const config = trackSettings?.[choice.id] ?? {};
  const id = config.instrumentId ?? defaultInstrument(choice, pack);
  if (!id) return { config, error: `Chọn instrument thay thế cho ${choice.voice}.` };
  const instrument = getInstrument(pack, id);
  if (pack.instruments && !instrument) return { config, error: `Sound Library thiếu instrument “${id}”.` };
  if (instrument && choice.kind !== instrumentKind(instrument)) return { config, error: `Instrument “${id}” không phù hợp loại track ${choice.kind}.` };
  return { config, id };
}

/** The one place that turns the coverage of a drum track into compile warnings (shared by the report and the compiler). */
function drumCoverageWarnings(choice: TrackChoice, coverage: TrackCoverage): string[] {
  return coverage.messages.map(message => `${choice.id} · ${choice.voice}: ${message}`);
}

export function describeSffWarnings(source: SffSource, mapping?: SectionMapping, options?: Pick<SffCompilePlan, "soundPack" | "tracks">): readonly string[] {
  const sections = mapping ? mappedSections(source, mapping).map(({ section }) => section) : source.sections;
  const warnings = new Set(source.warnings);
  const choices = trackChoices(source, sections, warnings);
  for (const section of sections) {
    if (section.timingChanges?.length) warnings.add(`${section.name}: chưa phát tempo hoặc số chỉ nhịp thay đổi trong section.`);
  }
  for (const choice of choices) {
    const pack = options?.soundPack ?? voiceCheckPack;
    const instrument = options ? planInstrument(choice, options.tracks, pack) : undefined;
    const drumSounds = instrument?.id && choice.kind === "drum" ? describeDrumSounds(pack, instrument.id) : [];
    for (const { section, track, rule, notes } of choice.entries) {
      const prefix = `${section.name} · ${track.selector}: `;
      if (!rule) {
        warnings.add(`${prefix}chưa có luật CASM cho source channel.`);
      } else if (choice.kind === "pitched") {
        const regions = notes.length ? new Set(notes.map(note => pickCasmRegion(rule, note.pitch))) : Object.values(rule.regions);
        for (const region of regions) {
          const unsupported = unsupportedCasmRegion(region);
          if (unsupported) warnings.add(`${prefix}${unsupported}`);
        }
      }
      if (instrument?.error) warnings.add(`${prefix}${instrument.error}`);
      if (instrument?.id && choice.kind === "drum" && entryIsFirst(choice, section)) {
        const coverage = drumCoverage(choice, instrument.id, pack, instrument.config);
        for (const warning of drumCoverageWarnings(choice, coverage)) warnings.add(warning);
        if (coverage.error) warnings.add(`${prefix}${coverage.error}`);
      }
      if (instrument?.id) for (const note of notes) {
        const decision = noteSound(note, choice, instrument.config, instrument.id, pack, drumSounds);
        for (const warning of decision.warnings) warnings.add(`${prefix}${warning}`);
        if (decision.error) warnings.add(`${prefix}${decision.error}`);
      }
    }
  }
  return [...warnings];
}

function entryIsFirst(choice: TrackChoice, section: SffSourceSection) {
  return choice.entries[0]?.section === section;
}

function conversion(note: SffNote, section: SffSourceSection, ppq: number, warnings: Set<string>) {
  const onset = note.start - section.startTick;
  const end = Math.min(note.end, section.endTick) - section.startTick;
  const startTick = Math.round(onset * PPQ / ppq);
  const endTick = Math.round(end * PPQ / ppq);
  if (note.end > section.endTick) warnings.add(`${section.name}: nốt kéo qua cuối section được ngắt tại marker.`);
  if (startTick * ppq !== onset * PPQ || endTick * ppq !== end * PPQ) {
    warnings.add(`${section.name}: có thời điểm nốt phải làm tròn khi quy đổi về ${PPQ} PPQ.`);
  }
  return [startTick, endTick] as const;
}

function compileSection(kind: StudioSectionType, section: SffSourceSection, plan: SffCompilePlan,
  choices: readonly TrackChoice[], pack: PackForImport, ppq: number, warnings: Set<string>): StyleSection {
  if (section.notes === undefined) throw new Error("Tệp này chưa được xác nhận quyền kết xuất trong Lab.");
  if (!Number.isInteger(section.bars) || section.bars < 1) throw new Error(`${section.name} không dài trọn ô nhịp.`);
  if (kind !== "main-a" && kind !== "main-b" && section.bars !== 1) throw new Error(`${section.name}: ${kind} phải dài một ô nhịp.`);
  if (section.timingChanges?.length) throw new Error(`${section.name}: chưa phát tempo hoặc số chỉ nhịp thay đổi trong section.`);
  if (section.carryIn) warnings.add(`${section.name}: ${section.carryIn} nốt bắt đầu trước marker chưa được phát nối.`);
  if (section.sysexCount) warnings.add(`${section.name}: ${section.sysexCount} SysEx chưa được phát.`);
  if (section.casm.unsupportedRules.length) warnings.add(`${section.name}: chưa áp dụng CASM ${section.casm.unsupportedRules.join(", ")}.`);
  const events: PatternEvent[] = [];
  for (const choice of choices) {
    const context = choice.entries.find(entry => entry.section === section);
    if (!context) continue;
    const selector = context.track.selector;
    // R16B · The engine plays Intro on drums only (schema 2). The melodic tracks of the source bar are left out of that
    // section, and the report says so; the Style stays valid instead of the whole Intro/Outro being refused.
    if (kind === "intro" && choice.kind !== "drum") {
      if (context.notes.length) warnings.add(`${section.name} · ${selector}: Intro chỉ phát tiếng trống; ${context.notes.length} nốt giai điệu của track không đưa vào Intro.`);
      continue;
    }
    const ruleCount = section.casm.rules.filter(rule => rule.source === context.track.sourceChannel).length;
    if (context.track.bankAndProgram0.length > 1) throw new Error(`${section.name} · ${selector}: thay đổi chương trình trong section chưa được phát.`);
    if (ruleCount > 1) throw new Error(`${section.name} · ${selector}: có nhiều luật CASM cho một source channel.`);
    if (!context.rule) { warnings.add(`${section.name} · ${selector}: thiếu luật CASM. Bỏ qua ${context.notes.length} nốt trên track.`); continue; }
    const { id: instrumentId, config, error } = planInstrument(choice, plan.tracks, pack);
    if (!instrumentId) throw new Error(`${section.name} · ${selector}: ${error}`);
    const drumSounds = choice.kind === "drum" ? describeDrumSounds(pack, instrumentId) : [];
    for (const note of context.notes) {
      const [tick, endTick] = conversion(note, section, ppq, warnings);
      if (tick >= endTick) { warnings.add(`${section.name} · ${selector}: bỏ qua nốt quá ngắn để biểu diễn ở ${PPQ} PPQ.`); continue; }
      if (choice.kind === "pitched") {
        const unsupported = unsupportedCasmRegion(pickCasmRegion(context.rule, note.pitch));
        if (unsupported) { warnings.add(`${section.name} · ${selector}: ${unsupported}`); continue; }
      }
      const decision = noteSound(note, choice, config, instrumentId, pack, drumSounds);
      if (decision.error) throw new Error(`${section.name} · ${selector}: ${decision.error}`);
      for (const warning of decision.warnings) warnings.add(`${section.name} · ${selector}: ${warning}`);
      if (!decision.sound) continue;
      const { sound } = decision;
      const velocity = decision.velocityScale === undefined ? note.velocity : Math.max(1, Math.min(127, Math.round(note.velocity * decision.velocityScale)));
      const common = { trackId: choice.id, durationTicks: endTick - tick, velocity, tick, rule: context.rule, articulation: sound.articulation };
      if (sound.kind === "hit") events.push({ ...common, kind: "hit", hit: sound.hit });
      else events.push({ ...common, kind: "casm-note", sourceMidi: sound.midi, ...(sound.fixedMidi ? { fixedMidi: true } : {}) });
    }
  }
  if (!events.length) throw new Error(`${section.name}: không còn sự kiện được hỗ trợ. ${[...warnings].filter(warning => warning.includes(section.name)).slice(0, 3).join(" ")}`);
  events.sort((left, right) => left.tick - right.tick);
  return { patternBars: section.bars, events };
}

/** The upload retains its normalized notes and control evidence. Only this disposable style is handed to the engine. */
export function compileSffStyle(source: SffSource, plan: SffCompilePlan): { style: StudioStyle; warnings: readonly string[] } {
  if ((source.format !== "SFF" && source.format !== "SFF GE") || source.playbackAuthorized !== true) {
    throw new Error("Lab chỉ phát SFF/SFF2 được xác nhận quyền kết xuất.");
  }
  if (!Number.isSafeInteger(source.ppq) || source.ppq < 1) throw new Error("Độ phân giải PPQ của SFF không hợp lệ.");
  const selected = mappedSections(source, plan.sections);
  if (!selected.length) throw new Error("Chọn ít nhất một section nguồn để phát.");
  const base = selected[0]!.section;
  if (selected.some(({ section }) => section.meter.join("/") !== base.meter.join("/") || section.bpm !== base.bpm)) {
    throw new Error("Các section phát cùng nhau cần chung tempo và số chỉ nhịp.");
  }
  const warnings = new Set(source.warnings);
  const pack = plan.soundPack ?? voiceCheckPack;
  const choices = trackChoices(source, selected.map(({ section }) => section), warnings);
  const sections = Object.fromEntries(sectionTypes.map(kind => [kind, { patternBars: 1, events: [] }])) as unknown as Record<StudioSectionType, StyleSection>;
  // R14: judge each drum track as a whole before building. One unmappable key is a warning; a track that can no longer sound
  // (below the threshold) is the only blocking case, and it names every key at once.
  for (const choice of choices) {
    if (choice.kind !== "drum") continue;
    const { id: instrumentId, config } = planInstrument(choice, plan.tracks, pack);
    if (!instrumentId) continue;
    const coverage = drumCoverage(choice, instrumentId, pack, config);
    for (const warning of drumCoverageWarnings(choice, coverage)) warnings.add(warning);
    if (coverage.error) throw new Error(`${choice.entries[0]!.section.name} · ${choice.entries[0]!.track.selector}: ${coverage.error}`);
  }
  for (const { kind, section } of selected) {
    sections[kind] = compileSection(kind, section, plan, choices, pack, source.ppq, warnings);
  }
  const tracks = choices.map((choice): StyleTrack => {
    const { id: instrumentId, config, error } = planInstrument(choice, plan.tracks, pack);
    if (!instrumentId) throw new Error(`${choice.id}: ${error}`);
    return { id: choice.id, label: choice.voice, role: choice.entries[0]?.track.roleLabels?.[0] ?? (choice.kind === "drum" ? "RHY" : "COMPO"),
      instrumentId, range: [0, 127], defaultMix: { ...choice.mix, ...config.mix } };
  });
  const style: StudioStyle = { schemaVersion: 2, id: `sff-${source.sha256}`, title: plan.title ?? "SFF Import Lab", revision: "1", ppq: PPQ,
    meter: { numerator: base.meter[0], denominator: base.meter[1] }, defaultTempoBpm: base.bpm,
    soundPack: { id: pack.id, revision: pack.revision }, sections, tracks };
  validateStyle(style);
  return { style, warnings: [...warnings] };
}

/** Check the rendered pitches as well as the source register because CASM may transpose a part. */
export function describePlaybackRegister(score: Arrangement, pack: PackForImport, tracks: Readonly<Record<string, SffTrackSettings>>) {
  const used = new Map<string, [number, number]>();
  for (const event of score.events) {
    if (event.kind !== "note") continue;
    const [low, high] = used.get(event.trackId) ?? [127, 0];
    const pitches = [event.midi, ...(event.pitchChanges ?? []).map(change => change.midi)];
    used.set(event.trackId, [Math.min(low, ...pitches), Math.max(high, ...pitches)]);
  }
  const warnings: string[] = [];
  const blockedTrackIds: string[] = [];
  for (const track of score.style.tracks) {
    const instrument = getInstrument(pack, track.instrumentId);
    const allowed = instrument?.keyRange;
    const actual = used.get(track.id);
    if (!instrument || instrumentKind(instrument) !== "pitched" || !allowed || !actual || actual[0] >= allowed[0] && actual[1] <= allowed[1]) continue;
    const scope = `${track.id} → ${track.instrumentId}: cao độ sau CASM ${actual.join("–")} vượt âm vực ${allowed.join("–")}.`;
    if (tracks[track.id]?.allowOutOfRange) warnings.push(`${scope} Dùng nội suy mẫu gần nhất, giữ nguyên quãng tám.`);
    else {
      blockedTrackIds.push(track.id);
      warnings.push(`${scope} Chọn âm sắc khác hoặc cho phép nội suy mẫu.`);
    }
  }
  return { warnings, blockedTrackIds };
}
