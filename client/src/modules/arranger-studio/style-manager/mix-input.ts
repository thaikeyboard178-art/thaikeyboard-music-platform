import type { MixerSettings, StyleTrack, TrackMix } from "../model";
import type { SffLabTrack } from "../sff-style";
import type { BasicMixTrack, MixRole, RoleEvidence } from "../style-library/basic-mix";
import { calibrationOf } from "../style-library/instrument-calibration";
import { neutralMix } from "../style-library/mixer-state";

/** Everything the Basic Mix needs to know about one track before it is turned into numbers. */
export interface MixTrackInfo {
  readonly id: string;
  readonly label: string;
  readonly evidence: RoleEvidence;
  /** The Source Mix gain: Yamaha CC7 x CC11 for an imported file, the stored mix for a Style opened from the library. */
  readonly sourceGainDb: number;
  /** Other tracks that never sound together with this one (same destination channel in the source: CASM alternates). */
  readonly alternatesOf?: readonly string[];
}

export function infoFromRows(rows: readonly SffLabTrack[], instrumentOf: (id: string) => string): MixTrackInfo[] {
  return rows.map(row => ({
    id: row.id, label: row.sourceVoice || `Kênh ${row.sourceChannel}`, sourceGainDb: row.mix.gainDb,
    evidence: { id: row.id, kind: row.kind, instrumentId: instrumentOf(row.id), label: row.role, destinationChannels: row.destinationChannels, ...(row.midiRange ? { range: row.midiRange } : {}) },
    alternatesOf: rows.filter(other => other.id !== row.id && other.destinationChannels.some(channel => row.destinationChannels.includes(channel))).map(other => other.id),
  }));
}

export function infoFromStyle(tracks: readonly StyleTrack[], stored: Readonly<Record<string, TrackMix>>, instrumentOf: (id: string) => string): MixTrackInfo[] {
  return tracks.map(track => ({
    id: track.id, label: track.label ?? track.id, sourceGainDb: (stored[track.id] ?? track.defaultMix ?? neutralMix).gainDb,
    evidence: { id: track.id, kind: calibrationOf(instrumentOf(track.id))?.kind ?? "pitched", instrumentId: instrumentOf(track.id), label: track.role, ...(track.range ? { range: track.range } : {}) },
  }));
}

/** `measured` holds each track's loudness ALONE AT 0 dB gain (what `measureStems` returns); the Basic Mix wants it at the current gain. */
export function toBasicTracks(infos: readonly MixTrackInfo[], roles: Readonly<Record<string, MixRole>>, mixer: MixerSettings, measured?: Readonly<Record<string, number | null>>): BasicMixTrack[] {
  return infos.map(info => {
    const mix = mixer.tracks[info.id] ?? neutralMix;
    return { id: info.id, role: roles[info.id], instrumentId: info.evidence.instrumentId, sourceGainDb: info.sourceGainDb, currentGainDb: mix.gainDb, muted: mix.mute,
      ...(measured && info.id in measured ? { measuredLufs: measured[info.id] === null ? null : measured[info.id]! + mix.gainDb } : {}) };
  });
}
