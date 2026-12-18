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
import { compileProject, describePosition, effectiveMixer, loopRange, readProject, storedProject, type StudioProject } from "./project";
import { exportMidi } from "./midi-export";
import { hasSectionHarmony, sectionHarmonyBars, upgradeHistory, upgradeToSingleHarmony } from "./harmony-upgrade";
import { fixtureDocument, fixtureFileName, fixtureText, fixtures, unplayableBefore, type Fixture } from "./harmony-upgrade-fixtures";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "fixtures", "r20m");
const sha = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

function render(project: StudioProject, meter: Fixture["meter"]) {
  const document = fixtureDocument(meter);
  const compiled = compileProject(document, project);
  const midi = exportMidi({ score: compiled.score, mixer: effectiveMixer(document, project, new Set()), title: "fixture", exactLength: true });
  return { document, compiled, events: JSON.stringify(compiled.score.events), chords: JSON.stringify(compiled.score.chords.map(span => [span.startTick, span.endTick, span.chord.rawSymbol])), midi: midi.bytes };
}
const summary = (project: StudioProject, meter: Fixture["meter"]) => {
  const out = render(project, meter);
  return { events: out.compiled.score.events.length, eventsSha: sha(out.events), chordsSha: sha(out.chords), midiSha: sha(out.midi), durationTicks: out.compiled.score.durationTicks };
};
const goldenPath = join(dir, "golden.json");

if (process.env.R20M_WRITE_FIXTURES) {
  describe("write fixtures (once, with the code from before R20M)", () => {
    it("writes", () => {
      mkdirSync(dir, { recursive: true });
      const golden: Record<string, unknown> = {};
      for (const fixture of fixtures) {
        writeFileSync(join(dir, fixtureFileName(fixture.name)), fixtureText(fixture));
        golden[fixture.name] = { what: fixture.what, meter: fixture.meter, ...summary(readProject(JSON.parse(fixtureText(fixture))), fixture.meter) };
      }
      writeFileSync(join(dir, "schema1-multi-chord-bar.tkarranger.json"), fixtureText(fixtures[0]!, 1));
      writeFileSync(goldenPath, JSON.stringify(golden, null, 1) + "\n");
    });
  });
}

const golden = existsSync(goldenPath) ? JSON.parse(readFileSync(goldenPath, "utf8")) as Record<string, ReturnType<typeof summary> & { meter: Fixture["meter"]; what: string }> : {};
const files = existsSync(dir) ? readdirSync(dir).filter(name => name.endsWith(".tkarranger.json")).sort() : [];
const load = (name: string) => readProject(JSON.parse(readFileSync(join(dir, name), "utf8")));

describe("R20M fixtures: every case has a stored Section-mode file and a golden from the old code", () => {
  it("covers every case of the brief", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(15);
    for (const fixture of fixtures) {
      expect(files, fixture.name).toContain(fixtureFileName(fixture.name));
      expect(golden[fixture.name], fixture.name).toBeDefined();
    }
    expect(files).toContain("schema1-multi-chord-bar.tkarranger.json");
  });
});

describe("R20M old Section project → one harmony mode, identical sound", () => {
  for (const fixture of fixtures) {
    it(`${fixture.name} — ${fixture.what}`, () => {
      const legacy = load(fixtureFileName(fixture.name));
      expect(legacy.harmonyMode).toBe("section");
      const before = render(legacy, fixture.meter);
      // the stored golden (made by the code before R20M) still equals what the retained old path compiles now
      const old = summary(legacy, fixture.meter);
      const gold = golden[fixture.name]!;
      expect([old.events, old.eventsSha, old.chordsSha, old.midiSha, old.durationTicks]).toEqual([gold.events, gold.eventsSha, gold.chordsSha, gold.midiSha, gold.durationTicks]);
      const upgraded = upgradeToSingleHarmony(legacy, before.document.style);
      expect(upgraded.harmonyMode).toBe("global");
      expect(upgraded.sections.every(section => section.progression.length === 0 && section.continuousHarmony === undefined)).toBe(true);
      const after = render(upgraded, fixture.meter);
      // event by event: track, tick, length, pitch, velocity, section, chord
      expect(JSON.parse(after.events)).toEqual(JSON.parse(before.events));
      expect(after.chords).toBe(before.chords);
      expect(after.compiled.score.durationTicks).toBe(before.compiled.score.durationTicks);
      expect(Buffer.from(after.midi).equals(Buffer.from(before.midi))).toBe(true);
      expect(sha(after.midi)).toBe(golden[fixture.name]!.midiSha);
      expect(sha(after.events)).toBe(golden[fixture.name]!.eventsSha);
      // what the person sees and loops
      expect(loopRange(after.compiled, upgraded.loop)).toEqual(loopRange(before.compiled, legacy.loop));
      for (let tick = 0; tick < before.compiled.score.durationTicks; tick += before.compiled.score.beatTicks) {
        const a = describePosition(after.compiled, tick, upgraded.transposeSemitones);
        const b = describePosition(before.compiled, tick, legacy.transposeSemitones);
        expect({ chord: a.chord, sectionId: a.sectionId, bar: a.bar, beat: a.beat }, `tick ${tick}`).toEqual({ chord: b.chord, sectionId: b.sectionId, bar: b.bar, beat: b.beat });
      }
      // the sequence is as long as the harmonic part of the song
      if (after.compiled.score.harmonyDurationTicks > 0) expect(upgraded.globalProgression.length * after.compiled.score.barTicks).toBe(after.compiled.score.harmonyDurationTicks);
      // upgrading again changes nothing; saving and reading the new file sounds the same
      expect(upgradeToSingleHarmony(upgraded, before.document.style)).toBe(upgraded);
      const reread = readProject(JSON.parse(JSON.stringify(storedProject(upgraded))));
      expect(sha(render(reread, fixture.meter).midi)).toBe(golden[fixture.name]!.midiSha);
      expect(JSON.stringify(storedProject(upgraded))).toContain("\"harmonyMode\":\"global\"");
      // the pure function does not touch its input
      expect(legacy.harmonyMode).toBe("section");
    });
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
    expect(() => compileProject(document, project)).toThrow(/Chưa có ô hợp âm/);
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

  it("a sequence longer than the limit is shortened to its repeating part; one that cannot be shortened stays as it was", () => {
    const style = fixtureDocument().style;
    const base = load(fixtureFileName("multi-chord-bar"));
    const section = (id: string) => ({ id, type: "main-a" as const, bars: 64, repeat: 16, progression: base.sections[0]!.progression.slice(0, 4) });
    const big = { ...base, sections: [section("x"), section("y")] };
    const up = upgradeToSingleHarmony(big, style);
    expect(up.harmonyMode).toBe("global");
    expect(up.globalProgression.length).toBe(4);
    expect(sectionHarmonyBars(big, style)).toHaveLength(2048);
    const names = ["C", "D", "E", "F", "G", "A", "B", "Cm", "Dm", "Em", "Fm", "Gm", "Am", "Bm", "C7", "D7", "E7"];
    const odd = { ...base, sections: names.map((symbol, at) => ({ id: `s${at}`, type: "main-a" as const, bars: 64, repeat: 1, progression: [{ chords: [{ symbol, position: 1 }] }] })) };
    expect(sectionHarmonyBars(odd, style)).toHaveLength(1088);
    expect(upgradeToSingleHarmony(odd, style).harmonyMode).toBe("section");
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
