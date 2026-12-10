import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { voiceCheckAssets } from "./voice-check-assets.mjs";

const [assets, output] = process.argv.slice(2);
assert(assets && output, "Pass the Stage 1 sample directory and the output directory");
const { pack, routeAssets } = await voiceCheckAssets(assets);
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const base = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
const importer = fileURLToPath(new URL("./sff-lab-import.py", import.meta.url));
const catalog = fileURLToPath(new URL("../style-authoring/import-plans/funk-pop-rock-reference.json", import.meta.url));
const sources = await Promise.all(["sff1", "sff2"].map(async format => {
  // This command accepts no source path. The only playable files are the project's original fixtures.
  const input = await readFile(new URL(`../style-lab/fixtures/lab-original-${format}.sty`, import.meta.url));
  return JSON.parse(execFileSync("python3", ["-B", importer, "--playback-authorized", "--voice-catalog", catalog], { input }));
}));
assert.deepEqual(sources.map(source => source.format), ["SFF", "SFF GE"]);
const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"] });

try {
  const page = await browser.newPage();
  await routeAssets(page);
  const renderPage = new URL("/__sff-audition-render", origin).href;
  await page.route(renderPage, route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>SFF audition</title>" }));
  await page.goto(renderPage);
  const result = await page.evaluate(async ({ base, pack, sources }) => {
    const [{ compileSffStyle }, { compileArrangement }, { PlaybackSchedule, secondsPerTick }, { renderAudition, encodeWav },
      { loadSoundBank, requiredInstruments }, { rootDetuneCents }] = await Promise.all([
      import(base + "sff-style.ts"), import(base + "arrangement.ts"), import(base + "schedule.ts"), import(base + "audition.ts"),
      import(base + "sound-bank.ts"), import(base + "../piano-academy/audio-assets/tuning.ts"),
    ]);
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    for (const piano of pack.instruments.piano.samples) piano.detune = rootDetuneCents[piano.rootMidi];
    const mapping = { "main-a": "Verse", "main-b": "Chorus", "fill-a": "Turn A", "fill-b": "Turn B" };
    const renderReports = [];
    let probe = null;
    let pitchProbe = null;
    for (const [kind, marker] of Object.entries(mapping)) {
      const mains = kind.startsWith("main");
      const changes = mains
        ? [[0, 0, "C"], [0, 960, "Cm"], [1, 0, "Cm"], [2, 0, "F"], [3, 0, "G/B"]]
        : [[0, 0, "C"], [0, 960, "Cm"], [0, 1920, "F"], [0, 2880, "G/B"]];
      const plan = { sections: { [kind]: marker }, soundPack: pack };
      const [{ style: sff1 }, { style, warnings }] = sources.map(source => compileSffStyle(source, plan));
      const mixer = { masterGainDb: -11, tracks: Object.fromEntries(style.tracks.map(track => [track.id, track.defaultMix])) };
      const makeProject = scoreStyle => ({ schemaVersion: 1, id: `original-${kind}`, revision: 1, title: marker,
        style: { id: scoreStyle.id, revision: scoreStyle.revision }, tempoBpm: scoreStyle.defaultTempoBpm, transposeSemitones: 0,
        sections: [{ id: "audition", type: kind }], mixer, harmony: { mode: "global", progression: {
          bars: mains ? 4 : 1, changes: changes.map(([bar, tickInBar, symbol]) => ({ bar, tickInBar, symbol })),
        } } });
      const score = compileArrangement(style, makeProject(style));
      const legacy = compileArrangement(sff1, makeProject(sff1));
      check(score.tempoBpm === 95, `${marker}: unexpected source tempo`);
      const schedule = new PlaybackSchedule(score, 0).between(0, score.durationTicks);
      const legacySchedule = new PlaybackSchedule(legacy, 0).between(0, score.durationTicks);
      check(JSON.stringify(legacySchedule) === JSON.stringify(schedule), `${marker}: SFF1 and SFF2 schedule mismatch`);
      const bass = schedule.filter(({ event }) => event.casmDestination === 11);
      check(bass.some(({ event }) => event.casmSource === 2) && bass.some(({ event }) => event.casmSource === 11), `${marker}: missing bass source switch`);
      for (const left of bass) for (const right of bass) {
        check(left.event.casmSource === right.event.casmSource || left.end <= right.start ||
          right.end <= left.start, `${marker}: bass voices overlap on the same destination`);
      }
      check(bass.every(({ event }) => event.kind === "note" && (event.casmSource === 11) === (event.chordSymbol === "Cm")),
        `${marker}: a bass source played outside its chord mask`);
      const cutBass = bass.find(({ event, start }) => event.casmSource === 2 && start === 675);
      check(cutBass?.end === 960 && cutBass.cutoff === 960, `${marker}: old bass tail crosses the chord mask switch`);
      if (mains) {
        const slashBass = bass.filter(({ event }) => event.chordSymbol === "G/B");
        check(slashBass.some(({ event }) => event.midi === 35) && slashBass.some(({ event }) => event.midi % 12 !== 11),
          `${marker}: slash inversion did not retain the bassline notes`);
      }
      check(schedule.some(({ event }) => event.casmSource === 14) &&
        schedule.every(({ event }) => event.casmSource !== 14 || ["C", "Cm", "G/B"].includes(event.chordSymbol)),
      `${marker}: organ root mask not enforced`);
      const guitarTracks = style.tracks.filter(track => track.instrumentId === "guitar");
      check(guitarTracks.length === 2 && guitarTracks[0].id !== guitarTracks[1].id && guitarTracks[0].defaultMix.pan !== guitarTracks[1].defaultMix.pan,
        `${marker}: source guitar routes or mixer lost independence`);
      const retrigger = schedule.filter(({ event }) => event.casmSource === 12 && event.startTick >= 916 && event.startTick < 1090);
      check(retrigger.length === 2 && retrigger[0].start === 916 && retrigger[0].cutoff === 960 &&
        retrigger[1].start === 960 && retrigger[1].event.midi === 63, `${marker}: held E4 did not re-attack Eb4 at the chord change`);
      const pitchShift = schedule.find(({ event, start }) => event.casmSource === 15 && start === 888);
      check(pitchShift?.event.midi === 64 && pitchShift.end === 1100 && pitchShift.pitchChanges?.[0]?.tick === 960 &&
        pitchShift.pitchChanges[0].midi === 63 && !schedule.some(({ event, start }) => event.casmSource === 15 && start === 960),
        `${marker}: held E4 did not shift to Eb4 in the same voice`);
      const bank = await loadSoundBank(new OfflineAudioContext(2, 128, 44100), pack, requiredInstruments(score));
      const { buffer, peakVoices } = await renderAudition(score, bank, mixer);
      const { bytes, peak } = encodeWav(buffer);
      check(peak > 0.04 && peak < 1, `${marker}: silent or clipped mix (${peak})`);
      const pcm = new Uint8Array(bytes);
      const blocks = [];
      for (let i = 0; i < pcm.length; i += 8192) blocks.push(String.fromCharCode(...pcm.subarray(i, i + 8192)));
      if (kind === "main-a") {
        const stem = async channel => {
          const solo = { ...mixer, tracks: Object.fromEntries(style.tracks.map(track => [track.id,
            { ...track.defaultMix, solo: track.id === `0:${channel}` }])) };
          return (await renderAudition(score, bank, solo)).buffer;
        };
        const [major, minor] = await Promise.all([stem(2), stem(11)]);
        const toFrame = tick => Math.ceil(tick * secondsPerTick(95) * major.sampleRate);
        const peakBetween = (audio, from, to) => {
          let peak = 0;
          for (let channel = 0; channel < audio.numberOfChannels; channel++) {
            const data = audio.getChannelData(channel);
            for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(data[i]));
          }
          return peak;
        };
        const boundary = toFrame(960);
        const minorEnd = toFrame(7680);
        probe = { majorBefore: peakBetween(major, 0, boundary), majorInsideMinor: peakBetween(major, boundary, minorEnd),
          minorBefore: peakBetween(minor, 0, boundary), minorDuring: peakBetween(minor, boundary, minorEnd),
          minorAfter: peakBetween(minor, minorEnd, toFrame(score.durationTicks)) };
        check(probe.majorBefore > 0.01 && probe.minorDuring > 0.01 && probe.minorBefore < 1e-6 &&
          probe.majorInsideMinor < 1e-6 && probe.minorAfter < 1e-6, `Incorrect audio on masked bass buses: ${JSON.stringify(probe)}`);
        const shifted = { ...score, events: [pitchShift.event] };
        const fixed = { ...score, events: [{ ...pitchShift.event, pitchChanges: [] }] };
        const [shiftedAudio, fixedAudio] = await Promise.all([shifted, fixed].map(async isolated =>
          (await renderAudition(isolated, bank, mixer)).buffer.getChannelData(0)));
        const difference = (from, to) => {
          let maximum = 0;
          for (let i = from; i < to; i++) maximum = Math.max(maximum, Math.abs(shiftedAudio[i] - fixedAudio[i]));
          return maximum;
        };
        pitchProbe = { differenceBefore: difference(toFrame(888), boundary - 2),
          differenceAfter: difference(boundary + 2, toFrame(1100)) };
        check(pitchProbe.differenceBefore < 1e-6 && pitchProbe.differenceAfter > 0.001,
          `Held-voice pitch automation did not change the PCM: ${JSON.stringify(pitchProbe)}`);
      }
      renderReports.push({ kind, marker, data: btoa(blocks.join("")), bars: score.durationTicks / score.barTicks,
        sampleRate: buffer.sampleRate, durationSeconds: buffer.duration, peak, peakVoices, events: schedule.length,
        bassSources: [2, 11], guitarTracks: guitarTracks.map(track => track.id),
        retriggerTicks: retrigger.map(event => event.start), pitchShift: pitchShift.pitchChanges, warnings, changes });
    }
    return { renderReports, probe, pitchProbe, sourceHashes: sources.map(source => ({ format: source.format, sha256: source.sha256 })) };
  }, { base, pack, sources });
  await mkdir(output, { recursive: true });
  const reports = [];
  for (const { data, ...report } of result.renderReports) {
    const file = `${report.kind}.wav`;
    await writeFile(resolve(output, file), Buffer.from(data, "base64"));
    reports.push({ ...report, file });
  }
  const report = { browser: await browser.version(), tempoBpm: 95, sourceHashes: result.sourceHashes,
    sff1MatchesSff2Schedule: true, bassBusProbe: result.probe, guitarPitchProbe: result.pitchProbe, audition: reports };
  await writeFile(resolve(output, "audition-report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
