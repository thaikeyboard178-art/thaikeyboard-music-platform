import { coreInstrumentCatalog } from "../core-sound-library";
import type { SoundPackDefinition } from "../sound-bank";
import type { SoundLibraryView } from "./validate";

/** The Style Library validates against the Core Sound Library catalog. It reads ids and revisions only. */
export function coreSoundLibraryView(pack: SoundPackDefinition): SoundLibraryView {
  return { ref: { id: pack.id, revision: pack.revision }, pack, instruments: coreInstrumentCatalog.map(item => ({ id: item.id, revision: item.revision })) };
}

export const coreInstrumentRevision = (instrumentId: string): string | undefined => coreInstrumentCatalog.find(item => item.id === instrumentId)?.revision;
