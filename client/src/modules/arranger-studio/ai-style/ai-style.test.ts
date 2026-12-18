import { describe, expect, it } from "vitest";
import type { StudioStyle } from "../model";
import { validateStyle } from "../style";
import type { Playback } from "../style-library/document";
import { exportMidi, inspectMidi } from "../studio/midi-export";
import { upgradeToSingleHarmony } from "../studio/harmony-upgrade";
import { compileProject, createProject, readProject, storedProject, switchStyle, textToBars, type StudioProject } from "../studio/project";
import { resolveVariant, withStyle } from "./apply";
import { analyzeStyle } from "./analysis";
import { composeVariant } from "./composer";
import { musicalChecks } from "./musical-checks";
import { acceptanceFixtures, funkPopRockFixture } from "./fixtures";
import { applyProposal, checkProposal, creativityLevels, type Creativity, type StyleVariantProposal } from "./proposal";
import { buildVariant, generateVariant, generateVariantSync, localProvider, measureVariant, type VariantProvider } from "./variant";

const now = "2026-12-12T00:00:00.000Z";
const playback = (style: StudioStyle): Playback => ({
  meta: { name: style.title, meter: style.meter, defaultTempoBpm: style.defaultTempoBpm } as unknown as Playback["meta"],
  style, mixer: { masterGainDb: -9, tracks: {} }, defaultChords: "C | Am | F | G",
});
const choice = (style: StudioStyle) => ({ styleId: style.id, revision: 1, categoryName: "Thử", document: playback(style) });
const keyOf = (style: StudioStyle) => JSON.stringify(Object.entries(style.sections).map(([type, s]) => [type, s!.events.map(e => [e.trackId, e.tick, e.durationTicks, e.velocity, (e as { kind: string }).kind])]));
const progressions = ["C | Am | F | G", "Dm7 | G7 | Cmaj7 | A7", "Em | C | G | D/F#", "Bb | Gm | Eb | F7"];

describe.each(acceptanceFixtures)("R16 · $group", ({ style }) => {
  const analysis = analyzeStyle(style);

  it("the fixture is a valid Style and the analysis finds its roles", () => {
    validateStyle(style);
    expect(analysis.tracks.length).toBe(style.tracks.length);
    expect(analysis.tracks.some(t => t.role === "drums")).toBe(true);
    expect(analysis.tracks.some(t => t.role === "bass")).toBe(true);
  });

  for (const level of creativityLevels) {
    it(`${level}: keeps tempo, meter, tracks, instruments, sections and mixer; passes validateStyle`, () => {
      const { style: variant } = generateVariantSync(style, { level, seed: 11 });
      validateStyle(variant);
      expect(variant.defaultTempoBpm).toBe(style.defaultTempoBpm);
      expect(variant.meter).toEqual(style.meter);
      expect(variant.tracks).toEqual(style.tracks);
      expect(variant.soundPack).toEqual(style.soundPack);
      expect(Object.keys(variant.sections)).toEqual(Object.keys(style.sections));
      for (const [type, section] of Object.entries(style.sections)) {
        expect(variant.sections[type as keyof typeof variant.sections]!.patternBars).toBe(section!.patternBars);
      }
      expect(variant.id).not.toBe(style.id);
    });
  }

  it("is deterministic for the same seed and different across seeds; the original is never changed", () => {
    const before = keyOf(style);
    const a = generateVariantSync(style, { level: "medium", seed: 5 });
    const b = generateVariantSync(style, { level: "medium", seed: 5 });
    const c = generateVariantSync(style, { level: "medium", seed: 6 });
    expect(JSON.stringify(a.proposal)).toBe(JSON.stringify(b.proposal));
    expect(JSON.stringify(a.proposal.sections)).not.toBe(JSON.stringify(c.proposal.sections));
    expect(keyOf(style)).toBe(before);
  });

  it("R16B · is arranged, not shuffled: the variant differs, more so with the level, and every musical check holds", () => {
    const analysis = analyzeStyle(style);
    const rows = (["light", "medium", "high"] as const).map(level => {
      const made = [1, 2, 3, 4].map(seed => generateVariantSync(style, { level, seed }));
      for (const item of made) {
        const failed = musicalChecks(analysis, item.proposal).filter(check => !check.ok);
        expect(failed, `${level}/${item.proposal.seed}: ${failed.map(check => `${check.id}: ${check.detail}`).join(" | ")}`).toEqual([]);
      }
      return made.reduce((sum, item) => sum + item.report.difference, 0) / made.length;
    });
    // the ratio is only a sanity bound (the groove loops, so a musical variant is a modest change); the checks above are the evidence
    expect(rows[0]).toBeGreaterThan(0.005);
    expect(rows[1]).toBeGreaterThan(rows[0]!);
    expect(rows[2]).toBeGreaterThanOrEqual(rows[1]! - 0.01);
    expect(rows[2]).toBeLessThan(0.6);
  });

  it("R16B · every operator the arranger applied is written in the summary", () => {
    const made = generateVariantSync(style, { level: "medium", seed: 2 });
    expect(made.proposal.summary.length).toBeGreaterThan(1);
    expect(made.proposal.summary.join(" ")).toMatch(/kick|snare|stab|bass|ghi-ta|fill|hi-hat/);
    expect(made.proposal.generator.name).toBe("local-arranger");
  });

  it("plays on the current engine with different chord progressions, transpose, tempo, in Global and Section Mode", () => {
    const { style: variant } = generateVariantSync(style, { level: "high", seed: 3 });
    const document = playback(variant);
    for (const text of progressions) {
      for (const transpose of [0, -5, 7]) {
        const project: StudioProject = { ...createProject(choice(variant), now), transposeSemitones: transpose, tempoBpm: style.defaultTempoBpm + 17, globalProgression: textToBars(text, style.meter) };
        const compiled = compileProject(document, project);
        expect(compiled.score.events.length).toBeGreaterThan(0);
        const other = compileProject(playback(style), project);
        expect(compiled.score.totalTicks).toBe(other.score.totalTicks);
      }
    }
    const sectionMode: StudioProject = { ...createProject(choice(variant), now), harmonyMode: "section" };
    // R20M1 (chủ dự án 19/12): an old Section project plays only after it is converted to the one chord sequence
    const compiled = compileProject(document, upgradeToSingleHarmony({ ...sectionMode, sections: sectionMode.sections.map((s, i) => ({ ...s, progression: textToBars(progressions[i % progressions.length]!, style.meter) })) }, document.style));
    expect(compiled.score.events.length).toBeGreaterThan(0);
  });

  it("the same chord progression gives different notes than the original, on the same chords (the harmony adapts)", () => {
    const { style: variant } = generateVariantSync(style, { level: "medium", seed: 2 });
    const project: StudioProject = { ...createProject(choice(variant), now), globalProgression: textToBars("Dm7 | G7 | Cmaj7 | Am7", style.meter) };
    const a = compileProject(playback(style), project).score.events;
    const b = compileProject(playback(variant), project).score.events;
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
    expect(a.length).toBeGreaterThan(0);
  });

  it("exports MIDI from the variant like any Style", () => {
    const { style: variant } = generateVariantSync(style, { level: "medium", seed: 4 });
    const project = createProject(choice(variant), now);
    const compiled = compileProject(playback(variant), project);
    const result = exportMidi({ score: compiled.score, mixer: compiled.project.mixer, title: "variant" });
    const info = inspectMidi(result.bytes);
    expect(info.trackCount).toBeGreaterThan(1);
    expect(result.bytes.length).toBeGreaterThan(200);
  });
});

describe("R16 · proposal validation", () => {
  const style = funkPopRockFixture;
  const analysis = analyzeStyle(style);
  const good = composeVariant(style, { level: "medium", seed: 1 }, analysis);
  const clone = (): StyleVariantProposal => JSON.parse(JSON.stringify(good));

  it("accepts the composer's own proposal", () => { expect(checkProposal(good, analysis)).toEqual([]); });
  it("rejects a proposal made for another base Style", () => {
    const wrong = clone() as { base: { fingerprint: string } }; wrong.base.fingerprint = "other";
    expect(checkProposal(wrong, analysis).join(" ")).toMatch(/phiên bản Style khác/i);
  });
  it("rejects a vocabulary index that does not exist, a tick outside the pattern, a bad velocity and an unknown track", () => {
    const p = clone() as unknown as { sections: Record<string, Record<string, number[][]>> };
    p.sections["main-a"]!.DRM![0]![3] = 999;
    expect(checkProposal(p, analysis).length).toBeGreaterThan(0);
    const q = clone() as unknown as { sections: Record<string, Record<string, number[][]>> };
    q.sections["main-a"]!.BASS![0]![0] = 4 * 4 * 960 + 5;
    expect(checkProposal(q, analysis).length).toBeGreaterThan(0);
    const r = clone() as unknown as { sections: Record<string, Record<string, number[][]>> };
    r.sections["main-a"]!.BASS![0]![2] = 300;
    expect(checkProposal(r, analysis).length).toBeGreaterThan(0);
    const t = clone() as unknown as { sections: Record<string, Record<string, number[][]>> };
    t.sections["main-a"]!.GHOST = [[0, 100, 90, 0]];
    expect(checkProposal(t, analysis).length).toBeGreaterThan(0);
  });
  it("rejects garbage, an emptied track and an overflowing note count; buildVariant throws and applyProposal does not run", () => {
    expect(checkProposal("nope", analysis).length).toBeGreaterThan(0);
    expect(checkProposal({ ...clone(), sections: { "main-a": { BASS: [] } } }, analysis).length).toBeGreaterThan(0);
    const huge = clone() as unknown as { sections: Record<string, Record<string, number[][]>> };
    huge.sections["main-a"]!.DRM = Array.from({ length: 3000 }, (_, i) => [i, 10, 80, 0]);
    expect(checkProposal(huge, analysis).length).toBeGreaterThan(0);
    expect(() => buildVariant(style, { nope: true })).toThrow();
    expect(() => applyProposal(style, { ...clone(), base: { ...clone().base, fingerprint: "x" } })).toThrow();
  });
  it("accepts a proposal from another provider (a model) through the same checks", async () => {
    const provider: VariantProvider = { kind: "remote-model", propose: (s, a, o) => ({ ...localProvider.propose(s, a, o) as StyleVariantProposal, generator: { kind: "remote-model", name: "test-model", version: "0" } }) };
    const made = await generateVariant(style, { level: "light", seed: 9, provider });
    expect(made.proposal.generator.kind).toBe("remote-model");
    const bad: VariantProvider = { kind: "remote-model", propose: () => ({ hello: "world" }) as never };
    await expect(generateVariant(style, { provider: bad })).rejects.toThrow();
  });
  it("measureVariant reports 0 difference for an unchanged proposal", () => {
    expect(measureVariant(analysis, { ...good, sections: {} }).difference).toBe(0);
  });
});

describe("R16 · the variant in a personal project", () => {
  const style = funkPopRockFixture;
  it("is stored compactly, reopens identically and is rebuilt from the pinned base", () => {
    const made = generateVariantSync(style, { level: "high", seed: 21 });
    const project: StudioProject = { ...createProject(choice(style), now), variant: made.proposal };
    const text = JSON.stringify(storedProject(project));
    expect(text.length).toBeLessThan(250_000);
    const reopened = readProject(JSON.parse(text));
    const state = resolveVariant(style, reopened.variant);
    expect(state.status).toBe("active");
    expect(state.status === "active" && keyOf(state.style)).toBe(keyOf(made.style));
    const a = compileProject(withStyle(playback(style), state.status === "active" ? state.style : undefined), reopened);
    const b = compileProject(playback(made.style), reopened);
    expect(JSON.stringify(a.score.events)).toBe(JSON.stringify(b.score.events));
  });
  it("falls back to the original, with a reason, when the base changed or the stored variant is damaged", () => {
    const made = generateVariantSync(style, { level: "medium", seed: 1 });
    const changed: StudioStyle = { ...style, sections: { ...style.sections, "main-a": { ...style.sections["main-a"]!, events: style.sections["main-a"]!.events.slice(1) } } };
    const state = resolveVariant(changed, made.proposal);
    expect(state.status).toBe("invalid");
    expect(resolveVariant(style, undefined).status).toBe("none");
    expect(() => readProject({ ...JSON.parse(JSON.stringify(createProject(choice(style), now))), variant: { format: "x" } })).toThrow(/biến thể/i);
  });
  it("switching to another Style drops the variant; a project with no variant is unchanged", () => {
    const made = generateVariantSync(style, { level: "light", seed: 1 });
    const project: StudioProject = { ...createProject(choice(style), now), variant: made.proposal };
    const other = acceptanceFixtures[2]!.style;
    expect(switchStyle(project, choice(other), now).variant).toBeUndefined();
    expect(switchStyle(project, choice(style), now).variant).toBeDefined();
    expect("variant" in readProject(JSON.parse(JSON.stringify(createProject(choice(style), now))))).toBe(false);
  });
});
