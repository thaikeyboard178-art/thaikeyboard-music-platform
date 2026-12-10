import type { InstrumentDefinition, SampleDefinition, SoundPackDefinition } from "./sound-bank";
import sampled from "./style-authoring/core-sound-library/sampled.json";
import synthesized from "./style-authoring/core-sound-library/synthesized.json";

interface CatalogInstrument extends Omit<InstrumentDefinition, "samples"> {
  readonly displayName: string;
  readonly family: string;
  readonly revision: string;
  readonly kind: "pitched" | "drum";
  readonly articulations?: readonly string[];
  readonly velocityLayers?: readonly string[];
  readonly sources: readonly string[];
  readonly samples: readonly (Omit<SampleDefinition, "url"> & { readonly file: string })[];
}

interface CatalogSource {
  readonly license: string;
  readonly credit: string;
  readonly revision: string;
  readonly url: string;
}

interface CatalogFile {
  readonly source: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly frames: number;
  readonly channels: number;
  readonly sampleRate: number;
}

interface Manifest {
  readonly instruments: Readonly<Record<string, CatalogInstrument>>;
  readonly sources: Readonly<Record<string, CatalogSource>>;
  readonly provenance: Readonly<Record<string, CatalogFile>>;
}

const coreReference = { id: "core-sound-library", revision: "1" } as const;
const merge = <T>(left: Readonly<Record<string, T>>, right: Readonly<Record<string, T>>) => {
  for (const id of Object.keys(left)) if (Object.hasOwn(right, id)) throw new Error(`ID trùng trong Core Sound Library: ${id}.`);
  return { ...left, ...right };
};
const recordings = sampled as unknown as Manifest;
const electronic = synthesized as unknown as Manifest;
const instruments = merge(recordings.instruments, electronic.instruments);
const sources = merge(recordings.sources, electronic.sources);
const files = merge(recordings.provenance, electronic.provenance);

/** Instrument catalog is versioned separately from songs and never imports pattern data. */
export const coreInstrumentCatalog = Object.entries(instruments).map(([id, instrument]) => {
  const assets = [...new Set(instrument.samples.map(sample => sample.file))].map(file => files[file]);
  const license = [...new Set(instrument.sources.map(source => sources[source].license))].join(" · ");
  return {
    id, displayName: instrument.displayName, family: instrument.family, revision: instrument.revision, kind: instrument.kind,
    keyRange: instrument.keyRange, articulations: instrument.articulations, velocityLayers: instrument.velocityLayers,
    license, sourceNames: instrument.sources.map(source => sources[source].credit), loading: "on-demand" as const,
    sampleCount: instrument.samples.length, downloadBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0),
    memoryBytes: assets.reduce((sum, asset) => sum + Math.ceil(asset.frames * 44100 / asset.sampleRate) * asset.channels * 4, 0),
  };
});

export function createCoreSoundPack(urlForFile: (file: string) => string, grandDetune?: Readonly<Record<number, number>>): SoundPackDefinition {
  return { ...coreReference, instruments: Object.fromEntries(Object.entries(instruments).map(([id, instrument]) => [id, {
    ...instrument,
    samples: instrument.samples.map(({ file, ...sample }) => ({ ...sample,
      ...(id === "piano" && sample.rootMidi !== undefined ? { detune: grandDetune?.[sample.rootMidi] ?? sample.detune } : {}),
      url: urlForFile(file),
    })),
  }])) };
}
