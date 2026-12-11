import { pickCasmRegion, unsupportedCasmRegion, type CasmRule } from "./casm";
import type { Arrangement } from "./arrangement";
import { PPQ, sectionTypes, type PatternEvent, type Ref, type StudioSectionType, type StudioStyle, type StyleSection, type StyleTrack, type TrackMix } from "./model";
import referencePlan from "./style-authoring/import-plans/funk-pop-rock-reference.json";
import voiceCheckPack from "./style-authoring/voice-check/sample-pack.json";
import { validateStyle } from "./style";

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
  readonly kit?: "dance" | "standard";
  readonly kind: SffLabTrack["kind"];
  readonly mix: TrackMix;
  readonly midiKeys: readonly number[];
  readonly midiRange?: readonly [number, number];
}

const voiceNames: Readonly<Record<string, string>> = referencePlan.voiceCatalog;
const stageVoices: Readonly<Record<string, string>> = referencePlan.voiceMap.byBank;
const drumKeys = {
  "standard": { 36: "kick", 38: "snare", 40: "snare", 42: "hi-hat-closed", 44: "hi-hat-pedal", 45: "low-tom", 46: "hi-hat-open", 47: "mid-tom", 49: "crash", 54: "tambourine" },
  "dance": { 17: "scratch-a", 18: "scratch-b", 26: "vinyl", 32: "snare", 42: "hi-hat-closed", 46: "hi-hat-open" },
} as const;
const gmStandardKeys: Readonly<Record<number, string>> = {
  35: "kick", 36: "kick", 37: "side-stick", 38: "snare", 39: "hand-clap", 40: "snare", 41: "low-tom", 42: "hi-hat-closed",
  43: "low-tom", 44: "hi-hat-pedal", 45: "low-tom", 46: "hi-hat-open", 47: "mid-tom", 48: "mid-tom", 49: "crash",
  50: "high-tom", 51: "ride", 52: "china", 53: "ride-bell", 54: "tambourine", 55: "splash", 56: "cowbell", 57: "crash",
  58: "vibraslap", 59: "ride", 60: "high-bongo", 61: "low-bongo", 62: "muted-high-conga", 63: "high-conga", 64: "low-conga",
  65: "high-timbale", 66: "low-timbale", 67: "high-agogo", 68: "low-agogo", 69: "cabasa", 70: "maracas", 71: "short-whistle",
  72: "long-whistle", 73: "short-guiro", 74: "long-guiro", 75: "claves", 76: "high-woodblock", 77: "low-woodblock",
  78: "mute-cuica", 79: "open-cuica", 80: "mute-triangle", 81: "open-triangle",
};
const sampleAliases: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  dance: { snare: "dance-snare", "hi-hat-closed": "dance-closed", "hi-hat-open": "dance-open" },
};

const byName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Suggestions can be edited per file. The approved reference mapping is selected by checksum. */
export function suggestSectionMapping(source: SffSource): SectionMapping {
  if (source.sha256 === referencePlan.sourceSha256) return { ...referencePlan.sectionMap };
  const sections = source.sections.map(section => ({ section, key: byName(section.name) }));
  const first = (...labels: string[]) => sections.find(({ key }) => labels.includes(key))?.section.name;
  const mains = sections.filter(({ key }) => /^main\b/.test(key)).map(({ section }) => section.name);
  const fills = sections.filter(({ key }) => /^fill\b/.test(key)).map(({ section }) => section.name);
  const firstMain = first("main a", "verse", "verse a", "verse 1") ?? mains[0];
  const firstFill = first("fill a", "fill in aa", "turn a") ?? fills[0];
  return {
    intro: first("intro", "intro a"),
    "main-a": firstMain,
    "main-b": first("chorus", "verse b", "verse 2") ?? mains.find(name => name !== firstMain),
    "fill-a": firstFill,
    "fill-b": first("turn b") ?? fills.find(name => name !== firstFill),
    outro: first("outro", "ending", "ending a"),
  };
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
    const kit = bank === "127/0/27" ? "dance" : bank === "127/0/0" || gmKit ? "standard" : undefined;
    const rhythmLabel = track.roleLabels?.some(label => /^(rhy(?:thm)?|drums?|perc)/i.test(label));
    const kind = kit || msb === 127 || msb === 126 || rhythmLabel ? "drum" : "pitched";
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
    return { id, entries, voice, bank, kind, kit, mix, midiKeys, midiRange };
  });
}

function sourceDrumSound(choice: TrackChoice, pitch: number): string | undefined {
  const lookup: Readonly<Record<number, string>> | undefined = choice.kit === undefined ? undefined
    : choice.kit === "standard" && choice.bank !== "127/0/0" ? gmStandardKeys : drumKeys[choice.kit];
  return lookup?.[pitch];
}

function replacementHit(instrumentId: string, sound: string) {
  return sampleAliases[instrumentId]?.[sound] ?? sound;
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
  if (choice.kit === "standard" && choice.bank !== "127/0/0") return "gm-standard";
  return choice.bank === "-/-/-" ? `unknown-${sourceSha256}-${choice.id}` : choice.bank;
}

function destinationDrumKey(choice: TrackChoice, midi: number, instrument: string, available: readonly DrumSound[], map?: DrumKeyMapping) {
  if (map && Object.hasOwn(map, midi)) return map[midi];
  const declared = sourceDrumSound(choice, midi);
  if (!declared) return undefined;
  const expected = declared === "vinyl" ? "@vinyl" : replacementHit(instrument, declared);
  return available.some(sound => sound.key === expected) ? expected : undefined;
}

export function describeDrumKeys(source: SffSource, mapping: SectionMapping | undefined, trackId: string,
  instrumentId: string, pack: PackForImport, drumMap?: DrumKeyMapping) {
  const selected = mapping ? mappedSections(source, mapping).map(({ section }) => section) : source.sections;
  const choice = trackChoices(source, selected, new Set()).find(row => row.id === trackId);
  if (!choice || choice.kind !== "drum") return [];
  const available = describeDrumSounds(pack, instrumentId);
  return choice.midiKeys.map(midi => ({ midi, sourceLabel: sourceDrumSound(choice, midi)?.replaceAll("-", " ") ?? "Chưa định danh",
    targetKey: destinationDrumKey(choice, midi, instrumentId, available, drumMap) }));
}

const familyByInstrument: Readonly<Record<string, string>> = {
  piano: "Piano", organ: "Organ", guitar: "Electric Guitar", bass: "Bass", standard: "Drums", dance: "Drums",
};

function sourceFamily(choice: TrackChoice): string | null {
  if (choice.kind === "drum") return "Drums";
  const exact = familyByInstrument[stageVoices[choice.bank]];
  if (exact) return exact;
  const [msb, lsb, pc] = choice.entries[0]!.track.bankAndProgram0[0] ?? [];
  // The GM program family applies only to GM-compatible bank selection.
  if (pc == null || (msb != null && msb !== 0) || (lsb != null && lsb !== 0)) return null;
  if (pc < 4) return "Piano";
  if (pc < 8) return "Electric Piano";
  if (pc >= 16 && pc < 24) return "Organ";
  if (pc >= 24 && pc < 26) return "Acoustic Guitar";
  if (pc >= 26 && pc < 32) return "Electric Guitar";
  if (pc >= 32 && pc < 40) return "Bass";
  if (pc >= 40 && pc < 52) return "Strings";
  if (pc >= 56 && pc < 64) return "Brass";
  if (pc >= 64 && pc < 80) return "Woodwind";
  if (pc >= 80 && pc < 104) return "Synth";
  return null;
}

function compatibleInstruments(choice: TrackChoice, pack: PackForImport): string[] {
  return Object.entries(pack.instruments ?? {}).filter(([, instrument]) => instrumentKind(instrument) === choice.kind).map(([id]) => id);
}

function defaultInstrument(choice: TrackChoice, pack: PackForImport) {
  const exact = stageVoices[choice.bank] ?? choice.kit;
  if (exact && (!pack.instruments || getInstrument(pack, exact))) return exact;
  const family = byName(sourceFamily(choice) ?? "");
  if (!family) return null;
  return Object.entries(pack.instruments ?? {}).find(([id, instrument]) => instrumentKind(instrument) === choice.kind &&
    byName(instrument.family ?? familyByInstrument[id] ?? "") === family)?.[0] ?? null;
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
        .concat(choice.kit === "dance" && (midiKeys.includes(26) || !midiKeys.length) ? ["vinyl"] : []))],
      suggestedInstrumentId: defaultInstrument(choice, pack), compatibleInstruments: compatibleInstruments(choice, pack) };
  });
}

type UsableSound = { kind: "hit"; hit: string; articulation?: string } | { kind: "note"; midi: number; fixedMidi?: true; articulation?: string };
type SoundChoice = { sound?: UsableSound; error?: string; warnings: readonly string[] };

function noteSound(note: SffNote, choice: TrackChoice, config: SffTrackSettings, instrumentId: string, pack: PackForImport,
  available: readonly DrumSound[]): SoundChoice {
  const instrument = getInstrument(pack, instrumentId);
  const atVelocity = (sample: ImportSample) => sample.lowVelocity <= note.velocity && sample.highVelocity >= note.velocity;
  const warnings: string[] = [];
  if (choice.kind === "drum") {
    const output = destinationDrumKey(choice, note.pitch, instrumentId, available, config.drumMap);
    if (output === null) return { warnings: [`Bỏ qua MIDI ${note.pitch} theo drum mapping.`] };
    if (output === undefined) return { error: `MIDI ${note.pitch} chưa có drum mapping cho ${instrumentId}. Chọn tiếng hoặc bỏ qua key này.`, warnings };
    const target = available.find(sound => sound.key === output);
    if (!target || !instrument?.samples.some(sample => drumKey(sample) === output && atVelocity(sample))) {
      return { error: `Drum mapping MIDI ${note.pitch} → ${output} không có mẫu ở velocity ${note.velocity} trong ${instrumentId}.`, warnings };
    }
    const sound: UsableSound = target.hit !== undefined ? { kind: "hit", hit: target.hit, articulation: target.articulation }
      : { kind: "note", midi: target.rootMidi!, articulation: target.articulation, fixedMidi: true };
    return { sound, warnings };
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

function planInstrument(choice: TrackChoice, trackSettings: Readonly<Record<string, SffTrackSettings>> | undefined, pack: PackForImport) {
  const config = trackSettings?.[choice.id] ?? {};
  const id = config.instrumentId ?? defaultInstrument(choice, pack);
  if (!id) return { config, error: `Chọn instrument thay thế cho ${choice.voice}.` };
  const instrument = getInstrument(pack, id);
  if (pack.instruments && !instrument) return { config, error: `Sound Library thiếu instrument “${id}”.` };
  if (instrument && choice.kind !== instrumentKind(instrument)) return { config, error: `Instrument “${id}” không phù hợp loại track ${choice.kind}.` };
  return { config, id };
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
      if (instrument?.id) for (const note of notes) {
        const decision = noteSound(note, choice, instrument.config, instrument.id, pack, drumSounds);
        for (const warning of decision.warnings) warnings.add(`${prefix}${warning}`);
        if (decision.error) warnings.add(`${prefix}${decision.error}`);
      }
    }
  }
  return [...warnings];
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
      const common = { trackId: choice.id, durationTicks: endTick - tick, velocity: note.velocity, tick, rule: context.rule, articulation: sound.articulation };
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
