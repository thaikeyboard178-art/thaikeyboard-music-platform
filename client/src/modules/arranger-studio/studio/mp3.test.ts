import { describe, expect, it } from "vitest";
import { encodeMp3, firstMp3Frame, mp3Kbps, type Mp3EncoderFactory } from "./mp3";

const rate = 44100;
const tone = (seconds: number, frequency = 440, level = 0.5) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => Math.sin(2 * Math.PI * frequency * i / rate) * level);
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

describe("MP3 export (R11)", () => {
  it("encodes stereo 44.1 kHz audio as MPEG-1 Layer III at the Studio's bit rate, about the expected size", async () => {
    const left = tone(3);
    const right = tone(3, 660);
    const progress: number[] = [];
    const { blob, bytes } = await encodeMp3([left, right], rate, { onProgress: done => progress.push(done), framesPerSlice: 20 });
    expect(blob.type).toBe("audio/mpeg");
    expect(blob.size).toBe(bytes);
    const frame = firstMp3Frame(await bytesOf(blob));
    expect(frame).toMatchObject({ version: "MPEG-1", layer: 3, kbps: mp3Kbps, sampleRate: rate });
    const expected = mp3Kbps * 1000 / 8 * 3;
    expect(bytes).toBeGreaterThan(expected * 0.95);
    expect(bytes).toBeLessThan(expected * 1.1);
    expect(progress.length).toBeGreaterThan(2);
    expect(progress.at(-1)).toBe(1);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress);
  });

  it("encodes mono, silence and a clipped signal without failing", async () => {
    const mono = await encodeMp3([tone(1)], rate);
    expect(firstMp3Frame(await bytesOf(mono.blob))?.sampleRate).toBe(rate);
    const silent = await encodeMp3([new Float32Array(rate), new Float32Array(rate)], rate);
    expect(silent.bytes).toBeGreaterThan(0);
    const loud = await encodeMp3([tone(0.5, 440, 3), tone(0.5, 440, 3)], rate);
    expect(loud.bytes).toBeGreaterThan(0);
  });

  it("feeds the encoder whole 1152-sample frames (the last may be short) and keeps every byte it returns, in order", async () => {
    const calls: number[] = [];
    let counter = 0;
    const fake: Mp3EncoderFactory = (channels, sampleRate, kbps) => {
      expect([channels, sampleRate, kbps]).toEqual([2, rate, 128]);
      return {
        encodeBuffer(left, right) { expect(right?.length).toBe(left.length); calls.push(left.length); return Uint8Array.of(counter++); },
        flush() { return Uint8Array.of(255); },
      };
    };
    const length = 1152 * 3 + 100;
    const { blob } = await encodeMp3([new Float32Array(length), new Float32Array(length)], rate, { encoder: fake, kbps: 128 });
    expect(calls).toEqual([1152, 1152, 1152, 100]);
    expect([...await bytesOf(blob)]).toEqual([0, 1, 2, 3, 255]);
  });

  it("refuses channel counts and sample rates an MP3 cannot carry", async () => {
    await expect(encodeMp3([], rate)).rejects.toThrow(/1 hoặc 2 kênh/);
    await expect(encodeMp3([tone(0.1), tone(0.1), tone(0.1)], rate)).rejects.toThrow(/1 hoặc 2 kênh/);
    await expect(encodeMp3([tone(0.1)], 22050)).rejects.toThrow(/22050/);
  });

  it("finds the first frame after an ID3v2 tag and ignores bytes that only look like a sync word", () => {
    const header = [0xff, 0xfb, 0xb0, 0x00]; // MPEG-1 Layer III, 192 kbps, 44.1 kHz
    const id3 = [0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 3, 0xff, 0xe0, 0x00];
    const found = firstMp3Frame(Uint8Array.from([...id3, ...header]));
    expect(found).toMatchObject({ offset: 13, kbps: 192, sampleRate: 44100 });
    expect(firstMp3Frame(Uint8Array.from([0xff, 0xff, 0xff, 0xf0]))).toBeUndefined();
  });
});
