// MT-05V2.R02 listening check: bass with slash chords (BUG-01) and chord positions in 6/8 and 9/8 (BUG-02).
// Uses the production compiler, scheduler, sampler and Core Sound Library through the Style Import Lab dev server.
//   ARRANGER_CORE_SOUND_ASSETS=/path/to/sound-assets pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   node client/src/modules/arranger-studio/tools/render-r02-listening.mjs /tmp/r02-listening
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
assert(output, "Pass an output directory.");

const scenes = [
  { id: "A", title: "A · Bassline với hợp âm thường", meter: [4, 4], chords: "C | F | G7 | C", note: "Bass: gốc, bậc 5, bậc 3, nốt dẫn bán cung tới gốc ô sau." },
  { id: "B", title: "B · Cùng bassline với slash chord", meter: [4, 4], chords: "C/E | F/A | G7/B | C/G", note: "Chỉ event gốc đổi sang bass của slash. Bậc 5, bậc 3 và nốt dẫn giữ chức năng." },
  { id: "C", title: "C · Chuyển nhiều slash chord", meter: [4, 4], chords: "C/E | G/B | Am/C | Dm7/F | G7/B, C@3 | C/G | F/A | C", note: "Nốt dẫn đi tới bass của hợp âm slash kế tiếp." },
  { id: "D", title: "D · 6/8, đổi hợp âm tại @4", meter: [6, 8], chords: "C, G@4 | Am, F@4 | Dm, G@4 | C", note: "@4 = tick 1440 (vị trí móc đơn thứ 4). Hi-hat mỗi móc đơn, kick nhấn vị trí 1 và 4 để so thời điểm." },
  { id: "E", title: "E · 9/8, đổi hợp âm tại @4 và @7", meter: [9, 8], chords: "C, F@4, G@7 | Am, Dm@4, G@7 | C, F@4, G@7", note: "@4 = tick 1440, @7 = tick 2880. Kick nhấn vị trí 1, 4, 7." },
];

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  await page.goto(origin);
  const results = await page.evaluate(async ({ base, scenes }) => {
    const [{ labSoundPack }, { loadSoundBank }, { renderAudition, encodeWav }, { compileArrangement }, { readProgressionText }, { PPQ }] = await Promise.all([
      import(base + "style-import-lab/sound-pack.ts"), import(base + "sound-bank.ts"), import(base + "audition.ts"),
      import(base + "arrangement.ts"), import(base + "progression-text.ts"), import(base + "model.ts"),
    ]);
    const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
    const noteName = midi => `${names[midi % 12]}${Math.floor(midi / 12) - 1}`;
    const out = [];
    for (const scene of scenes) {
      const [numerator, denominator] = scene.meter;
      const unit = PPQ * 4 / denominator, bar = numerator * unit;
      const wide = denominator === 8;
      const at = n => (n - 1) * unit;
      const bass = (tick, durationTicks, velocity, event) => ({ trackId: "BASS", tick, durationTicks, velocity, kind: "bass", ...event });
      const bassPattern = !wide ? [
        bass(0, 840, 92, { choice: "root-or-slash" }), bass(960, 700, 74, { choice: "degree", degree: "5" }),
        bass(1920, 700, 82, { choice: "degree", degree: "3" }), bass(2880, 480, 78, { choice: "lead-to-next-bass" }),
      ] : [
        bass(at(1), 400, 92, { choice: "root-or-slash" }), bass(at(2), 400, 70, { choice: "degree", degree: "5" }),
        bass(at(3), 400, 74, { choice: "degree", degree: "3" }), bass(at(4), 400, 88, { choice: "root-or-slash" }),
        bass(at(5), 400, 70, { choice: "degree", degree: "5" }), bass(at(numerator), 400, 78, { choice: "lead-to-next-bass" }),
      ];
      const hits = !wide ? [] : Array.from({ length: numerator }, (_, i) => ({
        trackId: "CLICK", tick: i * unit, durationTicks: 120, kind: "hit",
        hit: (i % 3 === 0) ? "kick" : "hi-hat-closed", velocity: (i % 3 === 0) ? 96 : 54,
      }));
      const empty = { patternBars: 1, events: [] };
      const style = {
        schemaVersion: 2, ppq: PPQ, id: `r02-${scene.id}`, revision: "1", title: scene.title, defaultTempoBpm: wide ? 132 : 84,
        meter: { numerator, denominator }, soundPack: { id: labSoundPack.id, revision: labSoundPack.revision },
        tracks: [
          { id: "BASS", role: "bass", label: "Bass", instrumentId: "bass", range: [33, 51], defaultMix: { gainDb: 0, pan: -.15, mute: false, solo: false } },
          { id: "CHORD", role: "keys", label: "Rhodes", instrumentId: "rhodes", range: [48, 72], defaultMix: { gainDb: -6, pan: .15, mute: false, solo: false } },
          ...(wide ? [{ id: "CLICK", role: "click", label: "Kick/Hat", instrumentId: "standard", defaultMix: { gainDb: -10, pan: 0, mute: false, solo: false } }] : []),
        ],
        sections: { intro: empty, "main-b": empty, "fill-a": empty, "fill-b": empty, outro: empty,
          "main-a": { patternBars: 1, events: [...bassPattern, { trackId: "CHORD", tick: 0, durationTicks: bar, velocity: 62, kind: "voicing", shape: "close" }, ...hits] } },
      };
      const progression = readProgressionText(scene.chords, bar, unit);
      const project = harmony => ({ schemaVersion: 1, id: scene.id, revision: 1, title: scene.title, style, sections: [{ id: "a", type: "main-a", bars: progression.bars }],
        transposeSemitones: 0, tempoBpm: style.defaultTempoBpm, harmony, mixer: { masterGainDb: -8, tracks: {} } });
      const global = compileArrangement(style, project({ mode: "global", progression }));
      const section = compileArrangement(style, project({ mode: "section", progressions: { a: { ...progression, fit: "exact" } } }));
      const sameChords = JSON.stringify(global.chords.map(c => [c.startTick, c.chord.rawSymbol])) === JSON.stringify(section.chords.map(c => [c.startTick, c.chord.rawSymbol]));
      const sameEvents = JSON.stringify(global.events.map(e => [e.trackId, e.startTick, e.endTick, e.midi])) === JSON.stringify(section.events.map(e => [e.trackId, e.startTick, e.endTick, e.midi]));
      const context = new OfflineAudioContext(2, 128, 44100);
      const bank = await loadSoundBank(context, labSoundPack, style.tracks.map(t => t.instrumentId));
      const { buffer, peakVoices } = await renderAudition(global, bank, global.style && { masterGainDb: -8, tracks: Object.fromEntries(style.tracks.map(t => [t.id, t.defaultMix])) });
      const wav = new Uint8Array(encodeWav(buffer).bytes);
      let binary = ""; for (let i = 0; i < wav.length; i += 8192) binary += String.fromCharCode(...wav.subarray(i, i + 8192));
      const seconds = tick => tick * 60 / (global.tempoBpm * PPQ);
      let peak = 0; for (let c = 0; c < buffer.numberOfChannels; c++) for (const v of buffer.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
      out.push({
        ...scene, tempoBpm: global.tempoBpm, unitTicks: unit, barTicks: bar, bars: progression.bars, sameChords, sameEvents, peak, peakVoices, durationSeconds: buffer.duration,
        wav: btoa(binary),
        chordChanges: global.chords.map(c => ({ tick: c.startTick, bar: Math.floor(c.startTick / bar) + 1, position: 1 + (c.startTick % bar) / unit, seconds: seconds(c.startTick), symbol: c.chord.rawSymbol, bass: noteName(60 + ((c.chord.bass + 12) % 12)).replace(/\d+$/, "") })),
        events: global.events.filter(e => e.trackId !== "CLICK").map(e => ({ track: e.trackId, tick: e.startTick, endTick: e.endTick, bar: Math.floor(e.startTick / bar) + 1,
          position: 1 + (e.startTick % bar) / unit, seconds: seconds(e.startTick), chord: e.chordSymbol, midi: e.midi, note: e.kind === "note" ? noteName(e.midi) : e.hit, velocity: e.velocity })),
        clickTicks: global.events.filter(e => e.trackId === "CLICK").slice(0, numerator).map(e => ({ tick: e.startTick, hit: e.hit })),
      });
    }
    return out;
  }, { base, scenes });
  await mkdir(output, { recursive: true });
  for (const scene of results) {
    assert(scene.sameChords && scene.sameEvents, `Global and Section mode differ in scene ${scene.id}`);
    assert(scene.peak > .01 && scene.peak < 1, `Scene ${scene.id} peak ${scene.peak}`);
    await writeFile(resolve(output, `${scene.id}.wav`), Buffer.from(scene.wav, "base64"));
    delete scene.wav;
  }
  await writeFile(resolve(output, "listening.json"), JSON.stringify(results, null, 2) + "\n");
  await writeFile(resolve(output, "index.html"), page_html(results));
  console.log(results.map(s => `${s.id}: ${s.chordChanges.map(c => `${c.symbol}@${c.tick}`).join(" ")} peak ${s.peak.toFixed(3)} global==section ${s.sameChords && s.sameEvents}`).join("\n"));
} finally {
  await browser.close();
}

function page_html(results) {
  const rows = (scene) => scene.events.map(e => `<tr data-t="${e.seconds.toFixed(4)}"><td>${e.track}</td><td>${e.bar}</td><td>${e.position}</td><td>${e.tick}</td><td>${e.seconds.toFixed(3)}</td><td>${e.chord}</td><td>${e.note}</td><td>${e.velocity}</td></tr>`).join("");
  const changes = (scene) => scene.chordChanges.map(c => `<tr data-t="${c.seconds.toFixed(4)}"><td>${c.symbol}</td><td>${c.bar}</td><td>@${c.position}</td><td>${c.tick}</td><td>${c.seconds.toFixed(3)} s</td></tr>`).join("");
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MT-05V2.R02 · Bản nghe kiểm chứng</title>
<style>body{font:15px/1.5 system-ui;margin:1rem auto;max-width:960px;padding:0 1rem}section{border:1px solid #bbb;border-radius:8px;padding:1rem;margin:1rem 0}audio{width:100%}table{border-collapse:collapse;width:100%;font-size:13px;margin:.5rem 0}td,th{border:1px solid #ccc;padding:2px 6px;text-align:left}tr.on{background:#ffe08a}.wrap{max-height:260px;overflow:auto}h3{margin:.5rem 0 0}</style>
<h1>MT-05V2.R02 · Bản nghe kiểm chứng</h1><p>Phát bằng compiler, scheduler, sampler và Core Sound Library hiện hành. Hàng được tô vàng là sự kiện đang phát. Vị trí @n tính theo đơn vị mẫu số chỉ nhịp. Global Mode và Section Mode cho cùng lịch hợp âm và cùng note event ở cả năm bản.</p>
${results.map(s => `<section id="${s.id}"><h2>${s.title}</h2><p>${s.meter[0]}/${s.meter[1]} · ${s.tempoBpm} BPM · vị trí = ${s.unitTicks} tick · ô = ${s.barTicks} tick · <code>${s.chords}</code></p><p>${s.note}</p>
<audio controls preload="none" src="${s.id}.wav" data-scene="${s.id}"></audio>
<h3>Chuyển hợp âm</h3><table><tr><th>Hợp âm</th><th>Ô</th><th>Vị trí</th><th>Tick</th><th>Thời điểm</th></tr>${changes(s)}</table>
<h3>Note event thực tế</h3><div class="wrap"><table><tr><th>Track</th><th>Ô</th><th>Vị trí</th><th>Tick</th><th>Giây</th><th>Hợp âm</th><th>Nốt</th><th>Vel</th></tr>${rows(s)}</table></div></section>`).join("")}
<script>for(const a of document.querySelectorAll("audio")){const rows=[...a.closest("section").querySelectorAll("tr[data-t]")];a.addEventListener("timeupdate",()=>{for(const r of rows){const d=a.currentTime-Number(r.dataset.t);r.classList.toggle("on",d>=0&&d<.25)}})}</script></html>`;
}
