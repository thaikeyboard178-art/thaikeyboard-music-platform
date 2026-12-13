import { describe, expect, it } from "vitest";
import { acceptanceFixtures, funkPopRockFixture } from "./fixtures";
import { analyzeStyle } from "./analysis";
import { styleDna } from "./dna";

describe("R16C · Style DNA Analyzer", () => {
  it("is deterministic, serialisable data and changes nothing", () => {
    const before = JSON.stringify(funkPopRockFixture);
    const a = JSON.stringify(styleDna(funkPopRockFixture));
    expect(JSON.stringify(styleDna(funkPopRockFixture))).toBe(a);
    expect(JSON.stringify(funkPopRockFixture)).toBe(before);
    expect(JSON.parse(a)).toBeTruthy();
  });

  it("describes grid, backbeat, phrasing and each track in musical terms", () => {
    const dna = styleDna(funkPopRockFixture);
    const analysis = analyzeStyle(funkPopRockFixture);
    expect(dna.grid.stepsPerBar).toBe(analysis.grid.stepsPerBar);
    expect(dna.tracks.map(t => t.trackId)).toEqual(analysis.tracks.map(t => t.trackId));
    expect(dna.sections.map(s => s.type)).toEqual(analysis.sections.map(s => s.type));
    for (const track of dna.tracks) {
      expect(track.syncopation).toBeGreaterThanOrEqual(0);
      expect(track.syncopation).toBeLessThanOrEqual(1);
      expect(track.vocabulary.length).toBeGreaterThan(0);
      for (const lanes of Object.values(track.bars)) for (const lane of lanes) expect(lane.steps).toHaveLength(dna.grid.stepsPerBar);
    }
    expect(dna.kickBassLock).toBeGreaterThanOrEqual(0);
    expect(dna.kickBassLock).toBeLessThanOrEqual(1);
  });

  it("works for every acceptance fixture", () => {
    for (const { style } of acceptanceFixtures) expect(styleDna(style).tracks.length).toBeGreaterThan(0);
  });
});
