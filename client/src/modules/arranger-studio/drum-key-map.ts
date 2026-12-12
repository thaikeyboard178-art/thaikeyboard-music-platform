/**
 * R14 · One source of truth for drum keys.
 *
 * Before R14 the importer knew ten keys of one kit, recognised a kit by comparing the bank string with "127/0/0", and stopped at the first
 * key it could not map. Yamaha styles use the whole General MIDI percussion map (35–81), a few conventional extras (26–34, 82–87) and many
 * kit programs. This file holds, in one place:
 *   1. the key → canonical hit table (a key layout),
 *   2. the alias table that lets that table and the Sound Library name the same hit with different words,
 *   3. an explicit, reviewable table of same-family substitutes for hits a library lacks,
 *   4. `resolveDrumKey`, which never throws and never answers "undefined": every key ends as exact | alias | substituted | skipped.
 *
 * No sample is invented. A substitute is another sample the library really has, played instead, and always reported.
 */

export type KeyConfidence = "gm" | "convention";
/** `gm` — every kit of the family (the General MIDI map plus conventional extras); `dance` — the Dance Kit specials; `sfx` — MSB 126. */
export type KeyLayout = "gm" | "dance" | "sfx";
export type DrumKeyStatus = "exact" | "alias" | "substituted" | "skipped";

export interface DrumKeyEntry {
  readonly id: string;
  /** `gm` = General MIDI percussion map. `convention` = GM2/XG habit whose meaning depends on the kit: labelled, never trusted. */
  readonly confidence: KeyConfidence;
}

const gm = (id: string): DrumKeyEntry => ({ id, confidence: "gm" });
const convention = (id: string): DrumKeyEntry => ({ id, confidence: "convention" });

/** General MIDI percussion, keys 35–81, plus the conventional extras. Two keys may name one hit (35/36 kick, 38/40 snare). */
export const gmDrumKeys: Readonly<Record<number, DrumKeyEntry>> = {
  26: convention("extra-26"), 27: convention("high-q"), 28: convention("slap"), 29: convention("scratch-push"), 30: convention("scratch-pull"),
  31: convention("sticks"), 32: convention("square-click"), 33: convention("metronome-click"), 34: convention("metronome-bell"),
  35: gm("kick"), 36: gm("kick"), 37: gm("side-stick"), 38: gm("snare"), 39: gm("hand-clap"), 40: gm("snare"), 41: gm("low-tom"),
  42: gm("hi-hat-closed"), 43: gm("low-tom"), 44: gm("hi-hat-pedal"), 45: gm("low-tom"), 46: gm("hi-hat-open"), 47: gm("mid-tom"),
  48: gm("mid-tom"), 49: gm("crash"), 50: gm("high-tom"), 51: gm("ride"), 52: gm("china"), 53: gm("ride-bell"), 54: gm("tambourine"),
  55: gm("splash"), 56: gm("cowbell"), 57: gm("crash"), 58: gm("vibraslap"), 59: gm("ride"), 60: gm("high-bongo"), 61: gm("low-bongo"),
  62: gm("muted-high-conga"), 63: gm("high-conga"), 64: gm("low-conga"), 65: gm("high-timbale"), 66: gm("low-timbale"),
  67: gm("high-agogo"), 68: gm("low-agogo"), 69: gm("cabasa"), 70: gm("maracas"), 71: gm("short-whistle"), 72: gm("long-whistle"),
  73: gm("short-guiro"), 74: gm("long-guiro"), 75: gm("claves"), 76: gm("high-woodblock"), 77: gm("low-woodblock"),
  78: gm("mute-cuica"), 79: gm("open-cuica"), 80: gm("mute-triangle"), 81: gm("open-triangle"),
  82: convention("shaker"), 83: convention("jingle-bell"), 84: convention("bell-tree"), 85: convention("castanets"),
  86: convention("mute-surdo"), 87: convention("open-surdo"),
};

/** The Dance Kit (127/0/27) keeps its own specials; every other key of that kit follows the General MIDI table. */
export const danceDrumKeys: Readonly<Record<number, DrumKeyEntry>> = {
  17: gm("scratch-a"), 18: gm("scratch-b"), 26: gm("vinyl"), 32: gm("snare"), 42: gm("hi-hat-closed"), 46: gm("hi-hat-open"),
};

export function drumKeyEntry(layout: KeyLayout, midi: number): DrumKeyEntry | undefined {
  if (layout === "sfx") return undefined;
  if (layout === "dance" && Object.hasOwn(danceDrumKeys, midi)) return danceDrumKeys[midi];
  return Object.hasOwn(gmDrumKeys, midi) ? gmDrumKeys[midi] : undefined;
}

/**
 * Names the Sound Library uses for a canonical hit. The library keeps its names (approved packs are not renamed); this table is the
 * bridge, so a Latin set named `bongo-high` is found when the key table says `high-bongo`.
 */
export const hitAliases: Readonly<Record<string, readonly string[]>> = {
  "high-bongo": ["bongo-high"], "low-bongo": ["bongo-low"],
  "muted-high-conga": ["conga-muted"], "high-conga": ["conga-high"], "low-conga": ["conga-low"],
  "short-guiro": ["guiro-short"], "long-guiro": ["guiro-long"],
  // The Dance Kit's own variants of common hits.
  "snare": ["dance-snare"], "hi-hat-closed": ["dance-closed"], "hi-hat-open": ["dance-open"],
};

const aliasToCanonical: ReadonlyMap<string, string> = new Map(Object.entries(hitAliases).flatMap(([canonical, names]) => names.map(name => [name, canonical] as const)));

/** The canonical id of a library hit name (itself when it needs no alias). */
export function canonicalHit(name: string): string {
  return aliasToCanonical.get(name) ?? name;
}

export interface Substitute {
  readonly to: string;
  /** A softer hit played in place of a louder one. */
  readonly velocityScale?: number;
}

const to = (id: string, velocityScale?: number): Substitute => velocityScale === undefined ? { to: id } : { to: id, velocityScale };

/**
 * Same-family substitutes, tried in this order when the library has no sample for a hit. Deliberately small and explicit: each line is a
 * musical judgement that the project owner reviews (R14 decision 3). A hit with no line here is skipped with a warning.
 * Nothing in this table adds a sample; it only chooses among the samples the instrument really holds.
 */
export const hitSubstitutes: Readonly<Record<string, readonly Substitute[]>> = {
  // Snare family: a rim click or a clap is a short, dry snare-like hit.
  // R15 (owner decision 3): a different musical function is never substituted. A rim click is not a snare, a clap is neither.
  "side-stick": [], "hand-clap": [],
  // Hi-hat family.
  "hi-hat-pedal": [to("hi-hat-closed", 0.8)], "hi-hat-closed": [to("hi-hat-pedal")], "hi-hat-open": [to("hi-hat-closed")],
  // Toms: the nearest tom the kit has.
  "high-tom": [to("mid-tom"), to("low-tom")], "mid-tom": [to("low-tom")], "low-tom": [to("mid-tom")],
  // Crash family.
  "china": [to("crash")], "splash": [to("crash", 0.8)],
  // Ride family (R15): only the same instrument. A ride is never carried by a hi-hat, a crash, a cowbell or a tambourine.
  "ride": [to("ride-bell", 0.8)], "ride-bell": [to("ride", 0.8)],
  // Latin family.
  "high-timbale": [to("high-bongo"), to("high-tom")], "low-timbale": [to("low-bongo"), to("mid-tom")],
  "high-agogo": [to("cowbell")], "low-agogo": [to("cowbell")],
  "vibraslap": [to("cabasa")], "cabasa": [to("shaker"), to("maracas")], "maracas": [to("shaker"), to("cabasa")], "shaker": [to("maracas"), to("cabasa")],
  "high-woodblock": [to("claves")], "low-woodblock": [to("claves")],
  "mute-triangle": [to("claves"), to("tambourine", 0.6)], "open-triangle": [to("tambourine", 0.6)],
  "jingle-bell": [to("tambourine", 0.6)], "bell-tree": [to("tambourine", 0.6)], "castanets": [to("claves")],
  "muted-high-conga": [to("high-conga"), to("high-bongo")], "high-conga": [to("muted-high-conga"), to("high-bongo")],
  "low-conga": [to("high-conga"), to("low-bongo")], "short-guiro": [to("long-guiro"), to("cabasa")], "long-guiro": [to("short-guiro"), to("cabasa")],
};

/**
 * R15 · How much a hit matters to the groove. A kit is chosen by how well it carries the parts of the pattern that define the feel,
 * not by how many different notes it happens to have: a kit with a ride is better for a ride pattern than one with eight congas.
 */
export const hitWeight = (hit: string): number => {
  switch (hit) {
    case "kick": case "snare": return 5;
    case "hi-hat-closed": case "hi-hat-open": case "hi-hat-pedal": case "ride": return 4;
    case "crash": case "ride-bell": case "side-stick": case "hand-clap": return 3;
    case "low-tom": case "mid-tom": case "high-tom": case "china": case "splash": case "tambourine": return 2;
    default: return 1;
  }
};

export interface AvailableDrumSound {
  readonly key: string;
  readonly hit?: string;
  readonly rootMidi?: number;
  readonly articulation?: string;
}

export interface DrumKeyResolution {
  readonly midi: number;
  /** The canonical id of the source key, or `undefined` when the key is outside the layout. */
  readonly canonical?: string;
  readonly confidence?: KeyConfidence;
  readonly status: DrumKeyStatus;
  /** `DrumSound.key` of the sample that plays. Absent when skipped. */
  readonly target?: string;
  /** The canonical hit used in place of the declared one (status `substituted`). */
  readonly via?: string;
  readonly velocityScale?: number;
  /** The administrator's own mapping decided this key (a hit, or null for "skip"). */
  readonly manual?: boolean;
}

/** Canonical id of each sound of an instrument. A sample only identified by an articulation (vinyl) is named by it. */
function indexSounds(available: readonly AvailableDrumSound[]) {
  const byCanonical = new Map<string, { sound: AvailableDrumSound; named: string }>();
  for (const sound of available) {
    const named = sound.hit !== undefined && sound.articulation === undefined ? sound.hit
      : sound.hit === undefined && sound.articulation !== undefined ? sound.articulation : undefined;
    if (named === undefined) continue;
    const canonical = canonicalHit(named);
    if (!byCanonical.has(canonical)) byCanonical.set(canonical, { sound, named });
  }
  return byCanonical;
}

/**
 * Where a key is played. Order: the administrator's mapping → the hit itself → an alias → a same-family substitute → skipped.
 * Never throws; every key of 0–127 gets one of the four statuses, for every layout.
 */
export function resolveDrumKey(layout: KeyLayout, midi: number, available: readonly AvailableDrumSound[],
  userMap?: Readonly<Record<string, string | null>>): DrumKeyResolution {
  if (userMap && Object.hasOwn(userMap, midi)) {
    const chosen = userMap[midi];
    return chosen === null || chosen === undefined ? { midi, status: "skipped", manual: true } : { midi, status: "exact", target: chosen, manual: true };
  }
  const entry = drumKeyEntry(layout, midi);
  if (!entry) return { midi, status: "skipped" };
  const index = indexSounds(available);
  const direct = index.get(entry.id);
  if (direct) {
    const exact = direct.named === entry.id;
    return { midi, canonical: entry.id, confidence: entry.confidence, status: exact ? "exact" : "alias", target: direct.sound.key };
  }
  // One level only, in the table's order: a substitute of a substitute is never followed, so there can be no loop.
  for (const option of hitSubstitutes[entry.id] ?? []) {
    const found = index.get(option.to);
    if (found) return { midi, canonical: entry.id, confidence: entry.confidence, status: "substituted", target: found.sound.key, via: option.to,
      ...(option.velocityScale === undefined ? {} : { velocityScale: option.velocityScale }) };
  }
  return { midi, canonical: entry.id, confidence: entry.confidence, status: "skipped" };
}
