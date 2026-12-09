import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const benchOrigin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4179";
const modules = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const output = resolve(process.argv[2] ?? "dist/arranger-audition");
const durationSeconds = 181;
const browser = await chromium.launch({
  executablePath: process.env.ARRANGER_CHROMIUM,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(benchOrigin);
  await page.evaluate(async (modules) => {
    const [{ ArrangerPlayer }, { acousticPopMaster: style }, { demoProject }, { compileArrangement, positionAt },
      { resolvePrototypeSoundPack }] = await Promise.all([
      import(modules + "player.ts"), import(modules + "acoustic-pop-master.ts"), import(modules + "demo-projects.ts"), import(modules + "arrangement.ts"),
      import(modules + "prototype/sound-pack.ts"),
    ]);
    const project = demoProject("C", "global", false, style);
    const score = compileArrangement(style, project);
    const pack = resolvePrototypeSoundPack(style.soundPack);
    const sampleUrls = new Map();
    for (const [id, { samples }] of Object.entries(pack.instruments)) {
      for (const { url } of samples) sampleUrls.set(new URL(url, location.href).href, id);
    }
    const requested = new WeakMap();
    const decoded = new WeakMap();
    const instrumentStarts = new Map();
    const fetchSample = window.fetch.bind(window);
    window.fetch = async (resource, options) => {
      const response = await fetchSample(resource, options);
      const url = resource instanceof Request ? resource.url : new URL(resource, location.href).href;
      const instrument = sampleUrls.get(url);
      if (instrument) {
        const read = response.arrayBuffer.bind(response);
        response.arrayBuffer = async () => {
          const bytes = await read();
          requested.set(bytes, instrument);
          return bytes;
        };
      }
      return response;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const instrument = this.buffer && decoded.get(this.buffer);
      if (instrument) instrumentStarts.set(instrument, (instrumentStarts.get(instrument) ?? 0) + 1);
      return start.apply(this, args);
    };
    let context;
    const player = new ArrangerPlayer(() => {}, resolvePrototypeSoundPack, () => {
      context = new AudioContext();
      const decode = context.decodeAudioData.bind(context);
      context.decodeAudioData = async (bytes) => {
        const instrument = requested.get(bytes);
        const buffer = await decode(bytes);
        if (instrument) decoded.set(buffer, instrument);
        return buffer;
      };
      return context;
    });
    const run = {
      player, score, positionAt, instrumentStarts,
      instrumentCount: new Set(style.tracks.map(track => track.instrumentId)).size,
      get context() { return context; },
      play: () => player.play(score, 84, project.mixer, { startTick: 0, endTick: score.durationTicks }),
      started: 0, wall: 0,
    };
    window.arrangerBenchmark = run;
    const trigger = document.createElement("button");
    trigger.textContent = "Start benchmark";
    trigger.style.cssText = "position:fixed;top:4px;left:4px;z-index:100";
    trigger.addEventListener("click", async () => {
      await run.play();
      run.started = context.currentTime;
      run.wall = performance.now();
      trigger.remove();
    });
    document.body.append(trigger);
  }, modules);
  await page.getByRole("button", { name: "Start benchmark" }).click();
  await page.waitForFunction(() => window.arrangerBenchmark.started > 0 &&
    window.arrangerBenchmark.player.snapshot().phase === "playing", null, { timeout: 30000 });
  console.log("Chromium playback started", await browser.version());
  await page.waitForFunction(() => window.arrangerBenchmark.instrumentStarts.size === window.arrangerBenchmark.instrumentCount,
    null, { timeout: 40000, polling: 200 });
  console.log("Audio buffer starts verified for every instrument");
  await page.waitForFunction(seconds => {
    const run = window.arrangerBenchmark;
    return run.context.currentTime - run.started >= seconds;
  }, durationSeconds, { timeout: (durationSeconds + 45) * 1000, polling: 250 });

  const continuous = await page.evaluate(() => {
    const b = window.arrangerBenchmark;
    const audioSeconds = b.context.currentTime - b.started;
    const loopDuration = b.score.durationTicks * 60 / (b.score.style.ppq * b.score.tempoBpm);
    return { ...b.player.metrics(), styleRevision: b.score.style.revision, phase: b.player.snapshot().phase, audioSeconds,
      wholeLoops: Math.floor(audioSeconds / loopDuration), startsByInstrument: Object.fromEntries(b.instrumentStarts),
      instrumentCount: b.instrumentCount,
      wallSeconds: (performance.now() - b.wall) / 1000, sampleRate: b.context.sampleRate, baseLatency: b.context.baseLatency };
  });
  await page.evaluate(() => window.arrangerBenchmark.context.suspend());
  await page.waitForFunction(() => window.arrangerBenchmark.player.snapshot().phase === "paused");
  const frozen = await page.evaluate(() => window.arrangerBenchmark.player.currentTick);
  await page.evaluate(() => window.arrangerBenchmark.play());
  assert.equal(await page.evaluate(() => window.arrangerBenchmark.player.snapshot().phase), "playing");

  const continuity = await page.evaluate(() => {
    const { player, score, positionAt } = window.arrangerBenchmark;
    player.seek(2 * score.beatTicks);
    const intro = positionAt(score, player.currentTick);
    player.seek(12 * score.barTicks + score.beatTicks / 2);
    const before = player.currentTick;
    const chord = positionAt(score, before).chord?.rawSymbol;
    player.setTempo(132);
    const after = player.currentTick;
    player.pause();
    const pausedAt = player.currentTick;
    return { before, after, pausedAt, chord, introHarmonyTick: intro.harmonyTick, introChord: intro.chord?.rawSymbol ?? null };
  });
  assert.equal(continuity.chord, "F/A");
  assert.equal(continuity.introHarmonyTick, 0);
  assert.equal(continuity.introChord, null);
  assert(Math.abs(continuity.before - continuity.after) < 1);
  await page.evaluate(() => window.arrangerBenchmark.play());
  await page.evaluate(() => window.arrangerBenchmark.player.stop());
  await page.waitForFunction(() => window.arrangerBenchmark.player.metrics().activeVoices === 0);
  const stopped = await page.evaluate(() => {
    const { player } = window.arrangerBenchmark;
    return { ...player.snapshot(), activeVoices: player.metrics().activeVoices };
  });
  assert.equal(stopped.phase, "stopped");
  assert.equal(stopped.tick, 0);
  await page.evaluate(() => window.arrangerBenchmark.player.dispose());
  const result = {
    chromium: await browser.version(), continuous, frozenTickOnSuspension: frozen, continuity, stopped, errors,
    passed: continuous.audioSeconds >= 180 && continuous.phase === "playing" &&
      continuous.wholeLoops >= 4 && continuous.missedEvents === 0 && continuous.p95LatenessMs <= 10 &&
      Object.keys(continuous.startsByInstrument).length === continuous.instrumentCount &&
      continuous.scheduledEvents > 100 && errors.length === 0,
  };
  await mkdir(output, { recursive: true });
  await writeFile(resolve(output, "chromium-audio-benchmark.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
  assert(result.passed, "Continuous scheduling benchmark failed");
} finally {
  await browser.close();
}
