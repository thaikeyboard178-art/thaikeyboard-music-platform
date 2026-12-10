import type { Ref } from "../model";
import { sameRef } from "../model";
import type { SoundPackDefinition } from "../sound-bank";
import manifest from "../style-authoring/voice-check/sample-pack.json";
import { rootDetuneCents } from "../../piano-academy/audio-assets/tuning";

export const labApi = "/__style-import-lab";
const assets = import.meta.env.PROD ? `${import.meta.env.BASE_URL}assets` : `${labApi}/assets`;

export const labSoundPack: SoundPackDefinition = {
  id: manifest.id,
  revision: manifest.revision,
  instruments: Object.fromEntries(Object.entries(manifest.instruments).map(([id, instrument]) => [
    id,
    { ...instrument, samples: instrument.samples.map(sample => ({
      ...sample,
      ...(id === "piano" && "rootMidi" in sample && typeof sample.rootMidi === "number" ? { detune: rootDetuneCents[sample.rootMidi] } : {}),
      url: `${assets}/${encodeURIComponent(sample.file)}`,
    })) },
  ])),
};

export const instrumentLabels: Record<string, string> = {
  dance: "Dance Kit",
  standard: "Standard Kit 1",
  bass: "Electric Bass",
  guitar: "Electric Guitar",
  piano: "Grand Piano",
  organ: "Drawbar Organ",
};

export function resolveLabSoundPack(ref: Ref): SoundPackDefinition | undefined {
  return sameRef(ref, labSoundPack) ? labSoundPack : undefined;
}
