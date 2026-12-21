import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countInSeconds } from "./player";

// R20N (owner decision 21/12): the Count-in setting also applies when you press Play after Pause.
describe("Count-in when playback resumes after Pause", () => {
  const bar = 1920, tick = 0.001;
  it("counts in for the set number of bars on Play, which is also what Play after Pause does (Simple and Studio)", () => {
    expect(countInSeconds(true, 1, bar, tick)).toBeCloseTo(1.92);
    expect(countInSeconds(true, 2, bar, tick)).toBeCloseTo(3.84);
  });
  it("resumes at once when Count-in is Off", () => {
    expect(countInSeconds(true, 0, bar, tick)).toBe(0);
  });
  it("never counts in when the score is swapped under running music", () => {
    expect(countInSeconds(false, 2, bar, tick)).toBe(0);
  });
  it("the Studio play action does not switch the count-in off (same call for Play and for Play after Pause)", () => {
    const source = readFileSync(new URL("./studio/ArrangerStudio.tsx", import.meta.url), "utf8");
    const at = source.indexOf("  function play() {");
    const body = source.slice(at, source.indexOf("\n  }", at));
    expect(body).toMatch(/player\.play\(heardScore, project\.tempoBpm, heardMixer, loop\);/);
    expect(source).toMatch(/keyActions\.play = \(\) => \{ if \(spaceAction\(snapshot\.phase\) === "pause"\) pause\(\); else play\(\); \};/);
  });
});
