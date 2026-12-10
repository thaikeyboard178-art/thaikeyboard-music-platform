import { describe, expect, it } from "vitest";
import { compileArrangement, type ScoreEvent } from "./arrangement";
import { parseChord, pitchClass } from "./chords";
import { chooseBassNote } from "./harmony";
import { PPQ, type PatternEvent, type Project, type StudioStyle } from "./model";
import { progressionText, readProgressionText } from "./progression-text";

// MT-05V2.R02 regression tests. They describe the required behaviour of the two reported defects.
const range = [28, 55] as const;
const base = { trackId: "bass", tick: 0, velocity: 80, durationTicks: 600 } as const;
const rootEvent = { ...base, kind: "bass", choice: "root-or-slash" } as const;
const degree = (label: string, sourceMidi?: number) =>
  ({ ...base, kind: "bass", choice: "degree", degree: label, ...(sourceMidi === undefined ? {} : { sourceMidi }) }) as const;
const lead = { ...base, kind: "bass", choice: "lead-to-next-bass" } as const;
const pc = (midi: number | undefined) => pitchClass(midi!);
const C = 0, Db = 1, D = 2, Eb = 3, E = 4, F = 5, G = 7, A = 9, B = 11;

describe("BUG-01 slash bass keeps the function of every bass event", () => {
  // [symbol, root event, degree 1, degree 3, degree 5, degree 7 (or undefined)]
  it.each([
    ["C", C, C, E, G, undefined], ["C/E", E, E, E, G, undefined], ["C/G", G, G, E, G, undefined],
    ["Am/C", C, C, C, E, undefined], ["G7/B", B, B, B, D, F], ["Dm7/F", F, F, F, A, C],
    ["C/D", D, D, E, G, undefined], ["C/F#", 6, 6, E, G, undefined],
  ] as const)("%s: root event = slash bass; degree 3, 5 and 7 stay on their chord functions", (symbol, rootPc, d1, d3, d5, d7) => {
    const chord = parseChord(symbol);
    expect(pc(chooseBassNote(rootEvent, chord, range))).toBe(rootPc);
    expect(pc(chooseBassNote(degree("1"), chord, range))).toBe(d1);
    expect(pc(chooseBassNote(degree("3"), chord, range))).toBe(d3);
    expect(pc(chooseBassNote(degree("5"), chord, range))).toBe(d5);
    if (d7 !== undefined) expect(pc(chooseBassNote(degree("7"), chord, range))).toBe(d7);
  });

  it("approaches the next bass note by a semitone, including a slash destination, whatever the current chord is", () => {
    for (const current of ["C", "C/E", "G7/B", "Am/C"]) {
      for (const [next, target] of [["F", F], ["C/E", E], ["G/B", B], ["Dm7/F", F]] as const) {
        const note = chooseBassNote(lead, parseChord(current), range, 40, parseChord(next))!;
        expect(pitchClass(note + 1), `${current} -> ${next}`).toBe(target);
      }
    }
    expect(chooseBassNote(lead, parseChord("C/E"), range)).toBeUndefined();
  });

  it("keeps the source octave for root and degree events and the register inside the instrument range", () => {
    const chord = parseChord("C/E");
    expect(chooseBassNote(degree("1", 52), chord, range)).toBe(52);
    expect(chooseBassNote(degree("1", 40), chord, range)).toBe(40);
    expect(chooseBassNote(degree("5", 31), chord, range)).toBe(31);
    expect(chooseBassNote(degree("5", 43), chord, range)).toBe(43);
    for (const symbol of ["C/E", "C/G", "Am/C", "G7/B", "Dm7/F", "C/D"]) {
      for (const event of [rootEvent, degree("1"), degree("3"), degree("5")]) {
        const note = chooseBassNote(event, parseChord(symbol), range)!;
        expect(note).toBeGreaterThanOrEqual(range[0]);
        expect(note).toBeLessThanOrEqual(range[1]);
      }
    }
  });

  it("does not change unqualified chords", () => {
    const chord = parseChord("C");
    expect(chooseBassNote(rootEvent, chord, range)).toBe(36);
    expect(chooseBassNote(degree("1"), chord, range)).toBe(36);
    expect(chooseBassNote(degree("5"), chord, range)).toBe(43);
    expect(chooseBassNote(lead, chord, range, 40, parseChord("F"))).toBe(40);
  });
});

function makeStyle(meter: { numerator: number; denominator: number }, events: readonly PatternEvent[]): StudioStyle {
  const empty = { patternBars: 1, events: [] };
  return {
    schemaVersion: 2, ppq: PPQ, id: "r02", revision: "1", title: "R02", defaultTempoBpm: 90, meter,
    soundPack: { id: "test", revision: "1" },
    tracks: [{ id: "bass", role: "bass", instrumentId: "shared-sample", range: [28, 55] }],
    sections: { intro: empty, "main-a": { patternBars: 1, events }, "main-b": empty, "fill-a": empty, "fill-b": empty, outro: empty },
  };
}
function project(style: StudioStyle, harmony: Project["harmony"], bars?: number): Project {
  return { id: "p", revision: 1, title: "P", schemaVersion: 1, style, sections: [{ id: "a", type: "main-a", ...(bars ? { bars } : {}) }],
    transposeSemitones: 0, tempoBpm: 90, harmony, mixer: { masterGainDb: -8, tracks: {} } };
}
const unit = (meter: { denominator: number }) => PPQ * 4 / meter.denominator;
const bar = (meter: { numerator: number; denominator: number }) => meter.numerator * unit(meter);
const notes = (events: readonly ScoreEvent[]) => events.flatMap(e => e.kind === "note" ? [e] : []);
const bassLine = (at: number): PatternEvent[] => [
  { ...base, tick: at * 0, kind: "bass", choice: "root-or-slash", durationTicks: 900, velocity: 90 },
  { ...base, tick: 960, kind: "bass", choice: "degree", degree: "5", durationTicks: 700, velocity: 71 },
  { ...base, tick: 1920, kind: "bass", choice: "degree", degree: "3", durationTicks: 500, velocity: 64 },
  { ...base, tick: 2880, kind: "bass", choice: "lead-to-next-bass", durationTicks: 480, velocity: 77 },
];

describe("BUG-01 compiled bassline: only the root-function event follows the slash", () => {
  const meter = { numerator: 4, denominator: 4 };
  const style = makeStyle(meter, bassLine(0));
  const compile = (text: string) => {
    const progression = readProgressionText(text, bar(meter), unit(meter));
    return notes(compileArrangement(style, project(style, { mode: "global", progression }, progression.bars)).events);
  };

  it("C versus C/E: same ticks, durations and velocities; degree 5, degree 3 and approach keep their function", () => {
    const plain = compile("C | F");
    const slash = compile("C/E | F");
    expect(slash.map(e => [e.startTick, e.endTick, e.velocity])).toEqual(plain.map(e => [e.startTick, e.endTick, e.velocity]));
    expect(slash).toHaveLength(plain.length);
    expect(plain.slice(0, 4).map(e => pc(e.midi))).toEqual([C, G, E, E]);
    // root -> E, degree 5 -> G, degree 3 -> E, approach to the F of the next bar -> E (semitone below F)
    expect(slash.slice(0, 4).map(e => pc(e.midi))).toEqual([E, G, E, E]);
    expect(slash.slice(0, 4).map(e => e.chordSymbol)).toEqual(Array(4).fill("C/E"));
  });

  it("C/G keeps G as bass root but the third and approach stay functional; the line is not one repeated note", () => {
    const line = compile("C/G | C").slice(0, 4);
    expect(line.map(e => pc(e.midi))).toEqual([G, G, E, B]);
    expect(new Set(line.map(e => e.midi)).size).toBeGreaterThan(1);
  });

  it("a chord change in the middle of the bar switches the slash bass at that tick", () => {
    const line = compile("C/E, G/B@2 | Am/C").slice(0, 4);
    // root -> E (slash), degree 5 of G/B -> D, degree 3 of G/B -> B, approach to the C bass of Am/C -> B
    expect(line.map(e => [e.startTick, pc(e.midi)])).toEqual([[0, E], [960, D], [1920, B], [2880, B]]);
  });

  it("a chain of slash chords keeps the semitone approach on the next slash bass", () => {
    const line = compile("C/E | G/B | Am/C | Dm7/F");
    const first = line.filter(e => e.startTick < bar(meter));
    expect(pc(first[0].midi)).toBe(E);
    expect(pitchClass(first[3].midi + 1)).toBe(B); // approach to the G/B bass of bar 2
    const second = line.filter(e => e.startTick >= bar(meter) && e.startTick < 2 * bar(meter));
    expect(pc(second[0].midi)).toBe(B);
    expect(pitchClass(second[3].midi + 1)).toBe(C); // approach to the Am/C bass of bar 3
  });
});

describe("BUG-02 chord position @n counts the unit of the time-signature denominator", () => {
  it.each([
    [{ numerator: 4, denominator: 4 }, 960, 4], [{ numerator: 3, denominator: 4 }, 960, 3], [{ numerator: 2, denominator: 4 }, 960, 2],
    [{ numerator: 3, denominator: 8 }, 480, 3], [{ numerator: 6, denominator: 8 }, 480, 6],
    [{ numerator: 9, denominator: 8 }, 480, 9], [{ numerator: 12, denominator: 8 }, 480, 12],
  ] as const)("%j has %i positions of %i ticks", (meter, ticks, positions) => {
    expect(unit(meter)).toBe(ticks);
    for (let n = 1; n <= positions; n++) {
      const read = readProgressionText(n === 1 ? "C" : `C, G@${n}`, bar(meter), unit(meter));
      expect(read.changes.at(-1)!.tickInBar).toBe((n - 1) * ticks);
    }
    expect(() => readProgressionText(`C, G@${positions + 1}`, bar(meter), unit(meter))).toThrow(/vị trí/);
    expect(() => readProgressionText("C, G@0", bar(meter), unit(meter))).toThrow(/vị trí/);
  });

  it("6/8: `C, G@4` changes at tick 1440, not at the fourth quarter note", () => {
    const read = readProgressionText("C, G@4", 2880, 480);
    expect(read.changes).toEqual([{ bar: 0, tickInBar: 0, symbol: "C" }, { bar: 0, tickInBar: 1440, symbol: "G" }]);
  });

  it("writes the same text back for every denominator and keeps fractional positions", () => {
    for (const [meter, text] of [[{ numerator: 6, denominator: 8 }, "C, G@4 | Am, F@2.5"], [{ numerator: 9, denominator: 8 }, "C, G@4, Am@7"],
      [{ numerator: 4, denominator: 4 }, "C, Dm@2, G@3.5"]] as const) {
      const read = readProgressionText(text, bar(meter), unit(meter));
      expect(progressionText(read, unit(meter))).toBe(text);
    }
  });

  it.each([
    [{ numerator: 6, denominator: 8 }, "C, G@4 | Am", [0, 1440, 2880]],
    [{ numerator: 9, denominator: 8 }, "C, F@4, G@7", [0, 1440, 2880]],
  ] as const)("compiles %j in Global and Section mode on the same tick, with matching labels", (meter, text, ticks) => {
    const style = makeStyle(meter, []);
    const progression = readProgressionText(text, bar(meter), unit(meter));
    const global = compileArrangement(style, project(style, { mode: "global", progression }, progression.bars));
    const section = compileArrangement(style, project(style, { mode: "section", progressions: { a: { ...progression, fit: "exact" } } }, progression.bars));
    for (const score of [global, section]) {
      expect(score.beatTicks).toBe(480);
      expect(score.barTicks).toBe(bar(meter));
      expect(score.chords.map(c => c.startTick)).toEqual([...ticks]);
    }
    expect(section.chords.map(c => c.chord.symbol)).toEqual(global.chords.map(c => c.chord.symbol));
  });

  it("an out-of-range project position reports the position in the denominator unit", () => {
    const meter = { numerator: 6, denominator: 8 };
    const style = makeStyle(meter, []);
    const bad = { bars: 1, changes: [{ bar: 0, tickInBar: 0, symbol: "C" }, { bar: 0, tickInBar: 2880, symbol: "G" }] };
    expect(() => compileArrangement(style, project(style, { mode: "global", progression: bad }))).toThrow(/vị trí/);
  });
});

describe("saved Style configurations: version 1 counted @n in quarter notes", () => {
  it("converts a version 1 6/8 text to the denominator unit and refuses text that does not fit", async () => {
    const { convertLegacyProgressionText } = await import("./progression-text");
    // old @3 = third quarter note = tick 1920 -> 5th eighth note in 6/8
    expect(convertLegacyProgressionText("C, G@3", 2880, 480)).toBe("C, G@5");
    expect(readProgressionText(convertLegacyProgressionText("C, G@3", 2880, 480), 2880, 480).changes[1].tickInBar).toBe(1920);
    expect(convertLegacyProgressionText("C, G@2 | Am", 4320, 480)).toBe("C, G@3 | Am");
    expect(convertLegacyProgressionText("C, G@3", 3840, 960)).toBe("C, G@3");
    expect(() => convertLegacyProgressionText("C, G@4", 2880, 480)).toThrow(/vị trí/);
  });

  it("reads versions 1 and 2 and keeps the stored version", async () => {
    const { parseStyleConfiguration } = await import("./style-import-lab/mapping-registry");
    const hash = "a".repeat(64);
    const setup = { sourceSha256: hash, sections: { "main-a": "Verse" }, tracks: {}, masterGainDb: -9, chords: "C, G@3" };
    expect(parseStyleConfiguration({ schemaVersion: 1, ...setup }).schemaVersion).toBe(1);
    expect(parseStyleConfiguration({ schemaVersion: 2, ...setup }).schemaVersion).toBe(2);
    expect(() => parseStyleConfiguration({ schemaVersion: 3, ...setup })).toThrow(/Phiên bản/);
  });
});
