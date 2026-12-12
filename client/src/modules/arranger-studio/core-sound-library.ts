import type { InstrumentDefinition, SampleDefinition, SoundPackDefinition } from "./sound-bank";
import sampled from "./style-authoring/core-sound-library/sampled.json";
import synthesized from "./style-authoring/core-sound-library/synthesized.json";
import expansionSampled from "./style-authoring/core-sound-library/expansion.json";
import expansionSynthesized from "./style-authoring/core-sound-library/expansion-synth.json";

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
/** R15 · What each of the 24 original presets stands for. The original manifests stay byte-for-byte as they were released in 03D. */
const originalMetadata: Readonly<Record<string, { gmPrograms: readonly number[]; group: string; role: string; character: string }>> = {
  piano: { gmPrograms: [0], group: "acoustic-piano", role: "comping", character: "Kawai concert grand, full range" },
  organ: { gmPrograms: [16, 17], group: "organ", role: "pad", character: "drawbar organ, steady" },
  guitar: { gmPrograms: [27], group: "electric-guitar-clean", role: "comping", character: "clean electric guitar" },
  bass: { gmPrograms: [33, 32], group: "bass", role: "bass-line", character: "fingered electric bass" },
  standard: { gmPrograms: [], group: "drum-kit", role: "rhythm", character: "General MIDI standard kit" },
  dance: { gmPrograms: [], group: "drum-kit", role: "rhythm", character: "dance kit with electronic hits" },
  "nylon-guitar": { gmPrograms: [24], group: "nylon-guitar", role: "comping", character: "nylon-string guitar" },
  "viola-ensemble": { gmPrograms: [41, 48], group: "strings", role: "pad", character: "sustained string ensemble" },
  "standard-percussion": { gmPrograms: [], group: "percussion", role: "rhythm", character: "hand percussion set" },
  rhodes: { gmPrograms: [4], group: "electric-piano", role: "comping", character: "tine electric piano" },
  "steel-guitar": { gmPrograms: [25], group: "steel-guitar", role: "comping", character: "steel-string acoustic guitar" },
  "electric-muted": { gmPrograms: [28], group: "electric-guitar-clean", role: "comping", character: "muted electric guitar" },
  "rock-kit": { gmPrograms: [], group: "drum-kit", role: "rhythm", character: "rock kit, open and loud" },
  "latin-percussion": { gmPrograms: [], group: "percussion", role: "rhythm", character: "Latin hand percussion" },
  "bright-piano": { gmPrograms: [1], group: "acoustic-piano", role: "comping", character: "bright acoustic piano" },
  flute: { gmPrograms: [73], group: "woodwind", role: "lead", character: "staccato flute" },
  trumpet: { gmPrograms: [56], group: "brass", role: "lead", character: "staccato trumpet" },
  "tenor-sax": { gmPrograms: [66], group: "saxophone", role: "lead", character: "tenor saxophone" },
  "dx-electric-piano": { gmPrograms: [5], group: "electric-piano", role: "comping", character: "FM electric piano" },
  "rock-organ": { gmPrograms: [18], group: "organ", role: "pad", character: "percussive rock organ" },
  "synth-bass": { gmPrograms: [38], group: "bass", role: "bass-line", character: "synth bass" },
  "warm-pad": { gmPrograms: [89], group: "synth-pad", role: "pad", character: "warm synth pad" },
  "synth-lead": { gmPrograms: [80], group: "synth-lead", role: "lead", character: "square synth lead" },
  "synth-brass": { gmPrograms: [62, 63], group: "brass", role: "pad", character: "synth brass" },
};
const origins = { sampled, synthesized, expansionSampled, expansionSynthesized } as unknown as Record<string, Manifest>;
const manifestList = [origins.sampled!, origins.synthesized!, origins.expansionSampled!, origins.expansionSynthesized!];
const instruments = manifestList.map(manifest => manifest.instruments).reduce((left, right) => merge(left, right));
const sources = manifestList.map(manifest => manifest.sources).reduce((left, right) => merge(left, right));
const files = manifestList.map(manifest => manifest.provenance).reduce((left, right) => merge(left, right));
const synthesizedIds = new Set([...Object.keys(origins.synthesized!.instruments), ...Object.keys(origins.expansionSynthesized!.instruments)]);

const describe = (id: string, instrument: CatalogInstrument) => {
  const original = originalMetadata[id];
  return { gmPrograms: instrument.gmPrograms ?? original?.gmPrograms ?? [], group: instrument.group ?? original?.group ?? instrument.family,
    role: instrument.role ?? original?.role ?? "comping", character: instrument.character ?? original?.character ?? instrument.displayName };
};

/** Instrument catalog is versioned separately from songs and never imports pattern data. */
export const coreInstrumentCatalog = Object.entries(instruments).map(([id, instrument]) => {
  const assets = [...new Set(instrument.samples.map(sample => sample.file))].map(file => files[file]);
  const license = [...new Set(instrument.sources.map(source => sources[source].license))].join(" · ");
  return {
    id, displayName: instrument.displayName, family: instrument.family, revision: instrument.revision, kind: instrument.kind,
    ...describe(id, instrument), origin: synthesizedIds.has(id) ? "synthesized" as const : "sampled" as const,
    sourceDetails: instrument.sources.map(source => ({ credit: sources[source].credit, url: sources[source].url, license: sources[source].license })),
    keyRange: instrument.keyRange, articulations: instrument.articulations, velocityLayers: instrument.velocityLayers,
    license, sourceNames: instrument.sources.map(source => sources[source].credit), loading: "on-demand" as const,
    sampleCount: instrument.samples.length, downloadBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0),
    memoryBytes: assets.reduce((sum, asset) => sum + Math.ceil(asset.frames * 44100 / asset.sampleRate) * asset.channels * 4, 0),
  };
});

export function createCoreSoundPack(urlForFile: (file: string) => string, grandDetune?: Readonly<Record<number, number>>): SoundPackDefinition {
  return { ...coreReference, instruments: Object.fromEntries(Object.entries(instruments).map(([id, instrument]) => [id, {
    ...instrument, ...describe(id, instrument),
    samples: instrument.samples.map(({ file, ...sample }) => ({ ...sample,
      ...(id === "piano" && sample.rootMidi !== undefined ? { detune: grandDetune?.[sample.rootMidi] ?? sample.detune } : {}),
      url: urlForFile(file),
    })),
  }])) };
}
