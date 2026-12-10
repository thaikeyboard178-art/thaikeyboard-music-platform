import type { Ref } from "../model";
import { sameRef } from "../model";
import type { SoundPackDefinition } from "../sound-bank";
import { coreInstrumentCatalog, createCoreSoundPack } from "../core-sound-library";
import { rootDetuneCents } from "../../piano-academy/audio-assets/tuning";

export const labApi = "/__style-import-lab";
const assets = import.meta.env.PROD ? `${import.meta.env.BASE_URL}assets` : `${labApi}/assets`;

export const labSoundPack = createCoreSoundPack(file => `${assets}/${encodeURIComponent(file)}`, rootDetuneCents);
export const labInstrumentCatalog = coreInstrumentCatalog;
export const instrumentLabels = Object.fromEntries(labInstrumentCatalog.map(instrument => [instrument.id, instrument.displayName]));

export function resolveLabSoundPack(ref: Ref): SoundPackDefinition | undefined {
  return sameRef(ref, labSoundPack) ? labSoundPack : undefined;
}
