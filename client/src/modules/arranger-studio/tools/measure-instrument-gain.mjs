// MT-05V2.R05A · Instrument Gain Audit.
// Plays single notes and single drum hits of every Core Sound Library instrument through the production Sampler (offline, Chromium) with
// every mixer stage at 0 dB (track bus 0 dB, pan centre, master 0 dB) and measures what the sample itself delivers:
//   loudest 400 ms K-weighted loudness (LUFS scale, relative use only), peak, onset transient, sustain, release,
//   loudness against velocity (layer boundaries included), loudness across the register, and the spread between drum keys and round-robin takes.
// It only MEASURES. No sample, gain or instrument is changed.
//
//   ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//     node client/src/modules/arranger-studio/tools/measure-instrument-gain.mjs <output dir>
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const output = process.argv[2];
assert(output, "Pass an output directory.");
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const base = "/@fs" + fileURLToPath(new URL("../", import.meta.url));
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  await page.goto(origin);
  const ids = await page.evaluate(async ({ base }) => {
    const { labSoundPack } = await import(base + "style-import-lab/sound-pack.ts");
    return Object.keys(labSoundPack.instruments);
  }, { base });
  const report = { generatedBy: "measure-instrument-gain.mjs", browser: browser.version(), method: {
    velocities: [16, 40, 64, 90, 110, 127], noteSeconds: 1, renderSeconds: 4, mixerStages: "track 0 dB · pan 0 · master 0 dB",
    loudness: "ITU-R BS.1770 K-weighted, loudest 400 ms block (LUFS scale, relative use only)" }, instruments: [] };

  for (const id of ids) {
    const result = await page.evaluate(async ({ base, id }) => {
      const [{ labSoundPack }, bankModule, samplerModule, loud] = await Promise.all([
        import(base + "style-import-lab/sound-pack.ts"), import(base + "sound-bank.ts"), import(base + "sampler.ts"), import(base + "tools/loudness.mjs")]);
      const definition = labSoundPack.instruments[id];
      const rate = 44100, noteSeconds = 1, renderSeconds = 4;
      const bank = await bankModule.loadSoundBank(new OfflineAudioContext(2, 128, rate), labSoundPack, [id]);
      const track = { id: "probe", role: "probe", instrumentId: id };
      const mix = { masterGainDb: 0, tracks: { probe: { gainDb: 0, pan: 0, mute: false, solo: false } } };
      const round = (value, digits = 2) => Number.isFinite(value) ? Math.round(value * 10 ** digits) / 10 ** digits : null;
      const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
      const powerMean = dbs => 10 * Math.log10(mean(dbs.map(db => 10 ** (db / 10))));
      const pitched = definition.kind !== "drum";
      const articulations = definition.samples.map(sample => sample.articulation);
      const articulation = articulations.includes("natural") ? "natural" : articulations[0];

      const play = async (event, noteLength = noteSeconds) => {
        const context = new OfflineAudioContext(2, rate * renderSeconds, rate);
        const sampler = new samplerModule.Sampler(context, bank, [track], mix);
        sampler.schedule({ id: event.id ?? 0, trackId: "probe", sectionId: "probe", startTick: 0, endTick: 1, velocity: event.velocity, articulation: event.articulation, ...event.kind === "hit" ? { kind: "hit", hit: event.hit } : { kind: "note", midi: event.midi, chordSymbol: "" } },
          0, noteLength, 0);
        const buffer = await context.startRendering();
        const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
        const envelope = loud.envelopeDb(channels, rate);
        const peakDb = loud.peakInWindowDb(channels, rate, 0, renderSeconds);
        const peakIndex = envelope.indexOf(Math.max(...envelope));
        const below = (threshold, from) => { for (let i = from; i < envelope.length; i++) if (envelope[i] < peakEnv(threshold)) return i; return envelope.length; };
        const peakEnvDb = Math.max(...envelope);
        function peakEnv(threshold) { return peakEnvDb + threshold; }
        const attackWindow = loud.windowRmsDb(channels, rate, 0, 0.1), sustainWindow = loud.windowRmsDb(channels, rate, 0.5, 0.7);
        const noteOffIndex = Math.round(noteLength / 0.01);
        return { momentary: loud.momentaryMax(channels, rate), peakDb, onsetPeakDb: loud.peakInWindowDb(channels, rate, 0, 0.03),
          crestDb: peakDb - loud.windowRmsDb(channels, rate, 0, 0.3), timeToPeakMs: peakIndex * 10,
          sustainDb: pitched ? sustainWindow - attackWindow : null,
          decay20Ms: !pitched ? (below(-20, peakIndex) - peakIndex) * 10 : null,
          releaseMs: pitched ? Math.max(0, (below(-40, noteOffIndex) - noteOffIndex) * 10) : null, activeSeconds: below(-60, peakIndex) * 0.01 };
      };

      const velocities = [16, 40, 64, 90, 110, 127];
      const boundaries = [...new Set(definition.samples.map(sample => sample.lowVelocity).filter(value => value > 1))].sort((a, b) => a - b);
      const out = { id, displayName: definition.displayName ?? id, kind: definition.kind ?? "pitched", family: definition.family, keyRange: definition.keyRange ?? null,
        sampleCount: definition.samples.length, sampleGainDb: [...new Set(definition.samples.map(sample => sample.gainDb ?? 0))].sort((a, b) => a - b),
        loopedSamples: definition.samples.filter(sample => sample.loopStartSeconds !== undefined).length, velocityLayerBoundaries: boundaries,
        monoSamples: null, articulation: articulation ?? null };

      if (pitched) {
        const [low, high] = definition.keyRange;
        const pitches = [low + 3, Math.round((low + high) / 2), high - 3];
        const grid = {};
        for (const midi of pitches) for (const velocity of velocities) grid[`${midi}@${velocity}`] = await play({ kind: "note", midi, velocity, articulation });
        const at = (midi, velocity) => grid[`${midi}@${velocity}`];
        out.pitches = pitches;
        out.byVelocity = velocities.map(velocity => ({ velocity, loudness: round(powerMean(pitches.map(midi => at(midi, velocity).momentary))),
          peakDb: round(Math.max(...pitches.map(midi => at(midi, velocity).peakDb))) }));
        out.byPitchAtVelocity90 = pitches.map(midi => ({ midi, loudness: round(at(midi, 90).momentary), peakDb: round(at(midi, 90).peakDb) }));
        out.registerSpreadDb = round(Math.max(...out.byPitchAtVelocity90.map(row => row.loudness)) - Math.min(...out.byPitchAtVelocity90.map(row => row.loudness)));
        const mid = pitches[1], reference = at(mid, 90);
        out.transient = { onsetPeakDb: round(reference.onsetPeakDb), crestDb: round(reference.crestDb), timeToPeakMs: reference.timeToPeakMs };
        out.sustain = { sustainDb: round(reference.sustainDb), releaseMs: reference.releaseMs, activeSeconds: round(reference.activeSeconds) };
        out.referenceLoudness = round(powerMean(pitches.map(midi => at(midi, 90).momentary)));
        out.referencePeakDb = round(Math.max(...pitches.map(midi => at(midi, 90).peakDb)));
        // Velocity layer boundaries: loudness step across the boundary against the step the velocity curve alone explains.
        out.layerSteps = [];
        for (const edge of boundaries) {
          const lower = await play({ kind: "note", midi: mid, velocity: edge - 1, articulation }), upper = await play({ kind: "note", midi: mid, velocity: edge, articulation });
          const curve = 22 * Math.log10(edge / (edge - 1));
          out.layerSteps.push({ velocity: `${edge - 1} → ${edge}`, measuredDb: round(upper.momentary - lower.momentary), velocityCurveDb: round(curve), layerStepDb: round(upper.momentary - lower.momentary - curve) });
        }
      } else {
        const keys = new Map();
        for (const sample of definition.samples) {
          const key = sample.hit !== undefined ? (sample.articulation ? `${sample.hit}:${sample.articulation}` : sample.hit) : `@${sample.articulation ?? sample.id}`;
          if (!keys.has(key)) keys.set(key, { key, hit: sample.hit, midi: sample.rootMidi, articulation: sample.articulation, takes: 0 });
          keys.get(key).takes++;
        }
        out.drumKeys = [];
        out.gaps = [];
        const hitOf = (entry, velocity, id) => entry.hit !== undefined ? { kind: "hit", hit: entry.hit, velocity, articulation: entry.articulation, id }
          : { kind: "note", midi: entry.midi, velocity, articulation: entry.articulation, id };
        const attempt = async (entry, velocity, id = 0) => {
          try { return await play(hitOf(entry, velocity, id)); } catch (error) { out.gaps.push({ key: entry.key, velocity, message: String(error.message) }); return null; }
        };
        for (const entry of keys.values()) {
          const curve = [];
          for (const velocity of velocities) { const result = await attempt(entry, velocity); if (result) curve.push({ velocity, loudness: round(result.momentary) }); }
          const takes = [];
          for (let take = 0; take < Math.min(entry.takes, 6); take++) { const result = await attempt(entry, 100, take); if (result) takes.push(result.momentary); }
          const reference = await attempt(entry, 100);
          if (!reference) continue;
          out.drumKeys.push({ key: entry.key, samples: entry.takes, loudnessAtVelocity100: round(reference.momentary), peakDb: round(reference.peakDb),
            onsetPeakDb: round(reference.onsetPeakDb), crestDb: round(reference.crestDb), decay20Ms: reference.decay20Ms, activeSeconds: round(reference.activeSeconds),
            byVelocity: curve, takeSpreadDb: takes.length > 1 ? round(Math.max(...takes) - Math.min(...takes)) : null });
        }
        out.keySpreadDb = round(Math.max(...out.drumKeys.map(row => row.loudnessAtVelocity100)) - Math.min(...out.drumKeys.map(row => row.loudnessAtVelocity100)));
        out.byVelocity = velocities.map(velocity => {
          const values = out.drumKeys.map(row => row.byVelocity.find(item => item.velocity === velocity)?.loudness).filter(value => value !== undefined);
          return { velocity, loudness: values.length ? round(powerMean(values)) : null, keys: values.length };
        });
        out.referenceLoudness = round(powerMean(out.drumKeys.map(row => row.loudnessAtVelocity100)));
        out.referencePeakDb = round(Math.max(...out.drumKeys.map(row => row.peakDb)));
        out.layerSteps = [];
        for (const edge of boundaries) {
          const steps = [];
          for (const entry of keys.values()) {
            const lower = await attempt(entry, edge - 1), upper = await attempt(entry, edge);
            if (lower && upper) steps.push({ key: entry.key, layerStepDb: round(upper.momentary - lower.momentary - 22 * Math.log10(edge / (edge - 1))) });
          }
          out.layerSteps.push({ velocity: `${edge - 1} → ${edge}`, perKey: steps });
        }
      }
      const usable = out.byVelocity.filter(row => row.loudness !== null);
      out.velocityRangeDb = round(usable[usable.length - 1].loudness - usable[0].loudness);
      return out;
    }, { base, id });
    report.instruments.push(result);
    console.log(`${id.padEnd(22)} ref ${String(result.referenceLoudness).padStart(7)} LUFS · peak ${String(result.referencePeakDb).padStart(7)} dB · velocity 16→127 ${result.velocityRangeDb} dB`);
  }
  await writeFile(resolve(output, "instrument-gain.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(`${report.instruments.length} instruments measured → ${resolve(output, "instrument-gain.json")}`);
} finally {
  await browser.close();
}
