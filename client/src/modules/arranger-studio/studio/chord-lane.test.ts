import { describe, expect, it } from "vitest";
import { PPQ, type StudioStyle } from "../model";
import { testDocument } from "../style-library/test-support";
import { toPlaybackDocument, type PlaybackDocument } from "../style-library/model";
import { compileProject, createProject, describeTimeline, textToBars, type StudioProject } from "./project";
import { barSources, barsSharing, chordBlocks, deleteBar, editChord, insertBar, moveChord, nextFreeBeat, putChord, removeChord } from "./chord-lane";

const now = "2026-12-15T00:00:00.000Z";
const allSections = { "main-a": "Main A", "fill-a": "Main B", "main-b": "Main B", "fill-b": "Main A", outro: "Main B" } as const;
function doc(): PlaybackDocument {
  const document = toPlaybackDocument(testDocument({ sections: allSections }));
  const style: StudioStyle = { ...document.style, tracks: [...document.style.tracks, { id: "drums", role: "RHY", label: "Trống", instrumentId: "standard" }],
    sections: { ...document.style.sections, intro: { patternBars: 1, events: [{ kind: "hit", hit: "kick", trackId: "drums", tick: 0, durationTicks: PPQ, velocity: 90 }] } } };
  return { ...document, style };
}
const meter = { numerator: 4, denominator: 4 };
const project = (mode: "global" | "section", kind: "simple" | "studio" = "studio"): { project: StudioProject; document: PlaybackDocument } => {
  const document = doc();
  const made = createProject({ styleId: "style-pop", revision: 3, categoryName: "Pop", document }, now, "t", kind);
  return { document, project: { ...made, harmonyMode: mode, globalProgression: textToBars("C | Am, F@3 | G | C, G7@3", meter) } };
};

describe("R18B chord lane: what the lane draws is what the Engine plays", () => {
  for (const kind of ["simple", "studio"] as const) {
    it(`Global chords, ${kind} start: lane blocks start where the compiled chord spans start`, () => {
      const { project: p, document } = project("global", kind);
      const timeline = describeTimeline(document.style, p.sections);
      const sources = barSources(timeline, p);
      const blocks = chordBlocks(sources, p, 4);
      const score = compileProject(document, p).score;
      const unitTicks = score.beatTicks;
      const fromScore = score.chords.map(span => span.startTick / unitTicks);
      // Every block starts at a chord change the Engine plays; every Engine change that is a chord (not a clipped continuation) has a block.
      for (const block of blocks) expect(fromScore).toContain(block.startUnit);
      const starts = new Set(blocks.map(block => block.startUnit));
      for (const span of score.chords) if (span.chord.rawSymbol && blocks.some(b => b.symbol === span.chord.rawSymbol && b.startUnit === span.startTick / unitTicks)) expect(starts.has(span.startTick / unitTicks)).toBe(true);
      expect(blocks.map(block => block.symbol).slice(0, 5)).toEqual(["C", "Am", "F", "G", "C"]);
    });
  }

  it("a repeating loop edits ONE source bar and says which song bars share it", () => {
    const { project: p, document } = project("global", "simple");
    const sources = barSources(describeTimeline(document.style, p.sections), p);
    const harmonic = sources.filter(source => source.harmonic);
    expect(harmonic.length).toBeGreaterThan(4);
    expect(harmonic[0]!.index).toBe(0);
    expect(harmonic[4]!.index).toBe(0);
    expect(barsSharing(sources, harmonic[0]!)).toContain(harmonic[4]!.bar);
    expect(harmonic.every(source => source.length === 4)).toBe(true);
  });

  it("Section chords: each Section pass restarts at the first bar of its own loop", () => {
    const { project: p, document } = project("section", "simple");
    const sections = p.sections.map(section => ({ ...section, progression: textToBars("F | G", meter) }));
    const withSections = { ...p, sections };
    const sources = barSources(describeTimeline(document.style, sections), withSections).filter(source => source.harmonic);
    const first = sources[0]!;
    expect(first.scope).toEqual({ kind: "section", sectionId: sections[0]!.id });
    expect(sources.slice(0, 4).map(source => source.index)).toEqual([0, 1, 0, 0]); // Main A (3 bars) wraps its 2-bar loop, then the Fill starts its own loop
    expect(() => compileProject(document, withSections)).not.toThrow();
  });

  it("a drum-only Intro has no chord bar", () => {
    const { project: p, document } = project("global", "studio");
    const sources = barSources(describeTimeline(document.style, p.sections), p);
    expect(sources[0]!.harmonic).toBe(false);
    expect(sources[1]!.harmonic).toBe(true);
    expect(sources[1]!.index).toBe(0);
  });
});

describe("R18B chord edits are checked before they are applied", () => {
  const bars = textToBars("C | Am, F@3 | G | C", meter);
  it("puts, replaces, edits and removes chords by bar and beat", () => {
    const put = putChord(bars, 2, 3, "D7", meter);
    expect(put.bars?.[2]?.chords).toEqual([{ symbol: "G", position: 1 }, { symbol: "D7", position: 3 }]);
    expect(putChord(bars, 0, 1, "Dm", meter).bars?.[0]?.chords).toEqual([{ symbol: "Dm", position: 1 }]);
    expect(editChord(bars, 1, 3, { symbol: "Fmaj7", position: 4 }, meter).bars?.[1]?.chords).toEqual([{ symbol: "Am", position: 1 }, { symbol: "Fmaj7", position: 4 }]);
    expect(removeChord(bars, 1, 3, meter).bars?.[1]?.chords).toEqual([{ symbol: "Am", position: 1 }]);
  });
  it("refuses what the Engine could not play and says why", () => {
    expect(putChord(bars, 0, 1, "Xyz", meter).error).toMatch(/Ô 1/);
    expect(removeChord(bars, 0, 1, meter).error).toMatch(/Ô 1/);
    expect(editChord(bars, 1, 3, { position: 1 }, meter).error).toMatch(/already has a chord/);
    expect(putChord(bars, 0, 9, "C", meter).error).toMatch(/outside the bar/);
  });
  it("moves a chord to another bar or beat, never onto another chord", () => {
    expect(moveChord(bars, { index: 3, position: 1 }, { index: 2, position: 3 }, meter).bars?.[2]?.chords).toEqual([{ symbol: "G", position: 1 }, { symbol: "C", position: 3 }]);
    expect(moveChord(bars, { index: 2, position: 1 }, { index: 1, position: 1 }, meter).error).toMatch(/already has a chord/);
    expect(moveChord(bars, { index: 0, position: 1 }, { index: 2, position: 2 }, meter).error).toMatch(/Ô 1/);
  });
  it("finds free beats and handles whole bars", () => {
    expect(nextFreeBeat(bars[1], 3, 4)).toBe(4);
    expect(nextFreeBeat(textToBars("C, D, E, F", meter)[0], 1, 4)).toBeUndefined();
    expect(insertBar(bars, 0, true, meter, 128).bars).toHaveLength(5);
    expect(deleteBar(bars, 1, meter).bars).toHaveLength(3);
    expect(deleteBar(bars.slice(0, 1), 0, meter).error).toMatch(/at least one/);
    expect(insertBar(bars, 0, false, meter, 4).error).toMatch(/at most/);
  });
});

import { fitLength, loopLengths } from "./loop-length";
import { sectionCapabilities } from "./project";
describe("R18B Loop Length", () => {
  const { project: p, document } = project("global", "simple");
  const capabilities = sectionCapabilities(document.style);
  const total = (sections: StudioProject["sections"]) => describeTimeline(document.style, sections).reduce((sum, entry) => sum + entry.bars, 0);
  it("makes the Timeline exactly 4, 8, 12 and 16 bars and keeps every Section", () => {
    for (const bars of loopLengths) {
      const done = fitLength(describeTimeline(document.style, p.sections), capabilities, bars);
      expect(done.error).toBeUndefined();
      expect(total(done.sections!)).toBe(bars);
      expect(done.sections!.map(section => section.type)).toEqual(p.sections.map(section => section.type));
      expect(done.sections!.map(section => section.id)).toEqual(p.sections.map(section => section.id));
    }
    expect(fitLength(describeTimeline(document.style, p.sections), capabilities, 12).sections!.filter(s => s.type.startsWith("main")).map(s => s.bars)).toEqual([5, 5]);
    expect(fitLength(describeTimeline(document.style, p.sections), capabilities, 16).sections!.filter(s => s.type.startsWith("main")).map(s => s.bars)).toEqual([7, 7]);
  });
  it("never changes the chords, and says why it cannot when it would have to remove something", () => {
    const done = fitLength(describeTimeline(document.style, p.sections), capabilities, 4);
    expect(done.sections!.map(section => section.progression)).toEqual(p.sections.map(section => section.progression));
    const long = fitLength(describeTimeline(document.style, p.sections), capabilities, 2);
    expect(long.error).toMatch(/too short/);
  });
  it("copes with a Main that repeats", () => {
    const sections = p.sections.map((section, at) => at === 0 ? { ...section, repeat: 2, bars: 2 } : section);
    const done = fitLength(describeTimeline(document.style, sections), capabilities, 12);
    expect(done.error).toBeUndefined();
    expect(total(done.sections!)).toBe(12);
  });
});
