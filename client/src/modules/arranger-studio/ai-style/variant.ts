/**
 * MT-05V2.R16 · From a Style to a variant: analysis → proposal (any provider) → check → compile → report.
 */
import type { StudioStyle } from "../model";
import { analyzeStyle, type HitClass, type StyleAnalysis } from "./analysis";
import { composeVariant } from "./composer";
import { applyProposal, checkProposal, ProposalError, type Creativity, type StyleVariantProposal } from "./proposal";

export interface VariantReport {
  /** Share of the original (tick, payload) notes that are no longer in the variant, over all non-empty tracks (0 = identical). */
  readonly difference: number;
  readonly perTrack: Readonly<Record<string, number>>;
  /** Share of the original backbeat (snare notes seen in most bars) still in the variant. */
  readonly backbeatKept: number;
  /** Share of the bass notes that land with a kick (±1 step) in the same bar. */
  readonly bassKickLock: number;
  readonly originalBassKickLock: number;
  /** Notes per bar compared with the original, over the whole Style. */
  readonly densityRatio: number;
}

export interface GeneratedVariant {
  readonly proposal: StyleVariantProposal;
  readonly style: StudioStyle;
  readonly report: VariantReport;
}

/** Anything that can write a proposal: the local composer today, a server-side model tomorrow. It must return the same schema. */
export interface VariantProvider {
  readonly kind: "local-rules" | "remote-model";
  propose(style: StudioStyle, analysis: StyleAnalysis, options: { level: Creativity; seed: number }): Promise<StyleVariantProposal> | StyleVariantProposal;
}

export const localProvider: VariantProvider = {
  kind: "local-rules",
  propose: (style, analysis, options) => composeVariant(style, options, analysis),
};

const keyOf = (tick: number, v: number) => `${tick}:${v}`;

export function measureVariant(analysis: StyleAnalysis, proposal: StyleVariantProposal): VariantReport {
  let lost = 0, total = 0, newNotes = 0, oldNotes = 0, bars = 0;
  const perTrack: Record<string, number> = {};
  const trackLost = new Map<string, [number, number]>();
  let backbeatBase = 0, backbeatKept = 0, lockHit = 0, lockAll = 0, oldLockHit = 0, oldLockAll = 0;
  for (const info of analysis.sections) {
    const section = proposal.sections[info.type];
    const kicks = new Set<number>(), newKicks = new Set<number>();
    for (const track of analysis.tracks) {
      const original = track.sections[info.type];
      if (!original) continue;
      const proposed = section?.[track.trackId];
      const next = proposed ?? original.notes.map(n => [n.tick, n.duration, n.velocity, n.v] as const);
      const was = new Set(original.notes.map(n => keyOf(n.tick, n.v)));
      const now = new Set(next.map(n => keyOf(n[0], n[3])));
      let l = 0;
      for (const key of was) if (!now.has(key)) l += 1;
      const entry = trackLost.get(track.trackId) ?? [0, 0];
      entry[0] += l; entry[1] += was.size;
      trackLost.set(track.trackId, entry);
      lost += l; total += was.size;
      oldNotes += original.notes.length; newNotes += next.length; bars = Math.max(bars, original.bars);
      void bars;
    }
    const hitClassOf = (trackId: string, v: number): HitClass | undefined => analysis.tracks.find(t => t.trackId === trackId)?.vocabulary[v]?.hitClass;
    const step = (tick: number) => Math.round(tick / analysis.grid.stepTicks);
    const drums = analysis.tracks.filter(t => t.role === "drums" && t.sections[info.type]);
    const basses = analysis.tracks.filter(t => t.role === "bass" && t.sections[info.type]);
    for (const drum of drums) {
      const original = drum.sections[info.type]!;
      const nextNotes = (section?.[drum.trackId] ?? original.notes.map(n => [n.tick, n.duration, n.velocity, n.v] as const));
      const snaresOld = new Map<number, number>();
      // R16B · the backbeat is the ACCENTED snare (at least three quarters of the loudest snare); ghost notes are not part of it
      const loudest = Math.max(1, ...original.notes.filter(n => hitClassOf(drum.trackId, n.v) === "snare").map(n => n.velocity));
      for (const n of original.notes) if (hitClassOf(drum.trackId, n.v) === "snare" && n.velocity >= 0.75 * loudest) { const s = step(n.tick) % analysis.grid.stepsPerBar; snaresOld.set(s, (snaresOld.get(s) ?? 0) + 1); }
      const back = [...snaresOld.entries()].filter(([, c]) => c >= 0.6 * original.bars).map(([s]) => s);
      const nowSnare = new Set<number>();
      for (const n of nextNotes) { if (hitClassOf(drum.trackId, n[3]) === "snare") nowSnare.add(step(n[0])); if (hitClassOf(drum.trackId, n[3]) === "kick") newKicks.add(step(n[0])); }
      for (const n of original.notes) if (hitClassOf(drum.trackId, n.v) === "kick") kicks.add(step(n.tick));
      for (let bar = 0; bar < original.bars; bar++) for (const s of back) { backbeatBase += 1; if (nowSnare.has(bar * analysis.grid.stepsPerBar + s)) backbeatKept += 1; }
    }
    if (drums.length) for (const bass of basses) {
      const original = bass.sections[info.type]!;
      const next = section?.[bass.trackId] ?? original.notes.map(n => [n.tick, n.duration, n.velocity, n.v] as const);
      for (const n of next) { lockAll += 1; const s = step(n[0]); if (newKicks.has(s) || newKicks.has(s - 1) || newKicks.has(s + 1)) lockHit += 1; }
      for (const n of original.notes) { oldLockAll += 1; const s = step(n.tick); if (kicks.has(s) || kicks.has(s - 1) || kicks.has(s + 1)) oldLockHit += 1; }
    }
  }
  for (const [id, [l, t]] of trackLost) perTrack[id] = t ? l / t : 0;
  return {
    difference: total ? lost / total : 0, perTrack,
    backbeatKept: backbeatBase ? backbeatKept / backbeatBase : 1,
    bassKickLock: lockAll ? lockHit / lockAll : 1, originalBassKickLock: oldLockAll ? oldLockHit / oldLockAll : 1,
    densityRatio: oldNotes ? newNotes / oldNotes : 1,
  };
}

/** Validates a proposal from any provider and builds the Style. Throws `ProposalError` listing every problem. */
export function buildVariant(style: StudioStyle, proposal: unknown, analysis: StyleAnalysis = analyzeStyle(style)): GeneratedVariant {
  const problems = checkProposal(proposal, analysis);
  if (problems.length) throw new ProposalError(problems);
  const checked = proposal as StyleVariantProposal;
  return { proposal: checked, style: applyProposal(style, checked, analysis), report: measureVariant(analysis, checked) };
}

export async function generateVariant(style: StudioStyle, options: { level?: Creativity; seed?: number; provider?: VariantProvider } = {}): Promise<GeneratedVariant> {
  const analysis = analyzeStyle(style);
  const proposal = await (options.provider ?? localProvider).propose(style, analysis, { level: options.level ?? "medium", seed: options.seed ?? 1 });
  return buildVariant(style, proposal, analysis);
}

export function generateVariantSync(style: StudioStyle, options: { level?: Creativity; seed?: number } = {}): GeneratedVariant {
  const analysis = analyzeStyle(style);
  return buildVariant(style, composeVariant(style, options, analysis), analysis);
}
