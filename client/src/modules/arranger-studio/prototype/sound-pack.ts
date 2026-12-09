import p48 from "../../piano-academy/audio-assets/48.mp3?url";
import p51 from "../../piano-academy/audio-assets/51.mp3?url";
import p54 from "../../piano-academy/audio-assets/54.mp3?url";
import p57 from "../../piano-academy/audio-assets/57.mp3?url";
import p60 from "../../piano-academy/audio-assets/60.mp3?url";
import p63 from "../../piano-academy/audio-assets/63.mp3?url";
import p66 from "../../piano-academy/audio-assets/66.mp3?url";
import p69 from "../../piano-academy/audio-assets/69.mp3?url";
import p72 from "../../piano-academy/audio-assets/72.mp3?url";
import p75 from "../../piano-academy/audio-assets/75.mp3?url";
import p78 from "../../piano-academy/audio-assets/78.mp3?url";
import p81 from "../../piano-academy/audio-assets/81.mp3?url";
import p84 from "../../piano-academy/audio-assets/84.mp3?url";
import { rootDetuneCents } from "../../piano-academy/audio-assets/tuning";
import masterManifest from "../audio-assets/master-pack.json";
import manifest from "../audio-assets/sound-pack.json";
import { sameRef, type Ref } from "../model";
import type { SampleDefinition, SoundPackDefinition } from "../sound-bank";

const pianoUrls: Readonly<Record<number, string>> = {
  48: p48, 51: p51, 54: p54, 57: p57, 60: p60, 63: p63, 66: p66,
  69: p69, 72: p72, 75: p75, 78: p78, 81: p81, 84: p84,
};
const kitUrls = import.meta.glob<string>("../audio-assets/*.wav", { eager: true, query: "?url", import: "default" });

const instruments = new Map<string, SampleDefinition[]>();
for (const { instrumentId, file, id, rootMidi, hit, lowVelocity, highVelocity } of manifest.samples) {
  const samples = instruments.get(instrumentId) ?? [];
  samples.push({
    id, rootMidi, hit, lowVelocity, highVelocity, url: kitUrls[`../audio-assets/${file}`],
    chokeGroup: hit === "hi-hat-open" ? "hi-hat" : undefined,
    cutsChokeGroup: hit === "hi-hat-closed" ? "hi-hat" : undefined,
  });
  instruments.set(instrumentId, samples);
}

export const prototypeSoundPack: SoundPackDefinition = {
  id: manifest.id,
  revision: manifest.revision,
  instruments: {
    ...Object.fromEntries([...instruments].map(([id, samples]) => [id, { samples }])),
    "acoustic-grand": {
      releaseSeconds: 0.14,
      samples: manifest.piano.samples.map(({ rootMidi }) => ({
        id: `piano-${rootMidi}`, rootMidi, url: pianoUrls[rootMidi],
        detune: rootDetuneCents[rootMidi], lowVelocity: 1, highVelocity: 127,
      })),
    },
  },
};

const masterUrls = import.meta.glob<string>("../audio-assets/master/*.wav", { eager: true, query: "?url", import: "default" });
const masterSamples = (id: string) => masterManifest.samples
  .filter(sample => sample.instrumentId === id)
  .map(sample => ({ ...sample, url: masterUrls[`../audio-assets/master/${sample.file}`] }));

export const masterSoundPack: SoundPackDefinition = {
  id: masterManifest.id,
  revision: masterManifest.revision,
  instruments: {
    ...prototypeSoundPack.instruments,
    "nylon-acoustic": { samples: masterSamples("nylon-acoustic"), releaseSeconds: 0.105 },
    "hand-percussion": { samples: masterSamples("hand-percussion") },
    "viola-ensemble": { samples: masterSamples("viola-ensemble"), attackSeconds: 0.034, releaseSeconds: 0.26 },
  },
};

export function resolvePrototypeSoundPack(ref: Ref): SoundPackDefinition | undefined {
  return [prototypeSoundPack, masterSoundPack].find(pack => sameRef(ref, pack));
}
