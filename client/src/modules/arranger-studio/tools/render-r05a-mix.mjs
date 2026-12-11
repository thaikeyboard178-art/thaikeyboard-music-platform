// MT-05V2.R05A · Style Mixer calibration renderer.
// Renders one Style, through the production compiler, scheduler, sampler and Core Sound Library (Style Import Lab dev server), under several
// Style Mixer profiles and measures what each profile does. A profile is an ordinary Style configuration (schemaVersion 2, the file the Lab
// exports and restores), so a profile that renders here loads in the Lab unchanged.
//
//   ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   node render-r05a-mix.mjs <output dir> --source file:<Style.prs> --rights-confirmed \
//     --map "main-a=Main B,main-b=Main C,fill-a=Fill In BB,fill-b=Fill In CC" \
//     --profiles "A=<a.json>,B=<b.json>,C=<c.json>" [--anchor A] [--analyze-only | --match-only | --page-only]
//
// Only the mixer differs between profiles: note events, timing, velocity, duration, CASM, section mapping and sound selection are identical
// (the report carries a fingerprint of the event list per render to show it). Loudness matching is one master-gain offset per profile
// (no compressor, limiter, EQ or reverb), measured on the "Vòng A" sequence, so a profile is judged on balance and not on being louder.
// Output made from a Style file is for internal validation by the person who confirmed the rights and must not be committed or distributed.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const output = args[0];
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
assert(output && !output.startsWith("--"), "Pass an output directory first.");
const sourceArg = option("--source");
assert(sourceArg?.startsWith("file:"), "--source must be file:<path>.");
assert(args.includes("--rights-confirmed"), "A file source needs --rights-confirmed (you state you may build and play it).");
const mapping = option("--map") ? Object.fromEntries(option("--map").split(",").map(pair => pair.split("=").map(part => part.trim()))) : undefined;
const profileFiles = Object.fromEntries((option("--profiles") ?? "").split(",").filter(Boolean).map(pair => { const i = pair.indexOf("="); return [pair.slice(0, i), pair.slice(i + 1)]; }));
assert(Object.keys(profileFiles).length, "Pass --profiles A=<json>,B=<json>.");
const anchorName = option("--anchor") ?? Object.keys(profileFiles)[0];
assert(profileFiles[anchorName], "The anchor profile is not in --profiles.");
// R06: --labels "A=Source Mix,B=Basic Mix" names the profiles of another comparison (default: the three R05A profiles).
const names = { A: "A — Original R05 Mix", B: "B — Balanced Mix", C: "C — Groove-focused Mix",
  ...Object.fromEntries((option("--labels") ?? "").split(",").filter(Boolean).map(pair => { const i = pair.indexOf("="); return [pair.slice(0, i), `${pair.slice(0, i)} — ${pair.slice(i + 1)}`]; })) };
const pageOnly = args.includes("--page-only");
// R06: --title "…" names the comparison page (default: the R05A FunkPopRock page).
const pageTitle = option("--title") ?? "MT-05V2.R05A · So sánh Mixer A/B/C — FunkPopRock";
const analyzeOnly = args.includes("--analyze-only");
const matchOnly = args.includes("--match-only");
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const api = `${origin}/__style-import-lab`;
const base = "/@fs" + fileURLToPath(new URL("../", import.meta.url));

const response = await fetch(`${api}/analyze?authorized=1`, { method: "POST", body: await readFile(sourceArg.slice(5)), headers: { "Content-Type": "application/octet-stream" } });
const source = await response.json();
assert(response.ok && !source.error, source.error ?? `analysis failed: ${response.status}`);
assert(source.playbackAuthorized === true, "The source is not authorized for playback.");
const profiles = Object.fromEntries(await Promise.all(Object.entries(profileFiles).map(async ([name, file]) => [name, JSON.parse(await readFile(file, "utf8"))])));
for (const [name, profile] of Object.entries(profiles)) assert(profile.sourceSha256 === source.sha256, `Profile ${name} is for another Style file.`);

const progressions = { A: "C | G | Am | F", C: "Cmaj7 | G/B | Am7 | F/A" };
const fourSections = ["main-a", "fill-a", "main-b", "fill-b"];
const allScenarios = [
  { id: "main-ab", file: "main-a_main-b", title: "Main A → Main B · Full Mix · vòng A (Style chỉ có hai section Main)", sequence: ["main-a", "main-b"], text: progressions.A },
  { id: "main-a", file: "main-a", title: "Main A · Full Mix · vòng A", sequence: ["main-a"], text: progressions.A },
  { id: "main-b", file: "main-b", title: "Main B · Full Mix · vòng A", sequence: ["main-b"], text: progressions.A },
  { id: "sequence", file: "sequence-main-a_fill-a_main-b_fill-b_main-a", title: "Chuỗi Main A → Fill A → Main B → Fill B → Main A · vòng A", sequence: [...fourSections, "main-a"], text: progressions.A },
  { id: "progression-a", file: "progression-A", title: "Vòng hòa âm A · C | G | Am | F · Main A → Fill A → Main B → Fill B", sequence: fourSections, text: progressions.A },
  { id: "progression-c", file: "progression-C", title: "Vòng hòa âm C · Cmaj7 | G/B | Am7 | F/A · Main A → Fill A → Main B → Fill B", sequence: fourSections, text: progressions.C },
];
// R06: a Style that maps fewer than four sections (for example a 6/8 Style with Main A and Main B only) gets only the scenarios it can play.
const mappedSections = mapping ? new Set(Object.keys(mapping)) : new Set(fourSections);
const scenarios = allScenarios.filter(scenario => scenario.sequence.every(id => mappedSections.has(id)) && (scenario.id !== "main-ab" || mappedSections.size < 4));
const matchOn = scenarios.find(scenario => scenario.id === "progression-a") ?? scenarios.find(scenario => scenario.id === "main-ab");
const stemScenarios = new Set([matchOn.id, "progression-c"]);
const round = (value, digits = 2) => Number.isFinite(value) ? Math.round(value * 10 ** digits) / 10 ** digits : null;

if (pageOnly) {
  // Rebuild index.html from an existing mix-report.json without rendering again.
  const report = JSON.parse(await readFile(resolve(output, "mix-report.json"), "utf8"));
  await writeFile(resolve(output, "index.html"), pageHtml(report));
  console.log(`index.html rebuilt in ${output}`);
  process.exit(0);
}

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const report = { generatedBy: "render-r05a-mix.mjs", anchor: anchorName, matchedOn: matchOn.id, source: { format: source.format, sha256: source.sha256, ppq: source.ppq },
  loudness: "ITU-R BS.1770 K-weighted, gated integrated (LUFS scale; relative use only)", profiles: {}, scenarios: scenarios.map(({ id, file, title, sequence, text }) => ({ id, file, title, sequence, text })) };
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.__starts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { window.__starts++; return start.apply(this, args); };
  });
  await page.goto(origin);
  report.browser = browser.version();
  const prepared = await page.evaluate(async ({ base, source, mapping, profiles }) => {
    const [scenariosModule, sff, soundPack, registry, bankModule, audition, model, loud, schedule] = await Promise.all([
      import(base + "style-import-lab/audition-scenarios.ts"), import(base + "sff-style.ts"), import(base + "style-import-lab/sound-pack.ts"),
      import(base + "style-import-lab/mapping-registry.ts"), import(base + "sound-bank.ts"), import(base + "audition.ts"), import(base + "model.ts"),
      import(base + "tools/loudness.mjs"), import(base + "schedule.ts")]);
    const { labSoundPack } = soundPack;
    const map = mapping ?? Object.fromEntries(Object.entries(sff.suggestSectionMapping(source)).filter(([kind]) => ["main-a", "main-b", "fill-a", "fill-b"].includes(kind)));
    const rows = sff.describeSffTracks(source, map, labSoundPack);
    const emptyRegistry = registry.emptyMappingRegistry();
    // The same resolution the Lab uses when it restores a configuration: the profile's per-track settings override the importer defaults.
    const settingsOf = profile => Object.fromEntries(rows.map(row => [row.id, registry.resolveTrackSettings(row, emptyRegistry, source.sha256, profile.tracks?.[row.id] ?? {})]));
    window.__r05a = { source, scenariosModule, sff, labSoundPack, bankModule, audition, model, loud, schedule, map, rows, settingsOf, profiles, cache: new bankModule.DecodedSampleCache(96 * 1024 * 1024) };
    return { map, rows: rows.map(row => ({ id: row.id, role: row.role, kind: row.kind, sourceVoice: row.sourceVoice, sourceBank: row.sourceBank,
      importerGainDb: row.mix.gainDb, importerPan: row.mix.pan })) };
  }, { base, source, mapping, profiles });
  report.map = prepared.map;
  report.importerRows = prepared.rows;

  // One render of one scenario under one profile: full mix, optional per-track stems and the measurements. WAV bytes leave the page only on request.
  async function render(profileName, scenario, masterGainDb, { wav = false, stems = false } = {}) {
    return page.evaluate(async ({ profileName, scenario, masterGainDb, wav, stems }) => {
      const { source, scenariosModule, sff, labSoundPack, bankModule, audition, model, loud, schedule, map, settingsOf, profiles, cache } = window.__r05a;
      const settings = settingsOf(profiles[profileName]);
      const plan = { sections: Object.fromEntries([...new Set(scenario.sequence)].map(kind => [kind, map[kind]])), tracks: settings, soundPack: labSoundPack, title: "R05A" };
      const { style } = sff.compileSffStyle(source, plan);
      const mixOf = solo => ({ masterGainDb, tracks: Object.fromEntries(style.tracks.map(track => {
        const own = { ...model.mixForTrack({ masterGainDb: 0, tracks: {} }, track), ...settings[track.id]?.mix };
        return [track.id, solo ? { ...own, solo: track.id === solo, mute: false } : own];
      })) });
      const audit = scenariosModule.planAudition(style, { sequence: scenario.sequence, harmony: "global", progressionText: scenario.text, mixer: mixOf() });
      const { score } = audit;
      const bank = await bankModule.loadSoundBank(new OfflineAudioContext(2, 128, 44100), labSoundPack, bankModule.requiredInstruments(score), cache);
      const encode = buffer => {
        const { bytes } = audition.encodeWav(buffer);
        const pcm = new Uint8Array(bytes), blocks = [];
        for (let i = 0; i < pcm.length; i += 8192) blocks.push(String.fromCharCode(...pcm.subarray(i, i + 8192)));
        return btoa(blocks.join(""));
      };
      const measure = buffer => {
        const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
        let peak = 0, over = 0, sum = 0, count = 0;
        for (const channel of channels) for (let i = 0; i < channel.length; i++) { const value = Math.abs(channel[i]); if (value > peak) peak = value; if (value >= 0.999) over++; sum += channel[i] * channel[i]; count++; }
        return { integratedLufs: loud.integratedLoudness(channels, buffer.sampleRate), momentaryMaxLufs: loud.momentaryMax(channels, buffer.sampleRate),
          peakDb: loud.toDb(peak), rmsDb: loud.toDb(Math.sqrt(sum / count)), samplesAtFullScale: over };
      };
      const fingerprint = (() => { let hash = 2166136261; const add = value => { hash = Math.imul(hash ^ value, 16777619) >>> 0; };
        for (const event of score.events) { add(event.startTick); add(event.endTick); add(event.velocity); add(event.kind === "note" ? event.midi : event.hit.length); add([...event.trackId].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)); }
        return hash.toString(16); })();
      window.__starts = 0;
      const full = await audition.renderAudition(score, bank, mixOf());
      const started = window.__starts;
      const scheduled = new schedule.PlaybackSchedule(score, 0).between(0, score.durationTicks).length;
      const result = { ...measure(full.buffer), eventFingerprint: fingerprint, events: score.events.length, scheduledOccurrences: scheduled, sourcesStarted: started,
        durationSeconds: score.durationTicks * schedule.secondsPerTick(score.tempoBpm), tempoBpm: score.tempoBpm, chords: scenariosModule.chordsByBar(score),
        sections: score.sections.map(section => ({ id: section.id, type: section.type, startBar: section.startTick / score.barTicks + 1, bars: section.bars })),
        mixer: { masterGainDb, tracks: Object.fromEntries(style.tracks.map(track => { const mix = mixOf().tracks[track.id]; return [track.id, { instrument: track.instrumentId, gainDb: mix.gainDb, pan: mix.pan }]; })) } };
      if (wav) result.data = encode(full.buffer);
      if (stems) {
        const sum = [new Float32Array(full.buffer.length), new Float32Array(full.buffer.length)];
        result.stems = [];
        for (const track of style.tracks) {
          const solo = await audition.renderAudition(score, bank, mixOf(track.id));
          for (let channel = 0; channel < 2; channel++) { const data = solo.buffer.getChannelData(channel); for (let i = 0; i < data.length; i++) sum[channel][i] += data[i]; }
          const active = score.events.some(event => event.trackId === track.id);
          result.stems.push({ track: track.id, instrument: track.instrumentId, events: score.events.filter(event => event.trackId === track.id).length, ...(active ? measure(solo.buffer) : { integratedLufs: null, momentaryMaxLufs: null, peakDb: null, rmsDb: null, samplesAtFullScale: 0 }) });
        }
        let worst = 0;
        for (let channel = 0; channel < 2; channel++) { const reference = full.buffer.getChannelData(channel); for (let i = 0; i < reference.length; i++) worst = Math.max(worst, Math.abs(reference[i] - sum[channel][i])); }
        result.stemSumError = worst;
      }
      return result;
    }, { profileName, scenario, masterGainDb, wav, stems });
  }

  // ---- loudness matching: one master offset per profile, measured on the anchor scenario -----------------------------------------
  const anchorMaster = profiles[anchorName].masterGainDb;
  const anchorLoudness = (await render(anchorName, matchOn, anchorMaster)).integratedLufs;
  report.anchorLoudnessLufs = round(anchorLoudness);
  const masters = {};
  for (const name of Object.keys(profiles)) {
    const declared = profiles[name].masterGainDb;
    if (name === anchorName) { masters[name] = { declared, applied: declared, offsetDb: 0, matchedLufs: round(anchorLoudness), limitedByMaximum: false }; continue; }
    const first = await render(name, matchOn, declared);
    let applied = Math.round((declared + anchorLoudness - first.integratedLufs) * 10) / 10;
    const limited = applied > 0;
    if (limited) applied = 0;
    const check = await render(name, matchOn, applied);
    masters[name] = { declared, applied, offsetDb: round(applied - declared, 1), measuredBeforeLufs: round(first.integratedLufs), matchedLufs: round(check.integratedLufs), limitedByMaximum: limited };
    console.log(`profile ${name}: master ${declared} → ${applied} dB, ${round(first.integratedLufs)} → ${round(check.integratedLufs)} LUFS (anchor ${round(anchorLoudness)})`);
  }
  report.masters = masters;
  if (matchOnly) {
    await mkdir(output, { recursive: true });
    await writeFile(resolve(output, "match.json"), JSON.stringify({ anchor: anchorName, anchorLoudnessLufs: report.anchorLoudnessLufs, masters }, null, 2) + "\n");
  } else if (analyzeOnly) {
    for (const name of Object.keys(profiles)) {
      report.profiles[name] = { analysis: {} };
      for (const scenario of scenarios.filter(item => stemScenarios.has(item.id))) {
        const result = await render(name, scenario, masters[name].applied, { stems: true });
        report.profiles[name].analysis[scenario.id] = result;
      }
    }
    await mkdir(output, { recursive: true });
    await writeFile(resolve(output, "stem-analysis.json"), JSON.stringify(report, null, 2) + "\n");
    console.log(`stem analysis → ${resolve(output, "stem-analysis.json")}`);
  } else {
    for (const name of Object.keys(profiles)) {
      const entry = report.profiles[name] = { master: masters[name], configuration: profiles[name], renders: {} };
      for (const scenario of scenarios) {
        const result = await render(name, scenario, masters[name].applied, { wav: true, stems: stemScenarios.has(scenario.id) });
        const { data, ...measured } = result;
        const file = `${name}/${scenario.file}.wav`;
        await mkdir(resolve(output, dirname(file)), { recursive: true });
        await writeFile(resolve(output, file), Buffer.from(data, "base64"));
        entry.renders[scenario.id] = { file, ...measured };
        console.log(`${file}: ${round(measured.durationSeconds, 1)} s · ${round(measured.integratedLufs, 1)} LUFS · peak ${round(measured.peakDb, 1)} dB · ${measured.sourcesStarted}/${measured.scheduledOccurrences} voices`);
      }
    }
    await writeFile(resolve(output, "mix-report.json"), JSON.stringify(report, null, 2) + "\n");
    await writeFile(resolve(output, "index.html"), pageHtml(report));
    console.log(`written to ${output}`);
  }
} finally {
  await browser.close();
}

function esc(text) { return String(text).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]); }

function pageHtml(report) {
  const profileNames = Object.keys(report.profiles);
  const first = report.profiles[profileNames[0]].renders[matchOn.id];
  const trackIds = Object.keys(first.mixer.tracks);
  const rowLabel = id => { const row = report.importerRows.find(item => item.id === id); return `${id} · ${row?.role ?? ""}`; };
  const cc7 = db => db <= 0 ? Math.round(127 * 10 ** (db / 20)) : "—";
  const mixerTable = `<table><tr><th>Track</th><th>Âm sắc Core</th>${profileNames.map(name => `<th colspan="3">${esc(names[name] ?? name)}</th>`).join("")}</tr>
<tr><th></th><th></th>${profileNames.map(() => "<th>dB</th><th>Volume</th><th>CC7*</th>").join("")}</tr>
${trackIds.map(id => `<tr><td>${esc(rowLabel(id))}</td><td>${esc(first.mixer.tracks[id].instrument)}</td>${profileNames.map(name => {
    const mix = report.profiles[name].renders[matchOn.id].mixer.tracks[id];
    return `<td>${mix.gainDb.toFixed(1)}</td><td>${(10 ** (mix.gainDb / 20) * 100).toFixed(0)}%</td><td>${cc7(mix.gainDb)}</td>`;
  }).join("")}</tr>`).join("")}
<tr><td><strong>Master</strong></td><td></td>${profileNames.map(name => { const master = report.profiles[name].master; return `<td>${master.applied.toFixed(1)}</td><td>${(10 ** (master.applied / 20) * 100).toFixed(0)}%</td><td></td>`; }).join("")}</tr></table>
<p class="small">*CC7 tương đương nếu CC11 = 127 (chỉ có nghĩa khi ≤ 0 dB). Pan không đổi giữa các phương án.</p>`;
  const stems = report.profiles[profileNames[0]].renders[matchOn.id].stems;
  const stemTable = `<table><tr><th>Track</th>${profileNames.map(name => `<th>${esc(names[name] ?? name)}<br>stem LUFS · so với Standard Kit</th>`).join("")}</tr>
${stems.map(stem => `<tr><td>${esc(rowLabel(stem.track))}</td>${profileNames.map(name => {
    const list = report.profiles[name].renders[matchOn.id].stems;
    const kit = list.find(item => item.track === "0:10")?.integratedLufs;
    const item = list.find(row => row.track === stem.track);
    return item.integratedLufs === null ? "<td>không phát</td>" : `<td>${item.integratedLufs.toFixed(1)} · ${(item.integratedLufs - kit >= 0 ? "+" : "")}${(item.integratedLufs - kit).toFixed(1)} dB</td>`;
  }).join("")}</tr>`).join("")}</table>`;
  const scenarioBlock = scenario => `<section class="scenario" data-id="${scenario.id}"><h3>${esc(scenario.title)}</h3>
<div class="switch">${profileNames.map((name, index) => `<button type="button" data-profile="${name}" aria-pressed="${index === 0}"><span class="label" data-real="${esc(names[name] ?? name)}">${esc(names[name] ?? name)}</span></button>`).join("")}
<button type="button" class="play">▶ Phát / dừng</button></div>
${profileNames.map((name, index) => `<audio preload="auto" data-profile="${name}" src="${esc(report.profiles[name].renders[scenario.id].file)}"${index ? " hidden" : ""}></audio>`).join("")}
<table class="levels"><tr><th>Phương án</th><th>Loudness (LUFS)</th><th>Peak (dBFS)</th><th>Mẫu chạm 0 dBFS</th></tr>
${profileNames.map(name => { const item = report.profiles[name].renders[scenario.id]; return `<tr><td>${esc(names[name] ?? name)}</td><td>${item.integratedLufs.toFixed(1)}</td><td>${item.peakDb.toFixed(1)}</td><td>${item.samplesAtFullScale}</td></tr>`; }).join("")}</table></section>`;
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(pageTitle)}</title>
<style>body{font:15px/1.5 system-ui;margin:1rem auto;max-width:1040px;padding:0 1rem;color:#1b1b1b}section{border:1px solid #bbb;border-radius:8px;padding:1rem;margin:1rem 0}
table{border-collapse:collapse;font-size:.85rem;margin:.5rem 0}td,th{border:1px solid #ccc;padding:.2rem .5rem;text-align:left}.note{background:#fff6dd;border:1px solid #e3c870;padding:.6rem .8rem;border-radius:6px}
.switch{display:flex;gap:.5rem;flex-wrap:wrap;margin:.5rem 0}button{font:inherit;padding:.45rem .8rem;border:1px solid #666;border-radius:6px;background:#f3f3f3;cursor:pointer}
button[aria-pressed=true]{background:#1f3a5f;color:#fff}.play{margin-left:auto}.small{font-size:.8rem;color:#555}#blind-bar{position:sticky;top:0;background:#fff;padding:.5rem 0;border-bottom:1px solid #ddd;z-index:2}</style>
<h1>${esc(pageTitle)}</h1>
<p class="note"><strong>Nguồn:</strong> ${esc(report.source.format)} · SHA-256 <code>${esc(report.source.sha256.slice(0, 16))}…</code> · mapping ${Object.entries(report.map).map(([kind, name]) => `${esc(kind)} ← ${esc(name)}`).join(" · ")}.
Chỉ khác nhau mixer: nốt, timing, velocity, CASM, hòa âm và âm sắc giống hệt (dấu vân tay danh sách sự kiện trùng nhau trong <code>mix-report.json</code>).
Mức tổng được cân bằng bằng <em>master gain</em> theo loudness BS.1770 (không compressor, limiter, EQ hay reverb), nên bản nghe to hơn không phải là bản tốt hơn.
Chất lượng mixing do chủ dự án quyết định; trang này không kết luận phương án nào đạt.</p>
<div id="blind-bar"><label><input type="checkbox" id="blind"> Nghe mù (ẩn tên phương án, xáo trộn thứ tự)</label> <button type="button" id="reveal" hidden>Tiết lộ</button> <span id="reveal-text" class="small"></span></div>
<h2>Bảng mixer từng track</h2>${mixerTable}<h2>Mức từng track trong ngữ cảnh (stem, vòng A, chuỗi Main A → Fill A → Main B → Fill B)</h2>${stemTable}
<h2>Bản nghe</h2>${report.scenarios.map(scenarioBlock).join("")}
<script>
const order = ${JSON.stringify(profileNames)};
let shuffled = order.slice(), blind = false;
function labelsFor(){ document.querySelectorAll(".scenario").forEach(section => {
  const buttons = [...section.querySelectorAll(".switch button[data-profile]")];
  buttons.forEach((button, i) => { const real = button.dataset.profile; button.querySelector(".label").textContent = blind ? "Bản " + (shuffled.indexOf(real) + 1) : button.querySelector(".label").dataset.real; });
  if (blind) buttons.sort((a, b) => shuffled.indexOf(a.dataset.profile) - shuffled.indexOf(b.dataset.profile)).forEach(button => section.querySelector(".switch").insertBefore(button, section.querySelector(".play")));
  else buttons.sort((a, b) => order.indexOf(a.dataset.profile) - order.indexOf(b.dataset.profile)).forEach(button => section.querySelector(".switch").insertBefore(button, section.querySelector(".play")));
  section.querySelector("table.levels").style.display = blind ? "none" : "";
}); }
document.getElementById("blind").addEventListener("change", event => { blind = event.target.checked; if (blind) { shuffled = order.slice().sort(() => Math.random() - .5); }
  document.getElementById("reveal").hidden = !blind; document.getElementById("reveal-text").textContent = ""; labelsFor(); });
document.getElementById("reveal").addEventListener("click", () => { document.getElementById("reveal-text").textContent = shuffled.map((real, i) => "Bản " + (i + 1) + " = " + ${JSON.stringify(names)}[real]).join(" · "); });
for (const section of document.querySelectorAll(".scenario")) {
  const audios = [...section.querySelectorAll("audio")], buttons = [...section.querySelectorAll("button[data-profile]")];
  const current = () => audios.find(audio => !audio.paused) ?? audios.find(audio => audio.dataset.profile === section.querySelector("button[aria-pressed=true]").dataset.profile);
  const choose = profile => { const playing = audios.find(audio => !audio.paused); const time = (playing ?? current()).currentTime;
    audios.forEach(audio => { audio.pause(); }); buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.profile === profile)));
    const next = audios.find(audio => audio.dataset.profile === profile); next.currentTime = time; if (playing) next.play(); };
  buttons.forEach(button => button.addEventListener("click", () => choose(button.dataset.profile)));
  section.querySelector(".play").addEventListener("click", () => { const active = audios.find(audio => audio.dataset.profile === section.querySelector("button[aria-pressed=true]").dataset.profile);
    document.querySelectorAll("audio").forEach(other => { if (other !== active) other.pause(); }); active.paused ? active.play() : active.pause(); });
}
</script></html>`;
}
