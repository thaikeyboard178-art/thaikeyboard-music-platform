/**
 * MT-05V2.R11 · MP3 export. The audio is rendered exactly as for WAV (same Sampler, schedule, mixer and take mix); only the last
 * step differs: the 16-bit samples are encoded by LAME (`@breezystack/lamejs`, LGPL-3.0, pure JavaScript, no network).
 *
 * The encoder is loaded with a dynamic import, so it is a separate file fetched the first time a student exports an MP3; the
 * Studio and the rest of the platform never load it otherwise.
 */
import { toPcm16 } from "./take-storage";

/** Constant bit rate of every MP3 the Studio writes: transparent for an accompaniment and ~1.4 MB per minute. */
export const mp3Kbps = 192;

/** LAME's licence asks that it is acknowledged, with a link to its site; the export dialog shows both. */
export const mp3Credit = "MP3 được mã hóa bằng LAME (thư viện lamejs, giấy phép LGPL-3.0).";
export const mp3CreditLink = "https://lame.sourceforge.net/";

/** Sample rates an MPEG-1 Layer III file can carry; the Studio renders at 44.1 kHz. */
export const mp3SampleRates: readonly number[] = [32000, 44100, 48000];

/** Samples per MPEG-1 Layer III frame: the encoder is fed one frame at a time. */
const frameSamples = 1152;

export interface Mp3Encoder {
  encodeBuffer(left: Int16Array, right?: Int16Array): Uint8Array;
  flush(): Uint8Array;
}
export type Mp3EncoderFactory = (channels: number, sampleRate: number, kbps: number) => Mp3Encoder;

/** Loads LAME on first use (a separate chunk). */
export async function loadMp3Encoder(): Promise<Mp3EncoderFactory> {
  const lame = await import("@breezystack/lamejs");
  return (channels, sampleRate, kbps) => new lame.Mp3Encoder(channels, sampleRate, kbps);
}

export interface Mp3Options {
  readonly kbps?: number;
  /** For tests; the Studio uses LAME. */
  readonly encoder?: Mp3EncoderFactory;
  /** Called with 0..1 while encoding. */
  readonly onProgress?: (done: number) => void;
  /** Frames encoded between two pauses that let the page repaint (and the progress show). */
  readonly framesPerSlice?: number;
}

/**
 * Encodes rendered audio (one or two channels, float [-1, 1]) as a CBR MP3. Long songs are encoded in slices so that the page
 * stays responsive. Returns the file and its size.
 */
export async function encodeMp3(channels: readonly Float32Array[], sampleRate: number, options: Mp3Options = {}): Promise<{ blob: Blob; bytes: number }> {
  if (channels.length < 1 || channels.length > 2) throw new Error(`MP3 cần 1 hoặc 2 kênh, không phải ${channels.length}.`);
  if (!mp3SampleRates.includes(sampleRate)) throw new Error(`MP3 không hỗ trợ tần số mẫu ${sampleRate} Hz.`);
  const kbps = options.kbps ?? mp3Kbps;
  const create = options.encoder ?? await loadMp3Encoder();
  const encoder = create(channels.length, sampleRate, kbps);
  const pcm = channels.map(toPcm16);
  const length = pcm[0].length;
  const parts: Uint8Array[] = [];
  const keep = (part: Uint8Array) => { if (part.length) parts.push(part.slice()); };
  const slice = Math.max(1, options.framesPerSlice ?? 200) * frameSamples;
  for (let start = 0; start < length; start += frameSamples) {
    const end = Math.min(length, start + frameSamples);
    keep(pcm.length === 2 ? encoder.encodeBuffer(pcm[0].subarray(start, end), pcm[1].subarray(start, end)) : encoder.encodeBuffer(pcm[0].subarray(start, end)));
    if (end % slice === 0 && end < length) {
      options.onProgress?.(end / length);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  keep(encoder.flush());
  options.onProgress?.(1);
  const bytes = parts.reduce((sum, part) => sum + part.length, 0);
  return { blob: new Blob(parts as BlobPart[], { type: "audio/mpeg" }), bytes };
}

/** Frame sync and header of the first MPEG audio frame (skipping an ID3v2 tag), for checks. */
export function firstMp3Frame(bytes: Uint8Array): { offset: number; version: "MPEG-1" | "other"; layer: number; kbps: number; sampleRate: number } | undefined {
  let offset = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33 && bytes.length > 10) {
    offset = 10 + ((bytes[6] & 0x7f) << 21 | (bytes[7] & 0x7f) << 14 | (bytes[8] & 0x7f) << 7 | (bytes[9] & 0x7f));
  }
  for (; offset + 4 <= bytes.length; offset++) {
    if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) continue;
    const versionBits = (bytes[offset + 1] >> 3) & 3;
    const layerBits = (bytes[offset + 1] >> 1) & 3;
    const rateIndex = bytes[offset + 2] >> 4;
    const sampleIndex = (bytes[offset + 2] >> 2) & 3;
    if (versionBits !== 3 || layerBits !== 1 || rateIndex === 0 || rateIndex === 15 || sampleIndex === 3) continue;
    const rates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
    return { offset, version: "MPEG-1", layer: 3, kbps: rates[rateIndex], sampleRate: [44100, 48000, 32000][sampleIndex] };
  }
  return undefined;
}
