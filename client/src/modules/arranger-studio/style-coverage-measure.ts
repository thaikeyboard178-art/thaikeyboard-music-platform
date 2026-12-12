import { describeDrumKeys, describeSffTracks, type PackForImport, type SffSource } from "./sff-style";

/** Uses only the public API that exists before and after R14, so the same numbers can be taken on either side of the change. */
export interface CoverageMeasure {
  readonly drumTracks: number;
  /** Drum tracks for which at least one key maps to a sample. */
  readonly drumTracksWithMapping: number;
  readonly drumNotes: number;
  readonly drumNotesMappable: number;
  readonly voiceSets: number;
  readonly voiceSetsWithFamily: number;
  readonly voiceSetsWithInstrument: number;
}

export function measureCoverage(source: SffSource, pack: PackForImport): CoverageMeasure {
  const rows = describeSffTracks(source, undefined, pack);
  const counts = new Map<string, Map<number, number>>();
  for (const section of source.sections) {
    for (const note of section.notes ?? []) {
      const selector = `${note.track}:${note.channel}`;
      const perPitch = counts.get(selector) ?? new Map<number, number>();
      perPitch.set(note.pitch, (perPitch.get(note.pitch) ?? 0) + 1);
      counts.set(selector, perPitch);
    }
  }
  let drumTracks = 0, drumTracksWithMapping = 0, drumNotes = 0, drumNotesMappable = 0, voiceSets = 0, voiceSetsWithFamily = 0, voiceSetsWithInstrument = 0;
  for (const row of rows) {
    if (row.kind === "drum") {
      drumTracks += 1;
      const keys = describeDrumKeys(source, undefined, row.id, row.suggestedInstrumentId ?? "standard", pack);
      const perPitch = counts.get(row.selector) ?? new Map<number, number>();
      let mapped = 0;
      for (const key of keys) {
        const count = perPitch.get(key.midi) ?? 0;
        drumNotes += count;
        if (typeof key.targetKey === "string") { drumNotesMappable += count; mapped += 1; }
      }
      if (mapped) drumTracksWithMapping += 1;
    } else {
      voiceSets += 1;
      if (row.sourceFamily) voiceSetsWithFamily += 1;
      if (row.suggestedInstrumentId) voiceSetsWithInstrument += 1;
    }
  }
  return { drumTracks, drumTracksWithMapping, drumNotes, drumNotesMappable, voiceSets, voiceSetsWithFamily, voiceSetsWithInstrument };
}
