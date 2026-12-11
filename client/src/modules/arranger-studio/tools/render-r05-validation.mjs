// MT-05V2.R05 · Musical validation renderer.
// Renders, through the production compiler, scheduler, sampler and the Core Sound Library (Style Import Lab dev server):
//   full mixes of Main A, Main B, Fill A, Fill B · one stem per track · section transitions · loop join · progressions A–E in Global and Section Mode
// and writes technical measurements (peak, RMS, clipping, notes scheduled vs sounded, register, velocity, durations, boundaries).
// It only MEASURES. It never edits a pattern and never decides that the music is good: that is the owner's listening.
//
//   ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//     node client/src/modules/arranger-studio/tools/render-r05-validation.mjs <output dir> --source fixture:sff2 [--label text]
//     node .../render-r05-validation.mjs <output dir> --source file:/path/Style.prs --rights-confirmed \
//       [--map "main-a=Main B,main-b=Main C,fill-a=Fill In BB,fill-b=Fill In CC"]
// A file source needs --rights-confirmed: the person running this states they may build and play the file. Output made from such a file is
// for that person's internal validation and must not be committed or distributed.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const output = args[0];
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
assert(output && !output.startsWith("--"), "Pass an output directory first.");
const sourceArg = option("--source") ?? "fixture:sff2";
const label = option("--label") ?? sourceArg;
const rightsConfirmed = args.includes("--rights-confirmed");
const relax = !args.includes("--no-relax");
const mapArg = option("--map");
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const api = `${origin}/__style-import-lab`;
const base = "/@fs" + fileURLToPath(new URL("../", import.meta.url));

// ---- source ---------------------------------------------------------------------------------------------------------------------
let source;
if (sourceArg.startsWith("fixture:")) {
  const response = await fetch(`${api}/fixture?format=${sourceArg.slice(8)}`);
  assert(response.ok, `fixture request failed: ${response.status}`);
  source = await response.json();
} else if (sourceArg.startsWith("file:")) {
  assert(rightsConfirmed, "A file source needs --rights-confirmed (you state you may build and play it).");
  const response = await fetch(`${api}/analyze?authorized=1`, { method: "POST", body: await readFile(sourceArg.slice(5)), headers: { "Content-Type": "application/octet-stream" } });
  source = await response.json();
  assert(response.ok && !source.error, source.error ?? `analysis failed: ${response.status}`);
} else assert.fail("--source must be fixture:<sff1|sff2|lantern-waltz> or file:<path>");
assert(source.playbackAuthorized === true, "The source is not authorized for playback.");

const mapping = mapArg ? Object.fromEntries(mapArg.split(",").map(pair => pair.split("=").map(part => part.trim()))) : undefined;
const progressions = [["A", "C | G | Am | F"], ["B", "Am | F | Dm | E7"], ["C", "Cmaj7 | G/B | Am7 | F/A"], ["D", "Dm7 | G7(b9) | Cm | Cm"], ["E", "C, Am7 | Dm7, G7"]];
const sectionKinds = ["main-a", "main-b", "fill-a", "fill-b"];
const kindLabel = { "main-a": "Main A", "main-b": "Main B", "fill-a": "Fill A", "fill-b": "Fill B" };

const jobs = [];
for (const kind of sectionKinds) jobs.push({ file: `full-mix/${kind}.wav`, group: "section", title: `${kindLabel[kind]} · Full Mix`, sequence: [kind], harmony: "global", text: progressions[0][1], stems: true });
jobs.push({ file: "transitions/main-a_fill-a_main-b_fill-b_main-a_global-A.wav", group: "transition", title: "Chuyển tiếp Main A → Fill A → Main B → Fill B → Main A · Global Mode · vòng A", sequence: ["main-a", "fill-a", "main-b", "fill-b", "main-a"], harmony: "global", text: progressions[0][1] });
jobs.push({ file: "transitions/main-a_fill-a_main-b_fill-b_main-a_section-A.wav", group: "transition", title: "Chuyển tiếp Main A → Fill A → Main B → Fill B → Main A · Section Mode · vòng A", sequence: ["main-a", "fill-a", "main-b", "fill-b", "main-a"], harmony: "section", text: progressions[0][1] });
jobs.push({ file: "transitions/loop-join_main-a_x2.wav", group: "loop", title: "Mối nối khi lặp: Main A → Main A", sequence: ["main-a", "main-a"], harmony: "global", text: progressions[0][1] });
jobs.push({ file: "transitions/loop-join_main-b_x2.wav", group: "loop", title: "Mối nối khi lặp: Main B → Main B", sequence: ["main-b", "main-b"], harmony: "global", text: progressions[0][1] });
for (const [id, text] of progressions) for (const harmony of ["global", "section"]) {
  jobs.push({ file: `progressions/${id}_${harmony}.wav`, group: "progression", title: `Vòng ${id} · ${text} · ${harmony === "global" ? "Global Mode" : "Section Mode"} · Main A → Fill A → Main B → Fill B`,
    sequence: ["main-a", "fill-a", "main-b", "fill-b"], harmony, text, progressionId: id });
}

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const report = { label, generatedBy: "render-r05-validation.mjs", relaxOutOfRange: relax, jobs: [] };
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.__starts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { window.__starts++; return start.apply(this, args); };
  });
  await page.goto(origin);
  report.browser = browser.version();
  const prepared = await page.evaluate(async ({ base, source, mapping, relax, jobs }) => {
    const [scenarios, sff, soundPack, registry, bankModule, audition, schedule, model] = await Promise.all([
      import(base + "style-import-lab/audition-scenarios.ts"), import(base + "sff-style.ts"), import(base + "style-import-lab/sound-pack.ts"),
      import(base + "style-import-lab/mapping-registry.ts"), import(base + "sound-bank.ts"), import(base + "audition.ts"), import(base + "schedule.ts"), import(base + "model.ts"),
    ]);
    const { labSoundPack, labInstrumentCatalog } = soundPack;
    const map = mapping ?? Object.fromEntries(Object.entries(sff.suggestSectionMapping(source)).filter(([kind]) => ["main-a", "main-b", "fill-a", "fill-b"].includes(kind)));
    const rows = sff.describeSffTracks(source, map, labSoundPack);
    const emptyRegistry = registry.emptyMappingRegistry();
    let settings = Object.fromEntries(rows.map(row => [row.id, registry.resolveTrackSettings(row, emptyRegistry, source.sha256, {})]));
    const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
    const noteName = midi => `${names[midi % 12]}${Math.floor(midi / 12) - 1}`;
    const kinds = ["main-a", "main-b", "fill-a", "fill-b"];

    const compileFor = (sequence, tracks) => {
      const plan = { sections: Object.fromEntries([...new Set(sequence)].map(kind => [kind, map[kind]])), tracks, soundPack: labSoundPack, title: "R05" };
      return sff.compileSffStyle(source, plan);
    };
    const mixOf = (style, tracks, solo) => ({ masterGainDb: -9, tracks: Object.fromEntries(style.tracks.map(track => {
      const base = { ...model.mixForTrack({ masterGainDb: 0, tracks: {} }, track), ...tracks[track.id]?.mix };
      return [track.id, solo ? { ...base, solo: track.id === solo, mute: false } : base];
    })) });

    // Pass 1: find every track whose rendered register leaves the instrument's sample range, over every job.
    const overshoot = {};
    const refusedWithoutRelax = [];
    for (const job of jobs) {
      const { style } = compileFor(job.sequence, settings);
      const { score } = scenarios.planAudition(style, { sequence: job.sequence, harmony: job.harmony, progressionText: job.text, mixer: mixOf(style, settings) });
      const check = sff.describePlaybackRegister(score, labSoundPack, {});
      for (const id of check.blockedTrackIds) {
        const track = style.tracks.find(item => item.id === id);
        const instrument = labInstrumentCatalog.find(item => item.id === track.instrumentId);
        const used = score.events.filter(event => event.kind === "note" && event.trackId === id).flatMap(event => [event.midi, ...(event.pitchChanges ?? []).map(change => change.midi)]);
        const entry = overshoot[id] ??= { track: id, instrument: track.instrumentId, allowed: instrument.keyRange, lowest: 127, highest: 0, jobs: [] };
        entry.lowest = Math.min(entry.lowest, ...used); entry.highest = Math.max(entry.highest, ...used);
        entry.jobs.push(job.file);
      }
    }
    for (const entry of Object.values(overshoot)) {
      entry.semitonesAbove = Math.max(0, entry.highest - entry.allowed[1]);
      entry.semitonesBelow = Math.max(0, entry.allowed[0] - entry.lowest);
      entry.highestName = noteName(entry.highest); entry.allowedHighName = noteName(entry.allowed[1]);
      entry.jobs = [...new Set(entry.jobs)].length;
    }
    if (relax) settings = Object.fromEntries(Object.entries(settings).map(([id, value]) => [id, overshoot[id] ? { ...value, allowOutOfRange: true } : value]));
    else for (const entry of Object.values(overshoot)) refusedWithoutRelax.push(entry.track);

    // Voice matching table, from the source and the compiled tracks.
    const mappedSections = kinds.filter(kind => map[kind]).map(kind => source.sections.find(section => section.name === map[kind]));
    const voiceRows = rows.map(row => {
      const chosen = settings[row.id]?.instrumentId;
      const instrument = labInstrumentCatalog.find(item => item.id === chosen);
      const evidence = mappedSections.flatMap(section => section.tracks.filter(track => track.selector === row.selector));
      const merge = key => evidence.map(item => item[key]).filter(Boolean);
      const med = values => { const sorted = values.slice().sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null; };
      const velocity = merge("velocityMinMedianMax"), gate = merge("gateTicksMinMedianMax");
      const drums = row.kind === "drum" && chosen ? sff.describeDrumKeys(source, map, row.id, chosen, labSoundPack, settings[row.id]?.drumMap) : [];
      return {
        id: row.id, kind: row.kind, role: row.role, sourceChannel: row.sourceChannel, destinationChannels: row.destinationChannels, sourceVoice: row.sourceVoice, sourceBank: row.sourceBank,
        sourceFamily: row.sourceFamily, suggested: row.suggestedInstrumentId, chosen, chosenName: instrument?.displayName, chosenFamily: instrument?.family, chosenKeyRange: instrument?.keyRange,
        chosenArticulations: instrument?.articulations, sourceMidiRange: row.midiRange, sourceArticulations: row.articulations, notes: evidence.reduce((sum, item) => sum + item.noteCount, 0),
        velocity: velocity.length ? [Math.min(...velocity.map(v => v[0])), med(velocity.map(v => v[1])), Math.max(...velocity.map(v => v[2]))] : null,
        gateMs: gate.length ? [Math.min(...gate.map(v => v[0])), med(gate.map(v => v[1])), Math.max(...gate.map(v => v[2]))].map(ticks => Math.round(ticks / source.ppq * 60000 / (mappedSections[0]?.bpm ?? 95))) : null,
        mix: { gainDb: row.mix.gainDb, pan: row.mix.pan }, controllers: evidence.length ? evidence[0].controllerEvents : null,
        drumKeys: drums.map(key => ({ midi: key.midi, source: key.sourceLabel, target: key.targetKey })),
        rangeOvershoot: overshoot[row.id] ?? null,
      };
    });

    window.__r05 = { scenarios, sff, soundPack, bankModule, audition, schedule, model, settings, map, compileFor, mixOf, noteName };
    return { map, voiceRows, overshoot: Object.values(overshoot), refusedWithoutRelax,
      sections: mappedSections.map(section => ({ name: section.name, bars: section.bars, meter: section.meter, bpm: section.bpm, notes: section.notes.length })),
      source: { format: source.format, sha256: source.sha256, ppq: source.ppq, noteCount: source.noteCount, warnings: source.warnings } };
  }, { base, source, mapping, relax, jobs });
  Object.assign(report, prepared);

  const context = { count: 0 };
  for (const job of jobs) {
    const result = await page.evaluate(async ({ job }) => {
      const { scenarios, sff, soundPack, bankModule, audition, schedule, settings, compileFor, mixOf, noteName } = window.__r05;
      const { labSoundPack } = soundPack;
      const { style, warnings } = compileFor(job.sequence, settings);
      const stemOf = job.stems ? style.tracks.map(track => track.id) : [];
      const plan = scenarios.planAudition(style, { sequence: job.sequence, harmony: job.harmony, progressionText: job.text, mixer: mixOf(style, settings) });
      const { score } = plan;
      const bank = await bankModule.loadSoundBank(new OfflineAudioContext(2, 128, 44100), labSoundPack, bankModule.requiredInstruments(score), new bankModule.DecodedSampleCache(48 * 1024 * 1024));
      const encode = buffer => {
        const { bytes, peak } = audition.encodeWav(buffer);
        const pcm = new Uint8Array(bytes); const blocks = [];
        for (let i = 0; i < pcm.length; i += 8192) blocks.push(String.fromCharCode(...pcm.subarray(i, i + 8192)));
        return { data: btoa(blocks.join("")), peak };
      };
      const measure = buffer => {
        const rate = buffer.sampleRate;
        let peak = 0, sum = 0, count = 0, over = 0, nearFull = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          const data = buffer.getChannelData(channel);
          for (let i = 0; i < data.length; i++) {
            const value = Math.abs(data[i]);
            if (value > peak) peak = value;
            if (value > 1) over++;
            if (value >= 0.999) nearFull++;
            sum += data[i] * data[i]; count++;
          }
        }
        const db = value => value > 0 ? Math.round(20 * Math.log10(value) * 100) / 100 : -Infinity;
        return { peak, peakDb: db(peak), rmsDb: db(Math.sqrt(sum / count)), samplesOverFullScale: over, samplesAtFullScale: nearFull, seconds: buffer.length / rate };
      };
      const windowRms = (buffer, from, to) => {
        let sum = 0, count = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          const data = buffer.getChannelData(channel);
          for (let i = Math.max(0, Math.floor(from * buffer.sampleRate)); i < Math.min(data.length, Math.ceil(to * buffer.sampleRate)); i++) { sum += data[i] * data[i]; count++; }
        }
        return count ? Math.round(20 * Math.log10(Math.sqrt(sum / count) || 1e-9) * 10) / 10 : null;
      };
      const maxStep = (buffer, centre, half) => {
        let worst = 0;
        const data = buffer.getChannelData(0);
        for (let i = Math.max(1, Math.floor((centre - half) * buffer.sampleRate)); i < Math.min(data.length, Math.ceil((centre + half) * buffer.sampleRate)); i++) worst = Math.max(worst, Math.abs(data[i] - data[i - 1]));
        return Math.round(worst * 10000) / 10000;
      };
      const tickSeconds = schedule.secondsPerTick(score.tempoBpm);
      const scheduled = new schedule.PlaybackSchedule(score, 0).between(0, score.durationTicks);
      window.__starts = 0;
      const full = await audition.renderAudition(score, bank, plan.project.mixer);
      const sounded = window.__starts;
      const fullWav = encode(full.buffer);
      const stats = measure(full.buffer);

      // Per track and per section: density, register, velocity, durations.
      const median = values => { const sorted = values.slice().sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null; };
      const perTrack = style.tracks.map(track => {
        const sectionsOf = score.sections.map(section => {
          const events = score.events.filter(event => event.trackId === track.id && event.startTick >= section.startTick && event.startTick < section.endTick);
          const notes = events.filter(event => event.kind === "note");
          const midis = notes.flatMap(event => [event.midi, ...(event.pitchChanges ?? []).map(change => change.midi)]);
          return { section: section.id, type: section.type, events: events.length, notes: notes.length, hits: events.length - notes.length,
            lowest: midis.length ? Math.min(...midis) : null, highest: midis.length ? Math.max(...midis) : null,
            velocity: events.length ? [Math.min(...events.map(e => e.velocity)), median(events.map(e => e.velocity)), Math.max(...events.map(e => e.velocity))] : null,
            durationMs: events.length ? Math.round(median(events.map(e => (e.endTick - e.startTick) * tickSeconds * 1000))) : null };
        });
        return { track: track.id, label: track.label, instrument: track.instrumentId, sections: sectionsOf };
      });

      // Boundaries between sections: level just before and after, and the largest sample step across the join.
      const boundaries = score.sections.slice(1).map((section, index) => {
        const at = section.startTick * tickSeconds;
        return { from: score.sections[index].type, to: section.type, atSeconds: Math.round(at * 1000) / 1000,
          rmsDbBefore: windowRms(full.buffer, at - 0.12, at), rmsDbAfter: windowRms(full.buffer, at, at + 0.12), maxSampleStep: maxStep(full.buffer, at, 0.003) };
      });
      const stems = [];
      const stemSum = full.buffer.numberOfChannels ? Array.from({ length: full.buffer.numberOfChannels }, () => new Float32Array(full.buffer.length)) : [];
      for (const id of stemOf) {
        const solo = await audition.renderAudition(score, bank, mixOf(style, settings, id));
        solo.buffer.getChannelData(0).forEach((value, i) => { stemSum[0][i] += value; });
        solo.buffer.getChannelData(1).forEach((value, i) => { stemSum[1][i] += value; });
        const wav = encode(solo.buffer);
        stems.push({ track: id, instrument: style.tracks.find(t => t.id === id).instrumentId, data: wav.data, ...measure(solo.buffer) });
      }
      // The mix of stems must equal the full mix: a missing or duplicated bus would show here.
      let stemSumError = null;
      if (stemOf.length) {
        stemSumError = 0;
        for (let channel = 0; channel < 2; channel++) {
          const reference = full.buffer.getChannelData(channel);
          for (let i = 0; i < reference.length; i++) stemSumError = Math.max(stemSumError, Math.abs(reference[i] - stemSum[channel][i]));
        }
        stemSumError = Math.round(stemSumError * 1e7) / 1e7;
      }
      const endSeconds = full.buffer.length / full.buffer.sampleRate;
      return {
        stemSumError, tailRmsDb: windowRms(full.buffer, endSeconds - 0.3, endSeconds),
        data: fullWav.data, tempoBpm: score.tempoBpm, bars: score.durationTicks / score.barTicks, durationSeconds: score.durationTicks * tickSeconds,
        sections: score.sections.map(section => ({ id: section.id, type: section.type, startBar: section.startTick / score.barTicks + 1, bars: section.bars })),
        chords: scenarios.chordsByBar(score), harmonyTexts: plan.steps.map(step => ({ id: step.id, text: step.harmonyText })),
        events: score.events.length, scheduledOccurrences: scheduled.length, sourcesStarted: sounded, peakVoices: full.peakVoices,
        releaseCutoffs: scheduled.filter(item => item.cutoff !== undefined && item.cutoff < item.end + 0).length,
        stats, perTrack, boundaries, warnings, stems,
        instruments: style.tracks.map(track => ({ id: track.id, instrument: track.instrumentId, gainDb: mixOf(style, settings).tracks[track.id].gainDb, pan: mixOf(style, settings).tracks[track.id].pan })),
        loopJoin: job.group === "loop" ? { atSeconds: boundaries[0].atSeconds, rmsDbBefore: boundaries[0].rmsDbBefore, rmsDbAfter: boundaries[0].rmsDbAfter, maxSampleStep: boundaries[0].maxSampleStep,
          typicalMaxStep: maxStep(full.buffer, boundaries[0].atSeconds / 2, boundaries[0].atSeconds / 2 - 0.01) } : undefined,
      };
    }, { job });
    const { data, stems, ...rest } = result;
    const file = resolve(output, job.file);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(data, "base64"));
    const stemFiles = [];
    for (const stem of stems) {
      const name = `stems/${job.sequence[0]}/${stem.track.replace(/:/g, "-")}_${stem.instrument}.wav`;
      await mkdir(resolve(output, dirname(name)), { recursive: true });
      await writeFile(resolve(output, name), Buffer.from(stem.data, "base64"));
      const { data: _omit, ...measure } = stem;
      stemFiles.push({ file: name, ...measure });
    }
    report.jobs.push({ file: job.file, group: job.group, title: job.title, harmony: job.harmony, progression: job.text, progressionId: job.progressionId, sequence: job.sequence, ...rest, stems: stemFiles });
    context.count++;
    console.log(`${job.file}: ${rest.durationSeconds.toFixed(1)} s · peak ${rest.stats.peakDb} dB · rms ${rest.stats.rmsDb} dB · ${rest.sourcesStarted}/${rest.scheduledOccurrences} voices started`);
  }
  await writeFile(resolve(output, "render-report.json"), JSON.stringify(report, null, 2) + "\n");
  await writeFile(resolve(output, "index.html"), pageHtml(report));
  console.log(`${context.count} renders written to ${output}`);
} finally {
  await browser.close();
}

function esc(text) { return String(text).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]); }

function pageHtml(report) {
  const rows = job => job.chords.map(row => `<tr data-t="${((row.bar - 1) * job.durationSeconds / job.bars).toFixed(3)}"><td>${row.bar}</td><td>${esc(row.section)}</td><td>${esc(row.chords.join(" · "))}</td></tr>`).join("");
  const instruments = job => job.instruments.map(item => `${esc(item.id)} → ${esc(item.instrument)} (${item.gainDb} dB, pan ${item.pan})`).join("<br>");
  const stems = job => job.stems.length ? `<details><summary>Stem (${job.stems.length} track)</summary>${job.stems.map(stem =>
    `<p><strong>${esc(stem.track)}</strong> · ${esc(stem.instrument)} · peak ${stem.peakDb} dB · rms ${stem.rmsDb} dB<br><audio controls preload="none" src="${esc(stem.file)}"></audio></p>`).join("")}</details>` : "";
  const groups = [["section", "1 · Full Mix từng section"], ["transition", "2 · Chuyển tiếp giữa các section"], ["loop", "3 · Mối nối khi lặp"], ["progression", "4 · Năm vòng hòa âm A–E (Global và Section Mode)"]];
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MT-05V2.R05 · Bản nghe kiểm chứng</title>
<style>body{font:15px/1.5 system-ui;margin:1rem auto;max-width:980px;padding:0 1rem;color:#1b1b1b}section{border:1px solid #bbb;border-radius:8px;padding:1rem;margin:1rem 0}audio{width:100%}table{border-collapse:collapse;font-size:13px}td,th{border:1px solid #ddd;padding:2px 8px;text-align:left}tr.on{background:#fff3b0}.note{background:#fff7e0;border:1px solid #e3c16f;padding:.6rem 1rem;border-radius:8px}code{background:#f1f1f1;padding:0 4px}</style>
<h1>MT-05V2.R05 · Bản nghe kiểm chứng</h1>
<p class="note"><strong>Nguồn:</strong> ${esc(report.label)} · ${esc(report.source.format)} · SHA-256 <code>${esc(report.source.sha256.slice(0, 16))}…</code>. Phát bằng compiler, scheduler, sampler và Core Sound Library 03D hiện hành. Các số đo trong trang chỉ là số đo kỹ thuật; <strong>chất lượng âm nhạc do chủ dự án nghe và quyết định</strong>.
Âm sắc theo track được liệt kê dưới mỗi bản nghe. Track nào vượt âm vực mẫu được bật “nội suy mẫu” (mục “Âm vực” trong báo cáo).</p>
<p>Mapping section: ${Object.entries(report.map).map(([kind, name]) => `${esc(kind)} ← ${esc(name)}`).join(" · ")}</p>
${groups.map(([group, heading]) => `<h2>${heading}</h2>` + report.jobs.filter(job => job.group === group).map(job => `<section><h3>${esc(job.title)}</h3>
<p>${job.tempoBpm} BPM · ${job.bars} ô · ${job.durationSeconds.toFixed(1)} s · vòng hợp âm <code>${esc(job.progression)}</code> · ${job.harmony === "global" ? "Global Mode" : "Section Mode"}</p>
<audio controls preload="none" src="${esc(job.file)}" data-tempo="${job.tempoBpm}"></audio>
<p>peak ${job.stats.peakDb} dB · RMS ${job.stats.rmsDb} dB · mẫu chạm 0 dBFS: ${job.stats.samplesAtFullScale} · đuôi cuối bản (0,3 s) ${job.tailRmsDb} dB · giọng khởi phát ${job.sourcesStarted}/${job.scheduledOccurrences}</p>
<details><summary>Hợp âm theo ô và track/âm sắc</summary><table><tr><th>Ô</th><th>Section</th><th>Hợp âm</th></tr>${rows(job)}</table><p>${instruments(job)}</p></details>${stems(job)}</section>`).join("")).join("")}
<script>for(const a of document.querySelectorAll("audio[data-tempo]")){const rows=[...a.closest("section").querySelectorAll("tr[data-t]")];a.addEventListener("timeupdate",()=>{let on=-1;rows.forEach((r,i)=>{if(a.currentTime>=Number(r.dataset.t))on=i});rows.forEach((r,i)=>r.classList.toggle("on",i===on))})}</script></html>`;
}
