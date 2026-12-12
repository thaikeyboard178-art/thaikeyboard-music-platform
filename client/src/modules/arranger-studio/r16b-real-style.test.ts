import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createCoreSoundPack } from "./core-sound-library";
import { autoProcess } from "./style-import-lab/auto-style";
import { emptyMappingRegistry } from "./style-import-lab/mapping-registry";
import { describeSffTracks, compileSffStyle, timbreGroupsOfProgram, type SffSource } from "./sff-style";

/**
 * R16B · Optional acceptance on a REAL local style file (never in the repository). R16B_STYLE_FILE = absolute path of one .sty/.prs,
 * R16B_REPORT_OUT = JSON report. Reports, per track, the source voice (bank/program) → the instrument the automatic mapping chose.
 */
const file = process.env.R16B_STYLE_FILE;
const here = dirname(fileURLToPath(import.meta.url));
function parse(path: string): SffSource {
  const script = join(here, "tools", "sff-lab-import.py");
  const code = `import sys, runpy; sys.path.insert(0, ${JSON.stringify(join(here, "tools"))}); sys.argv=[${JSON.stringify(script)}, "--playback-authorized"]; runpy.run_path(${JSON.stringify(script)}, run_name="__main__")`;
  const result = spawnSync("python3", ["-I", "-c", code], { input: readFileSync(path), maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${path}: ${result.stderr.toString()}`);
  return JSON.parse(result.stdout.toString()) as SffSource;
}

describe.skipIf(!file)("R16B · real style file", () => {
  it("maps voices to the right timbre family and plays every available section", () => {
    const pack = createCoreSoundPack(f => f, () => 0);
    const processed = autoProcess(parse(file!), pack, emptyMappingRegistry(), "FunkPopRock");
    const rows = describeSffTracks(processed.source, processed.mapping, pack);
    const tracks = rows.map(row => ({ id: row.id, voice: row.sourceVoice, programs: row.sourcePrograms, family: row.sourceFamily, suggested: row.suggestedInstrumentId,
      chosen: processed.trackEdits[row.id]?.instrumentId ?? row.suggestedInstrumentId, group: (pack.instruments as any)[processed.trackEdits[row.id]?.instrumentId ?? row.suggestedInstrumentId ?? ""]?.group,
      muted: processed.trackEdits[row.id]?.mix?.mute === true }));
    const sections = Object.fromEntries(Object.entries(processed.availability).map(([id, value]) => [id, { ...value, source: processed.mapping[id as keyof typeof processed.mapping] }]));
    const compiled = compileSffStyle(processed.source, { sections: processed.mapping, soundPack: pack, title: "r16b", tracks: Object.fromEntries(rows.map(row =>
      [row.id, { instrumentId: processed.trackEdits[row.id]?.instrumentId ?? row.suggestedInstrumentId ?? undefined, allowOutOfRange: true, allowArticulationFallback: true, allowPartialDrums: true }])) as never });
    const report = { tracks, sections, notices: processed.notices, warnings: compiled.warnings };
    if (process.env.R16B_REPORT_OUT) writeFileSync(process.env.R16B_REPORT_OUT, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 1));
    expect(tracks.some(track => track.muted)).toBe(false);
    for (const track of tracks.filter(item => item.group !== "drum-kit")) {
      const program = Number(track.programs[0]?.split("/")[2]);
      expect(timbreGroupsOfProgram(program), `${track.voice} → ${track.chosen}`).toContain(track.group);
    }
    expect(Object.values(processed.availability).every(item => item.ok)).toBe(true);
  });
});
