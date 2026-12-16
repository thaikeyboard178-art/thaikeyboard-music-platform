/**
 * MT-05V2.R07 · Export the ACCOMPANIMENT as a Standard MIDI File (type 1).
 *
 * It writes the notes the engine compiled for this project — the same Arrangement the player plays — so the file follows the
 * student's chords, sections, tempo and transpose. It is not a recording of the student's own playing (the studio does not record).
 *
 * - One MIDI track per Style track, plus a conductor track (tempo, time signature, section markers, chord names).
 * - Drum kits go to channel 10 with General MIDI drum keys; pitched instruments get a General MIDI program close to the Core sound.
 * - The personal mixer is written as CC7 (volume) and CC10 (pan); a muted track (or one silenced by Solo) is left out, so the
 *   file holds what the student hears.
 */
import type { Arrangement, ScoreEvent } from "../arrangement";
import { PPQ, arrangerBusOf, isUserStrip, stripAudible, type MixerSettings } from "../model";

/** General MIDI drum keys for the Core Sound Library hit names. */
export const gmDrumKeys: Readonly<Record<string, number>> = {
  kick: 36, "side-stick": 37, snare: 38, "hi-hat-closed": 42, "hi-hat-pedal": 44, "low-tom": 45, "hi-hat-open": 46, "mid-tom": 47,
  crash: 49, tambourine: 54, cowbell: 56, "bongo-high": 60, "bongo-low": 61, "conga-muted": 62, "conga-high": 63, "conga-low": 64,
  cabasa: 69, "guiro-short": 73, "guiro-long": 74, claves: 75, shaker: 82,
  "dance-closed": 42, "dance-open": 46, "dance-snare": 38, "scratch-a": 29, "scratch-b": 30,
};

/** A General MIDI program (0-based) for each Core instrument, chosen by sound family. */
export const gmPrograms: Readonly<Record<string, number>> = {
  piano: 0, "bright-piano": 1, rhodes: 4, "dx-electric-piano": 5, organ: 16, "rock-organ": 18, "nylon-guitar": 24, "steel-guitar": 25,
  guitar: 27, "electric-muted": 28, bass: 33, "synth-bass": 38, "viola-ensemble": 48, trumpet: 56, "synth-brass": 62, "tenor-sax": 66,
  "trumpet-staccato": 56, "trombone-staccato": 57, "tenor-sax-staccato": 66, "tenor-sax-vibrato": 66,
  flute: 73, "synth-lead": 80, "warm-pad": 89,
};

const drumInstruments = new Set(["standard", "dance", "standard-percussion", "rock-kit", "latin-percussion"]);
export const isDrumInstrument = (instrumentId: string) => drumInstruments.has(instrumentId);

interface MidiNote { readonly start: number; readonly end: number; readonly key: number; readonly velocity: number }

class Bytes {
  readonly data: number[] = [];
  push(...values: number[]) { for (const value of values) this.data.push(value & 0xff); }
  varLen(value: number) {
    let buffer = value & 0x7f;
    let rest = value >> 7;
    const out = [buffer];
    while (rest > 0) {
      buffer = (rest & 0x7f) | 0x80;
      out.unshift(buffer);
      rest >>= 7;
    }
    this.push(...out);
  }
  text(value: string) { this.push(...new TextEncoder().encode(value)); }
}

interface TimedMessage { readonly tick: number; readonly order: number; readonly bytes: readonly number[] }

function chunk(messages: TimedMessage[], endTick?: number): number[] {
  const body = new Bytes();
  let last = 0;
  for (const message of [...messages].sort((a, b) => a.tick - b.tick || a.order - b.order)) {
    // SMF deltas are integers. Round absolute times once to prevent cumulative drift after edits.
    body.varLen(Math.round(message.tick) - last);
    body.push(...message.bytes);
    last = Math.round(message.tick);
  }
  body.varLen(endTick === undefined ? 0 : Math.max(0, Math.round(endTick) - last));
  body.push(0xff, 0x2f, 0x00);
  const length = body.data.length;
  return [0x4d, 0x54, 0x72, 0x6b, (length >>> 24) & 0xff, (length >>> 16) & 0xff, (length >>> 8) & 0xff, length & 0xff, ...body.data];
}

function meta(tick: number, type: number, payload: readonly number[], order = 0): TimedMessage {
  const length = new Bytes();
  length.varLen(payload.length);
  return { tick, order, bytes: [0xff, type, ...length.data, ...payload] };
}

const textMeta = (tick: number, type: number, value: string, order = 0) => meta(tick, type, [...new TextEncoder().encode(value)], order);

/** Notes of one event, split where CASM changes the pitch while the note is held, ended where a release cut-off says. */
function notesOf(event: ScoreEvent & { kind: "note" }): MidiNote[] {
  const end = Math.min(event.endTick, event.releaseCutoffTick ?? Infinity);
  const changes = (event.pitchChanges ?? []).filter(change => change.tick > event.startTick && change.tick < end);
  const notes: MidiNote[] = [];
  let start = event.startTick;
  let key = event.midi;
  for (const change of changes) {
    notes.push({ start, end: change.tick, key, velocity: event.velocity });
    start = change.tick;
    key = change.midi;
  }
  notes.push({ start, end, key, velocity: event.velocity });
  return notes.filter(note => note.end > note.start && note.key >= 0 && note.key <= 127);
}

export interface MidiExportInput {
  readonly score: Arrangement;
  readonly mixer: MixerSettings;
  readonly title: string;
  /** Preserve the complete practice loop, including silence after the last note. */
  readonly exactLength?: boolean;
  /** Overrides the chord name written for a span (default: the name as heard, after transpose). */
  readonly chordName?: (raw: string) => string;
  readonly sectionName?: (engineSectionId: string) => string;
}

export interface MidiExportResult {
  readonly bytes: Uint8Array;
  readonly tracks: number;
  readonly notes: number;
  readonly skippedHits: readonly string[];
  readonly leftOut: readonly string[];
}

const volumeCc = (gainDb: number) => Math.max(0, Math.min(127, Math.round(127 * 10 ** (Math.min(gainDb, 0) / 40))));
const panCc = (pan: number) => Math.max(0, Math.min(127, Math.round(64 + pan * 63)));

export function exportMidi(input: MidiExportInput): MidiExportResult {
  const { score, mixer } = input;
  const conductor: TimedMessage[] = [
    textMeta(0, 0x03, input.title),
    meta(0, 0x58, [score.style.meter.numerator, Math.round(Math.log2(score.style.meter.denominator)), 24, 8]),
    (() => {
      const micro = Math.round(60_000_000 / score.tempoBpm);
      return meta(0, 0x51, [(micro >> 16) & 0xff, (micro >> 8) & 0xff, micro & 0xff]);
    })(),
  ];
  let lastSection = "";
  for (const section of score.sections) {
    const name = input.sectionName?.(section.id) ?? section.type;
    if (name !== lastSection) conductor.push(textMeta(section.startTick, 0x06, name, 1));
    lastSection = name;
  }
  for (const span of score.chords) conductor.push(textMeta(span.startTick, 0x01, input.chordName?.(span.chord.rawSymbol) ?? span.chord.symbol, 2));
  const endTick = input.exactLength ? score.durationTicks : undefined;
  const chunks = [chunk(conductor, endTick)];
  const skipped = new Set<string>();
  const leftOut: string[] = [];
  let notes = 0;
  let channel = 0;
  for (const track of score.style.tracks) {
    if (track.role === "audio") {
      leftOut.push(`${track.label ?? track.id} (Audio cannot be exported as MIDI)`);
      continue;
    }
    const mix = mixer.tracks[track.id];
    if (mix && (!stripAudible(mixer, track.id, mix) || (!isUserStrip(track.id) && arrangerBusOf(mixer).mute))) {
      leftOut.push(track.label ?? track.id);
      continue;
    }
    const drum = isDrumInstrument(track.instrumentId);
    let ch = 9;
    if (!drum) {
      if (channel === 9) channel++;
      if (channel > 15) {
        leftOut.push(`${track.label ?? track.id} (hết kênh MIDI)`);
        continue;
      }
      ch = channel++;
    }
    const messages: TimedMessage[] = [textMeta(0, 0x03, track.label ?? track.id)];
    if (!drum) messages.push({ tick: 0, order: 1, bytes: [0xc0 | ch, gmPrograms[track.instrumentId] ?? 0] });
    messages.push({ tick: 0, order: 2, bytes: [0xb0 | ch, 7, volumeCc(mix?.gainDb ?? 0)] }, { tick: 0, order: 3, bytes: [0xb0 | ch, 10, panCc(mix?.pan ?? 0)] });
    for (const event of score.events) {
      if (event.trackId !== track.id) continue;
      let list: MidiNote[];
      if (event.kind === "hit") {
        const key = gmDrumKeys[event.hit];
        if (key === undefined) {
          skipped.add(event.hit);
          continue;
        }
        list = [{ start: event.startTick, end: Math.max(event.startTick + PPQ / 8, Math.min(event.endTick, event.startTick + PPQ / 2)), key, velocity: event.velocity }];
      } else list = notesOf(event);
      for (const note of list) {
        const end = endTick === undefined ? note.end : Math.min(note.end, endTick);
        if (end <= note.start) continue;
        const velocity = Math.max(1, Math.min(127, Math.round(note.velocity)));
        // Note-off sorts before note-on at the same tick, so repeated notes on one key never swallow each other.
        messages.push({ tick: Math.round(note.start), order: 5, bytes: [0x90 | ch, note.key, velocity] }, { tick: Math.max(Math.round(end), Math.round(note.start) + 1), order: 4, bytes: [0x80 | ch, note.key, 0] });
        notes++;
      }
    }
    chunks.push(chunk(messages, endTick));
  }
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, (chunks.length >> 8) & 0xff, chunks.length & 0xff, (PPQ >> 8) & 0xff, PPQ & 0xff];
  return { bytes: Uint8Array.from([...header, ...chunks.flat()]), tracks: chunks.length, notes, skippedHits: [...skipped].sort(), leftOut };
}

/** A tiny reader for tests and for checking an exported file: track count, division, note-on count per channel, meta texts. */
export function inspectMidi(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.slice(offset, offset + 4));
  if (tag(0) !== "MThd") throw new Error("Không phải tệp MIDI.");
  const format = view.getUint16(8);
  const trackCount = view.getUint16(10);
  const division = view.getUint16(12);
  let offset = 14;
  const noteOns: Record<number, number> = {};
  const texts: { tick: number; type: number; text: string }[] = [];
  let tempo = 0;
  let timeSignature: [number, number] | undefined;
  const keys: Record<number, number[]> = {};
  const endTicks: number[] = [];
  for (let track = 0; track < trackCount; track++) {
    if (tag(offset) !== "MTrk") throw new Error("Thiếu MTrk.");
    const length = view.getUint32(offset + 4);
    let at = offset + 8;
    const end = at + length;
    let tick = 0;
    let status = 0;
    const readVar = () => {
      let value = 0;
      let byte = 0;
      do {
        byte = bytes[at++];
        value = (value << 7) | (byte & 0x7f);
      } while (byte & 0x80);
      return value;
    };
    while (at < end) {
      tick += readVar();
      let byte = bytes[at];
      if (byte & 0x80) {
        status = byte;
        at++;
      } else byte = status;
      if (status === 0xff) {
        const type = bytes[at++];
        const size = readVar();
        const payload = bytes.slice(at, at + size);
        at += size;
        if (type === 0x2f) endTicks.push(tick);
        else if (type === 0x51) tempo = (payload[0] << 16) | (payload[1] << 8) | payload[2];
        else if (type === 0x58) timeSignature = [payload[0], 2 ** payload[1]];
        else if (type >= 0x01 && type <= 0x06) texts.push({ tick, type, text: new TextDecoder().decode(payload) });
        continue;
      }
      const kind = status & 0xf0;
      const ch = status & 0x0f;
      if (kind === 0xc0 || kind === 0xd0) {
        at += 1;
        continue;
      }
      const a = bytes[at++];
      const b = bytes[at++];
      if (kind === 0x90 && b > 0) {
        noteOns[ch] = (noteOns[ch] ?? 0) + 1;
        (keys[ch] ??= []).push(a);
      }
    }
    offset = end;
  }
  return { format, trackCount, division, endTicks, noteOns, keys, texts, bpm: tempo ? Math.round(60_000_000 / tempo * 1000) / 1000 : 0, timeSignature };
}
