import type { CasmRegion, CasmRule } from "../casm";
import type { MixerSettings } from "../model";
import { createCoreSoundPack } from "../core-sound-library";
import { compileSffStyle, type SffNote, type SffSource, type SffSourceSection, type SffSourceTrack } from "../sff-style";
import { buildStyleDocument } from "./document";
import type { RightsInfo, StyleDocument } from "./model";
import { coreInstrumentRevision, coreSoundLibraryView } from "./sound-view";

/** Shared by the Style Library unit tests. Builds a real normalized Style through the real SFF compiler. */
export const testPack = createCoreSoundPack(file => `/test/${file}`);
export const testLibrary = coreSoundLibraryView(testPack);

const region: CasmRegion = { ntr: 1, ntt: 2, bass: false, highKey: 11, noteLimit: [0, 127], rtr: 3 };
const rule = (source: number): CasmRule => ({ source, destination: source, sourceRoot: 0, sourceChordType: 2, centralBounds: [0, 127],
  enabledRootBits: Array.from({ length: 12 }, (_, i) => i), enabledChordBits: Array.from({ length: 34 }, (_, i) => i),
  regions: { low: region, central: region, high: region } });
const track = (sourceChannel: number, voice: readonly [number, number, number]): SffSourceTrack => ({ selector: `0:${sourceChannel}`, sourceChannel, bankAndProgram0: [voice] });
const note = (channel: number, pitch: number, start: number): SffNote => ({ track: 0, channel, pitch, start, end: start + 400, velocity: 62 });

export function testSource(options: { meter?: readonly [number, number]; sections?: readonly string[] } = {}): SffSource {
  const meter = options.meter ?? [4, 4];
  const names = options.sections ?? ["Main A", "Main B"];
  const barTicks = 1920 * 4 * meter[0] / meter[1];
  const sections = names.map((name, index): SffSourceSection => ({
    name, startTick: index * barTicks, endTick: (index + 1) * barTicks, bars: 1, meter, bpm: 100,
    tracks: [track(12, [0, 110, 27]), track(13, [0, 114, 33])], casm: { rules: [rule(12), rule(13)], unsupportedRules: [] },
    notes: [note(12, 64, index * barTicks + 26), note(13, 40, index * barTicks + 480)],
  }));
  return { format: "SFF GE", ppq: 1920, sha256: `test-source-${meter.join("-")}`, playbackAuthorized: true, sections, warnings: [] };
}

export const confirmedRights: RightsInfo = { basis: "original", statement: "Dữ liệu thử nghiệm do dự án tự tạo.", confirmed: true, confirmedBy: "tester", confirmedAt: "2026-01-01T00:00:00.000Z" };
export const unconfirmedRights: RightsInfo = { basis: null, statement: "", confirmed: false };

export interface DocumentOptions {
  readonly name?: string;
  readonly meter?: readonly [number, number];
  readonly sections?: Readonly<Partial<Record<"main-a" | "main-b" | "fill-a" | "fill-b" | "intro" | "outro", string>>>;
  readonly rights?: RightsInfo;
  readonly chords?: string;
  readonly tags?: readonly string[];
  readonly tempo?: number;
  readonly warnings?: readonly string[];
  readonly mixer?: MixerSettings;
}

export function testDocument(options: DocumentOptions = {}): StyleDocument {
  const source = testSource({ meter: options.meter });
  const { style, warnings } = compileSffStyle(source, { sections: options.sections ?? { "main-a": "Main A", "main-b": "Main B" }, soundPack: testPack, title: options.name ?? "Test Style" });
  return buildStyleDocument({
    style, name: options.name ?? "Test Style", description: "Style kiểm thử", tags: options.tags ?? ["test"], defaultTempoBpm: options.tempo,
    mixer: options.mixer ?? { masterGainDb: -9, tracks: {} }, chords: options.chords ?? "C | F", source: { kind: "yamaha-sff", format: source.format, sha256: source.sha256, fileName: "test.sty" },
    rights: options.rights ?? confirmedRights, warnings: options.warnings ?? warnings, revisionOf: coreInstrumentRevision,
  });
}

export const admin = { id: "admin-test", name: "Quản trị thử nghiệm" } as const;
