import { describe, expect, it } from "vitest";
import { compileSffStyle } from "../sff-style";
import { testPack, testSource } from "../style-library/test-support";
import { auditionProgressions, auditionSequences, chordsByBar, planAudition, type AuditionRequest } from "./audition-scenarios";

const source = testSource({ sections: ["Main A", "Main B", "Fill A", "Fill B"] });
const { style } = compileSffStyle(source, { sections: { "main-a": "Main A", "main-b": "Main B", "fill-a": "Fill A", "fill-b": "Fill B" }, soundPack: testPack });
const mixer = { masterGainDb: -9, tracks: {} };
const request = (patch: Partial<AuditionRequest>): AuditionRequest => ({ sequence: auditionSequences.all.steps, harmony: "global", progressionText: "C | G | Am | F", mixer, ...patch });

describe("R05 audition scenarios", () => {
  it("keeps the five progressions exactly as the owner wrote them", () => {
    expect(auditionProgressions.map(item => item.text)).toEqual([
      "C | G | Am | F", "Am | F | Dm | E7", "Cmaj7 | G/B | Am7 | F/A", "Dm7 | G7(b9) | Cm | Cm", "C, Am7 | Dm7, G7",
    ]);
  });

  it("compiles every progression in Global and Section Mode for the whole sequence", () => {
    for (const progression of auditionProgressions) for (const harmony of ["global", "section"] as const) {
      const plan = planAudition(style, request({ harmony, progressionText: progression.text }));
      expect(plan.score.sections.map(section => section.type)).toEqual(["main-a", "fill-a", "main-b", "fill-b", "main-a"]);
      expect(plan.score.events.length, `${progression.id} ${harmony}`).toBeGreaterThan(0);
      expect(chordsByBar(plan.score).every(row => row.chords.length > 0), `${progression.id} ${harmony}`).toBe(true);
    }
  });

  it("Section Mode gives a main the whole progression and a fill its last bar; Global Mode lets the progression run on", () => {
    // 1-bar sections in the test source: the mains repeat the progression, the fills take the turnaround.
    const section = chordsByBar(planAudition(style, request({ harmony: "section", progressionText: "C | G | Am | F" })).score);
    expect(section.map(row => row.chords[0])).toEqual(["C", "F", "C", "F", "C"]);
    const global = chordsByBar(planAudition(style, request({ harmony: "global", progressionText: "C | G | Am | F" })).score);
    expect(global.map(row => row.chords[0])).toEqual(["C", "G", "Am", "F", "C"]);
  });

  it("Section Mode uses the administrator's own chords for a step when given", () => {
    const rows = chordsByBar(planAudition(style, request({ harmony: "section", sectionTexts: { 2: "Em" } })).score);
    expect(rows[2].chords).toEqual(["Em"]);
  });

  it("keeps two chords of one bar on their own positions", () => {
    const rows = chordsByBar(planAudition(style, request({ sequence: ["main-a"], harmony: "global", progressionText: "C, Am7 | Dm7, G7" })).score);
    expect(rows).toEqual([{ bar: 1, section: "main-a-1", chords: ["C", "Am7"] }]);
  });

  it("refuses a section that has no data, and an empty sequence", () => {
    const partial = compileSffStyle(source, { sections: { "main-a": "Main A" }, soundPack: testPack }).style;
    expect(() => planAudition(partial, request({ sequence: ["main-a", "fill-a"] }))).toThrow(/fill-a/);
    expect(() => planAudition(style, request({ sequence: [] }))).toThrow(/ít nhất một section/);
  });

  it("changes tempo and nothing else in the pattern", () => {
    const normal = planAudition(style, request({ sequence: ["main-a"] })).score;
    const fast = planAudition(style, request({ sequence: ["main-a"], tempoBpm: 140 })).score;
    expect(fast.tempoBpm).toBe(140);
    expect(fast.events.map(event => [event.startTick, event.endTick, event.midi])).toEqual(normal.events.map(event => [event.startTick, event.endTick, event.midi]));
  });
});
