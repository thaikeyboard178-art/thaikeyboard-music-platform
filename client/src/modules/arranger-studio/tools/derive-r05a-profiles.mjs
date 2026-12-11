// MT-05V2.R05A · Derives the Balanced and Groove-focused Style Mixer profiles of FunkPopRock from a stem analysis of the original mix.
//
//   node derive-r05a-profiles.mjs <stem-analysis.json> <output dir> [--trim B=<dB>,C=<dB>]
//
// Method. The analysis gives, for every track, the K-weighted gated loudness of its solo stem in context (Vòng A and Vòng C, Main A → Fill A → Main B
// → Fill B), at the importer's own gain. A profile states where each stem should sit relative to the Standard Kit stem (dB). The new track gain is
//   gain = original gain + (target relative level − measured relative level) + trim
// where trim is one common offset used only to give the three profiles the same total loudness (the renderer reports the offset it needs).
// Master gain, pan, sound selection and mapping are untouched. The numbers below are an engineering starting point for listening, not a verdict.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const analysisFile = args[0], output = args[1];
assert(analysisFile && output, "Usage: derive-r05a-profiles.mjs <stem-analysis.json> <output dir> [--trim B=<dB>,C=<dB>]");
const trimArg = args.indexOf("--trim") >= 0 ? args[args.indexOf("--trim") + 1] : "";
const trim = Object.fromEntries(trimArg.split(",").filter(Boolean).map(pair => { const [name, value] = pair.split("="); return [name, Number(value)]; }));

// Target level of each stem relative to the Standard Kit stem (0:10), in dB of gated K-weighted loudness.
const targets = {
  B: { description: "Balanced Mix — rhythm section in front, comping instruments behind it, pads and doublings in the background",
    "0:10": 0, "0:9": -4, "0:2": -1, "0:11": -1, "0:4": -5, "0:13": -6, "0:12": -3, "0:15": -7, "0:14": -9, "0:5": -11 },
  C: { description: "Groove-focused Mix — drums and bass lead; harmony and decoration are kept low",
    "0:10": 0, "0:9": -3, "0:2": 1, "0:11": 1, "0:4": -3, "0:13": -10, "0:12": -7, "0:15": -11, "0:14": -14, "0:5": -16 },
};
const names = { B: "funkpoprock-B-balanced.json", C: "funkpoprock-C-groove-focused.json" };

const analysis = JSON.parse(await readFile(analysisFile, "utf8"));
const original = analysis.profiles.A.analysis;
const measured = {};
for (const track of analysis.importerRows.map(row => row.id)) {
  const values = Object.values(original).map(scenario => {
    const stem = scenario.stems.find(item => item.track === track), kit = scenario.stems.find(item => item.track === "0:10");
    return stem?.integratedLufs == null ? null : stem.integratedLufs - kit.integratedLufs;
  }).filter(value => value !== null);
  measured[track] = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
const gains = Object.fromEntries(analysis.importerRows.map(row => [row.id, row.importerGainDb]));
const round1 = value => Math.round(value * 10) / 10;
const profiles = {};
for (const name of Object.keys(targets)) {
  const tracks = {};
  for (const row of analysis.importerRows) {
    const target = targets[name][row.id];
    assert(target !== undefined, `No target for track ${row.id} in profile ${name}.`);
    const gainDb = round1(gains[row.id] + (target - (measured[row.id] ?? target)) + (trim[name] ?? 0));
    assert(gainDb >= -60 && gainDb <= 6, `Track ${row.id} in profile ${name} needs ${gainDb} dB, outside the mixer range (−60…+6 dB).`);
    tracks[row.id] = { ...(["0:11", "0:12", "0:14", "0:15"].includes(row.id) ? { allowOutOfRange: true } : {}), mix: { gainDb } };
  }
  profiles[name] = { schemaVersion: 2, sourceSha256: analysis.source.sha256, sections: analysis.map, tracks, masterGainDb: -9 };
}
await mkdir(output, { recursive: true });
for (const [name, profile] of Object.entries(profiles)) await writeFile(resolve(output, names[name]), JSON.stringify(profile, null, 2) + "\n");
console.log("measured relative to Standard Kit (dB):", Object.fromEntries(Object.entries(measured).map(([id, value]) => [id, value === null ? null : Math.round(value * 10) / 10])));
for (const [name, profile] of Object.entries(profiles)) console.log(name, Object.fromEntries(Object.entries(profile.tracks).map(([id, track]) => [id, track.mix.gainDb])));
