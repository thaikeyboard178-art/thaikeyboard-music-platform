// Types for tools/loudness.mjs (a plain ES module shared by Node, Vitest and the browser).
export function toDb(value: number): number;
export function kWeightingCoefficients(sampleRate: number): { b: number[]; a: number[] }[];
export function kWeight(channels: readonly Float32Array[], sampleRate: number): Float64Array[];
export function blockLoudness(weighted: readonly Float64Array[], sampleRate: number, blockSeconds?: number, hopSeconds?: number): number[];
/** Gated integrated loudness (LUFS scale). -Infinity when everything is below the absolute gate. */
export function integratedLoudness(channels: readonly Float32Array[], sampleRate: number): number;
export function momentaryMax(channels: readonly Float32Array[], sampleRate: number): number;
export function windowRmsDb(channels: readonly Float32Array[], sampleRate: number, from: number, to: number): number;
export function peakInWindowDb(channels: readonly Float32Array[], sampleRate: number, from: number, to: number): number;
export function envelopeDb(channels: readonly Float32Array[], sampleRate: number, stepSeconds?: number): number[];
export function dbToGain(db: number): number;
