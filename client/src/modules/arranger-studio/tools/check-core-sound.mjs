import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const base = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const output = process.argv[2];
assert(output, "Pass a directory for the Core Sound Library check report.");
const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  await page.goto(origin);
  const data = await page.evaluate(async base => {
    const [{ labSoundPack, labInstrumentCatalog }, { instrumentAudition }, { loadSoundBank, DecodedSampleCache },
      { renderAudition }, { PlaybackSchedule }, { compileSffStyle }, { compileArrangement }, { ArrangerPlayer }, { readProgressionText }] = await Promise.all([
      import(base + "style-import-lab/sound-pack.ts"), import(base + "style-import-lab/instrument-audition.ts"),
      import(base + "sound-bank.ts"), import(base + "audition.ts"), import(base + "schedule.ts"),
      import(base + "sff-style.ts"), import(base + "arrangement.ts"), import(base + "player.ts"), import(base + "progression-text.ts"),
    ]);
    const context = new OfflineAudioContext(2, 128, 44100);
    const cache = new DecodedSampleCache(24 * 1024 * 1024);
    const peakBetween = (buffer, from, to) => {
      let peak = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = Math.max(0, Math.floor(from * buffer.sampleRate));
          i < Math.min(samples.length, Math.ceil(to * buffer.sampleRate)); i++) peak = Math.max(peak, Math.abs(samples[i]));
      }
      return peak;
    };
    const results = [];
    let maxCacheBytes = 0;
    for (const instrument of labInstrumentCatalog) {
      const { score, mix } = instrumentAudition(labSoundPack, instrument.id);
      const bank = await loadSoundBank(context, labSoundPack, [instrument.id], cache);
      maxCacheBytes = Math.max(maxCacheBytes, cache.retainedBytes);
      const started = performance.now();
      const { buffer, peakVoices } = await renderAudition(score, bank, mix);
      const peak = peakBetween(buffer, 0, buffer.duration);
      if (!(peak > .007 && peak < 1)) throw new Error(`Silent or clipped instrument ${instrument.id}: ${peak}`);
      results.push({ id: instrument.id, displayName: instrument.displayName, family: instrument.family,
        instrumentBytes: instrument.downloadBytes, estimatedMemoryBytes: instrument.memoryBytes,
        ...bank.stats, peak, peakVoices, renderMs: performance.now() - started });
    }
    cache.clear();
    const first = await loadSoundBank(context, labSoundPack, ["warm-pad"], cache);
    await loadSoundBank(context, labSoundPack, ["guitar"], cache);
    const afterSwitch = await loadSoundBank(context, labSoundPack, ["warm-pad"], cache);
    if (first.stats.downloadBytes <= 0 || afterSwitch.stats.downloadBytes !== 0) throw new Error("Cache is not reused across instrument switches");
    const { score, mix } = instrumentAudition(labSoundPack, "warm-pad");
    const held = { ...score.events[0], startTick: 0, endTick: score.durationTicks };
    const single = { ...score, events: [held] };
    const { sample, rate } = afterSwitch.select("warm-pad", held, 0);
    const duration = 60 * score.durationTicks / (score.style.ppq * score.tempoBpm);
    if (!(sample.buffer.duration / rate < duration - .25)) throw new Error("Sustain test note does not exceed the unlooped sample duration");
    const { buffer } = await renderAudition(single, afterSwitch, mix);
    const duringSustain = peakBetween(buffer, duration - .25, duration - .05);
    const afterRelease = peakBetween(buffer, duration + sample.releaseSeconds + .05, buffer.duration);
    if (duringSustain < .005 || afterRelease !== 0) throw new Error(`Sustain or note-off failed (${duringSustain}, ${afterRelease})`);
    const schedule = new PlaybackSchedule(single, 0, { startTick: 0, endTick: score.durationTicks });
    const cycles = schedule.between(0, score.durationTicks * 4).map(event => [event.start, event.end, event.cutoff]);
    if (cycles.length !== 4 || cycles.some(([start, end, cutoff], i) => start !== i * score.durationTicks || end !== (i + 1) * score.durationTicks || end !== cutoff)) {
      throw new Error("Loop continuity or cutoff changed");
    }
    const response = await fetch("/__style-import-lab/fixture?format=sff2");
    if (!response.ok) throw new Error("Could not load the original SFF2 fixture for the live scheduler check");
    const { style } = compileSffStyle(await response.json(), { sections: { "main-a": "Verse" }, soundPack: labSoundPack });
    const tempo = style.defaultTempoBpm;
    const live = compileArrangement(style, {
      id: "core-live-check", schemaVersion: 1, revision: 1, title: "Core live check", style, tempoBpm: tempo,
      transposeSemitones: 0, sections: [{ id: "main", type: "main-a" }],
      harmony: { mode: "global", progression: readProgressionText("C | Cm | Dm | C/E", 3840) }, mixer: mix,
    });
    const player = new ArrangerPlayer(() => {}, () => labSoundPack, undefined, 32 * 1024 * 1024);
    let liveMetrics;
    try {
      await player.play(live, tempo, mix);
      if (player.snapshot().phase !== "playing") throw new Error(player.snapshot().error || "Live playback did not start");
      await new Promise(resolve => setTimeout(resolve, 2400));
      const during = player.metrics();
      player.stop();
      await new Promise(resolve => setTimeout(resolve, 120));
      const afterStopVoices = player.metrics().activeVoices;
      if (!during.scheduledEvents || during.missedEvents > 0 || afterStopVoices !== 0) throw new Error(`Live scheduler/release failed: ${JSON.stringify(during)}`);
      liveMetrics = { ...during, afterStopVoices };
    } finally { player.dispose(); }
    return { instruments: results, maxCacheBytes, reuse: { firstTransferBytes: first.stats.downloadBytes, resumedTransferBytes: afterSwitch.stats.downloadBytes },
      sustain: { noteSeconds: duration, sampleSeconds: sample.buffer.duration / rate, duringSustain, afterRelease, cycles }, live: liveMetrics };
  }, base);
  await mkdir(output, { recursive: true });
  await writeFile(resolve(output, "core-sound-audit.json"), JSON.stringify({ browser: await browser.version(), ...data }, null, 2) + "\n");
  console.log(`Chromium rendered ${data.instruments.length} instruments. Maximum decoded cache ${data.maxCacheBytes} bytes.`);
  console.log(data.reuse, data.sustain);
} finally {
  await browser.close();
}
