import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4179";
const root = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const [assetDirectory, destination] = process.argv.slice(2);
assert(assetDirectory && destination, "Pass the prepared voice-check assets and output directory");
const pack = JSON.parse(await readFile(new URL("../style-authoring/voice-check/sample-pack.json", import.meta.url), "utf8"));
const assets = new Map();
for (const [file, { sha256 }] of Object.entries(pack.provenance)) {
  assert(/^[\w.-]+\.(wav|mp3)$/.test(file), `Invalid audio filename: ${file}`);
  const filePath = resolve(assetDirectory, file);
  assert.equal(createHash("sha256").update(await readFile(filePath)).digest("hex"), sha256, file);
  assets.set(file, filePath);
}
for (const instrument of Object.values(pack.instruments)) {
  for (const sample of instrument.samples) {
    assert(assets.has(sample.file), `Sample has no provenance: ${sample.file}`);
    sample.url = `/voice-check-assets/${sample.file}`;
  }
}

const PPQ = 960;
const hit = (startTick, name, velocity) => ({ kind: "hit", hit: name, startTick, endTick: startTick + 144, velocity });
const note = (startTick, midi, length, velocity, articulation) => ({ kind: "note", midi, startTick,
  endTick: startTick + length, velocity, articulation, chordSymbol: "" });
const strum = (start, pitches, spacing, gate, velocity) => pitches.map((pitch, index) =>
  note(start + index * spacing, pitch, gate, velocity - 3 * index));

// Newly authored diagnostic gestures with silence between examples. None ingest a style file.
const demos = [
  { voice: "dance", file: "01-dance-kit.wav", gain: -4, bars: 4, events: [
    hit(0, "scratch-a", 116), hit(470, "scratch-b", 105), note(960, 26, 1340, 107, "vinyl"),
    hit(2640, "dance-snare", 80), hit(3000, "dance-snare", 116),
    hit(3840, "dance-closed", 90), hit(4320, "dance-open", 94), hit(4690, "dance-closed", 69),
    hit(7680, "scratch-b", 101), hit(7980, "scratch-a", 96),
    hit(8540, "dance-snare", 112), hit(8830, "dance-closed", 65), hit(9080, "dance-open", 104),
    hit(9840, "dance-closed", 89), hit(10320, "dance-snare", 96),
  ] },
  { voice: "standard", file: "02-standard-kit-1.wav", gain: -4, bars: 4, events: [
    hit(0, "kick", 111), hit(480, "snare", 52), hit(960, "snare", 114),
    hit(1440, "hi-hat-open", 96), hit(1720, "hi-hat-pedal", 96), hit(1960, "hi-hat-closed", 94),
    hit(2640, "low-tom", 110), hit(3120, "mid-tom", 103), hit(3600, "crash", 104),
    hit(5040, "tambourine", 99), hit(5400, "tambourine", 85),
    hit(7680, "kick", 114), hit(7920, "hi-hat-closed", 72), hit(8180, "snare", 35),
    hit(8640, "snare", 109), hit(9040, "kick", 91), hit(9360, "tambourine", 102),
    hit(9920, "low-tom", 83), hit(10160, "mid-tom", 105), hit(10380, "crash", 106),
  ] },
  { voice: "bass", file: "03-electric-bass.wav", gain: -3, bars: 4, events: [
    note(0, 36, 270, 61), note(640, 36, 270, 78), note(1280, 36, 420, 98),
    note(3840, 36, 410, 87), note(4420, 43, 205, 78), note(4808, 48, 220, 99),
    note(5400, 36, 340, 82), note(5960, 45, 250, 78), note(6490, 43, 385, 90),
    note(7700, 36, 850, 95),
  ] },
  { voice: "guitar", file: "04-electric-guitar.wav", gain: -10, bars: 4, events: [
    ...strum(0, [55, 59, 64], 18, 174, 98), ...strum(710, [64, 59, 55], 20, 101, 82),
    hit(1280, "muted-rake", 76), hit(1550, "muted-rake", 108),
    ...strum(1980, [59, 64, 67], 17, 42, 69), ...strum(2460, [67, 64, 59], 20, 206, 99),
    ...strum(3890, [57, 61, 66], 15, 185, 101), hit(4290, "muted-rake", 95),
    ...strum(4710, [66, 61, 57], 20, 94, 92), ...strum(5420, [52, 59, 68], 18, 166, 102),
    ...strum(5790, [68, 59, 52], 16, 40, 63), ...strum(7650, [59, 64, 71], 20, 460, 104),
  ] },
  { voice: "piano", file: "05-grand-piano.wav", gain: -2, bars: 4, events: [
    note(0, 24, 375, 106), note(0, 36, 375, 102),
    ...strum(960, [54, 57, 61], 7, 350, 91), ...strum(1680, [57, 61, 66], 8, 142, 78),
    ...strum(2390, [52, 56, 59], 9, 180, 101), note(3840, 36, 585, 99),
    ...strum(4320, [55, 58, 64], 7, 205, 70), ...strum(5510, [57, 60, 65], 8, 420, 90),
    ...strum(7700, [48, 55, 62, 64], 10, 690, 102),
  ] },
  { voice: "organ", file: "06-drawbar-organ.wav", gain: -2, bars: 4, events: [
    ...strum(0, [57, 60, 64], 5, 385, 65), ...strum(715, [59, 62, 67], 6, 425, 74),
    ...strum(3840, [57, 61, 64], 6, 2580, 75), ...strum(7550, [59, 64, 68], 7, 2420, 75),
  ] },
];

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  await mkdir(destination, { recursive: true });
  const page = await browser.newPage();
  await page.route("**/voice-check-assets/*", async route => {
    const file = assets.get(new URL(route.request().url()).pathname.split("/").pop());
    if (!file) return route.abort();
    await route.fulfill({ path: file });
  });
  await page.goto(origin);
  const files = [];
  for (const demo of demos) {
    const result = await page.evaluate(async ({ demo, pack, root, PPQ }) => {
      const [{ renderAudition, encodeWav }, { loadSoundBank }, { rootDetuneCents }] = await Promise.all([
        import(root + "audition.ts"), import(root + "sound-bank.ts"),
        import(root + "../piano-academy/audio-assets/tuning.ts"),
      ]);
      if (demo.voice === "piano") for (const sample of pack.instruments.piano.samples) {
        sample.detune = rootDetuneCents[sample.rootMidi];
      }
      const startTick = 0;
      const durationTicks = PPQ * 4 * demo.bars;
      const events = demo.events.sort((a, b) => a.startTick - b.startTick)
        .map((event, id) => ({ ...event, id, trackId: demo.voice, sectionId: "voice-check" }));
      const style = { tracks: [{ id: demo.voice, instrumentId: demo.voice }] };
      const sections = [{ id: "voice-check", startTick, endTick: durationTicks, harmonyStartTick: 0,
        harmonyEndTick: durationTicks, type: "main-a", bars: demo.bars }];
      const score = { style, sections, events, durationTicks, chords: [], tempoBpm: 95, barTicks: PPQ * 4,
        beatTicks: PPQ, harmonyDurationTicks: durationTicks };
      const bank = await loadSoundBank(new OfflineAudioContext(2, 128, 44100), pack, [demo.voice]);
      for (const event of events) bank.select(demo.voice, event, 0);
      const mixer = { masterGainDb: demo.gain, tracks: {} };
      const { buffer, peakVoices } = await renderAudition(score, bank, mixer);
      const { bytes, peak } = encodeWav(buffer);
      const blocks = [];
      const pcm = new Uint8Array(bytes);
      for (let i = 0; i < pcm.length; i += 8192) blocks.push(String.fromCharCode(...pcm.subarray(i, i + 8192)));
      return { data: btoa(blocks.join("")), peak, peakVoices, seconds: buffer.duration, sampleRate: buffer.sampleRate,
        sampleCount: bank.stats.sampleCount, attacks: events.length };
    }, { demo, pack, root, PPQ });
    assert(result.peak > 0.04 && result.peak < 1, `Silent or clipped audition: ${demo.file}, peak ${result.peak}`);
    const { data, ...metrics } = result;
    await writeFile(resolve(destination, demo.file), Buffer.from(data, "base64"));
    files.push({ file: demo.file, ...metrics });
    console.log(demo.file, metrics.sampleCount, metrics.peak.toFixed(4), metrics.peakVoices);
  }
  const report = { browser: await browser.version(), bpm: 95, files };
  await writeFile(resolve(destination, "sound-check-report.json"), JSON.stringify(report, null, 2) + "\n");
} finally {
  await browser.close();
}
