import type { StudioStyle } from "../model";
import type { PackForImport } from "../sff-style";

export interface TrackUsage {
  readonly kind: "pitched" | "drum";
  readonly hits: ReadonlySet<string>;
  readonly articulations: ReadonlySet<string>;
}

/** What a track's stored events ask of its instrument. The original source file is not needed. */
export function describeTrackUsage(style: StudioStyle, trackId: string): TrackUsage {
  const hits = new Set<string>();
  const articulations = new Set<string>();
  let pitched = false;
  for (const section of Object.values(style.sections)) {
    for (const event of section.events) {
      if (event.trackId !== trackId) continue;
      if (event.kind === "hit") hits.add(event.hit);
      else pitched = true;
      if (event.articulation) articulations.add(event.articulation);
    }
  }
  const current = style.tracks.find(track => track.id === trackId);
  return { kind: pitched ? "pitched" : hits.size > 0 ? "drum" : "pitched", hits, articulations: current ? articulations : new Set() };
}

/**
 * Instruments a saved Style can switch a track to without the source file. A drum kit must own every hit the track
 * plays, because hit names are kit-specific. A pitched instrument must own every articulation the track uses.
 * The register is checked when the section is compiled, as for any other playback.
 */
export function compatibleInstrumentIds(style: StudioStyle, trackId: string, pack: PackForImport): readonly string[] {
  const usage = describeTrackUsage(style, trackId);
  return Object.entries(pack.instruments ?? {}).filter(([, instrument]) => {
    const kind = instrument.kind ?? "pitched";
    if (kind !== usage.kind) return false;
    if (kind === "drum") {
      return [...usage.hits].every(hit => instrument.samples.some(sample => sample.hit === hit));
    }
    return [...usage.articulations].every(articulation => instrument.samples.some(sample => sample.articulation === articulation));
  }).map(([id]) => id);
}

export function withTrackInstrument(style: StudioStyle, trackId: string, instrumentId: string): StudioStyle {
  return { ...style, tracks: style.tracks.map(track => track.id === trackId ? { ...track, instrumentId } : track) };
}
