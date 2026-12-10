import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { voiceCheckAssets } from "./voice-check-assets.mjs";

const [importedFile, assets, output] = process.argv.slice(2);
assert(importedFile && assets && output, "Pass the owned MIDI import JSON, sample directory and output directory");
const { style } = JSON.parse(await readFile(importedFile, "utf8"));
const { pack, routeAssets } = await voiceCheckAssets(assets);
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4179";
const base = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"] });

try {
  const page = await browser.newPage();
  await routeAssets(page);
  await page.goto(origin);
  const result = await page.evaluate(async ({ style, pack, base }) => {
    const [{ compileArrangement }, { renderAudition, encodeWav }, { loadSoundBank, requiredInstruments }, { rootDetuneCents }] = await Promise.all([
      import(base + "arrangement.ts"), import(base + "audition.ts"), import(base + "sound-bank.ts"),
      import(base + "../piano-academy/audio-assets/tuning.ts"),
    ]);
    for (const piano of pack.instruments.piano.samples) piano.detune = rootDetuneCents[piano.rootMidi];
    const sectionType = "main-b";
    const sourceChord = "Cmaj7";
    const mixer = { masterGainDb: -9, tracks: Object.fromEntries(style.tracks.map(track => [track.id, track.defaultMix])) };
    const project = { schemaVersion: 1, id: "owned-midi-audition", revision: 1, title: "Owned MIDI audition",
      style: { id: style.id, revision: style.revision }, tempoBpm: style.defaultTempoBpm, transposeSemitones: 0,
      sections: [{ id: "audition", type: sectionType }], mixer,
      harmony: { mode: "global", progression: { bars: 1, changes: [{ bar: 0, tickInBar: 0, symbol: sourceChord }] } } };
    const score = compileArrangement(style, project);
    const signature = (events, fn) => events.map(e => JSON.stringify(fn(e))).sort().join("\n");
    const fromMidi = signature(style.sections[sectionType].events, e => [e.trackId, e.tick, e.durationTicks, e.velocity, e.hit ?? e.sourceMidi]);
    const compiled = signature(score.events, e => [e.trackId, e.startTick, e.endTick - e.startTick, e.velocity, e.hit ?? e.midi]);
    if (fromMidi !== compiled) throw new Error("The owned fixture no longer matches its MIDI notes under the source chord");
    const bank = await loadSoundBank(new OfflineAudioContext(2, 128, 44100), pack, requiredInstruments(score));
    const { buffer, peakVoices } = await renderAudition(score, bank, mixer);
    const { bytes, peak } = encodeWav(buffer);
    const pcm = new Uint8Array(bytes);
    const blocks = [];
    for (let i = 0; i < pcm.length; i += 8192) blocks.push(String.fromCharCode(...pcm.subarray(i, i + 8192)));
    return { data: btoa(blocks.join("")), report: { tempo: score.tempoBpm, chord: sourceChord, bars: score.durationTicks / score.barTicks,
      sampleRate: buffer.sampleRate, duration: buffer.duration, peak, peakVoices, eventCount: score.events.length,
      trackCount: score.style.tracks.length, tracks: score.style.tracks.map(({ id, instrumentId }) => ({ id, instrumentId })) } };
  }, { style, pack, base });
  assert(result.report.peak > 0.04 && result.report.peak < 1, `Silent or clipped mix: ${result.report.peak}`);
  await mkdir(output, { recursive: true });
  await writeFile(resolve(output, "original-midi-pipeline.wav"), Buffer.from(result.data, "base64"));
  await writeFile(resolve(output, "audition-report.json"), JSON.stringify({ ...result.report, browser: await browser.version() }, null, 2) + "\n");
  console.log(result.report);
} finally {
  await browser.close();
}
