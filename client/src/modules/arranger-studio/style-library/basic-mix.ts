/**
 * Basic Style Mix (R06, tier 2 of the mixing architecture). Specification: docs/arranger-studio/basic-mix-r06.md.
 *
 * A reusable STARTING mix computed from
 *   - the genre group of the Style (a category name maps to a group; the administrator can change the group),
 *   - the musical role of each track (rhythm, sub-rhythm, bass, chord, second chord, pad, phrase),
 *   - the instrument it plays, through Instrument Calibration (read-only data about the Sound Library),
 *   - the Source Mix (Yamaha CC7 x CC11 faders) as the arranger's intended balance, weighted by `sourceWeight`,
 *   - the loudness measured when the Style was auditioned (optional; without it the calibration table estimates).
 * It only produces gains. Patterns, CASM, harmony, samples and the Core manifest are never touched, no EQ, compressor, limiter or AI is
 * involved, and pan and mute are carried over unchanged. The result is a starting point: the administrator listens and edits (Admin Style Mix).
 *
 * The genre numbers below are heuristic starting values written from ordinary mixing practice for each group. They are NOT derived from any
 * accepted mix (in particular not from the FunkPopRock variant C) and nobody has judged them musically: only the owner's ears do that.
 */
import { calibrationOf } from "./instrument-calibration";

export const mixRoles = ["rhythm", "sub-rhythm", "bass", "chord", "chord-2", "pad", "phrase"] as const;
export type MixRole = (typeof mixRoles)[number];

export const roleLabels: Readonly<Record<MixRole, string>> = {
  rhythm: "Trống/nhịp chính", "sub-rhythm": "Bộ gõ phụ", bass: "Bass", chord: "Hòa âm 1", "chord-2": "Hòa âm 2", pad: "Nền (pad)", phrase: "Giai điệu/phrase",
};

export const genreGroups = ["generic", "pop", "rock", "ballad", "latin", "jazz", "dance", "country", "waltz", "traditional"] as const;
export type GenreGroup = (typeof genreGroups)[number];

export const genreLabels: Readonly<Record<GenreGroup, string>> = {
  generic: "Chung (không rõ thể loại)", pop: "Pop", rock: "Rock", ballad: "Ballad", latin: "Latin", jazz: "Jazz", dance: "Dance", country: "Country", waltz: "Waltz", traditional: "Traditional",
};

/** Wanted level of each role in dB relative to the main rhythm track (which is 0). */
export type RoleTargets = Readonly<Record<MixRole, number>>;

export const genreTargets: Readonly<Record<GenreGroup, RoleTargets>> = {
  generic: { rhythm: 0, "sub-rhythm": -4, bass: -1, chord: -5, "chord-2": -7, pad: -9, phrase: -5 },
  pop: { rhythm: 0, "sub-rhythm": -4, bass: -1, chord: -5, "chord-2": -7, pad: -9, phrase: -4 },
  rock: { rhythm: 0, "sub-rhythm": -5, bass: -1, chord: -4, "chord-2": -6, pad: -11, phrase: -5 },
  ballad: { rhythm: 0, "sub-rhythm": -6, bass: -2, chord: -2, "chord-2": -4, pad: -5, phrase: -1 },
  latin: { rhythm: 0, "sub-rhythm": -1, bass: -2, chord: -4, "chord-2": -6, pad: -10, phrase: -5 },
  jazz: { rhythm: 0, "sub-rhythm": -6, bass: 1, chord: -3, "chord-2": -5, pad: -9, phrase: -3 },
  dance: { rhythm: 0, "sub-rhythm": -2, bass: 1, chord: -6, "chord-2": -8, pad: -9, phrase: -6 },
  country: { rhythm: 0, "sub-rhythm": -5, bass: -2, chord: -3, "chord-2": -5, pad: -10, phrase: -4 },
  waltz: { rhythm: 0, "sub-rhythm": -5, bass: -2, chord: -2, "chord-2": -4, pad: -7, phrase: -3 },
  traditional: { rhythm: 0, "sub-rhythm": -6, bass: -2, chord: -2, "chord-2": -4, pad: -6, phrase: -2 },
};

/** How much of the Source Mix's own balance (faders relative to the rhythm track) is kept. 0 = pure genre profile, 1 = the source balance. */
export const defaultSourceWeight = 0.25;
export const gainRange = { min: -60, max: 6 } as const;

const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();

const keywords: readonly (readonly [GenreGroup, RegExp])[] = [
  ["waltz", /waltz|valse|walz/], ["ballad", /ballad|slow|bolero|tinh ca/], ["rock", /rock|funk|metal|punk/],
  ["latin", /latin|bossa|samba|salsa|rumba|cha ?cha|mambo|tango/], ["jazz", /jazz|swing|blues|big band/], ["dance", /dance|disco|house|techno|edm|electro|club/],
  ["country", /country|bluegrass|folk rock/], ["traditional", /tradition|folk|dan gian|truyen thong|march|hymn/], ["pop", /pop/],
];

/** Map a category name (administrators can create their own) to a genre group. Unknown names fall back to the generic profile. */
export function genreGroupFor(categoryName: string | undefined): GenreGroup {
  const name = fold(categoryName ?? "");
  return keywords.find(([, pattern]) => pattern.test(name))?.[0] ?? "generic";
}

// ---- roles --------------------------------------------------------------------------------------------------------------------

export interface RoleEvidence {
  readonly id: string;
  readonly kind: "drum" | "pitched";
  readonly instrumentId: string;
  /** Role text of the source, for example "Bs b", "Pf Bs", "Dr", "Pc". */
  readonly label?: string;
  /** SFF destination channels (1-based) when the source file is open. They are the strongest evidence of a role. */
  readonly destinationChannels?: readonly number[];
  readonly range?: readonly [number, number];
}

/** SFF part by destination channel: 9 sub-rhythm, 10 rhythm, 11 bass, 12 chord 1, 13 chord 2, 14 pad, 15 and 16 phrase. */
const byChannel: Readonly<Record<number, MixRole>> = { 9: "sub-rhythm", 10: "rhythm", 11: "bass", 12: "chord", 13: "chord-2", 14: "pad", 15: "phrase", 16: "phrase" };

const sourceChannel = (id: string) => Number(id.split(":").pop()) || 0;

/**
 * Classify every track of a Style. Evidence in order: SFF destination channel, then the source role label, then the instrument family and
 * register (a Style opened from the library no longer has its source file). When several tracks look like "chord", they become chord and
 * chord-2 in source channel order. The administrator can override any result.
 */
export function classifyRoles(tracks: readonly RoleEvidence[]): Readonly<Record<string, MixRole>> {
  const result: Record<string, MixRole> = {};
  const drums = tracks.filter(track => track.kind === "drum");
  const secondary = (track: RoleEvidence) => /^(pc|perc|sub)/i.test(track.label ?? "") || ["standard-percussion", "latin-percussion", "dance"].includes(track.instrumentId) && drums.length > 1;
  for (const track of tracks) {
    const channel = track.destinationChannels?.map(value => byChannel[value]).find(Boolean);
    if (channel) { result[track.id] = channel; continue; }
    const label = (track.label ?? "").toLowerCase();
    const family = calibrationOf(track.instrumentId)?.family ?? "";
    if (track.kind === "drum") result[track.id] = secondary(track) ? "sub-rhythm" : "rhythm";
    else if (/(^|[^a-z])bs([^a-z]|$)|bass/.test(label) || family === "bass" || (track.range && track.range[1] <= 60)) result[track.id] = "bass";
    else if (/pad|str|choir|organ rt|ogn rt/.test(label) || family === "strings" || track.instrumentId === "warm-pad") result[track.id] = "pad";
    else if (/phr|lead|solo|sax|flute|tp/.test(label) || ["brass", "woodwind"].includes(family) || track.instrumentId === "synth-lead") result[track.id] = "phrase";
    else result[track.id] = "chord";
  }
  // A Style with drum tracks but no main rhythm: the first drum track leads.
  if (drums.length && !Object.values(result).includes("rhythm")) result[drums[0].id] = "rhythm";
  const chords = tracks.filter(track => result[track.id] === "chord").sort((a, b) => sourceChannel(a.id) - sourceChannel(b.id));
  chords.slice(1).forEach(track => { result[track.id] = "chord-2"; });
  return result;
}

// ---- computation --------------------------------------------------------------------------------------------------------------

export interface BasicMixTrack {
  readonly id: string;
  readonly role: MixRole;
  readonly instrumentId: string;
  /** The Source Mix gain: what the Style imported with (Yamaha CC7 x CC11). */
  readonly sourceGainDb: number;
  /** The gain the track has now. It decides how loud the measurement says the track is "at 0 dB". */
  readonly currentGainDb: number;
  /** Muted by the source (CC7 or CC11 = 0): left out of the calculation and carried over unchanged. */
  readonly muted: boolean;
  /** Loudness of the track alone at 0 dB gain, pan as set, master 0 dB (K-weighted, LUFS scale). null when it plays nothing in the measured passage. */
  readonly measuredLufs?: number | null;
}

export interface BasicMixOptions {
  readonly genre: GenreGroup;
  readonly sourceWeight?: number;
  /** Keep the overall loudness of the mix: sum of the measured track powers stays as it was. Default true. */
  readonly keepLoudness?: boolean;
}

export type LevelBasis = "measured" | "sibling" | "calibration";

export interface BasicMixTrackResult {
  readonly id: string;
  readonly role: MixRole;
  readonly beforeDb: number;
  readonly afterDb: number;
  readonly deltaDb: number;
  /** Estimated loudness of the track at 0 dB and where the figure came from. */
  readonly levelAtZeroLufs: number;
  readonly basis: LevelBasis;
  readonly wantedRelativeDb: number;
  readonly clamped: boolean;
}

export interface BasicMixResult {
  readonly tracks: Readonly<Record<string, BasicMixTrackResult>>;
  readonly genre: GenreGroup;
  readonly sourceWeight: number;
  readonly referenceTrackId: string | undefined;
  /** Common shift applied to keep the overall loudness (dB). */
  readonly loudnessShiftDb: number;
  /** Extra lowering of everything because one track would have passed the top of the fader (dB, 0 when not needed). */
  readonly headroomShiftDb: number;
  readonly notes: readonly string[];
  /** "measured" when every sounding track was measured, otherwise "calibration" (an estimate from the Sound Library table). */
  readonly confidence: "measured" | "partly-measured" | "estimated";
}

/** Density allowance for the unmeasured estimate: a track plays only part of the time, so its mix level sits below the single-note reference. */
const unmeasuredDensityDb = -10;

const round1 = (value: number) => Math.round(value * 10) / 10;
const power = (db: number) => 10 ** (db / 10);

export function computeBasicMix(tracks: readonly BasicMixTrack[], options: BasicMixOptions): BasicMixResult {
  const weight = Math.min(1, Math.max(0, options.sourceWeight ?? defaultSourceWeight));
  const targets = genreTargets[options.genre];
  const notes: string[] = [];
  const active = tracks.filter(track => !track.muted);

  // Loudness of each track at 0 dB gain: measured, else a sibling (same instrument) that was measured, else the calibration table.
  const measuredAtZero = new Map<string, number>();
  for (const track of active) if (typeof track.measuredLufs === "number" && Number.isFinite(track.measuredLufs)) measuredAtZero.set(track.id, track.measuredLufs - track.currentGainDb);
  const level = new Map<string, { value: number; basis: LevelBasis }>();
  for (const track of active) {
    const own = measuredAtZero.get(track.id);
    if (own !== undefined) { level.set(track.id, { value: own, basis: "measured" }); continue; }
    const siblings = active.filter(other => other.instrumentId === track.instrumentId && measuredAtZero.has(other.id));
    const sibling = siblings.find(other => other.role === track.role) ?? siblings[0];
    if (sibling) { level.set(track.id, { value: measuredAtZero.get(sibling.id)!, basis: "sibling" }); continue; }
    const reference = calibrationOf(track.instrumentId)?.referenceLufs ?? -22;
    level.set(track.id, { value: reference + unmeasuredDensityDb, basis: "calibration" });
  }

  const reference = active.find(track => track.role === "rhythm") ?? active.find(track => track.role === "bass") ?? active[0];
  if (!reference) return { tracks: {}, genre: options.genre, sourceWeight: weight, referenceTrackId: undefined, loudnessShiftDb: 0, headroomShiftDb: 0, notes: ["Không có track nào để cân."], confidence: "estimated" };
  if (reference.role !== "rhythm") notes.push(`Không có track nhịp chính; lấy ${roleLabels[reference.role]} làm mốc.`);
  const referenceTarget = targets[reference.role];

  const wanted = new Map<string, number>();
  for (const track of active) {
    const profile = targets[track.role] - referenceTarget;
    const intent = track.sourceGainDb - reference.sourceGainDb;
    wanted.set(track.id, (1 - weight) * profile + weight * intent);
  }
  const raw = new Map(active.map(track => [track.id, wanted.get(track.id)! - level.get(track.id)!.value]));

  // Keep the overall loudness: the measured power sum of the tracks stays as it was.
  const counted = active.filter(track => level.get(track.id)!.basis === "measured" || measuredAtZero.size === 0);
  let loudnessShiftDb = 0;
  if (options.keepLoudness !== false && counted.length) {
    const before = counted.reduce((sum, track) => sum + power(track.currentGainDb + level.get(track.id)!.value), 0);
    const after = counted.reduce((sum, track) => sum + power(raw.get(track.id)! + level.get(track.id)!.value), 0);
    loudnessShiftDb = 10 * Math.log10(before / after);
  }
  let headroomShiftDb = 0;
  const shifted = new Map(active.map(track => [track.id, raw.get(track.id)! + loudnessShiftDb]));
  const top = Math.max(...shifted.values());
  if (top > gainRange.max) {
    headroomShiftDb = gainRange.max - top;
    notes.push(`Một track vượt đầu thanh trượt (+${gainRange.max} dB): hạ toàn bộ ${Math.abs(round1(headroomShiftDb))} dB. Có thể tăng Master nếu cần to hơn.`);
  }

  const result: Record<string, BasicMixTrackResult> = {};
  for (const track of tracks) {
    if (track.muted) {
      result[track.id] = { id: track.id, role: track.role, beforeDb: track.currentGainDb, afterDb: track.currentGainDb, deltaDb: 0, levelAtZeroLufs: NaN, basis: "calibration", wantedRelativeDb: NaN, clamped: false };
      continue;
    }
    const unclamped = shifted.get(track.id)! + headroomShiftDb;
    const after = round1(Math.min(gainRange.max, Math.max(gainRange.min, unclamped)));
    const info = level.get(track.id)!;
    result[track.id] = { id: track.id, role: track.role, beforeDb: track.currentGainDb, afterDb: after, deltaDb: round1(after - track.currentGainDb),
      levelAtZeroLufs: info.value, basis: info.basis, wantedRelativeDb: wanted.get(track.id)!, clamped: after !== round1(unclamped) };
  }
  const unmeasured = active.filter(track => level.get(track.id)!.basis !== "measured");
  if (unmeasured.length) notes.push(`${unmeasured.length} track chưa có số đo riêng (${unmeasured.map(track => track.id).join(", ")}): dùng số của track cùng âm sắc hoặc bảng hiệu chuẩn âm sắc.`);
  const confidence = measuredAtZero.size === 0 ? "estimated" : unmeasured.length ? "partly-measured" : "measured";
  if (confidence === "estimated") notes.push("Chưa đo mức khi nghe thử: kết quả là ước lượng từ bảng hiệu chuẩn âm sắc. Hãy đo để chính xác hơn.");
  return { tracks: result, genre: options.genre, sourceWeight: weight, referenceTrackId: reference.id, loudnessShiftDb: round1(loudnessShiftDb), headroomShiftDb: round1(headroomShiftDb), notes, confidence };
}
