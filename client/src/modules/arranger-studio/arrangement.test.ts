import { describe, expect, it } from "vitest";
import { acousticPop } from "./acoustic-pop";
import { compileArrangement, eventTrace, positionAt, ArrangementError } from "./arrangement";
import { pitchClass } from "./chords";
import { demoProject, progressionFromBars, type MusicCase } from "./demo-projects";
import { PPQ, type Project, type SectionProgression } from "./model";
import { progressionText, readProgressionText } from "./progression-text";

const bar = PPQ * 4;
const score = (key: MusicCase, mode: Project["harmony"]["mode"]) => compileArrangement(acousticPop, demoProject(key, mode));

describe("Acoustic Pop arrangement compiler", () => {
  it("keeps imported octaves at the source chord on tracks with a wide register", () => {
    const style = {
      ...acousticPop,
      tracks: acousticPop.tracks.map(track => track.id === "piano" ? { ...track, range: [24, 72] as const } : track),
      sections: { ...acousticPop.sections, "main-a": { patternBars: 1, events: [
        { kind: "degree" as const, trackId: "piano", degree: "1", sourceMidi: 24, tick: 3, durationTicks: 130, velocity: 53 },
        { kind: "degree" as const, trackId: "piano", degree: "1", sourceMidi: 36, tick: 3, durationTicks: 130, velocity: 90 },
      ] } },
    };
    const project = { ...demoProject("C", "global"), sections: [{ id: "test", type: "main-a" as const }],
      harmony: { mode: "global" as const, progression: progressionFromBars([["Cmaj7"]]) } };
    const source = compileArrangement(style, project);
    expect(source.events).toEqual([
      expect.objectContaining({ midi: 24, startTick: 3, endTick: 133, velocity: 53 }),
      expect.objectContaining({ midi: 36, startTick: 3, endTick: 133, velocity: 90 }),
    ]);
    expect(() => compileArrangement({ ...style, tracks: acousticPop.tracks }, project)).toThrow(/Cao độ gốc/);
  });
  it.each(["A", "B", "C", "D", "E"] as const)("compiles music case %s in both modes from the same five-section style", key => {
    for (const mode of ["global", "section"] as const) {
      const result = score(key, mode);
      expect(result.durationTicks).toBe(13 * bar);
      expect(result.sections.map(section => [section.type, section.bars])).toEqual([
        ["intro", 2], ["main-a", 4], ["fill", 1], ["main-b", 4], ["outro", 2],
      ]);
      expect(new Set(result.events.map(event => event.trackId))).toEqual(new Set(["drums", "piano", "bass"]));
      expect(result.events.every(event => event.startTick < event.endTick && event.endTick <= result.durationTicks)).toBe(true);
      expect(eventTrace(result)).toHaveLength(result.events.length * 2);
    }
  });

  it("continues the absolute Global phase through the fill and resolves Section against its instance", () => {
    const global = score("C", "global");
    expect(positionAt(global, 6 * bar).chord.rawSymbol).toBe("Am7");
    expect(positionAt(global, 7 * bar)).toMatchObject({ section: { id: "chorus" }, chord: { rawSymbol: "F/A" }, bar: 8, beat: 1 });
    expect(positionAt(score("C", "section"), 7 * bar).chord.rawSymbol).toBe("Am7");
    const result = score("E", "global");
    expect(positionAt(result, PPQ * 2 - 1).chord.rawSymbol).toBe("C");
    expect(positionAt(result, PPQ * 2).chord.rawSymbol).toBe("Am7");
  });

  it("keeps exact bar counts when reordering, adding, duplicating and removing sections", () => {
    const base = demoProject("D", "section");
    if (base.harmony.mode !== "section") throw new Error("fixture");
    const changes: SectionProgression = { ...progressionFromBars([["Dm"], ["A7(b9)"]]), fit: "repeat" };
    const result = compileArrangement(acousticPop, {
      ...base,
      sections: [
        { id: "chorus", type: "main-b", bars: 5 }, { id: "fill", type: "fill" },
        { id: "verse-copy", type: "main-a", bars: 3 }, { id: "added-fill", type: "fill" },
        { id: "verse", type: "main-a", bars: 7 },
      ],
      harmony: { mode: "section", progressions: {
        chorus: { ...base.harmony.progressions.chorus, fit: "repeat" },
        fill: base.harmony.progressions.fill, "verse-copy": changes,
        "added-fill": base.harmony.progressions.fill, verse: changes,
      } },
    });
    expect(result.sections.map(section => [section.id, section.startTick / bar, section.endTick / bar])).toEqual([
      ["chorus", 0, 5], ["fill", 5, 6], ["verse-copy", 6, 9], ["added-fill", 9, 10], ["verse", 10, 17],
    ]);
    expect(positionAt(result, 8 * bar).chord.rawSymbol).toBe("Dm");
    expect(result.events.some(event => event.sectionId === "chorus" && event.startTick === 4 * bar)).toBe(true);
  });

  it("revoices a held outro when its last chord changes late in the bar", () => {
    const base = demoProject("A", "section");
    const result = compileArrangement(acousticPop, {
      ...base, sections: [{ id: "outro", type: "outro" }],
      harmony: { mode: "section", progressions: { outro: {
        bars: 2, fit: "exact", changes: [{ bar: 0, tickInBar: 0, symbol: "C" }, { bar: 1, tickInBar: 2880, symbol: "F#m" }],
      } } },
    });
    const change = bar + 2880;
    const pitches = result.events.flatMap(event => event.kind === "note" && event.trackId === "piano" && event.endTick === result.durationTicks ? [pitchClass(event.midi)] : []);
    expect(new Set(pitches)).toEqual(new Set([6, 9, 1]));
    expect(result.events.some(event => event.kind === "note" && event.startTick === change)).toBe(true);
    expect(result.events.some(event => event.kind === "note" && pitchClass(event.midi) === 0 && event.endTick === change)).toBe(true);
  });

  it("transposes slash bass and piano while preserving percussion events", () => {
    const project = demoProject("C", "global");
    const original = compileArrangement(acousticPop, project);
    const moved = compileArrangement(acousticPop, { ...project, transposeSemitones: 2 });
    const hitSignature = (result: typeof original) => result.events.flatMap(e => e.kind === "hit" ? [[e.startTick, e.endTick, e.hit, e.velocity]] : []);
    expect(hitSignature(moved)).toEqual(hitSignature(original));
    expect(positionAt(moved, 7 * bar).chord).toMatchObject({ rawSymbol: "F/A", symbol: "G/B" });
    const bass = moved.events.find(e => e.kind === "note" && e.trackId === "bass" && e.startTick === 7 * bar);
    expect(bass?.kind === "note" && pitchClass(bass.midi)).toBe(11);
  });

  it("reports unsupported harmony at its original bar and beat and never substitutes a chord", () => {
    const project = demoProject("E", "global");
    try {
      compileArrangement(acousticPop, { ...project, harmony: { mode: "global", progression: readProgressionText("Cm | G7, Calt@3", bar) } });
      throw new Error("Expected an error");
    } catch (error) {
      expect(error).toBeInstanceOf(ArrangementError);
      expect(error).toMatchObject({ location: { bar: 2, beat: 3, symbol: "Calt" } });
    }
  });

  it("composes Main B with new rhythmic attacks and voicing, not only velocity", () => {
    const signature = (type: "main-a" | "main-b") => acousticPop.sections[type].events.map(e => [e.trackId, e.kind, e.tick, e.durationTicks]);
    expect(signature("main-b").length).toBeGreaterThan(signature("main-a").length);
    expect(signature("main-b")).not.toEqual(signature("main-a"));
  });

  it("round-trips the editor's positions and preserves the chord spelling", () => {
    const source = readProgressionText("| C, Am7 | Dm7, G7(b9)@3.5 |", bar);
    expect(source.changes.at(-1)).toEqual({ bar: 1, tickInBar: 2400, symbol: "G7(b9)" });
    expect(readProgressionText(progressionText(source), bar)).toEqual(source);
    expect(() => readProgressionText("C || F", bar)).toThrow("Ô 2");
  });
});
