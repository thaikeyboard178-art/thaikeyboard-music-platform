import { describe, expect, it } from "vitest";
import { barBeatAt, labelEvery, peaksOf } from "./waveform";

describe("waveform", () => {
  it("keeps the real extremes of each column", () => {
    const samples = Float32Array.from([0, 0.5, -0.25, 0.1, -0.9, 0.2, 0, 0]);
    const peaks = peaksOf(samples, 4);
    expect(Array.from(peaks.max)).toEqual([0.5, 0.1, 0.2, 0].map(value => Math.fround(value)));
    expect(Array.from(peaks.min)).toEqual([0, -0.25, -0.9, 0].map(value => Math.fround(value)));
  });
  it("never makes more columns than samples", () => {
    expect(peaksOf(Float32Array.from([0.3, -0.3]), 10).max).toHaveLength(2);
    expect(peaksOf(new Float32Array(0), 10).max).toHaveLength(1);
  });
  it("finds bar and beat", () => {
    expect(barBeatAt(0, 1920, 480)).toEqual({ bar: 1, beat: 1 });
    expect(barBeatAt(1920 + 960, 1920, 480)).toEqual({ bar: 2, beat: 3 });
  });
  it("thins the ruler labels as the zoom shrinks", () => {
    expect(labelEvery(96)).toBe(1);
    expect(labelEvery(30)).toBe(2);
    expect(labelEvery(10)).toBe(8);
  });
});
