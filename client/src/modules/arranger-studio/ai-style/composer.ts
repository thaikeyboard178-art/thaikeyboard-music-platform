/**
 * MT-05V2.R16 · The local composer: a rule-and-statistics based generator, NOT a language model.
 *
 * It reads the analysis of the Style (grid, roles, each track's vocabulary and its rhythmic statistics) and writes a new proposal in
 * which the band is composed together, in a fixed order: drums first (backbeat and anchors kept, the rest re-composed), then the bass
 * locked to the new kick, then the harmony instruments placed in the space the drums and the bass leave, then the lines that answer
 * them. Everything it plays is chosen among the payloads the Style already has, so chords, transpose and tempo keep working through
 * the existing engine. The same (Style, level, seed) always gives the same proposal.
 */
import { sectionTypes, type StudioSectionType, type StudioStyle } from "../model";
import { analyzeStyle, metricWeight, positionClass, type HitClass, type Note, type StyleAnalysis, type TrackAnalysis, type VocabItem } from "./analysis";
import { creativityLabel, variantFormat, variantSchemaVersion, type Creativity, type ProposedNote, type StyleVariantProposal } from "./proposal";

export const localComposerVersion = "1";

// ---- randomness ------------------------------------------------------------------------------------------------------------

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
const between = (rnd: Rng, low: number, high: number) => low + (high - low) * rnd();
const chance = (rnd: Rng, p: number) => rnd() < p;
function weightedPick<T>(rnd: Rng, items: readonly T[], weight: (item: T) => number): T | undefined {
  const weights = items.map(item => Math.max(0, weight(item)));
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return items[Math.floor(rnd() * items.length)];
  let at = rnd() * total;
  for (let i = 0; i < items.length; i++) { at -= weights[i]!; if (at < 0) return items[i]; }
  return items[items.length - 1];
}
const clampVel = (value: number) => Math.max(1, Math.min(127, Math.round(value)));

// ---- levels ----------------------------------------------------------------------------------------------------------------

interface Level {
  /** Light mutates the original; the others compose the pattern again. */
  readonly regenerate: boolean;
  readonly densityVariation: number;
  /** Original positions seen in at least this share of bars are kept as anchors. */
  readonly anchor: number;
  readonly ghost: number;
  readonly fill: number;
  readonly syncopation: number;
  readonly mutate: number;
  readonly rateSwitch: number;
  /** How strongly new positions are drawn towards the original's own positions (1 = fully). */
  readonly fidelity: number;
  /** The weakest metric position that can still be an anchor (down 1, beat .7, off8 .5). */
  readonly anchorMetric: number;
}
const levels: Record<Creativity, Level> = {
  light: { regenerate: false, densityVariation: 0.05, anchor: 0.3, ghost: 0.6, fill: 0, syncopation: 1, mutate: 0.25, rateSwitch: 0, fidelity: 1, anchorMetric: 0 },
  medium: { regenerate: true, densityVariation: 0.15, anchor: 0.7, ghost: 0.6, fill: 0.6, syncopation: 1.1, mutate: 0.3, rateSwitch: 0.15, fidelity: 0.55, anchorMetric: 0.7 },
  high: { regenerate: true, densityVariation: 0.35, anchor: 0.95, ghost: 0.9, fill: 0.95, syncopation: 1.35, mutate: 0.55, rateSwitch: 0.45, fidelity: 0.05, anchorMetric: 1 },
};

// ---- working representation ------------------------------------------------------------------------------------------------

interface Slot { step: number; len: number; vel: number; v: number; /** Human offset from the grid, in ticks, kept from the original. */ off?: number }
interface Context {
  readonly a: StyleAnalysis;
  readonly L: Level;
  readonly level: Creativity;
  readonly type: StudioSectionType;
  readonly bars: number;
  readonly isFill: boolean;
  /** Steps (in the whole pattern) where the new kick / snare / bass sound, shared along the band. */
  readonly kick: Set<number>;
  readonly snare: Set<number>;
  readonly bass: Set<number>;
}

const stepOf = (note: Note, a: StyleAnalysis) => Math.round(note.tick / a.grid.stepTicks);
const inBar = (step: number, a: StyleAnalysis) => ((step % a.grid.stepsPerBar) + a.grid.stepsPerBar) % a.grid.stepsPerBar;
const barOf = (step: number, a: StyleAnalysis) => Math.floor(step / a.grid.stepsPerBar);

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

function histogram(notes: readonly Note[], a: StyleAnalysis, bars: number, accept: (note: Note) => boolean = () => true): number[] {
  const counts = new Array<number>(a.grid.stepsPerBar).fill(0);
  const perBar = new Array<Set<number>>(bars).fill(undefined as never).map(() => new Set<number>());
  for (const note of notes) {
    if (!accept(note)) continue;
    const step = stepOf(note, a);
    perBar[Math.min(bars - 1, Math.max(0, barOf(step, a)))]!.add(inBar(step, a));
  }
  for (const bar of perBar) for (const s of bar) counts[s]! += 1;
  return counts.map(count => count / Math.max(1, bars));
}

const slotsOf = (notes: readonly Note[], a: StyleAnalysis): Slot[] => notes.map(note => ({ step: stepOf(note, a), len: Math.max(1, note.duration / a.grid.stepTicks), vel: note.velocity, v: note.v, off: note.tick - stepOf(note, a) * a.grid.stepTicks }));

/** Positions that stay: seen in most bars and strong enough in the metre for this level. */
function anchorsOf(hist: readonly number[], ctx: Context, extra = 0.5): number[] {
  return hist.map((h, s) => ({ s, h })).filter(({ s, h }) => (s === 0 && h >= extra) || (h >= ctx.L.anchor && metricWeight[positionClass(s, ctx.a.grid)] >= ctx.L.anchorMetric)).map(({ s }) => s);
}

function pickVocab(rnd: Rng, vocab: readonly VocabItem[], pos: ReturnType<typeof positionClass>, among?: readonly VocabItem[]): VocabItem | undefined {
  return weightedPick(rnd, among ?? vocab, item => item.at[pos] * 2 + item.uses * 0.15 + 0.05);
}

// ---- drums -----------------------------------------------------------------------------------------------------------------

function composeDrums(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const spb = a.grid.stepsPerBar;
  const total = ctx.bars * spb;
  const classes = new Map<HitClass, Note[]>();
  for (const note of notes) {
    const cls = track.vocabulary[note.v]!.hitClass ?? "perc";
    (classes.get(cls) ?? classes.set(cls, []).get(cls)!).push(note);
  }
  const out: Slot[] = [];
  const members = (cls: HitClass) => track.vocabulary.filter(item => item.hitClass === cls);
  const primary = (cls: HitClass) => [...members(cls)].sort((x, y) => y.uses - x.uses)[0];
  const phrase = Math.max(1, ctx.bars);
  const freeAt = (step: number, taken: ReadonlySet<number>) => step >= 0 && step < total && !taken.has(step);

  for (const [cls, list] of classes) {
    const base = slotsOf(list, a);
    const taken = new Set<number>();
    const keep = (slot: Slot) => { out.push(slot); taken.add(slot.step); };
    const hist = histogram(list, a, ctx.bars);
    const perBar = list.length / ctx.bars;
    const velMean = list.reduce((s, n) => s + n.velocity, 0) / list.length;
    const lastBeatStart = total - a.grid.stepsPerBeat;

    if (!L.regenerate) {
      for (const slot of base) {
        const anchor = hist[inBar(slot.step, a)]! >= 0.7 && (cls === "kick" || cls === "snare" || inBar(slot.step, a) === 0);
        if (!anchor && chance(rnd, L.mutate * 0.3)) continue;
        let step = slot.step;
        if (!anchor && cls !== "hat" && cls !== "ride" && chance(rnd, L.mutate)) {
          const moved = step + (rnd() < 0.5 ? -1 : 1);
          if (freeAt(moved, taken) && !base.some(other => other.step === moved)) step = moved;
        }
        keep({ ...slot, step, vel: slot.vel + between(rnd, -6, 6) });
      }
      if ((cls === "snare" || cls === "hat") && chance(rnd, L.ghost)) {
        const item = primary(cls);
        const candidates = Array.from({ length: total }, (_, s) => s).filter(s => freeAt(s, taken) && positionClass(s, a.grid) === "off16" && !ctx.kick.has(s));
        const at = weightedPick(rnd, candidates, () => 1);
        if (item && at !== undefined) keep({ step: at, len: 1, vel: velMean * (cls === "snare" ? 0.38 : 0.7), v: item.index });
      }
      continue;
    }

    if (cls === "kick") {
      const item = primary("kick")!;
      const target = Math.max(1, Math.round(perBar * (1 + between(rnd, -L.densityVariation / 3, L.densityVariation))));
      const anchors = anchorsOf(hist, ctx);
      const baseBar = new Set<number>(anchors);
      const cands = Array.from({ length: spb }, (_, s) => s).filter(s => !baseBar.has(s));
      while (baseBar.size < target && cands.length) {
        const pick = weightedPick(rnd, cands, s => (0.5 * L.fidelity * hist[s]! + 0.3 * metricWeight[positionClass(s, a.grid)] + 0.2 * rnd()) * (positionClass(s, a.grid) === "off16" ? L.syncopation : 1)
          * ([...baseBar].some(x => Math.abs(x - s) === 1) && hist[s]! < 0.5 ? 0.25 : 1))!;
        baseBar.add(pick);
        cands.splice(cands.indexOf(pick), 1);
      }
      for (let bar = 0; bar < ctx.bars; bar++) {
        const set = new Set(baseBar);
        const mobile = [...set].filter(s => !anchors.includes(s));
        if (bar % 2 === 1 && mobile.length && chance(rnd, L.mutate)) {
          set.delete(mobile[Math.floor(rnd() * mobile.length)]!);
          const alt = weightedPick(rnd, Array.from({ length: spb }, (_, s) => s).filter(s => !set.has(s)), s => hist[s]! * 0.4 + metricWeight[positionClass(s, a.grid)] * 0.3 + 0.05);
          if (alt !== undefined) set.add(alt);
        }
        if (bar === ctx.bars - 1 && ctx.bars > 1 && chance(rnd, L.fill)) set.add(spb - 2);
        for (const s of set) keep({ step: bar * spb + s, len: 1, vel: velMean * (s === 0 ? 1.05 : 0.95) + between(rnd, -5, 5), v: item.index });
      }
      continue;
    }

    if (cls === "snare") {
      const backbeat = hist.map((h, s) => ({ s, h })).filter(({ h }) => h >= 0.6).map(({ s }) => s);
      const item = primary("snare")!;
      const accentNotes = base.filter(slot => backbeat.includes(inBar(slot.step, a)));
      for (const slot of accentNotes) keep({ ...slot, vel: slot.vel + between(rnd, -4, 4) });
      // anything the original had away from the backbeat is re-placed around it
      const others = base.length - accentNotes.length;
      const ghostCount = Math.round(others * (1 + between(rnd, -L.densityVariation, L.densityVariation)) + (chance(rnd, L.ghost) ? 1 + Math.floor(rnd() * 2 * L.syncopation) : 0) * ctx.bars * 0.5);
      let placed = 0;
      for (let tries = 0; placed < ghostCount && tries < ghostCount * 6; tries++) {
        const bar = Math.floor(rnd() * ctx.bars);
        const near = backbeat.length ? backbeat[Math.floor(rnd() * backbeat.length)]! : 0;
        const offset = [-2, -1, 1, 2][Math.floor(rnd() * 4)]!;
        const step = bar * spb + inBar(near + offset, a);
        if (!freeAt(step, taken) || ctx.kick.has(step) && chance(rnd, 0.7)) continue;
        keep({ step, len: 1, vel: velMean * between(rnd, 0.28, 0.45), v: item.index });
        placed += 1;
      }
      continue;
    }

    if (cls === "hat" || cls === "ride") {
      const sorted = [...new Set(base.map(slot => slot.step))].sort((x, y) => x - y);
      const gaps = new Map<number, number>();
      for (let i = 1; i < sorted.length; i++) { const g = sorted[i]! - sorted[i - 1]!; gaps.set(g, (gaps.get(g) ?? 0) + 1); }
      const modal = [...gaps.entries()].sort((x, y) => y[1] - x[1])[0];
      const regular = !!modal && modal[1] >= 0.7 * (sorted.length - 1) && modal[0] >= 1;
      if (!regular) { for (const slot of base) keep({ ...slot, vel: slot.vel + between(rnd, -6, 6) }); continue; }
      const rate = modal![0];
      const items = members(cls);
      const closed = [...items].sort((x, y) => y.uses - x.uses)[0]!;
      const open = items.find(item => item.payload.kind === "hit" && /open/.test(item.payload.hit) && item.index !== closed.index);
      const openUses = open ? list.filter(note => note.v === open.index).length / ctx.bars : 0;
      for (let bar = 0; bar < ctx.bars; bar++) {
        const half = chance(rnd, L.rateSwitch) ? (rnd() < 0.5 ? 0 : 1) : -1;
        for (let s = 0; s < spb; s++) {
          let step = bar * spb + s;
          let local = rate;
          if (half === 1 && s >= spb / 2) local = rate === 1 ? 2 : rate;
          if (s % local !== 0 && !(half >= 0 && rate >= 2 && s % 1 === 0 && s % a.grid.stepsPerBeat === a.grid.stepsPerBeat - 1 && chance(rnd, 0.35))) continue;
          const pos = positionClass(s, a.grid);
          if (pos !== "down" && pos !== "beat" && chance(rnd, L.densityVariation * 0.4)) continue;
          const accent = pos === "down" ? 1.12 : pos === "beat" ? 1.04 : pos === "off8" ? 0.9 : 0.74;
          const useOpen = open && s === spb - Math.max(rate, 2) && chance(rnd, Math.min(0.9, openUses > 0 ? 0.35 + L.mutate : L.mutate * 0.4));
          keep({ step, len: useOpen ? 2 : rate, vel: velMean * accent + between(rnd, -5, 5), v: (useOpen ? open! : closed).index });
          if (useOpen) { taken.add(step + 1); s += 0; }
          step += 0;
        }
      }
      continue;
    }

    if (cls === "crash") {
      for (const slot of base) {
        const moved = slot.step !== 0 && L.regenerate && chance(rnd, L.mutate * 0.5) ? slot.step + (rnd() < 0.5 ? -spb / 2 : spb / 2) : slot.step;
        keep({ ...slot, step: freeAt(moved, taken) && moved >= 0 && moved < total ? moved : slot.step, vel: slot.vel + between(rnd, -4, 4) });
      }
      continue;
    }

    // toms and percussion: same number of hits per bar, placed again by the groove's own weights
    const items = members(cls);
    for (let bar = 0; bar < ctx.bars; bar++) {
      const count = Math.max(list.some(n => barOf(stepOf(n, a), a) === bar) ? 1 : 0, Math.round(perBar * (1 + between(rnd, -L.densityVariation, L.densityVariation))));
      for (let i = 0; i < count; i++) {
        const s = weightedPick(rnd, Array.from({ length: spb }, (_, k) => k), k => (hist[k]! * 0.5 + metricWeight[positionClass(k, a.grid)] * 0.2 + 0.1) * (positionClass(k, a.grid) === "off16" ? L.syncopation : 1) * (taken.has(bar * spb + k) ? 0 : 1))!;
        const item = weightedPick(rnd, items, it => it.uses)!;
        keep({ step: bar * spb + s, len: Math.max(1, Math.round(item.meanLength / a.grid.stepTicks)), vel: velMean + between(rnd, -8, 8), v: item.index });
      }
    }
    void lastBeatStart;
  }

  // fill: the last beat (last half bar in a Fill section) is composed again from the toms the kit has, else the snare
  if (L.regenerate && (ctx.isFill || ctx.bars > 1) && chance(rnd, L.fill)) {
    const region = ctx.isFill ? a.grid.stepsPerBar / 2 : a.grid.stepsPerBeat;
    const from = total - region;
    const toms = track.vocabulary.filter(item => item.hitClass === "tom").sort((x, y) => y.meanVelocity - x.meanVelocity);
    const snare = [...track.vocabulary.filter(item => item.hitClass === "snare")].sort((x, y) => y.uses - x.uses)[0];
    const voices = toms.length ? [...toms, ...(snare ? [snare] : [])] : snare ? [snare] : [];
    if (voices.length) {
      for (let i = out.length - 1; i >= 0; i--) {
        const hit = track.vocabulary[out[i]!.v]!.hitClass;
        if (out[i]!.step >= from && (hit === "snare" || hit === "tom" || (hit === "kick" && out[i]!.step > from))) out.splice(i, 1);
      }
      const rate = region >= a.grid.stepsPerBar / 2 ? 1 : a.grid.stepsPerBeat >= 4 ? 1 : 1;
      const count = Math.floor(region / rate);
      const base = out.filter(slot => track.vocabulary[slot.v]!.hitClass === "snare" || track.vocabulary[slot.v]!.hitClass === "kick");
      const vel = base.length ? base.reduce((s, n) => s + n.vel, 0) / base.length : 90;
      for (let i = 0; i < count; i++) {
        if (L.fill < 0.8 && i % 2 === 1 && chance(rnd, 0.5)) continue;
        const idx = Math.min(voices.length - 1, Math.floor((i / count) * voices.length) + (chance(rnd, 0.25) ? 1 : 0));
        const item = voices[Math.min(idx, voices.length - 1)]!;
        out.push({ step: from + i * rate, len: rate, vel: vel * (0.8 + 0.25 * (i / count)), v: item.index });
      }
    }
  }
  return out;
}

// ---- bass ------------------------------------------------------------------------------------------------------------------

function composeBass(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const spb = a.grid.stepsPerBar;
  const total = ctx.bars * spb;
  const hist = histogram(notes, a, ctx.bars);
  const perBar = notes.length / ctx.bars;
  const velMean = notes.reduce((s, n) => s + n.velocity, 0) / Math.max(1, notes.length);
  const base = slotsOf(notes, a);
  const lenRatio = (() => {
    const gaps: number[] = [];
    for (let i = 0; i + 1 < base.length; i++) { const g = base[i + 1]!.step - base[i]!.step; if (g > 0) gaps.push(Math.min(1, base[i]!.len / g)); }
    return gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : 0.9;
  })();

  if (!L.regenerate) {
    const out: Slot[] = [];
    for (const slot of base) {
      const near = [slot.step - 1, slot.step + 1].find(s => ctx.kick.has(s) && !base.some(o => o.step === s));
      const move = near !== undefined && !ctx.kick.has(slot.step) && inBar(slot.step, a) !== 0 && chance(rnd, L.mutate * 1.5);
      out.push({ ...slot, step: move ? near! : slot.step, vel: slot.vel + between(rnd, -5, 5) });
    }
    return out;
  }
  const out: Slot[] = [];
  const baseSet = new Set<number>();
  const anchors = anchorsOf(hist, ctx, 0.4);
  anchors.forEach(s => baseSet.add(s));
  const target = Math.max(1, Math.round(perBar * (1 + between(rnd, -L.densityVariation, L.densityVariation))));
  const kickBar = new Set<number>([...ctx.kick].map(s => inBar(s, a)));
  for (const s of kickBar) if (chance(rnd, 0.8)) baseSet.add(s);
  const cands = Array.from({ length: spb }, (_, s) => s).filter(s => !baseSet.has(s));
  while (baseSet.size < target && cands.length) {
    const pick = weightedPick(rnd, cands, s => (kickBar.has(s) ? 3.5 : 0.1) + 0.7 * L.fidelity * hist[s]! + 0.3 * metricWeight[positionClass(s, a.grid)] + (positionClass(s, a.grid) === "off16" ? 0.1 * L.syncopation : 0))!;
    baseSet.add(pick);
    cands.splice(cands.indexOf(pick), 1);
  }
  for (let bar = 0; bar < ctx.bars; bar++) {
    const set = new Set(baseSet);
    if (bar === ctx.bars - 1 && ctx.bars > 1 && chance(rnd, L.fill * 0.6)) set.add(spb - 2 >= 0 ? spb - 2 : 0);
    if (bar % 2 === 1 && chance(rnd, L.mutate)) {
      const mobile = [...set].filter(s => !anchors.includes(s));
      if (mobile.length) { set.delete(mobile[Math.floor(rnd() * mobile.length)]!); const k = [...kickBar].filter(s => !set.has(s)); if (k.length) set.add(k[Math.floor(rnd() * k.length)]!); }
    }
    const steps = [...set].sort((x, y) => x - y);
    steps.forEach((s, i) => {
      const next = i + 1 < steps.length ? steps[i + 1]! : spb;
      const pos = positionClass(s, a.grid);
      const item = pickVocab(rnd, track.vocabulary, pos)!;
      out.push({ step: bar * spb + s, len: Math.max(1, (next - s) * lenRatio), vel: velMean * (pos === "down" ? 1.08 : pos === "beat" ? 1 : 0.9) + between(rnd, -5, 5), v: item.index });
    });
  }
  void total;
  return out;
}

// ---- harmony instruments ---------------------------------------------------------------------------------------------------

interface Stab { tick: number; step: number; pos: ReturnType<typeof positionClass>; members: Note[]; len: number; vel: number }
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
    return { tick, step, pos: positionClass(step, a.grid), members, len: Math.max(...members.map(m => m.duration)) / a.grid.stepTicks, vel: members.reduce((s, m) => s + m.velocity, 0) / members.length };
  });
}

function composeComping(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const spb = a.grid.stepsPerBar;
  const stabs = stabsOf(notes, a);
  const emit = (stab: Stab, step: number, gap: number, velScale = 1): Slot[] => stab.members.map(member => ({
    step, len: Math.max(1, Math.min(member.duration / a.grid.stepTicks, gap)), vel: member.velocity * velScale + between(rnd, -4, 4), v: member.v, off: member.tick - stab.step * a.grid.stepTicks }));
  if (!stabs.length) return [];
  if (!L.regenerate) {
    const out: Slot[] = [];
    const taken = new Set(stabs.map(stab => stab.step));
    for (const stab of stabs) {
      const movable = stab.pos === "off16" || stab.pos === "off8";
      let step = stab.step;
      if (movable && chance(rnd, L.mutate)) {
        const moved = step + (rnd() < 0.5 ? -1 : 1);
        if (!taken.has(moved) && moved >= 0 && moved < ctx.bars * spb) { taken.delete(step); taken.add(moved); step = moved; }
      }
      out.push(...emit(stab, step, stab.len));
    }
    return out;
  }
  const hist = histogram(notes, a, ctx.bars);
  const out: Slot[] = [];
  const perBar = stabs.length / ctx.bars;
  const anchors = anchorsOf(hist, ctx);
  const chosen: number[][] = [];
  for (let bar = 0; bar < ctx.bars; bar++) {
    const set = new Set<number>(anchors);
    const target = Math.max(1, Math.round(perBar * (1 + between(rnd, -L.densityVariation, L.densityVariation))));
    const cands = Array.from({ length: spb }, (_, s) => s).filter(s => !set.has(s));
    while (set.size < target && cands.length) {
      const pick = weightedPick(rnd, cands, s => {
        const abs = bar * spb + s;
        let w = 0.9 * L.fidelity * hist[s]! + 0.4 * metricWeight[positionClass(s, a.grid)] + 0.25;
        if (positionClass(s, a.grid) === "off16") w *= L.syncopation;
        if (ctx.bass.has(abs) && s !== 0) w *= 0.6;
        if (ctx.snare.has(abs)) w *= 1.25;
        if (ctx.kick.has(abs) && s !== 0) w *= 0.85;
        if ([...set].some(x => Math.abs(x - s) === 1) && hist[s]! < 0.4) w *= 0.3;
        return w;
      })!;
      set.add(pick);
      cands.splice(cands.indexOf(pick), 1);
    }
    chosen.push([...set].sort((x, y) => x - y));
  }
  chosen.forEach((steps, bar) => steps.forEach((s, i) => {
    const pos = positionClass(s, a.grid);
    const same = stabs.filter(stab => stab.pos === pos);
    const stab = weightedPick(rnd, same.length ? same : stabs, st => st.members.length * 0 + 1)!;
    const next = i + 1 < steps.length ? steps[i + 1]! : spb;
    out.push(...emit(stab, bar * spb + s, Math.max(1, next - s), pos === "down" ? 1.05 : 1));
  }));
  return out;
}

function composePad(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const out: Slot[] = [];
  for (const slot of slotsOf(notes, a)) {
    const jitter = slot.vel + between(rnd, -5, 5);
    if (L.regenerate && ctx.level === "high" && slot.len >= a.grid.stepsPerBeat * 3 && chance(rnd, 0.5)) {
      const cut = Math.round(slot.len * between(rnd, 0.55, 0.75));
      const item = track.vocabulary[slot.v]!;
      if (cut >= item.minDuration / a.grid.stepTicks + 1 && slot.len - cut >= 1) {
        out.push({ ...slot, len: cut, vel: jitter });
        out.push({ ...slot, step: slot.step + cut, len: slot.len - cut, vel: jitter * 0.9 });
        continue;
      }
    }
    out.push({ ...slot, vel: jitter });
  }
  return out;
}

function composeLine(track: TrackAnalysis, notes: readonly Note[], ctx: Context, rnd: Rng): Slot[] {
  const { a, L } = ctx;
  const spb = a.grid.stepsPerBar;
  const total = ctx.bars * spb;
  const base = slotsOf(notes, a).sort((x, y) => x.step - y.step);
  if (!base.length) return [];
  const taken = new Set<number>();
  if (!L.regenerate || ctx.level === "medium") {
    return base.map((slot, i) => {
      let step = slot.step;
      if (i > 0 && chance(rnd, L.mutate * (ctx.level === "medium" ? 0.7 : 0.5))) {
        const moved = step + (rnd() < 0.55 ? -1 : 1);
        if (moved >= 0 && moved < total && !base.some(o => o.step === moved) && !taken.has(moved)) step = moved;
      }
      taken.add(step);
      return { ...slot, step, vel: slot.vel + between(rnd, -7, 7) };
    });
  }
  // high: a new rhythm for the same melodic sequence
  const hist = histogram(notes, a, ctx.bars);
  const target = Math.max(1, Math.round(base.length * (1 + between(rnd, -L.densityVariation, L.densityVariation))));
  const cands = Array.from({ length: total }, (_, s) => s);
  const steps = new Set<number>([base[0]!.step]);
  while (steps.size < target && steps.size < cands.length) {
    const s = weightedPick(rnd, cands.filter(c => !steps.has(c)), c => {
      const bar = inBar(c, a);
      const w = 0.6 * hist[bar]! + 0.4 * metricWeight[positionClass(c, a.grid)] + 0.15;
      return w * (ctx.bass.has(c) ? 0.8 : 1) * (positionClass(c, a.grid) === "off16" ? L.syncopation : 1);
    })!;
    steps.add(s);
  }
  const order = [...steps].sort((x, y) => x - y);
  return order.map((step, i) => {
    const source = base[i % base.length]!;
    const v = i > 0 && chance(rnd, 0.15) ? base[(i - 1) % base.length]!.v : source.v;
    const next = i + 1 < order.length ? order[i + 1]! : total;
    return { step, len: Math.max(1, Math.min(source.len, next - step)), vel: source.vel + between(rnd, -6, 6), v };
  });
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
  for (const type of sectionTypes) {
    const info = analysis.sections.find(section => section.type === type);
    if (!info) continue;
    const perTrack: Record<string, ProposedNote[]> = {};
    const bank = { kick: new Set<number>(), snare: new Set<number>(), bass: new Set<number>() };
    for (const role of order) {
      for (const track of tracksByRole(role)) {
        const found = track.sections[type];
        if (!found || !found.notes.length) continue;
        const rnd = seeded(mix32(seed, type, track.trackId, level));
        const ctx: Context = { a: analysis, L, level, type, bars: found.bars, isFill: type === "fill-a" || type === "fill-b", ...bank };
        const compose = { drums: composeDrums, bass: composeBass, comping: composeComping, pad: composePad, line: composeLine }[role];
        const slots = compose(track, found.notes, ctx, rnd);
        const notes = toNotes(slots, track, analysis, found.bars * analysis.grid.stepsPerBar);
        perTrack[track.trackId] = notes;
        for (const [tick, , , v] of notes) {
          const step = Math.round(tick / analysis.grid.stepTicks);
          if (role === "drums") {
            const cls = track.vocabulary[v]!.hitClass;
            if (cls === "kick") bank.kick.add(step);
            if (cls === "snare" && track.vocabulary[v]!.payload.kind === "hit" && !/side|clap/.test((track.vocabulary[v]!.payload as { hit: string }).hit)) bank.snare.add(step);
          }
          if (role === "bass") bank.bass.add(step);
        }
      }
    }
    if (Object.keys(perTrack).length) sections[type] = perTrack;
  }
  return {
    format: variantFormat, schemaVersion: variantSchemaVersion,
    base: { styleId: style.id, revision: style.revision, fingerprint: analysis.fingerprint },
    level, seed, generator: { kind: "local-rules", name: "local-composer", version: localComposerVersion },
    summary: [`Mức ${creativityLabel[level]} · seed ${seed}`], sections,
  };
}
