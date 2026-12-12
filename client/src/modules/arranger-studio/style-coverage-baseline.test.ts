import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCoreSoundPack } from "./core-sound-library";
import { drumStyle, voiceStyle } from "./style-coverage-fixtures";
import { measureCoverage } from "./style-coverage-measure";

const pack = createCoreSoundPack(file => file, () => 0);

describe("coverage measurement on synthetic Styles", () => {
  it("measures the synthetic drum and voice profiles", () => {
    const drums = measureCoverage(drumStyle(), pack);
    const voices = measureCoverage(voiceStyle(), pack);
    if (process.env.R14_MEASURE_OUT) writeFileSync(process.env.R14_MEASURE_OUT, JSON.stringify({ drums, voices }, null, 2));
    expect(drums.drumTracks).toBe(15);
    expect(voices.voiceSets).toBe(93);
  });
});
