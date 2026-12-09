import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4179";
const moduleRoot = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const output = resolve(process.argv[2] ?? "dist/arranger-master-auditions");
const browser = await chromium.launch({
  executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const sections = [
  { id: "first-main", type: "main-a", bars: 1 },
  { id: "new-main", type: "main-b", bars: 1 },
  { id: "build", type: "fill-b" },
  { id: "closing", type: "outro" },
];
const keys = { A: "Major", B: "Minor", C: "Seventh-Slash", D: "Altered-Dominant", E: "Mid-bar-Changes" };
const writeJson = (path, value) => writeFile(resolve(output, path), JSON.stringify(value, null, 2) + "\n");

try {
  const folders = ["full-mix", "stems", "fills", "sound-check", "projects", "traces"];
  await Promise.all(folders.map(folder => mkdir(resolve(output, folder), { recursive: true })));
  const page = await browser.newPage();
  await page.goto(origin);
  const kit = await page.evaluate(async root => {
    const [{ acousticPopMaster: style }, { compileArrangement, positionAt, eventTrace },
      { demoProject, progressionFromBars }, { loadSoundBank, requiredInstruments },
      { renderAudition, encodeWav }, { masterSoundPack }] = await Promise.all([
      import(root + "acoustic-pop-master.ts"), import(root + "arrangement.ts"),
      import(root + "demo-projects.ts"), import(root + "sound-bank.ts"), import(root + "audition.ts"),
      import(root + "prototype/sound-pack.ts"),
    ]);
    const base = compileArrangement(style, demoProject("C", "global", false, style));
    const instruments = requiredInstruments(base);
    const bank = await loadSoundBank(new OfflineAudioContext(2, 128, 44100), masterSoundPack, instruments);
    window.masterAudition = { style, compileArrangement, positionAt, eventTrace, demoProject, progressionFromBars, renderAudition, encodeWav, bank };
    return { tracks: style.tracks.map(({ id, label, instrumentId }) => ({ id, label, instrumentId })), instruments, ...bank.stats };
  }, moduleRoot);
  assert(kit.tracks.length >= 6 && kit.instruments.length >= 6);
  const rendered = [];

  async function render(name, { key = "C", mode = "global", solo, layout, fill, annotate = false } = {}) {
    const result = await page.evaluate(async ({ key, mode, solo, layout, fill, annotate }) => {
      const { style, compileArrangement, demoProject, progressionFromBars, renderAudition, encodeWav, positionAt, eventTrace, bank } =
        window.masterAudition;
      const base = demoProject(key, mode, false, style);
      const project = layout ? {
        ...base, sections: layout,
        harmony: fill ? { mode: "global", progression: progressionFromBars([["Cmaj7"]]) } : base.harmony,
      } : base;
      const score = compileArrangement(style, project);
      const mixer = solo ? { ...project.mixer, tracks: Object.fromEntries(style.tracks.map(({ id }) => [
        id, { ...project.mixer.tracks[id], solo: id === solo },
      ])) } : project.mixer;
      const { buffer, peakVoices } = await renderAudition(score, bank, mixer);
      const { bytes, peak } = encodeWav(buffer);
      const pcm = new Uint8Array(bytes);
      const blocks = [];
      for (let i = 0; i < pcm.length; i += 8192) blocks.push(String.fromCharCode(...pcm.subarray(i, i + 8192)));
      const trace = annotate ? {
        ppq: style.ppq, durationTicks: score.durationTicks, harmonyDurationTicks: score.harmonyDurationTicks,
        sections: score.sections, chords: score.chords,
        bars: Array.from({ length: score.durationTicks / score.barTicks }, (_, i) => {
          const { section, bar, harmonyTick, chord } = positionAt(score, i * score.barTicks);
          return { bar, sectionId: section.id, harmonyTick, chord: chord?.rawSymbol ?? null };
        }),
        events: eventTrace(score).map(({ tick, action, event }) => ({
          tick, action, id: event.id, sectionId: event.sectionId, trackId: event.trackId, articulation: event.articulation,
          ...(event.kind === "hit" ? { hit: event.hit } : { midi: event.midi, chord: event.chordSymbol }),
          ...(action === "on" ? { velocity: event.velocity } : {}),
        })),
      } : undefined;
      return { wav: btoa(blocks.join("")), peak, peakVoices, duration: buffer.duration, project, trace };
    }, { key, mode, solo, layout, fill, annotate });
    assert(result.peak > 0.002 && result.peak < 1, `Invalid PCM peak ${result.peak} in ${name}`);
    await writeFile(resolve(output, name), Buffer.from(result.wav, "base64"));
    if (result.trace) {
      await writeJson(`projects/${key}-${mode}.json`, result.project);
      await writeJson(`traces/${key}-${mode}.json`, result.trace);
    }
    rendered.push({ file: name, peak: result.peak, peakVoices: result.peakVoices, duration: result.duration });
    console.log(`${name}  ${result.duration.toFixed(3)}s  peak ${result.peak.toFixed(4)}`);
  }

  for (const [key, title] of Object.entries(keys)) {
    for (const mode of ["global", "section"]) {
      await render(`full-mix/${key}-${title}-${mode}.wav`, { key, mode, annotate: true });
    }
  }
  for (const { id } of kit.tracks) await render(`stems/C-global-${id}.wav`, { solo: id });
  for (const type of ["fill-a", "fill-b"]) {
    await render(`fills/${type}.wav`, { fill: type, layout: [sections[0], { id: "fill", type }, sections[1]] });
  }
  for (const [solo, name] of [["CHD2", "guitar-nylon"], ["RHY2", "shaker-tambourine"], ["PAD", "viola"]]) {
    await render(`sound-check/${name}.wav`, { solo, layout: sections });
  }
  await writeJson("render-report.json", { chromium: await browser.version(), kit, rendered });
} finally {
  await browser.close();
}
