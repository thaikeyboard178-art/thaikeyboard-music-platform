/**
 * Mixer rules of the Admin Style Manager (R06).
 *
 * Solo is a listening aid. It is never stored in a Style, a Draft or a published Revision: saving always writes `solo: false`.
 * Mute IS stored (a track the administrator switched off stays off, as before R06) and the editor tells the administrator so.
 */
import type { MixerSettings, TrackMix } from "../model";
import type { StyleDocument } from "./model";

export const neutralMix: TrackMix = { gainDb: 0, pan: 0, mute: false, solo: false };

/** The mixer as it must be stored: no Solo anywhere. Everything else is carried over exactly. */
export function persistentMixer(mixer: MixerSettings): MixerSettings {
  return {
    masterGainDb: mixer.masterGainDb,
    tracks: Object.fromEntries(Object.entries(mixer.tracks).map(([id, mix]) => [id, mix.solo ? { ...mix, solo: false } : mix])),
    ...(mixer.arrangerBus ? { arrangerBus: { ...mixer.arrangerBus, solo: false } } : {}),
  };
}

export const persistentTrackMixes = (tracks: Readonly<Record<string, TrackMix>>): Record<string, TrackMix> => persistentMixer({ masterGainDb: 0, tracks }).tracks as Record<string, TrackMix>;

const same = (a: TrackMix | undefined, b: TrackMix | undefined) => !!a && !!b && a.gainDb === b.gainDb && a.pan === b.pan && a.mute === b.mute && a.solo === b.solo;

/** True when two mixers would sound the same and would be stored the same (Solo ignored: it is never stored). */
export function sameStoredMixer(a: MixerSettings, b: MixerSettings): boolean {
  if (a.masterGainDb !== b.masterGainDb) return false;
  if (!same({ ...(a.arrangerBus ?? neutralMix), solo: false }, { ...(b.arrangerBus ?? neutralMix), solo: false })) return false;
  const left = persistentMixer(a).tracks;
  const right = persistentMixer(b).tracks;
  const ids = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...ids].every(id => same(left[id] ?? neutralMix, right[id] ?? neutralMix));
}

/** What the administrator should know before saving or publishing this mixer. */
export function mixerNotes(mixer: MixerSettings, label: (trackId: string) => string): string[] {
  const notes: string[] = [];
  const muted = Object.entries(mixer.tracks).filter(([, mix]) => mix.mute).map(([id]) => label(id));
  if (muted.length) notes.push(`${muted.length} track đang Mute và sẽ được lưu ở trạng thái tắt: ${muted.join(", ")}.`);
  if (Object.values(mixer.tracks).some(mix => mix.solo)) notes.push("Solo chỉ để nghe kiểm tra: không được lưu cùng Style.");
  return notes;
}

/** The tracks a Style would publish switched OFF, by the label the administrator sees. Ordered as the Style lists its tracks. */
export function mutedTrackLabels(document: Pick<StyleDocument, "style" | "mixer">): string[] {
  const order = document.style.tracks.map(track => track.id);
  const muted = Object.entries(document.mixer.tracks).filter(([, mix]) => mix.mute).map(([id]) => id)
    .sort((a, b) => (order.indexOf(a) + 1 || 1e9) - (order.indexOf(b) + 1 || 1e9));
  return muted.map(id => document.style.tracks.find(track => track.id === id)?.label ?? id);
}

/** The warning shown before Publish. Empty when no track is muted. */
export const mutePublishWarning = (labels: readonly string[]): string => labels.length === 0 ? ""
  : `${labels.length} track đang Mute và sẽ được xuất bản ở trạng thái TẮT, người dùng sẽ không nghe: ${labels.join(", ")}. Nếu không chủ ý, hãy bật lại track trước khi xuất bản.`;

/** Peak level to words for the meters. */
export function clipWarning(peakDb: number | undefined, clipped: boolean | undefined): "clip" | "hot" | "ok" {
  if (clipped) return "clip";
  return peakDb !== undefined && peakDb > -3 ? "hot" : "ok";
}
