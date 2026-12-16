// Render the R18C sound checks through the Arranger Studio Sound Bank, Sampler and MP3 exporter.
// Start the Style Import Lab with ARRANGER_CORE_SOUND_ASSETS, then pass a download directory to this script.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const output = process.argv[2];
assert(output, "Pass an output directory.");
await mkdir(output, { recursive: true });
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const base = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox"] });

try {
  const page = await browser.newPage();
  await page.goto(origin);
  const result = await page.evaluate(async ({ base }) => {
    const [{ labSoundPack }, { loadSoundBank, DecodedSampleCache }, { Sampler }, { momentaryMax }, { encodeMp3 }] = await Promise.all([
      import(base + "style-import-lab/sound-pack.ts"), import(base + "sound-bank.ts"), import(base + "sampler.ts"),
      import(base + "tools/loudness.mjs"), import(base + "studio/mp3.ts"),
    ]);
    const rate = 44100;
    const cache = new DecodedSampleCache(64 * 1024 * 1024);
    const files = {};
    const checks = [];
    async function render(id, events, seconds) {
      const context = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
      const bank = await loadSoundBank(context, labSoundPack, [id], cache);
      const sampler = new Sampler(context, bank, [{ id: "audit", role: "audit", instrumentId: id }],
        { masterGainDb: 0, tracks: { audit: { gainDb: 0, pan: 0, mute: false, solo: false } } });
      for (const [index, event] of events.entries()) {
        const { time, length, velocity, pitch, hit } = event;
        const note = hit ? { kind: "hit", hit } : { kind: "note", midi: pitch, chordSymbol: "" };
        sampler.schedule({ ...note, id: index, trackId: "audit", sectionId: "audit", velocity, startTick: index, endTick: index + 1 },
          time, length, 0);
      }
      const buffer = await context.startRendering();
      return [buffer.getChannelData(0), buffer.getChannelData(1)];
    }
    function peak(channels) {
      let value = 0;
      for (const channel of channels) for (const sample of channel) value = Math.max(value, Math.abs(sample));
      return value;
    }
    async function save(file, phrases) {
      const size = phrases.reduce((total, phrase) => total + phrase[0].length, 0);
      const output = [new Float32Array(size), new Float32Array(size)];
      let offset = 0;
      for (const phrase of phrases) {
        const level = momentaryMax(phrase, rate);
        const gain = Math.min(0.84 / peak(phrase), 10 ** ((-20 - level) / 20));
        for (let ch = 0; ch < 2; ch++) for (const [idx, sample] of phrase[ch].entries()) output[ch][offset + idx] = sample * gain;
        offset += phrase[0].length;
      }
      const { blob } = await encodeMp3(output, rate);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      files[file] = btoa(binary);
    }
    const drum = (hit, time, velocity) => ({ hit, time, velocity, length: 0.5 });
    const dance = [];
    for (const hits of [["kick"], ["dance-snare"], ["kick", "dance-snare"]]) {
      const sequence = [36, 76, 118].flatMap((velocity, index) => hits.map((hit, off) => drum(hit, 0.15 + 0.65 * index + off * 0.21, velocity)));
      const phrase = await render("dance", sequence, 2.6);
      if (!(peak(phrase) > 0.01)) throw new Error(`Silent Dance Kit: ${hits.join(", ")}`);
      dance.push(phrase);
    }
    const pattern = [];
    const quarter = 60 / 124;
    for (let step = 0; step < 32; step++) {
      const time = 0.15 + step * quarter / 2;
      if (step % 2 === 0) pattern.push(drum("kick", time, step % 8 === 0 ? 116 : 97));
      if (step % 4 === 2) pattern.push(drum("dance-snare", time, 104));
      if (step % 4 === 3) pattern.push(drum("dance-open", time, 67));
      else pattern.push(drum("dance-closed", time, step % 2 ? 58 : 75));
    }
    dance.push(await render("dance", pattern, 0.75 + 16 * quarter));
    for (const hit of ["kick", "dance-snare"]) {
      const levels = [];
      for (const velocity of [16, 36, 58, 59, 76, 99, 100, 118, 127]) {
        const channels = await render("dance", [drum(hit, 0.05, velocity)], 0.7);
        const db = 20 * Math.log10(peak(channels));
        if (!Number.isFinite(db) || db >= 0) throw new Error(`Silent or clipped ${hit} at velocity ${velocity}`);
        levels.push({ velocity, peakDb: Number(db.toFixed(2)) });
      }
      checks.push({ id: "dance", hit, levels });
    }
    await save("R18C-Dance-Kit.mp3", dance);

    for (const [file, presets] of [
      ["R18C-Brass-Demo.mp3", [["trumpet-staccato", 67], ["trombone-staccato", 46]]],
      ["R18C-Saxophone-Demo.mp3", [["tenor-sax-staccato", 62], ["tenor-sax-vibrato", 60]]],
    ]) {
      const phrases = [];
      for (const [id, root] of presets) {
        const note = (offset, time, length, velocity) => ({ pitch: root + offset, time, length, velocity });
        const vibrato = id.endsWith("-vibrato");
        phrases.push(await render(id, [
          note(0, 0.2, 0.17, 60), note(3, 0.48, 0.16, 76), note(5, 0.76, 0.15, 88),
          note(7, 1.02, 0.16, 106), note(5, 1.27, 0.18, 99), note(3, 1.57, 0.20, 89),
          note(0, 1.90, vibrato ? 1.25 : 0.55, 90), note(2, 3.36, 0.20, 69), note(3, 3.66, 0.22, 92),
          note(0, 4.00, vibrato ? 1.4 : 0.68, 111),
        ], 6));
        const perVelocity = [];
        for (const velocity of [16, 90, 127]) {
          const rows = [];
          for (const offset of [-3, 0, 7]) {
            const channels = await render(id, [note(offset, 0.02, 1.25, velocity)], 1.5);
            const loudness = momentaryMax(channels, rate);
            const peakDb = 20 * Math.log10(peak(channels));
            if (!Number.isFinite(loudness) || !Number.isFinite(peakDb) || peakDb >= 0) throw new Error(`Silent or clipped ${id}`);
            rows.push({ loudness, peakDb });
          }
          perVelocity.push(rows);
        }
        const [soft, medium, loud] = perVelocity;
        const average = rows => rows.reduce((sum, row) => sum + row.loudness, 0) / rows.length;
        checks.push({ id, referenceLufs: average(medium), referencePeakDb: Math.max(...medium.map(row => row.peakDb)),
          velocityRangeDb: average(loud) - average(soft), registerSpreadDb: Math.max(...medium.map(row => row.loudness)) - Math.min(...medium.map(row => row.loudness)) });
      }
      await save(file, phrases);
    }
    return { files, checks };
  }, { base });
  for (const [file, data] of Object.entries(result.files)) await writeFile(join(output, file), Buffer.from(data, "base64"));
  await writeFile(join(output, "render-checks.json"), JSON.stringify(result.checks, null, 2) + "\n");
  console.log(`${Object.keys(result.files).length} MP3 files rendered by Chromium ${browser.version()}`);
} finally {
  await browser.close();
}
