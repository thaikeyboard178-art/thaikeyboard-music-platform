/**
 * MT-05V2.R16F · MIDI editing of a Style: pure functions from a `StudioStyle` to a new `StudioStyle`.
 *
 * What is edited is the SOURCE pattern, never the realised notes. A pitched note is stored as a chord-relative CASM note (a source pitch plus a
 * rule), a drum hit as a named sound, and the Engine still realises both against the chords, tempo and transpose of every listening or project.
 * So the Style stays adaptive: editing never bakes the chords of the moment into the data. (Pitch can be edited for CASM notes and drum
 * sounds. Bass rules, voicings, strums and chord degrees are chord-derived by definition: their position, length and velocity are editable,
 * their pitch is not.)
 *
 * Every function returns a new Style, never changes its input, and refuses (throws a Vietnamese message) an edit that would make the Style invalid.
 */
import type { CasmRule } from "../casm";
import { PPQ, sectionTypes, styleSection, type PatternEvent, type StudioSectionType, type StudioStyle, type StyleSection, type StyleTrack } from "../model";
import { patternBarsForTrack, validateStyle } from "../style";
import { withTrackInstrument } from "../style-library/instrument-options";

export type TrackKind = "drum" | "pitched";

/** Note values the grid and Quantize offer, in ticks (PPQ 960 = a quarter note). Triplets divide the written value by three halves. */
export const subdivisions = [
  { id: "1/4", label: "1/4", ticks: PPQ },
  { id: "1/8", label: "1/8", ticks: PPQ / 2 },
  { id: "1/16", label: "1/16", ticks: PPQ / 4 },
  { id: "1/32", label: "1/32", ticks: PPQ / 8 },
  { id: "1/4T", label: "1/4 triplet", ticks: PPQ * 2 / 3 },
  { id: "1/8T", label: "1/8 triplet", ticks: PPQ / 3 },
  { id: "1/16T", label: "1/16 triplet", ticks: PPQ / 6 },
  { id: "1/32T", label: "1/32 triplet", ticks: PPQ / 12 },
] as const;
export type SubdivisionId = typeof subdivisions[number]["id"];
export const subdivisionTicks = (id: SubdivisionId): number => subdivisions.find(item => item.id === id)!.ticks;

export const snapTick = (tick: number, grid: number): number => grid > 0 ? Math.round(tick / grid) * grid : tick;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const barTicksOf = (style: StudioStyle) => style.meter.numerator * PPQ * 4 / style.meter.denominator;
export const isMain = (type: StudioSectionType) => type === "main-a" || type === "main-b";

/** The length in ticks of the pattern a track repeats in a section: the limit of every event of that track. */
export function patternTicks(style: StudioStyle, type: StudioSectionType, trackId: string): number {
  return patternBarsForTrack(sectionOf(style, type), trackId) * barTicksOf(style);
}
const sectionOf = (style: StudioStyle, type: StudioSectionType): StyleSection => {
  const section = styleSection(style, type);
  if (!section) throw new Error(`Style không có section ${type}.`);
  return section;
};

/** Drum or pitched, from what the Style stores: mostly hits means a drum/percussion track. An empty track follows its role. */
export function trackKind(style: StudioStyle, trackId: string): TrackKind {
  let hits = 0, others = 0;
  for (const type of sectionTypes) for (const event of sectionOf(style, type).events) if (event.trackId === trackId) event.kind === "hit" ? hits++ : others++;
  if (hits + others === 0) return /drum|perc|kit/i.test(style.tracks.find(track => track.id === trackId)?.role ?? "") ? "drum" : "pitched";
  return hits >= others ? "drum" : "pitched";
}

/**
 * The rule a new pitched note on this track should carry. R24B: the Engine applies the rule stored on each event of the SECTION it plays, so a new
 * note first takes the rule the track already uses in the Section being edited; only a Section where the track has no note yet falls back to the
 * first rule the track uses elsewhere (in Section order), else a plain "adapt to the chord" rule.
 */
export function ruleForTrack(style: StudioStyle, trackId: string, preferred?: StudioSectionType): CasmRule {
  const order = preferred ? [preferred, ...sectionTypes.filter(type => type !== preferred)] : sectionTypes;
  for (const type of order) for (const event of sectionOf(style, type).events) if (event.trackId === trackId && event.kind === "casm-note") return event.rule;
  return defaultCasmRule();
}

/**
 * Written in C major, root transposition and melody-type mapping on every region, enabled for every root and chord type: a note follows the
 * chord's root and keeps its chord-tone role, like a Yamaha "Melody" part.
 */
export function defaultCasmRule(): CasmRule {
  const region = { ntr: 0, ntt: 1, bass: false, highKey: 5, noteLimit: [0, 127] as const, rtr: 0 };
  return {
    source: 1, destination: 1, roleLabel: "Chỉnh sửa", enabledRootBits: Array.from({ length: 12 }, (_, i) => i), enabledChordBits: Array.from({ length: 34 }, (_, i) => i),
    sourceRoot: 0, sourceChordType: 0, centralBounds: [0, 127], regions: { low: region, central: region, high: region },
  };
}

const replaceSection = (style: StudioStyle, type: StudioSectionType, section: StyleSection): StudioStyle => ({ ...style, sections: { ...style.sections, [type]: section } });
const withEvents = (style: StudioStyle, type: StudioSectionType, events: readonly PatternEvent[], trackPatternBars?: StyleSection["trackPatternBars"] | null): StudioStyle => {
  const section = sectionOf(style, type);
  const next: StyleSection = { ...section, events };
  const lengths = trackPatternBars === undefined ? section.trackPatternBars : trackPatternBars ?? undefined;
  const { trackPatternBars: _old, ...rest } = next;
  return replaceSection(style, type, lengths && Object.keys(lengths).length ? { ...rest, trackPatternBars: lengths } : rest);
};
/** Every edit ends here: the Style must still be valid. */
function checked(style: StudioStyle): StudioStyle { validateStyle(style); return style; }

export interface EventPatch {
  readonly tick?: number;
  readonly durationTicks?: number;
  readonly velocity?: number;
  /** CASM notes only. */
  readonly sourceMidi?: number;
  /** Drum hits only. */
  readonly hit?: string;
}

/** Move, resize, re-pitch or change the velocity of existing events. Positions are kept inside the track's pattern. */
export function updateEvents(style: StudioStyle, type: StudioSectionType, patches: ReadonlyMap<number, EventPatch>): StudioStyle {
  const section = sectionOf(style, type);
  const events = section.events.map((event, index) => {
    const patch = patches.get(index);
    if (!patch) return event;
    const end = patternTicks(style, type, event.trackId);
    const duration = clamp(Math.round(patch.durationTicks ?? event.durationTicks), 1, end);
    const tick = clamp(Math.round(patch.tick ?? event.tick), 0, end - duration);
    let next: PatternEvent = { ...event, tick, durationTicks: duration, velocity: clamp(Math.round(patch.velocity ?? event.velocity), 1, 127) } as PatternEvent;
    if (patch.sourceMidi !== undefined && next.kind === "casm-note") next = { ...next, sourceMidi: clamp(Math.round(patch.sourceMidi), 0, 127) };
    if (patch.hit !== undefined && next.kind === "hit") next = { ...next, hit: patch.hit };
    return next;
  });
  return checked(withEvents(style, type, events));
}

export function deleteEvents(style: StudioStyle, type: StudioSectionType, indexes: Iterable<number>): StudioStyle {
  const drop = new Set(indexes);
  return checked(withEvents(style, type, sectionOf(style, type).events.filter((_, index) => !drop.has(index))));
}

/** Appends events to a section; the returned indexes address them afterwards (so the caller can select them). */
export function insertEvents(style: StudioStyle, type: StudioSectionType, added: readonly PatternEvent[]): { style: StudioStyle; indexes: number[] } {
  const start = sectionOf(style, type).events.length;
  const next = checked(withEvents(style, type, [...sectionOf(style, type).events, ...added]));
  return { style: next, indexes: added.map((_, i) => start + i) };
}

export interface NewNote {
  readonly trackId: string;
  readonly tick: number;
  readonly durationTicks: number;
  readonly velocity: number;
  /** Source pitch of a pitched note. */
  readonly midi?: number;
  /** Drum sound of a drum hit. */
  readonly hit?: string;
}

export function newEvent(style: StudioStyle, note: NewNote, type?: StudioSectionType): PatternEvent {
  const base = { trackId: note.trackId, tick: Math.round(note.tick), durationTicks: Math.round(note.durationTicks), velocity: clamp(Math.round(note.velocity), 1, 127) };
  if (trackKind(style, note.trackId) === "drum") {
    if (!note.hit) throw new Error("Chọn tiếng trống cho hit mới.");
    return { ...base, kind: "hit", hit: note.hit };
  }
  if (note.midi === undefined) throw new Error("Chọn cao độ cho nốt mới.");
  return { ...base, kind: "casm-note", sourceMidi: clamp(Math.round(note.midi), 0, 127), rule: ruleForTrack(style, note.trackId, type) };
}

export function addNote(style: StudioStyle, type: StudioSectionType, note: NewNote): { style: StudioStyle; indexes: number[] } {
  const end = patternTicks(style, type, note.trackId);
  const tick = clamp(Math.round(note.tick), 0, end - 1);
  const durationTicks = clamp(Math.round(note.durationTicks), 1, end - tick);
  return insertEvents(style, type, [newEvent(style, { ...note, tick, durationTicks }, type)]);
}

/** Moves each selected event to the nearest multiple of `gridTicks`. `strength` 1 = fully on the grid, 0.5 = half way. Lengths follow when asked. */
export function quantizeEvents(style: StudioStyle, type: StudioSectionType, indexes: Iterable<number>, gridTicks: number,
  options: { readonly strength?: number; readonly lengths?: boolean } = {}): StudioStyle {
  if (!(gridTicks > 0)) throw new Error("Chọn độ chia để Quantize.");
  const strength = clamp(options.strength ?? 1, 0, 1);
  const events = sectionOf(style, type).events;
  const patches = new Map<number, EventPatch>();
  for (const index of indexes) {
    const event = events[index];
    if (!event) continue;
    const target = snapTick(event.tick, gridTicks);
    const tick = Math.round(event.tick + (target - event.tick) * strength);
    patches.set(index, { tick, ...(options.lengths ? { durationTicks: Math.max(gridTicks, snapTick(event.durationTicks, gridTicks)) } : {}) });
  }
  return updateEvents(style, type, patches);
}

export interface Clip {
  readonly kind: TrackKind;
  /** Events with `tick` relative to the first one. */
  readonly events: readonly PatternEvent[];
  /** Ticks from the first start to the last end. */
  readonly span: number;
}

export function clipFromEvents(style: StudioStyle, type: StudioSectionType, indexes: Iterable<number>): Clip | undefined {
  const all = sectionOf(style, type).events;
  const picked = [...new Set(indexes)].sort((a, b) => a - b).map(index => all[index]).filter(Boolean);
  if (!picked.length) return undefined;
  const first = Math.min(...picked.map(event => event.tick));
  const last = Math.max(...picked.map(event => event.tick + event.durationTicks));
  const kinds = new Set(picked.map(event => trackKind(style, event.trackId)));
  if (kinds.size > 1) throw new Error("Không sao chép lẫn trống và nhạc cụ giai điệu trong một lần.");
  return { kind: [...kinds][0], events: picked.map(event => ({ ...event, tick: event.tick - first })), span: last - first };
}

/** Pastes a clip into one track of a section at `atTick`. Events that would start past the end of the pattern are dropped; long ones are shortened. */
export function pasteClip(style: StudioStyle, type: StudioSectionType, trackId: string, clip: Clip, atTick: number): { style: StudioStyle; indexes: number[]; dropped: number } {
  const track = style.tracks.find(item => item.id === trackId);
  if (!track) throw new Error("Chọn track để dán.");
  if (trackKind(style, trackId) !== clip.kind) throw new Error(clip.kind === "drum" ? "Dữ liệu trống chỉ dán vào track trống." : "Dữ liệu nhạc cụ chỉ dán vào track nhạc cụ.");
  const end = patternTicks(style, type, trackId);
  const added: PatternEvent[] = [];
  let dropped = 0;
  for (const event of clip.events) {
    const tick = Math.round(atTick) + event.tick;
    if (tick >= end) { dropped++; continue; }
    if (event.kind !== "hit" && event.kind !== "casm-note" && !track.range) throw new Error("Track này chưa có âm khu nên chưa nhận nốt theo bậc hợp âm.");
    added.push({ ...event, trackId, tick, durationTicks: Math.min(event.durationTicks, end - tick) });
  }
  if (!added.length) throw new Error("Không còn chỗ trong pattern để dán.");
  const result = insertEvents(style, type, added);
  return { ...result, dropped };
}

/** Copies the selection right after itself (Duplicate). */
export function duplicateEvents(style: StudioStyle, type: StudioSectionType, indexes: Iterable<number>): { style: StudioStyle; indexes: number[] } {
  const all = sectionOf(style, type).events;
  const list = [...new Set(indexes)].filter(index => all[index]);
  const clip = clipFromEvents(style, type, list);
  if (!clip) throw new Error("Chọn nốt cần nhân đôi.");
  const first = Math.min(...list.map(index => all[index].tick));
  const added: PatternEvent[] = [];
  for (const event of clip.events) {
    const trackId = event.trackId;
    const tick = first + clip.span + event.tick;
    if (tick >= patternTicks(style, type, trackId)) continue;
    added.push({ ...event, tick, durationTicks: Math.min(event.durationTicks, patternTicks(style, type, trackId) - tick) });
  }
  if (!added.length) throw new Error("Hết chỗ trong pattern để nhân đôi.");
  return insertEvents(style, type, added);
}

/** "Sao chép nhóm tiết tấu": the track's events of one bar replace that track's events of another bar. */
export function copyBar(style: StudioStyle, type: StudioSectionType, trackId: string, fromBar: number, toBar: number): StudioStyle {
  const bar = barTicksOf(style);
  const length = patternTicks(style, type, trackId);
  if (fromBar === toBar || fromBar < 0 || toBar < 0 || (fromBar + 1) * bar > length || (toBar + 1) * bar > length) throw new Error("Ô nguồn hoặc ô đích nằm ngoài pattern của track.");
  const events = sectionOf(style, type).events;
  const inBar = (event: PatternEvent, index: number) => event.trackId === trackId && event.tick >= index * bar && event.tick < (index + 1) * bar;
  const copies = events.filter(event => inBar(event, fromBar)).map(event => ({ ...event, tick: event.tick - fromBar * bar + toBar * bar, durationTicks: Math.min(event.durationTicks, (toBar + 1) * bar - (event.tick - fromBar * bar + toBar * bar)) }));
  return checked(withEvents(style, type, [...events.filter(event => !inBar(event, toBar)), ...copies]));
}

// ---- tracks -------------------------------------------------------------------------------------------------------------------------------------------------

export interface NewTrackInput {
  readonly label: string;
  readonly kind: TrackKind;
  readonly instrumentId: string;
  /** Playable range of a pitched track (the instrument's key range). */
  readonly range?: readonly [number, number];
}

const cleanLabel = (value: string): string => {
  const label = value.trim().replace(/\s+/g, " ");
  if (!label) throw new Error("Tên track không được để trống.");
  if (label.length > 60) throw new Error("Tên track tối đa 60 ký tự.");
  return label;
};

const nextTrackId = (style: StudioStyle): string => {
  const used = new Set(style.tracks.map(track => track.id));
  for (let n = style.tracks.length + 1; ; n++) if (!used.has(`t${n}`)) return `t${n}`;
};

export function addTrack(style: StudioStyle, input: NewTrackInput): { style: StudioStyle; trackId: string } {
  const id = nextTrackId(style);
  const track: StyleTrack = { id, role: input.kind === "drum" ? "drums" : "melody", label: cleanLabel(input.label), instrumentId: input.instrumentId,
    ...(input.kind === "pitched" ? { range: input.range ?? [21, 108] as const } : {}) };
  return { style: checked({ ...style, tracks: [...style.tracks, track] }), trackId: id };
}

export function removeTrack(style: StudioStyle, trackId: string): StudioStyle {
  if (style.tracks.length <= 1) throw new Error("Style cần ít nhất một track.");
  const sections = Object.fromEntries(sectionTypes.map(type => {
    const section = sectionOf(style, type);
    const { [trackId]: _gone, ...lengths } = section.trackPatternBars ?? {};
    const { trackPatternBars: _old, ...rest } = section;
    return [type, { ...rest, events: section.events.filter(event => event.trackId !== trackId), ...(Object.keys(lengths).length ? { trackPatternBars: lengths } : {}) }];
  })) as unknown as StudioStyle["sections"];
  return checked({ ...style, tracks: style.tracks.filter(track => track.id !== trackId), sections });
}

export function duplicateTrack(style: StudioStyle, trackId: string): { style: StudioStyle; trackId: string } {
  const source = style.tracks.find(track => track.id === trackId);
  if (!source) throw new Error("Không tìm thấy track để nhân bản.");
  const id = nextTrackId(style);
  const sections = Object.fromEntries(sectionTypes.map(type => {
    const section = sectionOf(style, type);
    const copies = section.events.filter(event => event.trackId === trackId).map(event => ({ ...event, trackId: id }));
    const lengths = section.trackPatternBars && Object.hasOwn(section.trackPatternBars, trackId) ? { ...section.trackPatternBars, [id]: section.trackPatternBars[trackId] } : section.trackPatternBars;
    return [type, { ...section, events: [...section.events, ...copies], ...(lengths ? { trackPatternBars: lengths } : {}) }];
  })) as unknown as StudioStyle["sections"];
  const index = style.tracks.findIndex(track => track.id === trackId);
  const tracks = [...style.tracks.slice(0, index + 1), { ...source, id, label: cleanLabel(`${source.label ?? source.id} (bản sao)`) }, ...style.tracks.slice(index + 1)];
  return { style: checked({ ...style, tracks, sections }), trackId: id };
}

export function renameTrack(style: StudioStyle, trackId: string, label: string): StudioStyle {
  const clean = cleanLabel(label);
  return { ...style, tracks: style.tracks.map(track => track.id === trackId ? { ...track, label: clean } : track) };
}

export const setInstrument = withTrackInstrument;

// ---- sections -----------------------------------------------------------------------------------------------------------------------------------------------

/** Why a track's pattern cannot be copied between two sections, or undefined when it can (with notes about what is adjusted). */
export function copyBlocker(style: StudioStyle, from: StudioSectionType, to: StudioSectionType): string | undefined {
  if (from === to) return "Chọn hai section khác nhau.";
  if (!styleSection(style, from) || !styleSection(style, to)) return "Style không có section này.";
  return undefined;
}

/**
 * Copies the pattern of the given tracks (all tracks that play in `from` by default) from one section into another, replacing what those tracks
 * played there. Compatibility is handled, not ignored: Intro takes drum hits only; a Fill/Outro is one bar so a longer pattern is cut to its first
 * bar; a Main pattern keeps its own length when the target Main is long enough, else it is cut. Everything adjusted is reported in `notes`.
 */
export function copySectionPattern(style: StudioStyle, from: StudioSectionType, to: StudioSectionType, trackIds?: readonly string[]): { style: StudioStyle; notes: string[]; copied: number } {
  const blocker = copyBlocker(style, from, to);
  if (blocker) throw new Error(blocker);
  const source = sectionOf(style, from);
  const target = sectionOf(style, to);
  const bar = barTicksOf(style);
  const ids = trackIds ?? style.tracks.filter(track => source.events.some(event => event.trackId === track.id)).map(track => track.id);
  const notes: string[] = [];
  let events = [...target.events];
  let lengths: Record<string, number> = { ...(target.trackPatternBars ?? {}) };
  let copied = 0;
  for (const trackId of ids) {
    const label = style.tracks.find(track => track.id === trackId)?.label ?? trackId;
    const sourceBars = patternBarsForTrack(source, trackId);
    const bars = Math.min(sourceBars, target.patternBars);
    if (bars < sourceBars) notes.push(`${label}: pattern ${sourceBars} ô được cắt còn ${bars} ô để vừa ${to}.`);
    const end = bars * bar;
    let kept = 0, skipped = 0;
    const incoming: PatternEvent[] = [];
    for (const event of source.events) {
      if (event.trackId !== trackId) continue;
      if (to === "intro" && event.kind !== "hit") { skipped++; continue; }
      if (event.tick >= end) { skipped++; continue; }
      incoming.push({ ...event, durationTicks: Math.min(event.durationTicks, end - event.tick) });
      kept++;
    }
    if (skipped) notes.push(`${label}: bỏ ${skipped} sự kiện không hợp với ${to}${to === "intro" ? " (Intro chỉ có tiếng trống)" : " (nằm ngoài độ dài pattern)"}.`);
    events = [...events.filter(event => event.trackId !== trackId), ...incoming];
    if (bars === target.patternBars) delete lengths[trackId]; else lengths = { ...lengths, [trackId]: bars };
    if (kept) copied++;
  }
  return { style: checked(withEvents(style, to, events, lengths)), notes, copied };
}

/** Whether a Style differs from another in anything a save would store (used to show "chưa lưu"). */
export const sameStyle = (a: StudioStyle, b: StudioStyle): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
