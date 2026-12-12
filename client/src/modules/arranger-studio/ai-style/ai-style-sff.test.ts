import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createCoreSoundPack } from "../core-sound-library";
import { compileSffStyle, suggestSectionMapping, withDerivedSections, type SffSource } from "../sff-style";
import type { Playback } from "../style-library/document";
import { testDocument, testPack } from "../style-library/test-support";
import { toPlaybackDocument } from "../style-library/model";
import { compileProject, createProject, textToBars, type StudioProject } from "../studio/project";
import { validateStyle } from "../style";
import { creativityLevels } from "./proposal";
import { generateVariantSync } from "./variant";
import { analyzeStyle } from "./analysis";
import { musicalChecks } from "./musical-checks";

const now = "2026-12-12T00:00:00.000Z";
const here = dirname(fileURLToPath(import.meta.url));

describe("R16 · Styles that came from a Yamaha-format file (casm-note events with rules)", () => {
  const document = toPlaybackDocument(testDocument({ sections: { "main-a": "Main A", "main-b": "Main B", "fill-a": "Main B", outro: "Main A" } }));
  for (const level of creativityLevels) it(`${level}: the variant of a compiled SFF Style validates and plays on chords the file never had`, () => {
    const made = generateVariantSync(document.style, { level, seed: 17 });
    validateStyle(made.style);
    const variantDocument: Playback = { ...document, style: made.style };
    const choice = { styleId: "sff", revision: 1, categoryName: "T", document: variantDocument };
    for (const text of ["C | Am | F | G", "Dm7 | G7 | Cmaj7 | A7"]) {
      const project: StudioProject = { ...createProject(choice, now), globalProgression: textToBars(text, document.meta.meter), transposeSemitones: 3 };
      expect(compileProject(variantDocument, project).score.events.length).toBeGreaterThan(0);
    }
  });
});

/**
 * Optional, off by default: the same checks on REAL local style files. Set R16_STYLE_DIR to a folder OUTSIDE the repository holding
 * .sty / .prs files and R16_REPORT_OUT to the JSON report to write. No file is read from or copied into the repository.
 */
const dir = process.env.R16_STYLE_DIR;
function parse(path: string): SffSource {
  const script = join(here, "..", "tools", "sff-lab-import.py");
  const code = `import sys, runpy; sys.path.insert(0, ${JSON.stringify(join(here, "..", "tools"))}); sys.argv=[${JSON.stringify(script)}, "--playback-authorized"]; runpy.run_path(${JSON.stringify(script)}, run_name="__main__")`;
  const result = spawnSync("python3", ["-I", "-c", code], { input: readFileSync(path), maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${path}: ${result.stderr.toString()}`);
  return JSON.parse(result.stdout.toString()) as SffSource;
}
describe.skipIf(!dir)("R16 · local real style files", () => {
  it("generates, validates and compiles a variant of every file in R16_STYLE_DIR", () => {
    const pack = createCoreSoundPack(file => file, () => 0);
    const rows = readdirSync(dir!).filter(name => /\.(sty|prs|bcs)$/i.test(name)).sort().map(name => {
      const source = withDerivedSections(parse(join(dir!, name)));
      const { style } = compileSffStyle(source, { sections: suggestSectionMapping(source), soundPack: pack, title: name });
      const row: Record<string, unknown> = { file: name, tracks: style.tracks.length };
      for (const level of creativityLevels) {
        const made = generateVariantSync(style, { level, seed: 5 });
        const failed = musicalChecks(analyzeStyle(style), made.proposal).filter(check => !check.ok);
        expect(failed, `${name} ${level}: ${failed.map(check => `${check.id}: ${check.detail}`).join(" | ")}`).toEqual([]);
        row[level] = { difference: +made.report.difference.toFixed(3), backbeat: +made.report.backbeatKept.toFixed(3), density: +made.report.densityRatio.toFixed(3), lock: +made.report.bassKickLock.toFixed(3), origLock: +made.report.originalBassKickLock.toFixed(3) };
      }
      return row;
    });
    if (process.env.R16_REPORT_OUT) writeFileSync(process.env.R16_REPORT_OUT, JSON.stringify(rows, null, 2));
    console.log(JSON.stringify(rows, null, 1));
    expect(rows.length).toBeGreaterThan(0);
  });
});
