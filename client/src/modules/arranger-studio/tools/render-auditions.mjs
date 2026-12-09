import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4179";
const moduleRoot = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const output = resolve(process.argv[2] ?? "dist/arranger-auditions");
const browser = await chromium.launch({
  executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const writeJson = (file, data) => writeFile(resolve(output, file), JSON.stringify(data, null, 2) + "\n");
try {
  await Promise.all(["wav", "projects", "traces"].map(dir => mkdir(resolve(output, dir), { recursive: true })));
  const page = await browser.newPage();
  await page.goto(origin);
  const stemIds = await page.evaluate(async (root) => {
    const [{ acousticPop }, { compileArrangement, eventTrace }, { demoProject }, { loadSoundBank }, { renderAudition, encodeWav }, { prototypeSoundPack }] = await Promise.all([
      import(root + "acoustic-pop.ts"), import(root + "arrangement.ts"), import(root + "demo-projects.ts"),
      import(root + "sound-bank.ts"), import(root + "audition.ts"), import(root + "prototype/sound-pack.ts"),
    ]);
    const bank = await loadSoundBank(new OfflineAudioContext(2, 128, 44100), prototypeSoundPack, acousticPop.tracks.map(track => track.instrumentId));
    const state = { acousticPop, compileArrangement, eventTrace, demoProject, renderAudition, encodeWav, bank };
    window.arrangerAudition = state;
    return acousticPop.tracks.map(track => track.id);
  }, moduleRoot);

  const rendered = [];
  for (const key of ["A", "B", "C", "D", "E"]) {
    for (const mode of ["global", "section"]) {
      const stems = key === "C" && mode === "global" ? [null, ...stemIds] : [null];
      for (const solo of stems) {
        const result = await page.evaluate(async ({ key, mode, solo }) => {
          const tools = window.arrangerAudition;
          const project = tools.demoProject(key, mode);
          const score = tools.compileArrangement(tools.acousticPop, project);
          const mix = {
            ...project.mixer,
            tracks: Object.fromEntries(Object.entries(project.mixer.tracks).map(([id, config]) => [
              id, { ...config, solo: id === solo },
            ])),
          };
          const { buffer, peakVoices } = await tools.renderAudition(score, tools.bank, mix);
          const { bytes, peak } = tools.encodeWav(buffer);
          const binary = new Uint8Array(bytes);
          const blocks = [];
          for (let i = 0; i < binary.length; i += 8192) {
            blocks.push(String.fromCharCode(...binary.subarray(i, i + 8192)));
          }
          const trace = solo ? undefined : {
            ppq: score.style.ppq, bpm: score.tempoBpm, durationTicks: score.durationTicks,
            sections: score.sections, chords: score.chords,
            events: tools.eventTrace(score).map(({ tick, action, event }) => ({
              tick, action, id: event.id, track: event.trackId, sectionId: event.sectionId,
              ...(event.kind === "hit" ? { hit: event.hit } : { midi: event.midi, chord: event.chordSymbol }),
              ...(event.articulation === undefined ? {} : { articulation: event.articulation }),
              ...(action === "on" ? { velocity: event.velocity } : {}),
            })),
          };
          return { wav: btoa(blocks.join("")), peak, peakVoices, seconds: buffer.duration, project, trace };
        }, { key, mode, solo });
        const kind = solo === null ? "Full Mix" : solo[0].toUpperCase() + solo.slice(1);
        assert(result.peak > 0.005 && result.peak < 1, `Invalid signal in ${key} ${mode} ${kind}, peak ${result.peak}`);
        const name = `${key} ${result.project.title.split(" · ")[1]} - ${mode === "global" ? "Global" : "Section"} - ${kind}.wav`;
        await writeFile(resolve(output, "wav", name), Buffer.from(result.wav, "base64"));
        if (result.trace) {
          await writeJson(`projects/${key}-${mode}.json`, result.project);
          await writeJson(`traces/${key}-${mode}.json`, result.trace);
        }
        rendered.push({ name, peak: result.peak, seconds: result.seconds, peakVoices: result.peakVoices });
        console.log("Rendered", name, `${result.seconds.toFixed(2)} s`, `peak ${result.peak.toFixed(3)}`);
      }
    }
  }

  const checks = await page.evaluate(async () => {
    const tools = window.arrangerAudition;
    const project = tools.demoProject("C", "global");
    const score = tools.compileArrangement(tools.acousticPop, project);
    const start = score.barTicks;
    const bass = score.events.find(event => event.trackId === "bass" && event.startTick === start);
    const kick = score.events.find(event => event.kind === "hit" && event.hit === "kick" && event.startTick === start);
    if (!bass || !kick) throw new Error("Missing paired acoustic attacks");
    const isolated = async (event, track, edit = {}) => {
      const { buffer } = await tools.renderAudition({
        ...score, durationTicks: score.beatTicks, events: [{ ...event, startTick: 0, endTick: score.beatTicks }],
      }, tools.bank, {
        ...project.mixer, tracks: { ...project.mixer.tracks, [track]: { ...project.mixer.tracks[track], solo: true, ...edit } },
      });
      return buffer;
    };
    const peak = (buffer, ch) => buffer.getChannelData(ch).reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    const onset = buffer => {
      const channel = buffer.getChannelData(0);
      const width = Math.round(buffer.sampleRate / 1000);
      const windows = [];
      for (let i = 0; i < width * 100; i += width) {
        let sum = 0;
        for (let j = i; j < i + width; j++) sum += channel[j] ** 2;
        windows.push(Math.sqrt(sum / width));
      }
      const threshold = 0.045 * Math.max(...windows);
      const at = windows.findIndex((value, i) => value >= threshold && windows[i + 1] >= threshold * 0.5);
      return at * width / buffer.sampleRate * 1000;
    };
    const [bassDefault, kickDefault, left, right, lower, muted] = await Promise.all([
      isolated(bass, "bass"), isolated(kick, "drums"),
      isolated(bass, "bass", { pan: -1 }), isolated(bass, "bass", { pan: 1 }),
      isolated(bass, "bass", { gainDb: project.mixer.tracks.bass.gainDb - 6 }),
      isolated(bass, "bass", { mute: true }),
    ]);
    const bassOnsetMs = onset(bassDefault);
    const kickOnsetMs = onset(kickDefault);
    const alternate = tools.demoProject("D", "section", true);
    const changed = tools.compileArrangement(tools.acousticPop, { ...alternate, tempoBpm: 132, transposeSemitones: 2 });
    return {
      bassOnsetMs, kickOnsetMs, attackDifferenceMs: Math.abs(bassOnsetMs - kickOnsetMs),
      hardLeft: [peak(left, 0), peak(left, 1)], hardRight: [peak(right, 0), peak(right, 1)],
      minus6dB: peak(lower, 0) / peak(bassDefault, 0), mutedBass: Math.max(peak(muted, 0), peak(muted, 1)),
      alternate: { tempo: changed.tempoBpm, transpose: 2, sections: changed.sections, durationTicks: changed.durationTicks,
        firstChord: changed.chords[0].chord, events: changed.events.length },
      bank: tools.bank.stats,
    };
  });
  assert(checks.bassOnsetMs >= 0 && checks.kickOnsetMs >= 0 && checks.attackDifferenceMs <= 5);
  assert(checks.hardLeft[0] > 0.01 && checks.hardLeft[1] < 0.0001);
  assert(checks.hardRight[1] > 0.01 && checks.hardRight[0] < 0.0001);
  assert(Math.abs(checks.minus6dB - 10 ** (-6 / 20)) < 0.001);
  assert.equal(checks.mutedBass, 0);
  await writeJson("render-report.json", { chromium: await browser.version(), rendered, checks });
  console.log("PASS WAV render, acoustic attack comparison, gain, pan and mute measurements", JSON.stringify(checks));
} finally {
  await browser.close();
}
