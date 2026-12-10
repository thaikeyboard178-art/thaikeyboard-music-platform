import type { Arrangement, ScoreEvent } from "../arrangement";
import { parseChord } from "../chords";
import { PPQ, type MixerSettings, type StudioStyle } from "../model";
import type { SoundPackDefinition } from "../sound-bank";

interface AuditionOptions {
  readonly hit?: string;
  readonly articulation?: string;
  readonly rootMidi?: number;
  readonly velocity?: number;
}

const auditionId = "instrument-audition";
const beat = PPQ;
const bar = 4 * beat;

export function instrumentAudition(pack: SoundPackDefinition, instrumentId: string, { hit, articulation, rootMidi, velocity }: AuditionOptions = {}): {
  score: Arrangement; mix: MixerSettings;
} {
  const instrument = pack.instruments[instrumentId];
  if (!instrument) throw new Error(`Không tìm thấy âm sắc ${instrumentId}.`);
  const pitched = instrument.samples.filter(sample => sample.rootMidi !== undefined && sample.articulation === articulation);
  const drumKeys = [...new Set(instrument.samples.flatMap(sample => sample.hit ? [sample.hit] : []))];
  const events: ScoreEvent[] = [];
  const base = (startTick: number, duration: number, velocity: number) => ({
    id: events.length, startTick, endTick: startTick + duration, velocity,
    trackId: auditionId, sectionId: auditionId,
  });
  const attackHit = (sound: string, tick: number, velocity: number) => {
    const samples = instrument.samples.filter(sample => sample.hit === sound && (articulation === undefined || sample.articulation === articulation));
    const zone = samples.find(sample => sample.lowVelocity <= velocity && velocity <= sample.highVelocity) ?? samples[0];
    if (!zone) throw new Error(`Âm sắc không có tiếng trống ${sound}.`);
    events.push({ ...base(tick, PPQ / 8, Math.max(zone.lowVelocity, Math.min(zone.highVelocity, velocity))), kind: "hit", hit: sound,
      articulation: zone.articulation });
  };
  const attackNote = (midi: number, tick: number, duration: number, velocity: number) => {
    const sameRoot = pitched.filter(sample => sample.rootMidi === midi);
    const candidates = sameRoot.length ? sameRoot : pitched;
    const zone = candidates.find(sample => sample.lowVelocity <= velocity && velocity <= sample.highVelocity) ?? candidates[0];
    if (!zone) throw new Error(`Âm sắc không có mẫu ${articulation ?? "chuẩn"}.`);
    events.push({ ...base(tick, duration, Math.max(zone.lowVelocity, Math.min(zone.highVelocity, velocity))),
      kind: "note", midi, chordSymbol: "C", articulation });
  };
  let bars = 2;
  if (hit) {
    bars = 1;
    attackHit(hit, 0, velocity ?? 96);
  } else if (articulation || rootMidi !== undefined) {
    bars = 1;
    const midi = rootMidi ?? pitched[Math.floor(pitched.length / 2)]?.rootMidi;
    if (midi === undefined) throw new Error(`Âm sắc không có articulation ${articulation}.`);
    attackNote(midi, 0, Math.floor(beat * 1.5), velocity ?? 92);
  } else if (instrument.kind === "drum" || !pitched.length) {
    const rhythm = drumKeys.slice(0, 8);
    for (const [i, key] of rhythm.entries()) attackHit(key, i * beat / 2, i % 2 ? 72 : 97);
    for (let step = 0; step < 8; step++) {
      const key = rhythm[step % rhythm.length];
      if (key) attackHit(key, bar + step * beat / 2, step % 2 ? 65 : 87);
    }
  } else {
    const roots = pitched.map(sample => sample.rootMidi!);
    const [floor, ceiling] = instrument.keyRange ?? [Math.min(...roots), Math.max(...roots) + 5];
    const home = instrument.family === "bass" ? 36 : 60;
    const low = Math.max(floor, Math.min(home, ceiling - 7));
    if (instrument.family === "strings" || instrument.family === "organ" || /pad/i.test(instrumentId)) {
      for (const [i, interval] of [0, 4, 7].entries()) {
        attackNote(Math.min(low + interval, ceiling), 22 * i, 3 * beat, 74 - i * 5);
        attackNote(Math.min(low + 2 + interval, ceiling), bar + 22 * i, 3 * beat + beat / 2, 82 - i * 5);
      }
    } else {
      const motif = [0, 4, 7, 5, 2, 7, 0];
      const starts = [0, 675, 1450, 2430, bar + 190, bar + 975, bar + 1980];
      const velocities = [67, 84, 102, 66, 88, 99, 76];
      for (const [i, interval] of motif.entries()) {
        attackNote(Math.min(low + interval, ceiling), starts[i], i < motif.length - 1 ? 375 : 1390, velocities[i]);
      }
    }
  }
  if (!events.length) throw new Error("Không có mẫu phù hợp để nghe thử.");
  events.sort((a, b) => a.startTick - b.startTick);
  const endTick = bars * bar;
  const empty = { patternBars: 1, events: [] };
  const style: StudioStyle = {
    id: auditionId, revision: "1", title: instrumentId, schemaVersion: 2, ppq: PPQ,
    defaultTempoBpm: 96, meter: { numerator: 4, denominator: 4 }, soundPack: { id: pack.id, revision: pack.revision },
    tracks: [{ id: auditionId, role: "audition", instrumentId }],
    sections: { intro: empty, "main-a": { ...empty, patternBars: bars }, "main-b": empty, "fill-a": empty, "fill-b": empty, outro: empty },
  };
  return {
    score: {
      style, events, tempoBpm: 96, barTicks: bar, beatTicks: beat, durationTicks: endTick, harmonyDurationTicks: endTick,
      sections: [{ id: auditionId, type: "main-a", bars, startTick: 0, endTick, harmonyStartTick: 0, harmonyEndTick: endTick }],
      chords: [{ chord: parseChord("C"), startTick: 0, endTick }],
    },
    mix: { masterGainDb: -8, tracks: {} },
  };
}
