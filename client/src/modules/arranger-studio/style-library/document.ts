import { compileArrangement, type Arrangement } from "../arrangement";
import { PPQ, mixForTrack, type MixerSettings, type StudioSectionType, type StudioStyle, type TrackMix } from "../model";
import { readProgressionText } from "../progression-text";
import { styleDocumentSchemaVersion, type AuthoringConfig, type PlaybackDocument, type RevisionState, type RightsInfo, type SoundRef, type SourceInfo, type StyleDocument, type StyleExport, type StyleMeta } from "./model";

export const sectionLabels: Readonly<Record<StudioSectionType, string>> = {
  intro: "Intro", "main-a": "Main A", "main-b": "Main B", "fill-a": "Fill A", "fill-b": "Fill B", outro: "Outro",
};
export const sectionOrder = ["intro", "main-a", "main-b", "fill-a", "fill-b", "outro"] as const satisfies readonly StudioSectionType[];

export const meterUnitTicks = (meter: StyleMeta["meter"]) => PPQ * 4 / meter.denominator;
export const meterBarTicks = (meter: StyleMeta["meter"]) => meterUnitTicks(meter) * meter.numerator;
export const meterLabel = (meter: StyleMeta["meter"]) => `${meter.numerator}/${meter.denominator}`;

export interface SectionSummary {
  readonly id: StudioSectionType;
  readonly label: string;
  readonly bars: number;
  readonly events: number;
  /** An empty section holds no events. The editor flags it instead of hiding it. */
  readonly empty: boolean;
}

export function describeSections(style: StudioStyle): readonly SectionSummary[] {
  return sectionOrder.map(id => {
    const section = style.sections[id];
    return { id, label: sectionLabels[id], bars: section.patternBars, events: section.events.length, empty: section.events.length === 0 };
  });
}

/** One entry per instrument. The revision comes from the Sound Library catalog at save time. */
export function describeSoundRefs(style: StudioStyle, revisionOf: (instrumentId: string) => string | undefined): readonly SoundRef[] {
  const tracksByInstrument = new Map<string, string[]>();
  for (const track of style.tracks) tracksByInstrument.set(track.instrumentId, [...tracksByInstrument.get(track.instrumentId) ?? [], track.id]);
  return [...tracksByInstrument].sort(([left], [right]) => left < right ? -1 : 1).map(([instrumentId, trackIds]) => ({
    packId: style.soundPack.id, packRevision: style.soundPack.revision, instrumentId, instrumentRevision: revisionOf(instrumentId) ?? "", trackIds,
  }));
}

export interface DocumentInput {
  readonly style: StudioStyle;
  readonly name: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly defaultTempoBpm?: number;
  readonly mixer: MixerSettings;
  readonly chords: string;
  readonly source: SourceInfo;
  readonly rights: RightsInfo;
  readonly warnings: readonly string[];
  readonly authoring?: AuthoringConfig;
  readonly revisionOf: (instrumentId: string) => string | undefined;
}

/**
 * Assemble the normalized document from a compiled Style. The caller keeps the placeholder Style ID: the catalog
 * writes the real Style ID, revision and title when the document is stored.
 */
export function buildStyleDocument(input: DocumentInput): StyleDocument {
  const { style } = input;
  const tracks = Object.fromEntries(style.tracks.map(track => [track.id, { ...mixForTrack({ masterGainDb: 0, tracks: {} }, track), ...input.mixer.tracks[track.id] }]));
  const normalized: StudioStyle = { ...style, title: input.name,
    tracks: style.tracks.map(track => ({ ...track, defaultMix: tracks[track.id] })) };
  return {
    schemaVersion: styleDocumentSchemaVersion,
    meta: { name: input.name, description: input.description ?? "", tags: [...(input.tags ?? [])],
      defaultTempoBpm: input.defaultTempoBpm ?? style.defaultTempoBpm, meter: { ...style.meter } },
    style: normalized,
    mixer: { masterGainDb: input.mixer.masterGainDb, tracks },
    defaultChords: input.chords,
    soundRefs: describeSoundRefs(style, input.revisionOf),
    source: input.source, rights: input.rights, warnings: [...input.warnings],
    ...(input.authoring ? { authoring: input.authoring } : {}),
  };
}

export interface PlayOptions {
  readonly chords?: string;
  readonly tempoBpm?: number;
  /** Per-session mixer and instrument changes. They never write back into the document. */
  readonly mixer?: MixerSettings;
  readonly instruments?: Readonly<Record<string, string>>;
}

export interface Playable {
  readonly score: Arrangement;
  readonly mixer: MixerSettings;
  readonly style: StudioStyle;
}

/** Compile one section of a stored document. The engine needs nothing but the document. */
/** Both the administrator's document and the member's playback document carry these fields. */
export type Playback = Pick<PlaybackDocument, "meta" | "style" | "mixer" | "defaultChords">;

export function compileDocumentSection(document: Playback, section: StudioSectionType, options: PlayOptions = {}): Playable {
  const swapped = options.instruments && Object.keys(options.instruments).length > 0;
  const style: StudioStyle = swapped
    ? { ...document.style, tracks: document.style.tracks.map(track => ({ ...track, instrumentId: options.instruments?.[track.id] ?? track.instrumentId })) }
    : document.style;
  const { meter } = document.meta;
  const progression = readProgressionText(options.chords ?? document.defaultChords, meterBarTicks(meter), meterUnitTicks(meter));
  const mixer = options.mixer ?? { masterGainDb: document.mixer.masterGainDb, tracks: document.mixer.tracks as Readonly<Record<string, TrackMix>> };
  const score = compileArrangement(style, {
    schemaVersion: 1, id: `library-${style.id}`, revision: 1, title: document.meta.name, style,
    tempoBpm: options.tempoBpm ?? document.meta.defaultTempoBpm, transposeSemitones: 0,
    sections: [{ id: section, type: section }], harmony: { mode: "global", progression }, mixer,
  });
  return { score, mixer, style };
}

/** The download envelope. Building it changes nothing in the library. */
export function makeExport(document: StyleDocument, at: string, origin?: { readonly styleId: string; readonly revision: number; readonly state: RevisionState }): StyleExport {
  return { format: "thaikeyboard-style-export", exportVersion: 1, styleId: origin?.styleId ?? null, revision: origin?.revision ?? null, state: origin?.state ?? "unsaved", exportedAt: at, document };
}
