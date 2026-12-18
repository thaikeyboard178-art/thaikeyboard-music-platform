/**
 * MT-05V2.R20M · decision of the project owner, 19/12: ONE harmony mode (replaces "Global Chords by default + Section Chords").
 * Every old Section project must open as one chord sequence for the whole song and sound EXACTLY as before.
 * The fixtures are stored files (fixtures/r20m/*.tkarranger.json); golden.json holds what the code of 20d6244 (before R20M) compiled
 * from each of them: digest of every event, digest of the chord spans and the exported MIDI bytes.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compileProject, describePosition, describeTimeline, effectiveMixer, loopRange, maxBarsInProgression, readProject, storedProject, textToBars, type StudioProject } from "./project";
import { barSources, chordBlocks, putChord } from "./chord-lane";
import { exportMidi } from "./midi-export";
import { harmonyTooLong, hasSectionHarmony, historyTooLong, sectionHarmonyBars, upgradeHistory, upgradeToSingleHarmony } from "./harmony-upgrade";
import { allFixtures as fixtures, fixtureDocument, fixtureFileName, fixtureText, hashOnly, unplayableBefore, type Fixture } from "./harmony-upgrade-fixtures";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "fixtures", "r20m");
const sha = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

function render(project: StudioProject, meter: Fixture["meter"]) {
  const document = fixtureDocument(meter);
  const compiled = compileProject(document, project);
  const midi = exportMidi({ score: compiled.score, mixer: effectiveMixer(document, project, new Set()), title: "fixture", exactLength: true });
  return { document, compiled, events: JSON.stringify(compiled.score.events), chords: JSON.stringify(compiled.score.chords.map(span => [span.startTick, span.endTick, span.chord.rawSymbol])), midi: midi.bytes };
}
/** Everything the OLD Section path made of a project, as hashes, and (for small projects) as the full lists so a difference can be named. */
function positionsOf(compiled: ReturnType<typeof render>["compiled"], transpose: number, step: number) {
  const out: unknown[] = [];
  for (let tick = 0; tick < compiled.score.durationTicks; tick += step) {
    const at = describePosition(compiled, tick, transpose);
    out.push([at.chord, at.sectionId, at.bar, at.beat]);
  }
  return out;
}
const summary = (project: StudioProject, meter: Fixture["meter"], name = "", out = render(project, meter)) => {
  const positions = positionsOf(out.compiled, project.transposeSemitones, out.compiled.score.beatTicks);
  const small = !hashOnly.has(name);
  return { events: out.compiled.score.events.length, eventsSha: sha(out.events), chordsSha: sha(out.chords), midiSha: sha(out.midi), positionsSha: sha(JSON.stringify(positions)),
    loop: loopRange(out.compiled, project.loop) ?? null, durationTicks: out.compiled.score.durationTicks,
    ...(small ? { eventList: JSON.parse(out.events) as unknown[], chordList: JSON.parse(out.chords) as unknown[], midiBase64: Buffer.from(out.midi).toString("base64") } : {}) };
};
const goldenPath = join(dir, "golden.json");

if (process.env.R20M_WRITE_FIXTURES) {
  describe("write fixtures (once, with the code from before R20M)", () => {
    it("writes", () => {
      mkdirSync(dir, { recursive: true });
      const golden: Record<string, unknown> = {};
      for (const fixture of fixtures) {
        writeFileSync(join(dir, fixtureFileName(fixture.name)), fixtureText(fixture));
        golden[fixture.name] = { what: fixture.what, meter: fixture.meter, ...summary(readProject(JSON.parse(fixtureText(fixture))), fixture.meter, fixture.name) };
      }
      writeFileSync(join(dir, "schema1-multi-chord-bar.tkarranger.json"), fixtureText(fixtures[0]!, 1));
      writeFileSync(goldenPath, JSON.stringify(golden, null, 1) + "\n");
    });
  });
}

/** The old Section mode can no longer be compiled: a project that still keeps chords per Section is refused, never played from other chords than it shows. */
function compileSectionRefused(project: StudioProject, meter: Fixture["meter"]) {
  try { compileProject(fixtureDocument(meter), project); return false; } catch (error) { return /theo từng đoạn/.test(String(error)); }
}

/**
 * R20M1 · ONE harmony source: for EVERY unit (beat) of EVERY harmonic bar, the chord the Chord Track block shows (chord-lane, the same
 * data the popup, Quick Entry and Transport read) is the chord the compiler plays (the chord span of the compiled score at that tick).
 */
function expectDisplayIsPlay(project: StudioProject, compiled: ReturnType<typeof render>["compiled"], meter: Fixture["meter"]) {
  const style = fixtureDocument(meter).style;
  const sources = barSources(describeTimeline(style, project.sections), project);
  const units = meter[0];
  const blocks = chordBlocks(sources, project, units);
  const spans = compiled.score.chords;
  const unitTicks = compiled.score.beatTicks;
  let block = 0;
  let span = 0;
  let checked = 0;
  for (const source of sources) {
    if (!source.harmonic) continue;
    for (let unit = 0; unit < units; unit += 1) {
      const at = (source.bar - 1) * units + unit;
      while (blocks[block] && blocks[block]!.endUnit <= at) block += 1;
      const shown = blocks[block] && blocks[block]!.startUnit <= at ? blocks[block]!.symbol : undefined;
      const tick = at * unitTicks;
      while (spans[span] && spans[span]!.endTick <= tick) span += 1;
      const played = spans[span] && spans[span]!.startTick <= tick ? spans[span]!.chord.rawSymbol : undefined;
      if (shown !== played) throw new Error(`bar ${source.bar} unit ${unit + 1}: the Chord Track shows ${shown} but the compiler plays ${played}`);
      checked += 1;
    }
  }
  expect(checked).toBe(sources.filter(source => source.harmonic).length * units);
}

const golden = existsSync(goldenPath) ? JSON.parse(readFileSync(goldenPath, "utf8")) as Record<string, ReturnType<typeof summary> & { meter: Fixture["meter"]; what: string }> : {};
const files = existsSync(dir) ? readdirSync(dir).filter(name => name.endsWith(".tkarranger.json")).sort() : [];
const load = (name: string) => readProject(JSON.parse(readFileSync(join(dir, name), "utf8")));

describe("R20M fixtures: every case has a stored Section-mode file and a golden from the old code", () => {
  it("covers every case of the brief", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(18);
    for (const fixture of fixtures) {
      expect(files, fixture.name).toContain(fixtureFileName(fixture.name));
      expect(golden[fixture.name], fixture.name).toBeDefined();
    }
    expect(files).toContain("schema1-multi-chord-bar.tkarranger.json");
  });
});

describe("R20M old Section project → one harmony mode, identical sound", () => {
  for (const fixture of fixtures) {
    // The longest song takes about five minutes to compile and compare with the old code's result. It runs when R20M1_FULL=1 (logged in the Audit);
    // every other run checks its conversion without compiling (next test).
    const heavy = hashOnly.has(fixture.name) && !process.env.R20M1_FULL;
    if (heavy) {
      it(`${fixture.name} — conversion only (set R20M1_FULL=1 to compile and compare with the old code's result)`, () => {
        const legacy = load(fixtureFileName(fixture.name));
        const upgraded = upgradeToSingleHarmony(legacy, fixtureDocument(fixture.meter).style);
        expect(upgraded.harmonyMode).toBe("global");
        expect(upgraded.globalProgression).toHaveLength(maxBarsInProgression);
        expect(harmonyTooLong(upgraded)).toBe(false);
        const loops = ["C | F | G | Am", "Dm | G7 | Em | Am", "F | C/E | Dm | G", "Am | E7 | F | G"].map(text => textToBars(text, { numerator: 4, denominator: 4 }));
        expect(upgraded.globalProgression.every((bar, at) => JSON.stringify(bar) === JSON.stringify(loops[Math.floor(at / 1024) % 4]![at % 4]))).toBe(true);
        expect(compileSectionRefused(legacy, fixture.meter)).toBe(true);
      });
      continue;
    }
    it(`${fixture.name} — ${fixture.what}`, () => {
      const legacy = load(fixtureFileName(fixture.name));
      expect(legacy.harmonyMode).toBe("section");
      // BEFORE = what the old code (the Section path of 20d6244) made of this stored file, kept in golden.json
      const gold = golden[fixture.name]!;
      const upgraded = upgradeToSingleHarmony(legacy, fixtureDocument(fixture.meter).style);
      expect(upgraded.harmonyMode).toBe("global");
      expect(upgraded.sections.every(section => section.progression.length === 0 && section.continuousHarmony === undefined)).toBe(true);
      expect(harmonyTooLong(upgraded)).toBe(false);
      const after = render(upgraded, fixture.meter);
      const now = summary(upgraded, fixture.meter, fixture.name, after);
      // event by event (track, tick, length, pitch, velocity, section, chord) when the old list is kept, always by hash of the whole list
      if (gold.eventList) {
        expect(JSON.parse(after.events)).toEqual(gold.eventList);
        expect(JSON.parse(after.chords)).toEqual(gold.chordList);
        expect(now.midiBase64).toBe(gold.midiBase64);
      }
      expect([now.events, now.eventsSha, now.chordsSha, now.midiSha, now.positionsSha, now.durationTicks]).toEqual([gold.events, gold.eventsSha, gold.chordsSha, gold.midiSha, gold.positionsSha, gold.durationTicks]);
      expect(now.loop).toEqual(gold.loop);
      // the sequence is as long as the harmonic part of the song
      if (after.compiled.score.harmonyDurationTicks > 0) expect(upgraded.globalProgression.length * after.compiled.score.barTicks).toBe(after.compiled.score.harmonyDurationTicks);
      // what the person SEES (Chord Track blocks) is what PLAYS at every beat of the song
      expectDisplayIsPlay(upgraded, after.compiled, fixture.meter);
      // the ONLY source of the chords is the project's sequence: the same bars every reader uses
      expect(compileSectionRefused(legacy, fixture.meter)).toBe(true);
      // upgrading again changes nothing; saving and reading the new file sounds the same
      expect(upgradeToSingleHarmony(upgraded, fixtureDocument(fixture.meter).style)).toBe(upgraded);
      const reread = readProject(JSON.parse(JSON.stringify(storedProject(upgraded))));
      expect(sha(render(reread, fixture.meter).midi)).toBe(gold.midiSha);
      expect(JSON.stringify(storedProject(upgraded))).toContain("\"harmonyMode\":\"global\"");
      // the pure function does not touch its input
      expect(legacy.harmonyMode).toBe("section");
      // change ONE chord in the middle of the song → Save → open again: shown = played, and only that bar changed
      {
        const middle = Math.floor(upgraded.globalProgression.length / 2);
        const edited = putChord(upgraded.globalProgression, middle, 1, "Em7", after.compiled.score.barTicks ? { numerator: fixture.meter[0], denominator: fixture.meter[1] } : { numerator: 4, denominator: 4 });
        expect(edited.error).toBeUndefined();
        const changed = readProject(JSON.parse(JSON.stringify(storedProject({ ...upgraded, globalProgression: edited.bars! }))));
        const again = render(changed, fixture.meter);
        expectDisplayIsPlay(changed, again.compiled, fixture.meter);
        expect(again.compiled.score.chords.some(span => span.chord.rawSymbol === "Em7")).toBe(true);
        expect(again.compiled.score.durationTicks).toBe(after.compiled.score.durationTicks);
      }
    }, hashOnly.has(fixture.name) ? 3_000_000 : undefined);
  }

  it("a file of schema 1 (R17 and earlier) in Section mode converts the same way", () => {
    const legacy = load("schema1-multi-chord-bar.tkarranger.json");
    const fixture = fixtures[0]!;
    const style = fixtureDocument(fixture.meter).style;
    expect(legacy.harmonyMode).toBe("section");
    const after = render(upgradeToSingleHarmony(legacy, style), fixture.meter);
    expect(sha(after.midi)).toBe(golden[fixture.name]!.midiSha);
  });

  it("a project already in the single mode is returned as it is (same object): nothing changes", () => {
    const style = fixtureDocument().style;
    const global = { ...load(fixtureFileName("multi-chord-bar")), harmonyMode: "global" as const };
    expect(upgradeToSingleHarmony(global, style)).toBe(global);
    expect(hasSectionHarmony(global)).toBe(false);
  });

  it("a project with Sections that have no harmony at all only changes mode and keeps its loop", () => {
    const style = fixtureDocument().style;
    const legacy = { ...load(fixtureFileName("multi-chord-bar")), sections: [{ id: "i", type: "intro" as const, repeat: 1, progression: [] }] };
    const up = upgradeToSingleHarmony(legacy, style);
    expect(up.harmonyMode).toBe("global");
    expect(up.globalProgression).toEqual(legacy.globalProgression);
  });

  it("a Section without chords (an error before, it could not play) takes the window of the old Global loop", () => {
    const { project, meter } = unplayableBefore;
    const document = fixtureDocument(meter);
    // (the old Section path refused this project with "Chưa có ô hợp âm nào"; today the compiler refuses every unconverted Section project)
    expect(() => compileProject(document, project)).toThrow(/theo từng đoạn/);
    const up = upgradeToSingleHarmony(project, document.style);
    expect(up.globalProgression.map(bar => bar.chords[0]!.symbol)).toEqual(["Em", "Am", "Dm", "G", "C", "Am", "F", "G"]);
    expect(() => compileProject(document, up)).not.toThrow();
  });

  it("the undo/redo history is moved step for step, none lost", () => {
    const fixture = fixtures.find(item => item.name === "same-type-twice")!;
    const style = fixtureDocument(fixture.meter).style;
    const a = load(fixtureFileName(fixture.name));
    const b = { ...a, title: "step 2" };
    const c = { ...a, title: "step 3" };
    const history = { past: [a, b], present: c, future: [{ ...a, title: "redo" }] as StudioProject[], gesture: 7 };
    const up = upgradeHistory(history, style);
    expect(up.past).toHaveLength(2);
    expect(up.future).toHaveLength(1);
    expect(up.gesture).toBe(7);
    expect([...up.past, up.present!, ...up.future].every(project => project.harmonyMode === "global")).toBe(true);
    expect([...up.past, up.present!, ...up.future].map(project => project.title)).toEqual([a.title, "step 2", "step 3", "redo"]);
    const plain = { past: [] as StudioProject[], present: { ...a, harmonyMode: "global" as const }, future: [] as StudioProject[] };
    expect(upgradeHistory(plain, style)).toBe(plain);
  });

  it("R20M1: the limit is the longest song the existing limits allow, one constant, and ANY such song converts (nothing is shortened, nothing is given up)", () => {
    expect(maxBarsInProgression).toBe(256 * 64 * 16);
    const style = fixtureDocument().style;
    const base = load(fixtureFileName("multi-chord-bar"));
    const section = (id: string, text: string) => ({ id, type: "main-a" as const, bars: 64, repeat: 16, progression: textToBars(text, { numerator: 4, denominator: 4 }) });
    const big = { ...base, sections: [section("x", "C | F | G | Am"), section("y", "C | F | G | Am")] };
    const up = upgradeToSingleHarmony(big, style);
    expect(up.harmonyMode).toBe("global");
    expect(up.globalProgression).toHaveLength(2048);
    expect(sectionHarmonyBars(big, style)).toHaveLength(2048);
    // 1,088 distinct bars (no cycle at all) also convert, in full
    const names = ["C", "D", "E", "F", "G", "A", "B", "Cm", "Dm", "Em", "Fm", "Gm", "Am", "Bm", "C7", "D7", "E7"];
    const odd = { ...base, sections: names.map((symbol, at) => ({ id: `s${at}`, type: "main-a" as const, bars: 64, repeat: 1, progression: [{ chords: [{ symbol, position: 1 }] }] })) };
    const oddUp = upgradeToSingleHarmony(odd, style);
    expect(oddUp.harmonyMode).toBe("global");
    expect(oddUp.globalProgression).toHaveLength(1088);
    expect(harmonyTooLong(oddUp)).toBe(false);
  });

  it("R20M1: a file with more Sections than the limit is refused by the reader (nothing is opened, nothing can overwrite a stored copy); in memory it is flagged read-only", () => {
    const style = fixtureDocument().style;
    const limit = load(fixtureFileName("limit-exact"));
    expect(limit.sections).toHaveLength(256);
    const text = JSON.parse(readFileSync(join(dir, fixtureFileName("limit-exact")), "utf8"));
    text.sections.push({ ...text.sections[0], id: "one-too-many" });
    expect(() => readProject(text)).toThrow();
    const tooMany = { ...limit, sections: [...limit.sections, { ...limit.sections[0]!, id: "one-too-many" }] };
    const up = upgradeToSingleHarmony(tooMany, style);
    expect(up.harmonyMode).toBe("global");
    expect(up.globalProgression).toHaveLength(maxBarsInProgression + 1024);
    expect(harmonyTooLong(up)).toBe(true);
    expect(historyTooLong({ past: [limit], present: up, future: [] })).toBe(true);
    expect(historyTooLong({ past: [], present: upgradeToSingleHarmony(limit, style), future: [] })).toBe(false);
  });

  it("R20M1: a project that still keeps chords per Section is refused by the compiler: no second source of chords", () => {
    const legacy = load(fixtureFileName("multi-chord-bar"));
    expect(() => compileProject(fixtureDocument(), legacy)).toThrow(/theo từng đoạn/);
  });
});

describe("R20M no way in the app makes a Section-mode project any more", () => {
  it("only the reader of old data and the old engine path mention it", () => {
    const allowed = new Set(["project.ts", "harmony-upgrade.ts"]);
    const offenders: string[] = [];
    for (const name of readdirSync(here)) {
      if (!/\.(ts|tsx)$/.test(name) || /\.test\.|fixtures/.test(name) || allowed.has(name)) continue;
      const text = readFileSync(join(here, name), "utf8");
      if (/harmonyMode\s*[:=]\s*["']section["']|mode-section|mode-global|Section Chords|Global Chords|inheritSectionChords/.test(text)) offenders.push(name);
    }
    expect(offenders).toEqual([]);
  });
});
