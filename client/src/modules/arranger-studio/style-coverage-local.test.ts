import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "vitest";
import { createCoreSoundPack } from "./core-sound-library";
import * as sff from "./sff-style";
import { measureCoverage } from "./style-coverage-measure";

/**
 * R14 · Coverage report on REAL local style files. Off by default: set R14_STYLE_DIR to a folder OUTSIDE the repository that holds
 * .sty / .prs / .bcs files, and R14_REPORT_OUT to the JSON file to write. No file is read from, or copied into, the repository.
 *   R14_STYLE_DIR=/path/to/styles R14_REPORT_OUT=/tmp/r14.json pnpm exec vitest run client/src/modules/arranger-studio/style-coverage-local.test.ts
 */
const dir = process.env.R14_STYLE_DIR;
const here = dirname(fileURLToPath(import.meta.url));

function parse(path: string): sff.SffSource {
  const script = join(here, "tools", "sff-lab-import.py");
  const code = `import sys, runpy; sys.path.insert(0, ${JSON.stringify(join(here, "tools"))}); sys.argv=[${JSON.stringify(script)}, "--playback-authorized"]; runpy.run_path(${JSON.stringify(script)}, run_name="__main__")`;
  const result = spawnSync("python3", ["-I", "-c", code], { input: readFileSync(path), maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${path}: ${result.stderr.toString()}`);
  return JSON.parse(result.stdout.toString()) as sff.SffSource;
}

describe.skipIf(!dir)("local style coverage report", () => {
  it("measures every file in R14_STYLE_DIR", () => {
    const pack = createCoreSoundPack(file => file, () => 0);
    const rows = readdirSync(dir!).filter(name => /\.(sty|prs|bcs)$/i.test(name)).sort().map(name => {
      const source = parse(join(dir!, name));
      const measure = measureCoverage(source, pack);
      const firstMain = source.sections.find(section => /main/i.test(section.name)) ?? source.sections[0];
      const extended = typeof sff.describeStyleCoverage === "function" ? (() => {
        const mapping = sff.suggestSectionMapping(source);
        const coverage = sff.describeStyleCoverage(source, mapping, { soundPack: pack });
        return { playableFraction: Number(coverage.fraction.toFixed(4)), tracksBlocked: coverage.tracks.filter(track => track.blocked).length,
          drumTracks: coverage.tracks.filter(track => track.kind === "drum").length, problems: coverage.messages.length };
      })() : undefined;
      return { file: name, format: source.format, tempoFromHeader: firstMain?.bpm, meter: firstMain?.meter, sections: source.sections.length, ...measure, extended };
    });
    if (process.env.R14_REPORT_OUT) writeFileSync(process.env.R14_REPORT_OUT, JSON.stringify(rows, null, 2));
    console.log(JSON.stringify(rows, null, 1));
  });
});
