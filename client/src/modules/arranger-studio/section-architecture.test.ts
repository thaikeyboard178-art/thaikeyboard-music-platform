import { describe, expect, it } from "vitest";
import { acousticPop } from "./acoustic-pop";
import { acousticPopSections as style } from "./acoustic-pop-sections";
import { compileArrangement, positionAt } from "./arrangement";
import { pitchClass } from "./chords";
import { demoProject, progressionFromBars } from "./demo-projects";
import { PPQ, type Project, type SectionInstance, type SectionProgression, type StudioStyle } from "./model";
import { PlaybackSchedule } from "./schedule";
import { validateStyle } from "./style";

const bar = 4 * PPQ;
const base = demoProject("A", "global", false, style);
const sequence = [
  { id: "intro", type: "intro" }, { id: "verse", type: "main-a", bars: 3 },
  { id: "interlude", type: "intro" }, { id: "soft", type: "fill-a" },
  { id: "chorus", type: "main-b", bars: 2 }, { id: "strong", type: "fill-b" }, { id: "end", type: "outro" },
] as const satisfies readonly SectionInstance[];
const repeat = (symbols: readonly (readonly string[])[]): SectionProgression =>
  ({ ...progressionFromBars(symbols), fit: "repeat" });

describe("six-section arrangement", () => {
  it("holds the Global harmony phase in each drum-only Intro and advances in either fill", () => {
    const score = compileArrangement(style, { ...base, sections: sequence });
    const readout = Array.from({ length: score.durationTicks / bar }, (_, i) => positionAt(score, i * bar));
    expect(readout.map(item => item.chord?.rawSymbol)).toEqual([undefined, "C", "G", "Am", undefined, "F", "C", "G", "Am", "F"]);
    expect(readout.map(item => item.harmonyTick / bar)).toEqual([0, 0, 1, 2, 3, 3, 4, 5, 6, 7]);
    expect(score.harmonyDurationTicks).toBe(8 * bar);
    expect(score.events.filter(event => event.sectionId === "intro" || event.sectionId === "interlude")
      .every(event => event.kind === "hit" && event.trackId === "drums")).toBe(true);
    expect(score.chords.some(chord => chord.startTick < 5 * bar && chord.endTick > 4 * bar)).toBe(false);
  });

  it("begins at the first chord with no Intro and repeats or truncates independent Main patterns", () => {
    const sections: SectionInstance[] = [
      { id: "long", type: "main-b", bars: 5 }, { id: "short", type: "main-a", bars: 1 },
    ];
    const score = compileArrangement(style, { ...base, sections });
    expect(score.harmonyDurationTicks).toBe(score.durationTicks);
    expect(positionAt(score, 0).chord?.rawSymbol).toBe("C");
    expect(positionAt(score, 5 * bar)).toMatchObject({ section: { id: "short" }, chord: { rawSymbol: "G" } });
    expect(score.events.some(event => event.sectionId === "long" && event.startTick === 4 * bar)).toBe(true);
    expect(score.events.every(event => event.endTick <= (event.sectionId === "long" ? 5 : 6) * bar)).toBe(true);
  });

  it("uses instance harmony, allows moving and duplicating sections, and resolves the requested non-tonic Outro", () => {
    const project: Project = {
      ...base, sections: [sequence[3], sequence[0], sequence[4], { id: "copy", type: "fill-a" }, sequence[6]],
      harmony: { mode: "section", progressions: {
        soft: repeat([["Dm7"]]), chorus: repeat([["Am"], ["G"]]),
        copy: repeat([["Cmaj7", "E7"]]), end: repeat([["F/A"]]),
      } },
    };
    const score = compileArrangement(style, project);
    expect([0, 1, 2, 3, 4, 4.5, 5].map(i => positionAt(score, i * bar).chord?.rawSymbol))
      .toEqual(["Dm7", undefined, "Am", "G", "Cmaj7", "E7", "F/A"]);
    const bass = score.events.find(event => event.sectionId === "end" && event.kind === "note" && event.trackId === "bass");
    expect(bass?.kind === "note" && pitchClass(bass.midi)).toBe(9);
    expect(score.durationTicks).toBe(6 * bar);
    const invalid = { ...project, harmony: { mode: "section" as const,
      progressions: { ...project.harmony.progressions, intro: repeat([["C"]]) } } };
    expect(() => compileArrangement(style, invalid)).toThrow("các đoạn có hòa âm");
  });

  it("preserves mid-bar changes and slash bass after transposing, with identical drum hits", () => {
    const sections = [{ id: "count", type: "intro" }, { id: "first", type: "main-a", bars: 2 }] as const;
    const project: Project = { ...base, sections, harmony: { mode: "global", progression: progressionFromBars([["C", "F/A"]]) } };
    const score = compileArrangement(style, { ...project, transposeSemitones: 2 });
    expect(positionAt(score, bar + 2 * PPQ - 1).chord?.symbol).toBe("D");
    expect(positionAt(score, bar + 2 * PPQ).chord?.symbol).toBe("G/B");
    const slash = score.events.find(event => event.trackId === "bass" && event.startTick === bar + 2 * PPQ);
    expect(slash?.kind === "note" && pitchClass(slash.midi)).toBe(11);
    expect(score.events.filter(event => event.kind === "hit"))
      .toEqual(compileArrangement(style, project).events.filter(event => event.kind === "hit"));
  });

  it("plays an Intro-only layout with an empty harmony timeline in either mode", () => {
    const sections = [sequence[0], sequence[2]];
    const global = compileArrangement(style, { ...base, sections, harmony: { mode: "global", progression: { bars: 0, changes: [] } } });
    const local = compileArrangement(style, { ...base, sections, harmony: { mode: "section", progressions: {} } });
    expect(global.durationTicks).toBe(2 * bar);
    expect(global.harmonyDurationTicks).toBe(0);
    expect(global.chords).toEqual([]);
    expect(positionAt(global, bar + PPQ).chord).toBeUndefined();
    expect(global.events).toEqual(local.events);
  });

  it("seeks, resumes and loops through Intro without consuming a chord or sustaining an earlier pitched note", () => {
    const score = compileArrangement(style, { ...base, sections: sequence });
    const startTick = 3 * bar;
    const endTick = 7 * bar;
    const loop = { startTick, endTick };
    const plan = new PlaybackSchedule(score, startTick, loop);
    const first = plan.between(0, plan.firstLength);
    const resumed = new PlaybackSchedule(score, plan.position(bar + 2 * PPQ), loop);
    expect(positionAt(score, resumed.position(0)).chord).toBeUndefined();
    expect(positionAt(score, resumed.position(bar / 2)).chord?.rawSymbol).toBe("F");
    expect(first.filter(item => item.event.kind === "note" && item.event.sectionId === "verse").every(item => item.cutoff === bar))
      .toBe(true);
    expect(plan.between(plan.firstLength, 2 * plan.firstLength).map(item => item.event.id)).toEqual(first.map(item => item.event.id));
    const whole = new PlaybackSchedule(score, 0, { startTick: 0, endTick: score.durationTicks });
    expect(positionAt(score, whole.position(score.durationTicks)).chord).toBeUndefined();
    expect(positionAt(score, whole.position(score.durationTicks + bar)).chord?.rawSymbol).toBe("C");
  });

  it("enforces six sections, a one-bar fill, drum-only Intro and the project's exact style revision", () => {
    const invalid: StudioStyle = { ...style, sections: { ...style.sections, "fill-b": { ...style.sections["fill-b"], patternBars: 2 } } };
    expect(() => validateStyle(invalid)).toThrow("fill-b phải dài đúng một ô");
    const pitched: StudioStyle = { ...style, sections: { ...style.sections,
      intro: { patternBars: 1, events: style.sections.outro.events },
    } };
    expect(() => validateStyle(pitched)).toThrow("Intro chỉ được dùng tiếng trống");
    const incomplete = { ...style, sections: { ...style.sections, "fill-b": undefined } };
    expect(() => validateStyle(incomplete as unknown as StudioStyle)).toThrow("đủ 6 section");
    const legacy = demoProject("A", "global");
    expect(() => compileArrangement(style, legacy)).toThrow("Phiên bản project");
    const unchanged = compileArrangement(acousticPop, legacy);
    expect(unchanged.sections).toHaveLength(5);
    expect(unchanged.durationTicks).toBe(13 * bar);
    expect(positionAt(unchanged, 0).chord?.rawSymbol).toBe("C");
  });
});
