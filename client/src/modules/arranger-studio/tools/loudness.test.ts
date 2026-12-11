import { describe, expect, it } from "vitest";
// @ts-expect-error plain ES module shared with the Lab page
import { blockLoudness, integratedLoudness, kWeight, kWeightingCoefficients, momentaryMax } from "./loudness.mjs";

const sine = (frequency: number, amplitude: number, seconds: number, rate = 44100) =>
  Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => amplitude * Math.sin(2 * Math.PI * frequency * i / rate));

describe("BS.1770 loudness used for gain calibration", () => {
  it("reproduces the published 48 kHz K-weighting coefficients", () => {
    const [shelf, highpass] = kWeightingCoefficients(48000);
    const expectedShelf = { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [1, -1.69065929318241, 0.73248077421585] };
    shelf.b.forEach((value: number, i: number) => expect(value).toBeCloseTo(expectedShelf.b[i], 4));
    shelf.a.forEach((value: number, i: number) => expect(value).toBeCloseTo(expectedShelf.a[i], 4));
    expect(highpass.a[1]).toBeCloseTo(-1.99004745483398, 5);
    expect(highpass.a[2]).toBeCloseTo(0.99007225036621, 5);
  });

  it("reads a full-scale 997 Hz sine as −3.0 LUFS on one channel and 0.0 LUFS on two (BS.1770 calibration)", () => {
    for (const rate of [44100, 48000]) {
      const channel = sine(997, 1, 5, rate);
      expect(integratedLoudness([channel], rate)).toBeCloseTo(-3.01, 1);
      expect(integratedLoudness([channel, channel], rate)).toBeCloseTo(0, 1);
    }
  });

  it("moves one-for-one with gain and adds 3 dB for a second identical channel", () => {
    const quiet = sine(1000, 0.1, 5), loud = sine(1000, 0.2, 5);
    const one = integratedLoudness([quiet], 44100), two = integratedLoudness([quiet, quiet], 44100);
    expect(integratedLoudness([loud], 44100) - one).toBeCloseTo(6.02, 2);
    expect(two - one).toBeCloseTo(3.01, 2);
  });

  it("weights low frequencies below a 1 kHz tone of equal level (RLB high-pass)", () => {
    const low = integratedLoudness([sine(30, 0.5, 5)], 44100), mid = integratedLoudness([sine(1000, 0.5, 5)], 44100);
    expect(mid - low).toBeGreaterThan(2);
  });

  it("gates silence out so a part that only plays half the time is read while it plays", () => {
    const rate = 44100, tone = sine(1000, 0.2, 5), padded = new Float32Array(tone.length * 2);
    padded.set(tone, tone.length);
    expect(integratedLoudness([padded], rate)).toBeCloseTo(integratedLoudness([tone], rate), 0);
    expect(momentaryMax([padded], rate)).toBeCloseTo(integratedLoudness([tone], rate), 0);
    expect(blockLoudness(kWeight([padded], rate), rate).length).toBeGreaterThan(10);
  });
});
