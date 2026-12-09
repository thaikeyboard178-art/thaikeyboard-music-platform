import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4179";
const root = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const output = resolve(process.argv[2] ?? "dist/arranger-rework-auditions");
const browser = await chromium.launch({
  executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

try {
  await mkdir(output, { recursive: true });
  const page = await browser.newPage();
  await page.goto(origin);
  await page.evaluate(async (base) => {
    const [{ acousticPopMaster }, { compileArrangement }, { progressionFromBars },
      { loadSoundBank, requiredInstruments }, { renderAudition, encodeWav }, { masterSoundPack }] = await Promise.all([
      import(base + "acoustic-pop-master.ts"), import(base + "arrangement.ts"), import(base + "demo-projects.ts"),
      import(base + "sound-bank.ts"), import(base + "audition.ts"), import(base + "prototype/sound-pack.ts"),
    ]);
    const funk = (await import(base + "style-authoring/funk-pop-rock/style.json")).default;
    const chords = ["Cmaj7", "Am7", "Dm7", "G7"];
    const tempo = 95;
    const buildScore = (style, types) => {
      const mixer = {
        masterGainDb: -5,
        tracks: Object.fromEntries(style.tracks.map(track => [track.id, track.defaultMix])),
      };
      const project = {
        schemaVersion: 1, style: { id: style.id, revision: style.revision }, tempoBpm: tempo,
        transposeSemitones: 0, mixer, sections: types.map(type => ({ id: type, type, bars: 4 })),
        harmony: { mode: "global", progression: progressionFromBars(chords.map(chord => [chord])) },
      };
      return { mixer, score: compileArrangement(style, project) };
    };
    const paired = buildScore(funk, ["main-a", "main-b"]);
    const bank = await loadSoundBank(new OfflineAudioContext(2, 128, 44100), masterSoundPack, requiredInstruments(paired.score));
    window.rework = { acousticPopMaster, funk, chords, tempo, buildScore, paired, bank, renderAudition, encodeWav };
  }, root);

  const state = await page.evaluate(() => ({
    tempo: window.rework.tempo, chords: window.rework.chords,
    tracks: window.rework.funk.tracks.map(({ id, label }) => ({ id, label })),
  }));
  const clips = [];
  async function render(file, { baseline = false, types, solo }) {
    const result = await page.evaluate(async ({ baseline, types, solo }) => {
      const { acousticPopMaster, funk, buildScore, bank, renderAudition, encodeWav } = window.rework;
      const style = baseline ? acousticPopMaster : funk;
      const { score, mixer } = buildScore(style, types);
      if (solo) mixer.tracks = Object.fromEntries(style.tracks.map(({ id }) => [id, { ...mixer.tracks[id], solo: id === solo }]));
      const { buffer } = await renderAudition(score, bank, mixer);
      const { bytes, peak } = encodeWav(buffer);
      const pcm = new Uint8Array(bytes);
      let energy = 0;
      const musicalFrames = Math.floor(60 * score.durationTicks * buffer.sampleRate / (score.tempoBpm * style.ppq));
      for (let i = 0; i < buffer.numberOfChannels; i++) {
        const channel = buffer.getChannelData(i);
        for (let j = 0; j < musicalFrames; j++) energy += channel[j] ** 2;
      }
      const blocks = [];
      for (let i = 0; i < pcm.length; i += 8192) blocks.push(String.fromCharCode(...pcm.subarray(i, i + 8192)));
      return { encoded: btoa(blocks.join("")), peak, seconds: buffer.duration, musicalFrames,
        rmsDbfs: 10 * Math.log10(energy / (musicalFrames * buffer.numberOfChannels)) };
    }, { baseline, types, solo });
    assert(result.peak > 0.002 && result.peak < 1, `Non-audible or clipped render: ${file}`);
    const { encoded, ...stats } = result;
    await writeFile(resolve(output, file), Buffer.from(encoded, "base64"));
    clips.push({ file, ...stats });
    console.log(file, stats.peak.toFixed(4), stats.rmsDbfs.toFixed(1));
  }

  for (const type of ["main-a", "main-b"]) {
    await render(`B-acoustic-${type}.wav`, { baseline: true, types: [type] });
    await render(`C-funk-${type}.wav`, { types: [type] });
  }
  for (const { id } of state.tracks) await render(`C-stem-${id}.wav`, { types: ["main-a", "main-b"], solo: id });
  const alignment = await page.evaluate(async () => {
    const { paired: { score, mixer }, bank, renderAudition, funk } = window.rework;
    const result = await renderAudition(score, bank, mixer);
    const sum = Array.from({ length: 2 }, () => new Float64Array(result.buffer.length));
    for (const { id } of funk.tracks) {
      const solo = { ...mixer, tracks: Object.fromEntries(funk.tracks.map(track =>
        [track.id, { ...mixer.tracks[track.id], solo: track.id === id }])) };
      const { buffer } = await renderAudition(score, bank, solo);
      for (const [channel, samples] of sum.entries()) {
        const track = buffer.getChannelData(channel);
        for (let i = 0; i < track.length; i++) samples[i] += track[i];
      }
    }
    let maximum = 0;
    for (const [channel, samples] of sum.entries()) {
      const mix = result.buffer.getChannelData(channel);
      for (let i = 0; i < mix.length; i++) maximum = Math.max(maximum, Math.abs(samples[i] - mix[i]));
    }
    return { maximumFloatDifference: maximum, frames: result.buffer.length, sampleRate: result.buffer.sampleRate,
      mainBStartsAtSeconds: 60 * 16 / score.tempoBpm };
  });
  assert(alignment.maximumFloatDifference < 0.001, "Rendered stems are not aligned with the combined mix");
  await writeFile(resolve(output, "report.json"), JSON.stringify({ ...state, clips, alignment, chromium: await browser.version() }, null, 2) + "\n");
} finally {
  await browser.close();
}
