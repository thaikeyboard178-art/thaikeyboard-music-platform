import { sectionTypes, type TrackMix } from "../model";
import type { DrumKeyMapping, SectionMapping, SffLabTrack, SffTrackSettings } from "../sff-style";

const storageKey = "thaikeyboard.arranger.style-import.mapping-registry.v1";

type TrackSettings = Readonly<Record<string, SffTrackSettings>>;

export interface MappingRegistry {
  readonly schemaVersion: 1;
  readonly voices: Readonly<Record<string, string>>;
  readonly drums: Readonly<Record<string, Readonly<Record<string, DrumKeyMapping>>>>;
  readonly styles: Readonly<Record<string, TrackSettings>>;
}

export interface StyleConfiguration {
  /** 1: chord `@n` positions counted in quarter notes. 2: counted in the unit of the meter denominator. */
  readonly schemaVersion: 1 | 2;
  readonly sourceSha256: string;
  readonly sections: SectionMapping;
  readonly tracks: TrackSettings;
  readonly masterGainDb: number;
  readonly chords?: string;
}

export function emptyMappingRegistry(): MappingRegistry {
  return { schemaVersion: 1, voices: {}, drums: {}, styles: {} };
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} cần là object JSON.`);
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} cần là chuỗi không trống.`);
  return value;
}

function sha256(value: unknown): string {
  const hash = text(value, "SHA-256 của Style");
  if (!/^[\da-f]{64}$/i.test(hash)) throw new Error("SHA-256 của Style không hợp lệ.");
  return hash.toLowerCase();
}

function instrumentId(value: unknown): string {
  const id = text(value, "Instrument ID");
  if (!/^[\w.-]+$/.test(id)) throw new Error(`Instrument ID “${id}” không hợp lệ.`);
  return id;
}

function bankKey(value: string): string {
  const parts = value.split("/");
  if (parts.length !== 3 || parts[2] === "-" || !parts.every(part => part === "-" || /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 127)) {
    throw new Error(`Bank/Program “${value}” chưa có định danh lưu được.`);
  }
  return value;
}

function inRange(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label} không hợp lệ.`);
  return value;
}

function boolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${label} cần là true hoặc false.`);
  return value;
}

function drumMap(value: unknown): DrumKeyMapping {
  return Object.fromEntries(Object.entries(record(value, "Drum mapping")).map(([key, sound]) => {
    if (!/^(0|[1-9]\d{0,2})$/.test(key) || Number(key) > 127) throw new Error(`Phím trống MIDI ${key} không hợp lệ.`);
    return [key, sound === null ? null : text(sound, "Sample key")];
  }));
}

function mix(value: unknown): Partial<TrackMix> {
  const input = record(value, "Mixer track");
  return {
    ...(input.gainDb === undefined ? {} : { gainDb: inRange(input.gainDb, -60, 6, "Volume track") }),
    ...(input.pan === undefined ? {} : { pan: inRange(input.pan, -1, 1, "Pan track") }),
    ...(input.mute === undefined ? {} : { mute: boolean(input.mute, "Mute track") }),
    ...(input.solo === undefined ? {} : { solo: boolean(input.solo, "Solo track") }),
  };
}

function trackSettings(value: unknown): TrackSettings {
  return Object.fromEntries(Object.entries(record(value, "Track mapping")).map(([id, candidate]) => {
    const row = record(candidate, `Track ${id}`);
    const settings: SffTrackSettings = {
      ...(row.instrumentId === undefined ? {} : { instrumentId: instrumentId(row.instrumentId) }),
      ...(row.drumMap === undefined ? {} : { drumMap: drumMap(row.drumMap) }),
      ...(row.mix === undefined ? {} : { mix: mix(row.mix) }),
      ...(row.allowArticulationFallback === undefined ? {} : { allowArticulationFallback: boolean(row.allowArticulationFallback, "Mẫu articulation mặc định") }),
      ...(row.allowOutOfRange === undefined ? {} : { allowOutOfRange: boolean(row.allowOutOfRange, "Âm vực mở rộng") }),
    };
    if (settings.drumMap && Object.keys(settings.drumMap).length && !settings.instrumentId) throw new Error(`Drum mapping của track ${id} cần Instrument ID.`);
    return [text(id, "Track ID"), settings];
  }));
}

export function parseMappingRegistry(value: unknown): MappingRegistry {
  const input = record(value, "Voice Mapping Registry");
  if (input.schemaVersion !== 1) throw new Error("Phiên bản Voice Mapping Registry chưa được hỗ trợ.");
  return {
    schemaVersion: 1,
    voices: Object.fromEntries(Object.entries(record(input.voices, "Voice defaults")).map(([bank, instrument]) => [bankKey(bank), instrumentId(instrument)])),
    drums: Object.fromEntries(Object.entries(record(input.drums, "Drum defaults")).map(([kit, profiles]) => [text(kit, "Kit nguồn"),
      Object.fromEntries(Object.entries(record(profiles, `Kit nguồn ${kit}`)).map(([id, mapping]) => [instrumentId(id), drumMap(mapping)]))])),
    styles: Object.fromEntries(Object.entries(record(input.styles, "Style defaults")).map(([hash, tracks]) => [sha256(hash), trackSettings(tracks)])),
  };
}

function own<T>(map: Readonly<Record<string, T>> | undefined, key: string): T | undefined {
  return map && Object.hasOwn(map, key) ? map[key] : undefined;
}

export function resolveTrackSettings(row: SffLabTrack, registry: MappingRegistry, sourceSha256: string, override: SffTrackSettings = {}): SffTrackSettings {
  const style = own(own(registry.styles, sourceSha256.toLowerCase()), row.id);
  const savedVoice = own(registry.voices, row.sourceBank);
  const suggested = savedVoice && row.compatibleInstruments.includes(savedVoice) ? savedVoice : row.suggestedInstrumentId;
  const id = override.instrumentId ?? style?.instrumentId ?? suggested ?? undefined;
  const styleSound = style?.instrumentId === id ? style : undefined;
  const registryDrums = id && row.kind === "drum" ? own(own(registry.drums, row.sourceKitKey), id) : undefined;
  return { instrumentId: id, mix: { ...style?.mix, ...override.mix },
    ...(row.kind === "drum" ? { drumMap: { ...registryDrums, ...styleSound?.drumMap, ...override.drumMap } } : {}),
    allowArticulationFallback: override.allowArticulationFallback ?? styleSound?.allowArticulationFallback,
    allowOutOfRange: override.allowOutOfRange ?? styleSound?.allowOutOfRange };
}

export function loadMappingRegistry(storage?: Pick<Storage, "getItem">): MappingRegistry {
  try {
    const value = (storage ?? globalThis.localStorage)?.getItem(storageKey);
    return value ? parseMappingRegistry(JSON.parse(value)) : emptyMappingRegistry();
  } catch {
    return emptyMappingRegistry();
  }
}

export function saveMappingRegistry(registry: MappingRegistry, storage?: Pick<Storage, "setItem">): void {
  const checked = parseMappingRegistry(registry);
  const target = storage ?? globalThis.localStorage;
  if (!target) throw new Error("Không truy cập được bộ nhớ cục bộ.");
  target.setItem(storageKey, JSON.stringify(checked));
}

export function withVoiceDefault(registry: MappingRegistry, sourceBank: string, instrument?: string): MappingRegistry {
  const bank = bankKey(sourceBank);
  const voices = { ...registry.voices };
  if (instrument === undefined) delete voices[bank];
  else voices[bank] = instrumentId(instrument);
  return { ...registry, voices };
}

export function withStyleDefaults(registry: MappingRegistry, sourceSha256: string, tracks?: TrackSettings): MappingRegistry {
  const hash = sha256(sourceSha256);
  const styles = { ...registry.styles };
  if (tracks === undefined) delete styles[hash];
  else styles[hash] = trackSettings(tracks);
  return { ...registry, styles };
}

export function withDrumDefault(registry: MappingRegistry, sourceKitKey: string, instrument: string, mapping: DrumKeyMapping): MappingRegistry {
  const kit = text(sourceKitKey, "Kit nguồn");
  return { ...registry, drums: { ...registry.drums, [kit]: { ...own(registry.drums, kit), [instrumentId(instrument)]: drumMap(mapping) } } };
}

export function parseStyleConfiguration(value: unknown): StyleConfiguration {
  const input = record(value, "Cấu hình Style");
  if (input.schemaVersion !== 1 && input.schemaVersion !== 2) throw new Error("Phiên bản cấu hình Style chưa được hỗ trợ.");
  const sections = Object.fromEntries(Object.entries(record(input.sections, "Section mapping")).map(([section, marker]) => {
    if (!sectionTypes.some(type => type === section)) throw new Error(`Section đích “${section}” không hợp lệ.`);
    return [section, text(marker, `Marker nguồn cho ${section}`)];
  }));
  return { schemaVersion: input.schemaVersion, sourceSha256: sha256(input.sourceSha256), sections, tracks: trackSettings(input.tracks),
    masterGainDb: inRange(input.masterGainDb, -32, 0, "Master volume"),
    ...(input.chords === undefined ? {} : { chords: text(input.chords, "Hòa âm") }) };
}
