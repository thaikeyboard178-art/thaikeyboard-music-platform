/**
 * MT-05V2.R16B · The local arranger: a rule-based generator, NOT a language model.
 *
 * R16 shuffled notes by chance until the variant looked different. This version arranges instead. It reads what the source Style
 * actually does (see `analysis.ts`), keeps what defines its genre, and varies it the way a player or arranger would:
 *
 *  - PHRASE: the pattern is read as phrases (statement · answer · repeat · turnaround). The statement is kept as written; the answer
 *    bar and the turnaround bar carry the variation, so the loop breathes and still turns around into the next bar.
 *  - DRUMS: the groove is the genre. Backbeat and the kick on the downbeat never move. Variation is a small set of idiomatic
 *    operators on the kick (pickup, anticipation, delay, echo, drop), ghost notes that stay beside the backbeat and away from the
 *    kick, an open hat in front of the backbeat, and a fill that runs down the toms into the next downbeat.
 *  - BASS: composed from the NEW kick (it moves with a moved kick, takes a pickup where the kick takes one), root on the downbeat,
 *    approach note before a bar line, octave answer on the answer bar, with the original note length (staccato stays staccato).
 *  - GUITAR (continuous strumming): the right hand never stops; strokes follow down on the beat, up between. Variation is which
 *    unaccented strokes sound (dead strokes become rests) and recombining the source's own bars, never a new random rhythm.
 *  - PIANO / ORGAN (stabs): the stab rhythm is kept; a stab anticipates the chord change, lands with a kick, or leaves a rest, and
 *    sits in the space the snare and the bass leave. Stabs keep the source's own length.
 *  - STRINGS / PAD: the harmonic bed. Same chords, same sustain; the re-attack only moves to a phrase boundary.
 *
 * Everything it plays is a payload the Style already has, so chords, transpose and tempo keep working through the engine. The same
 * (Style, level, seed) always gives the same proposal, and every operator it applied is written in the summary.
 */
import { sectionTypes, type StudioSectionType, type StudioStyle } from "../model";
import { analyzeStyle, positionClass, type Note, type StyleAnalysis, type TrackAnalysis, type VocabItem } from "./analysis";
import { creativityLabel, variantFormat, variantSchemaVersion, type Creativity, type ProposedNote, type StyleVariantProposal } from "./proposal";

export const localComposerVersion = "2";

// ---- randomness (only picks WHICH musical operator, never a note position by itself) -----------------------------------------

export type Rng = () => number;
export function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mix32 = (...parts: readonly (number | string)[]) => {
  let hash = 0x811c9dc5;
  for (const part of parts) for (const ch of String(part)) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return hash;
};
const clampVel = (value: number) => Math.max(1, Math.min(127, Math.round(value)));
const pickOne = <T>(rnd: Rng, items: readonly T[]): T | undefined => items[Math.min(items.length - 1, Math.floor(rnd() * items.length))];

// ---- levels ----------------------------------------------------------------------------------------------------------------

interface Level {
  /** Operators allowed on the answer bar / on the repeat bars / on the turnaround bar. */
  readonly answer: number;
  readonly repeat: number;
  readonly turn: number;
  readonly fill: boolean;
  /** Recombine the source's own bars (first half of one bar, second half of another). */
  readonly recombine: boolean;
  /** Dead strokes of a continuous strum that become rests, as a share of the unaccented ones. */
  readonly rests: number;
  readonly extended: boolean;
}
const levels: Record<Creativity, Level> = {
  light: { answer: 1, repeat: 0, turn: 1, fill: false, recombine: false, rests: 0.15, extended: false },
  medium: { answer: 2, repeat: 1, turn: 2, fill: true, recombine: true, rests: 0.3, extended: true },
  high: { answer: 3, repeat: 2, turn: 3, fill: true, recombine: true, rests: 0.5, extended: true },
};

// ---- working representation ------------------------------------------------------------------------------------------------

interface Slot { step: number; len: number; vel: number; v: number; /** Human offset from the grid, in ticks, kept from the original. */ off?: number }
type BarKind = "statement" | "answer" | "repeat" | "turnaround";

interface Context {
  readonly a: StyleAnalysis;
  readonly L: Level;
  readonly level: Creativity;
  readonly type: StudioSectionType;
  readonly bars: number;
  readonly isFill: boolean;
  /** Steps (in the whole pattern) where the new kick / backbeat snare / bass sound, shared along the band. */
  readonly kick: Set<number>;
  readonly snare: Set<number>;
  readonly bass: Set<number>;
  /** Kicks the drums moved: original step → new step (whole-pattern steps). The bass follows them. */
  readonly moves: Map<number, number>;
  /** Kicks the drums added / removed (whole-pattern steps). The bass plays with the first and rests with the second. */
  readonly added: Set<number>;
  readonly dropped: Set<number>;
  readonly log: string[];
}

const spbOf = (ctx: Context) => ctx.a.grid.stepsPerBar;
const stepOf = (note: Note, a: StyleAnalysis) => Math.round(note.tick / a.grid.stepTicks);
const inBarOf = (step: number, spb: number) => ((step % spb) + spb) % spb;

/** The role of each bar inside the phrase. A one-bar pattern has no answer; its loop edge is still a turnaround for the operators that fit it. */
function barKind(bar: number, bars: number, isFill: boolean): BarKind {
  if (isFill) return bar === bars - 1 ? "turnaround" : "statement";
  if (bars === 1) return "statement";
  if (bar === bars - 1) return "turnaround";
  if (bar === 0) return "statement";
  return bar % 2 === 1 ? "answer" : "repeat";
}
const budget = (kind: BarKind, L: Level) => kind === "answer" ? L.answer : kind === "repeat" ? L.repeat : kind === "turnaround" ? L.turn : 0;

function toNotes(slots: readonly Slot[], track: TrackAnalysis, a: StyleAnalysis, totalSteps: number): ProposedNote[] {
  const seen = new Set<string>();
  const out: ProposedNote[] = [];
  for (const slot of [...slots].sort((x, y) => x.step - y.step || x.v - y.v)) {
    if (slot.step < 0 || slot.step >= totalSteps) continue;
    const item = track.vocabulary[slot.v];
    if (!item) continue;
    const tick = Math.max(0, slot.step * a.grid.stepTicks + (slot.off ?? 0));
    const room = totalSteps * a.grid.stepTicks - tick;
    const duration = Math.max(1, Math.min(room, Math.round(slot.len * a.grid.stepTicks)));
    if (duration < item.minDuration) {
      if (room < item.minDuration) continue;
      const id = `${tick}:${slot.v}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push([tick, item.minDuration, clampVel(slot.vel), slot.v]);
      continue;
    }
    const id = `${tick}:${slot.v}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push([tick, duration, clampVel(slot.vel), slot.v]);
  }
  return out;
}

const slotsOf = (notes: readonly Note[], a: StyleAnalysis): Slot[] =>
  notes.map(note => ({ step: stepOf(note, a), len: Math.max(0.05, note.duration / a.grid.stepTicks), vel: note.velocity, v: note.v, off: note.tick - stepOf(note, a) * a.grid.stepTicks }));

/** The source notes of one bar, as slots with the step counted inside the bar. */
function barSlots(slots: readonly Slot[], bar: number, spb: number): Slot[] {
  return slots.filter(slot => Math.floor(slot.step / spb) === bar).map(slot => ({ ...slot, step: slot.step - bar * spb }));
}
const place = (bar: number, spb: number, slots: readonly Slot[]): Slot[] => slots.map(slot => ({ ...slot, step: bar * spb + slot.step }));

// ---- drums -----------------------------------------------------------------------------------------------------------------

type KickOperator = "pickup" | "anticipate" | "delay" | "echo" | "drop";
const kickOperatorText: Record<KickOperator, string> = {
  pickup: "kick đón nhịp trước vạch ô nhịp", anticipate: "kick đẩy sớm một nấc", delay: "kick trễ một nấc", echo: "kick lặp ở nửa nhịp", drop: "bỏ một kick yếu để chừa chỗ",
};

interface KickChange { from?: number; to?: number }

function composeDrums(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const spb = spbOf(ctx);
  const beat = a.grid.stepsPerBeat;
  const all = slotsOf(notes, a);
  const classOf = (slot: Slot) => track.vocabulary[slot.v]!.hitClass ?? "perc";
  const out: Slot[] = [];
  const members = (cls: string) => track.vocabulary.filter(item => item.hitClass === cls);
  const primary = (cls: string) => [...members(cls)].sort((x, y) => y.uses - x.uses)[0];

  // Backbeat: snare steps that carry the accent in most bars. They never move, whatever the level.
  const snareSlots = all.filter(slot => classOf(slot) === "snare");
  const snareVelMax = Math.max(1, ...snareSlots.map(slot => slot.vel));
  const inBarCount = new Map<number, number>();
  for (const slot of snareSlots) inBarCount.set(inBarOf(slot.step, spb), (inBarCount.get(inBarOf(slot.step, spb)) ?? 0) + 1);
  const backbeat = new Set([...inBarCount.entries()].filter(([s, n]) => n >= 0.6 * ctx.bars && snareSlots.filter(x => inBarOf(x.step, spb) === s).some(x => x.vel >= 0.75 * snareVelMax)).map(([s]) => s));

  for (let bar = 0; bar < ctx.bars; bar++) {
    const kind = barKind(bar, ctx.bars, ctx.isFill);
    const source = all.filter(slot => Math.floor(slot.step / spb) === bar);
    const kicks = new Set(source.filter(slot => classOf(slot) === "kick").map(slot => inBarOf(slot.step, spb)));
    const snareHere = new Set(source.filter(slot => classOf(slot) === "snare").map(slot => inBarOf(slot.step, spb)));
    const changes: KickChange[] = [];
    let operators = budget(kind, L);
    // The kick pattern a fill section already has is its signature; only the turnaround of a longer phrase gets operators there.
    if (ctx.isFill) operators = 0;

    // --- kick operators (idiomatic, bounded) ---------------------------------------------------------------------------
    const kickItem = primary("kick");
    const originalKicks = kicks.size;
    const removed = new Set<number>();
    const free = (s: number) => s >= 0 && s < spb && !kicks.has(s) && !removed.has(s) && !backbeat.has(s) && !snareHere.has(s);
    const used: KickOperator[] = [];
    for (let n = 0; n < operators && kickItem; n++) {
      const options: KickOperator[] = [];
      if (kind === "turnaround" && free(spb - 2) && !kicks.has(spb - 1) && !kicks.has(spb - 3)) options.push("pickup");
      const movable = [...kicks].filter(s => s !== 0 && s % beat === 0 && free(s - 1) && !kicks.has(s - 2));
      if (movable.length && kind !== "statement") options.push("anticipate");
      const late = [...kicks].filter(s => s !== 0 && positionClass(s, a.grid) !== "down" && free(s + 1) && s + 1 < spb && !used.includes("delay"));
      if (late.length && L.extended && kind !== "turnaround") options.push("delay");
      const echoAt = Math.floor(spb / 2) + Math.max(1, Math.floor(beat / 2));
      if (free(echoAt) && !kicks.has(echoAt - 1) && !kicks.has(echoAt + 1) && kind !== "turnaround" && L.extended) options.push("echo");
      const weak = [...kicks].filter(s => s !== 0 && positionClass(s, a.grid) === "off16");
      if (weak.length && kicks.size - 1 >= Math.max(2, originalKicks - 1) && kind !== "turnaround") options.push("drop");
      const choice = pickOne(rnd, options.filter(option => !used.includes(option)));
      if (!choice) break;
      used.push(choice);
      if (choice === "pickup") { kicks.add(spb - 2); changes.push({ to: spb - 2 }); }
      else if (choice === "anticipate") { const s = pickOne(rnd, movable)!; kicks.delete(s); kicks.add(s - 1); changes.push({ from: s, to: s - 1 }); }
      else if (choice === "delay") { const s = pickOne(rnd, late)!; kicks.delete(s); kicks.add(s + 1); changes.push({ from: s, to: s + 1 }); }
      else if (choice === "echo") { kicks.add(echoAt); changes.push({ to: echoAt }); }
      else { const s = pickOne(rnd, weak)!; kicks.delete(s); removed.add(s); changes.push({ from: s }); }
    }
    if (used.length) ctx.log.push(`${bar + 1}/${ctx.bars}: ${used.map(option => kickOperatorText[option]).join(", ")}`);

    // --- rebuild the bar: every class keeps the source's own notes except where an operator or a fill acts ------------
    const velOf = (cls: string) => { const list = source.filter(slot => classOf(slot) === cls); return list.length ? list.reduce((s, x) => s + x.vel, 0) / list.length : 90; };
    const fillFrom = (kind === "turnaround" && !ctx.isFill && L.fill && ctx.bars > 1 && (members("tom").length || members("snare").length)) ? spb - Math.max(2, Math.floor(beat / 2)) : spb;
    const kicksSource = source.filter(slot => classOf(slot) === "kick");
    const kickPlaced = new Set<number>();
    for (const slot of kicksSource) {
      const s = inBarOf(slot.step, spb);
      const change = changes.find(c => c.from === s);
      if (change && change.to === undefined) continue;
      const target = change?.to ?? s;
      if (kickPlaced.has(target)) continue;
      kickPlaced.add(target);
      out.push({ ...slot, step: bar * spb + target });
    }
    for (const change of changes) if (change.from === undefined && change.to !== undefined && kickItem && !kickPlaced.has(change.to) && change.to < spb) {
      kickPlaced.add(change.to);
      out.push({ step: bar * spb + change.to, len: 1, vel: velOf("kick") * 0.92, v: kickItem.index });
    }
    for (const s of kickPlaced) ctx.kick.add(bar * spb + s);
    for (const change of changes) {
      if (change.from !== undefined && change.to !== undefined) ctx.moves.set(bar * spb + change.from, bar * spb + change.to);
      else if (change.to !== undefined) ctx.added.add(bar * spb + change.to);
      else if (change.from !== undefined) ctx.dropped.add(bar * spb + change.from);
    }

    // snare: backbeat exactly as the source; ghosts stay beside the backbeat, never on a kick
    const snareSource = source.filter(slot => classOf(slot) === "snare");
    const ghosts = snareSource.filter(slot => !backbeat.has(inBarOf(slot.step, spb)));
    for (const slot of snareSource.filter(slot => backbeat.has(inBarOf(slot.step, spb)))) {
      if (inBarOf(slot.step, spb) >= fillFrom) continue;
      out.push(slot);
      ctx.snare.add(slot.step);
    }
    const ghostItem = primary("snare");
    const moveGhosts = kind === "answer" || kind === "turnaround" ? Math.min(ghosts.length, operators > 0 ? operators : 0) : 0;
    const candidates = [...backbeat].flatMap(s => [s - 1, s + 1, s - beat + 1 + Math.floor(beat / 2) - 1])
      .map(s => inBarOf(s, spb)).filter((s, i, list) => list.indexOf(s) === i && !kicksSource.some(k => inBarOf(k.step, spb) === s) && !kickPlaced.has(s) && !backbeat.has(s) && !ghosts.some(g => inBarOf(g.step, spb) === s) && s < fillFrom);
    ghosts.forEach((slot, index) => {
      const s = inBarOf(slot.step, spb);
      if (s >= fillFrom) return;
      if (index < moveGhosts && candidates.length) {
        const to = pickOne(rnd, candidates)!;
        candidates.splice(candidates.indexOf(to), 1);
        out.push({ ...slot, step: bar * spb + to, vel: slot.vel * 0.95 });
        ctx.log.push(`${bar + 1}/${ctx.bars}: ghost snare dời cạnh backbeat`);
      } else out.push(slot);
    });
    void ghostItem;

    // hat / ride / crash / percussion / toms: the source's own pattern (the groove's engine); an open hat leads into the backbeat on the turnaround
    for (const slot of source) {
      const cls = classOf(slot);
      if (cls === "kick" || cls === "snare") continue;
      if (inBarOf(slot.step, spb) >= fillFrom && (cls === "hat" || cls === "ride" || cls === "tom")) continue;
      out.push(slot);
    }
    const open = track.vocabulary.find(item => item.payload.kind === "hit" && /open/.test(item.payload.hit) && item.hitClass === "hat");
    const hatSlots = source.filter(slot => classOf(slot) === "hat");
    if (open && hatSlots.length && kind !== "statement" && fillFrom === spb && L.extended !== undefined && (kind === "turnaround" || (L.extended && kind === "answer"))) {
      const lead = spb - Math.max(1, Math.floor(beat / 2)) - 0;
      const at = hatSlots.find(slot => inBarOf(slot.step, spb) === lead) ?? hatSlots.find(slot => inBarOf(slot.step, spb) === spb - 2);
      if (at && !out.some(o => o.step === bar * spb + inBarOf(at.step, spb) && o.v === open.index)) {
        const i = out.findIndex(o => o.step === at.step && o.v === at.v);
        if (i >= 0) { out[i] = { ...at, step: at.step, len: 2, vel: at.vel, v: open.index }; ctx.log.push(`${bar + 1}/${ctx.bars}: hi-hat mở trước vạch ô nhịp`); }
      }
    }

    // fill: a run down the toms (else on the snare), crescendo, into the next downbeat
    if (fillFrom < spb) {
      const toms = members("tom").sort((x, y) => tomRank(x) - tomRank(y));
      const snare = primary("snare");
      const voices = toms.length ? toms : snare ? [snare] : [];
      const length = spb - fillFrom;
      const baseVel = backbeat.size ? snareVelMax : velOf("snare");
      for (let i = 0; i < length; i++) {
        const idx = Math.min(voices.length - 1, Math.floor((i / length) * (voices.length + (toms.length && snare ? 1 : 0))));
        const item = toms.length && snare && i === 0 ? snare : voices[Math.max(0, idx - (toms.length && snare ? 1 : 0))]!;
        if (!item) continue;
        out.push({ step: bar * spb + fillFrom + i, len: 1, vel: baseVel * (0.62 + 0.38 * ((i + 1) / length)), v: item.index });
      }
      // the downbeat the fill lands on carries the accent: kick + crash when the kit has them
      if (!kickPlaced.has(0) && kickItem) ctx.kick.add(bar * spb);
      ctx.log.push(`${bar + 1}/${ctx.bars}: fill ${toms.length ? "chạy xuống các tom" : "trên snare"} vào ô nhịp kế`);
    }
  }
  return out;
}

const tomRank = (item: VocabItem): number => {
  const hit = item.payload.kind === "hit" ? item.payload.hit : "";
  if (/high|hi-/.test(hit)) return 0;
  if (/mid|hi-mid/.test(hit)) return 1;
  if (/floor/.test(hit)) return 3;
  return 2;
};

// ---- bass ------------------------------------------------------------------------------------------------------------------

function composeBass(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const spb = spbOf(ctx);
  const beat = a.grid.stepsPerBeat;
  const all = slotsOf(notes, a);
  const out: Slot[] = [];
  const vocab = track.vocabulary;
  const midiOf = (item: VocabItem) => "sourceMidi" in item.payload && typeof item.payload.sourceMidi === "number" ? item.payload.sourceMidi : undefined;
  const rootItem = [...vocab].sort((x, y) => y.at.down - x.at.down || y.uses - x.uses)[0];
  const rootMidi = rootItem ? midiOf(rootItem) : undefined;
  const near = (target: number | undefined, pool: readonly VocabItem[]) => target === undefined ? undefined
    : [...pool].filter(item => midiOf(item) !== undefined).sort((x, y) => Math.abs(midiOf(x)! - target) - Math.abs(midiOf(y)! - target))[0];
  const byPosition = (pos: ReturnType<typeof positionClass>) => [...vocab].sort((x, y) => y.at[pos] - x.at[pos] || y.uses - x.uses)[0];
  const velMean = all.length ? all.reduce((s, n) => s + n.vel, 0) / all.length : 90;
  const lenRatio = (() => {
    const ratios: number[] = [];
    const sorted = [...all].sort((x, y) => x.step - y.step);
    for (let i = 0; i + 1 < sorted.length; i++) { const gap = sorted[i + 1]!.step - sorted[i]!.step; if (gap > 0) ratios.push(Math.min(1, sorted[i]!.len / gap)); }
    return ratios.length ? ratios.reduce((s, r) => s + r, 0) / ratios.length : 0.85;
  })();

  for (let bar = 0; bar < ctx.bars; bar++) {
    const kind = barKind(bar, ctx.bars, ctx.isFill);
    const source = all.filter(slot => Math.floor(slot.step / spb) === bar);
    const steps = new Map<number, Slot>();
    for (const slot of source) steps.set(inBarOf(slot.step, spb), { ...slot, step: inBarOf(slot.step, spb) });
    const kickHere = (s: number) => ctx.kick.has(bar * spb + s);
    // the bass moves with the kick: a note that sat on a kick which was moved goes to where the kick went
    for (const [s, slot] of [...steps.entries()]) {
      // a note on, or one step beside, a kick that moved goes with it by the same distance
      const from = [s, s - 1, s + 1].find(candidate => ctx.moves.has(bar * spb + candidate));
      if (from === undefined) continue;
      const delta = ctx.moves.get(bar * spb + from)! - (bar * spb + from);
      const to = s + delta;
      if (to < 0 || to >= spb) continue;
      steps.delete(s);
      if (!steps.has(to)) steps.set(to, { ...slot, step: to });
      ctx.log.push(`${bar + 1}/${ctx.bars}: bass bám theo kick đã dời`);
    }
    // the bass rests where the kick was dropped, and plays with a kick that was added (echo)
    for (const s of [...steps.keys()]) if (s > 0 && ctx.dropped.has(bar * spb + s) && steps.size > 2) { steps.delete(s); ctx.log.push(`${bar + 1}/${ctx.bars}: bass nghỉ cùng kick đã bỏ`); }
    for (const abs of ctx.added) {
      const s = abs - bar * spb;
      if (s <= 0 || s >= spb - 2 || steps.has(s) || steps.has(s - 1) || steps.has(s + 1)) continue;
      const item = byPosition(positionClass(s, a.grid));
      if (item) { steps.set(s, { step: s, len: 1, vel: velMean * 0.9, v: item.index }); ctx.log.push(`${bar + 1}/${ctx.bars}: bass đi cùng kick thêm`); }
    }
    // a pickup kick gets a bass note (the approach to the next bar)
    if (kind === "turnaround" || (kind === "answer" && L.extended)) {
      const pickup = spb - 2;
      if (kickHere(pickup) && !steps.has(pickup) && !steps.has(pickup - 1) && !steps.has(pickup + 1)) {
        const approach = near(rootMidi === undefined ? undefined : rootMidi - 1, vocab) ?? byPosition(positionClass(pickup, a.grid));
        if (approach) { steps.set(pickup, { step: pickup, len: 1, vel: velMean * 0.95, v: approach.index }); ctx.log.push(`${bar + 1}/${ctx.bars}: bass nốt dẫn vào ô nhịp kế`); }
      }
    }
    // answer bar (medium/high): the push note of beat 3 is answered an octave up
    if (kind === "answer" && L.answer > 0 && rootMidi !== undefined) {
      const half = Math.floor(spb / 2) + Math.max(1, Math.floor(beat / 2));
      const octave = near(rootMidi + 12, vocab);
      const here = steps.get(half);
      if (octave && midiOf(octave) === rootMidi + 12 && here && here.v !== octave.index) { steps.set(half, { ...here, v: octave.index }); ctx.log.push(`${bar + 1}/${ctx.bars}: bass trả lời lên quãng tám`); }
    }
    const ordered = [...steps.entries()].sort((x, y) => x[0] - y[0]);
    ordered.forEach(([s, slot], i) => {
      const next = i + 1 < ordered.length ? ordered[i + 1]![0] : spb;
      const len = Math.max(0.05, Math.min(slot.len, Math.max(0.5, (next - s) * lenRatio)));
      out.push({ ...slot, step: bar * spb + s, len: slot.len > 0 && kind === "statement" ? slot.len : len, vel: slot.vel });
      ctx.bass.add(bar * spb + s);
    });
  }
  return out;
}

// ---- harmony instruments ---------------------------------------------------------------------------------------------------

interface Stab { tick: number; step: number; /** Step in the whole pattern as written in the source, to keep the human offset of each member. */ home: number; members: Note[]; len: number; vel: number }
function stabsOf(notes: readonly Note[], a: StyleAnalysis): Stab[] {
  // Notes that start within a sixteenth of a step of each other are one stab (a chord played with a little human spread).
  const window = a.grid.stepTicks / 4;
  const sorted = [...notes].sort((x, y) => x.tick - y.tick);
  const groups: Note[][] = [];
  for (const note of sorted) {
    const last = groups[groups.length - 1];
    if (last && note.tick - last[0]!.tick <= window) last.push(note);
    else groups.push([note]);
  }
  return groups.map(members => {
    const tick = members[0]!.tick;
    const step = Math.round(tick / a.grid.stepTicks);
    return { tick, step, home: step, members, len: Math.max(...members.map(m => m.duration)) / a.grid.stepTicks, vel: members.reduce((s, m) => s + m.velocity, 0) / members.length };
  });
}

function composeComping(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const spb = spbOf(ctx);
  const beat = a.grid.stepsPerBeat;
  const stabs = stabsOf(notes, a);
  if (!stabs.length) return [];
  const perBar = stabs.length / ctx.bars;
  // continuous strumming / scratching: the player's hand keeps moving; most steps of the bar sound
  const continuous = perBar >= spb * 0.5;
  const emit = (stab: Stab, step: number, len: number, velScale = 1): Slot[] => stab.members.map(member => ({
    step, len: Math.max(0.05, Math.min(member.duration / a.grid.stepTicks, len)), vel: member.velocity * velScale, v: member.v, off: member.tick - stab.home * a.grid.stepTicks }));
  const barStabs = (bar: number) => stabs.filter(stab => Math.floor(stab.step / spb) === bar).map(stab => ({ ...stab, step: stab.step - bar * spb }));
  const out: Slot[] = [];

  for (let bar = 0; bar < ctx.bars; bar++) {
    const kind = barKind(bar, ctx.bars, ctx.isFill);
    let bars = barStabs(bar);
    let operators = budget(kind, L);
    if (continuous && L.recombine && kind !== "statement" && ctx.bars > 1) {
      // The source's own bars, recombined: this bar's first half with the second half of the NEXT bar, so the phrase endings swap places.
      const donor = barStabs((bar + 1) % ctx.bars);
      const half = Math.floor(spb / 2);
      if (donor.length && ctx.level !== "light") {
        bars = [...bars.filter(stab => stab.step < half), ...donor.filter(stab => stab.step >= half)];
        ctx.log.push(`${bar + 1}/${ctx.bars}: ghi-ta ghép nửa sau của ô nhịp kế (đảo cách kết câu)`);
      }
    }
    if (continuous) {
      // accents (steps seen as strong in the source bar) always sound; dead strokes may become rests in the answer bar, leaving room for the kick/snare ghosts
      const meanVel = bars.reduce((s, x) => s + x.vel, 0) / Math.max(1, bars.length);
      const dead = bars.filter(stab => stab.vel < meanVel * 0.8 && positionClass(stab.step, a.grid) === "off16" && !ctx.kick.has(bar * spb + stab.step) && !ctx.snare.has(bar * spb + stab.step));
      const resting = new Set<Stab>();
      if (kind !== "statement" && L.rests > 0) {
        const target = Math.min(dead.length, Math.max(kind === "answer" ? 1 : 0, Math.round(dead.length * L.rests * (kind === "turnaround" ? 0.5 : 1))));
        const pool = [...dead];
        for (let i = 0; i < target && pool.length; i++) resting.add(pool.splice(Math.floor(rnd() * pool.length), 1)[0]!);
        if (resting.size) ctx.log.push(`${bar + 1}/${ctx.bars}: ghi-ta chừa ${resting.size} nhịp chết để mở chỗ cho trống`);
      }
      for (const stab of bars) if (!resting.has(stab)) out.push(...emit(stab, bar * spb + stab.step, stab.len));
      operators = 0;
      continue;
    }
    // sparse stabs: piano / organ / clav
    const taken = new Set(bars.map(stab => stab.step));
    const result = bars.map(stab => ({ ...stab }));
    for (let n = 0; n < operators; n++) {
      const options: string[] = [];
      const pushable = result.filter(stab => stab.step > 0 && stab.step % beat === 0 && !taken.has(stab.step - 1));
      if (pushable.length) options.push("push");
      const last = result.filter(stab => stab.step >= spb - beat && stab.step < spb - 1 && !taken.has(spb - 2));
      if (kind === "turnaround" && last.length) options.push("anticipate");
      const restable = result.filter(stab => stab.step > 0 && result.length > 2);
      if (kind === "answer" && restable.length) options.push("rest");
      const kickSteps = [...ctx.kick].filter(s => Math.floor(s / spb) === bar).map(s => s - bar * spb).filter(s => !taken.has(s) && s > 0);
      if (kickSteps.length && L.extended && result.length) options.push("land");
      const choice = pickOne(rnd, options);
      if (!choice) break;
      if (choice === "push") { const stab = pickOne(rnd, pushable)!; taken.delete(stab.step); stab.step -= 1; taken.add(stab.step); ctx.log.push(`${bar + 1}/${ctx.bars}: stab đẩy sớm (anticipation)`); }
      else if (choice === "anticipate") { const stab = last.sort((x, y) => y.step - x.step)[0]!; taken.delete(stab.step); stab.step = spb - 2; taken.add(stab.step); ctx.log.push(`${bar + 1}/${ctx.bars}: stab báo trước hợp âm kế`); }
      else if (choice === "rest") { const stab = pickOne(rnd, restable)!; result.splice(result.indexOf(stab), 1); taken.delete(stab.step); ctx.log.push(`${bar + 1}/${ctx.bars}: bỏ một stab để chừa chỗ`); }
      else { const stab = pickOne(rnd, result.filter(item => item.step > 0))!; const to = pickOne(rnd, kickSteps)!; if (stab && to !== undefined && !taken.has(to)) { taken.delete(stab.step); stab.step = to; taken.add(to); ctx.log.push(`${bar + 1}/${ctx.bars}: stab rơi cùng kick`); } }
    }
    result.sort((x, y) => x.step - y.step);
    // a stab keeps the length the source gave it (staccato stays staccato, a held chord stays held); it only gives way to the next
    // stab when a move made them touch
    result.forEach((stab, i) => {
      const next = i + 1 < result.length ? result[i + 1]!.step : Number.POSITIVE_INFINITY;
      const moved = stab.step !== stab.home - bar * spb;
      out.push(...emit(stab, bar * spb + stab.step, moved ? Math.max(0.05, Math.min(stab.len, next - stab.step)) : stab.len));
    });
  }
  return out;
}

function composePad(track: TrackAnalysis, notes: readonly Note[], ctx: Context): Slot[] {
  // A harmonic bed: the same chords at the same length. Only the dynamic contour follows the phrase (a little softer on the answer bar).
  const spb = spbOf(ctx);
  return slotsOf(notes, ctx.a).map(slot => {
    const kind = barKind(Math.floor(slot.step / spb), ctx.bars, ctx.isFill);
    return { ...slot, vel: slot.vel * (kind === "answer" ? 0.96 : kind === "turnaround" ? 1.04 : 1) };
  });
}

function composeLine(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const spb = spbOf(ctx);
  const base = slotsOf(notes, a).sort((x, y) => x.step - y.step);
  if (!base.length || ctx.level === "light") return base;
  const occupied = new Set(base.map(slot => slot.step));
  const out: Slot[] = [];
  for (const slot of base) {
    const bar = Math.floor(slot.step / spb);
    const kind = barKind(bar, ctx.bars, ctx.isFill);
    const isPhraseStart = slot.step === base.find(other => Math.floor(other.step / spb) === bar)?.step;
    // A phrase-start note of the answer bar leans in early, as a player anticipating the bar line; nothing else moves.
    if (kind === "answer" && isPhraseStart && inBarOf(slot.step, spb) > 0 && !occupied.has(slot.step - 1) && budget(kind, L) > 0) {
      out.push({ ...slot, step: slot.step - 1, len: slot.len + 1 });
      ctx.log.push(`${bar + 1}/${ctx.bars}: nốt giai điệu vào sớm`);
    } else out.push(slot);
  }
  void rnd;
  return out;
}

// ---- the band --------------------------------------------------------------------------------------------------------------

export interface ComposeOptions {
  readonly level?: Creativity;
  readonly seed?: number;
}

/** Composes a variant proposal for the Style. Deterministic for (style, level, seed). */
export function composeVariant(style: StudioStyle, options: ComposeOptions = {}, analysis: StyleAnalysis = analyzeStyle(style)): StyleVariantProposal {
  const level = options.level ?? "medium";
  const seed = (options.seed ?? 1) >>> 0;
  const L = levels[level];
  const sections: Partial<Record<StudioSectionType, Record<string, ProposedNote[]>>> = {};
  const order: TrackAnalysis["role"][] = ["drums", "bass", "comping", "pad", "line"];
  const tracksByRole = (role: TrackAnalysis["role"]) => analysis.tracks.filter(track => track.role === role);
  const summary: string[] = [`Mức ${creativityLabel[level]} · seed ${seed}`];
  for (const type of sectionTypes) {
    const info = analysis.sections.find(section => section.type === type);
    if (!info) continue;
    const perTrack: Record<string, ProposedNote[]> = {};
    const bank = { kick: new Set<number>(), snare: new Set<number>(), bass: new Set<number>(), moves: new Map<number, number>(), added: new Set<number>(), dropped: new Set<number>() };
    const log: string[] = [];
    for (const role of order) {
      for (const track of tracksByRole(role)) {
        const found = track.sections[type];
        if (!found || !found.notes.length) continue;
        const rnd = seeded(mix32(seed, type, track.trackId, level));
        const ctx: Context = { a: analysis, L, level, type, bars: found.bars, isFill: type === "fill-a" || type === "fill-b", ...bank, log };
        const slots = role === "drums" ? composeDrums(track, found.notes, ctx, rnd) : role === "bass" ? composeBass(track, found.notes, ctx, rnd)
          : role === "comping" ? composeComping(track, found.notes, ctx, rnd) : role === "pad" ? composePad(track, found.notes, ctx) : composeLine(track, found.notes, ctx, rnd);
        const notes = toNotes(slots, track, analysis, found.bars * analysis.grid.stepsPerBar);
        perTrack[track.trackId] = notes;
        for (const [tick, , , v] of notes) {
          const step = Math.round(tick / analysis.grid.stepTicks);
          if (role === "bass") bank.bass.add(step);
          if (role === "drums") {
            const item = track.vocabulary[v]!;
            if (item.hitClass === "kick") bank.kick.add(step);
            if (item.hitClass === "snare" && item.payload.kind === "hit" && !/side|clap/.test(item.payload.hit)) bank.snare.add(step);
          }
        }
      }
    }
    if (Object.keys(perTrack).length) sections[type] = perTrack;
    if (log.length) summary.push(`${type}: ${[...new Set(log)].slice(0, 6).join("; ")}`);
  }
  return {
    format: variantFormat, schemaVersion: variantSchemaVersion,
    base: { styleId: style.id, revision: style.revision, fingerprint: analysis.fingerprint },
    level, seed, generator: { kind: "local-rules", name: "local-arranger", version: localComposerVersion },
    summary, sections,
  };
}
