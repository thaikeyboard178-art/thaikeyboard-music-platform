/**
 * MT-05V2.R16B · Musical checks on a generated variant. These do not count changed notes; they ask whether the variant is still the
 * same kind of music: the groove's backbeat, the kick on the downbeat, a bass that plays with the kick, the right hand of the guitar,
 * the length of the stabs, the density of every role, and that the first bar of a phrase is the statement the style is known by.
 * A failed check is a musical defect, not a statistic. The results are for tests and for the audit; the UI does not show them.
 */
import type { StyleAnalysis, TrackAnalysis, HitClass } from "./analysis";
import type { StyleVariantProposal } from "./proposal";

export interface MusicalCheck { readonly id: string; readonly ok: boolean; readonly detail: string }

type Tuple = readonly [number, number, number, number];
const fmt = (value: number) => value.toFixed(2);

export function musicalChecks(analysis: StyleAnalysis, proposal: StyleVariantProposal): MusicalCheck[] {
  const { grid } = analysis;
  const spb = grid.stepsPerBar;
  const checks: MusicalCheck[] = [];
  const stepOf = (tick: number) => Math.round(tick / grid.stepTicks);
  const notesOf = (track: TrackAnalysis, type: string): { next: readonly Tuple[]; prev: readonly Tuple[]; bars: number } | undefined => {
    const original = track.sections[type as keyof typeof track.sections];
    if (!original) return undefined;
    const prev = original.notes.map(n => [n.tick, n.duration, n.velocity, n.v] as const);
    return { prev, next: proposal.sections[type as keyof typeof proposal.sections]?.[track.trackId] ?? prev, bars: original.bars };
  };
  const cls = (track: TrackAnalysis, v: number): HitClass | undefined => track.vocabulary[v]?.hitClass;
  const add = (id: string, ok: boolean, detail: string) => checks.push({ id, ok, detail });

  let inside = 0, outside = 0;
  let backbeatBase = 0, backbeatKept = 0, kickOnBackbeat = 0, kickOnBackbeatOriginal = 0;
  let downKickBase = 0, downKickNow = 0, statementBase = 0, statementSame = 0;
  let lockNow = 0, lockAll = 0, lockOld = 0, lockOldAll = 0;
  const ratios: number[] = [];
  const stabLength: { prev: number; next: number; where: string }[] = [];
  for (const info of analysis.sections) {
    const drums = analysis.tracks.filter(track => track.role === "drums" && track.sections[info.type]);
    const kicksNew = new Set<number>(), kicksOld = new Set<number>();
    for (const track of analysis.tracks) {
      const found = notesOf(track, info.type);
      if (!found) continue;
      for (const n of found.next) (n[0] >= 0 && n[0] + n[1] <= found.bars * grid.barTicks + 1 ? inside++ : outside++);
      if (found.prev.length) ratios.push(found.next.length / found.prev.length);
      if (track.role === "comping" || track.role === "pad") {
        const mean = (list: readonly Tuple[]) => list.reduce((s, n) => s + n[1], 0) / Math.max(1, list.length);
        stabLength.push({ prev: mean(found.prev), next: mean(found.next), where: `${info.type}/${track.label}` });
      }
    }
    for (const drum of drums) {
      const found = notesOf(drum, info.type)!;
      const accent = Math.max(1, ...found.prev.filter(n => cls(drum, n[3]) === "snare").map(n => n[2]));
      const counts = new Map<number, number>();
      for (const n of found.prev) if (cls(drum, n[3]) === "snare" && n[2] >= 0.75 * accent) counts.set(stepOf(n[0]) % spb, (counts.get(stepOf(n[0]) % spb) ?? 0) + 1);
      const back = [...counts.entries()].filter(([, c]) => c >= 0.6 * found.bars).map(([s]) => s);
      const nowSnare = new Set(found.next.filter(n => cls(drum, n[3]) === "snare").map(n => stepOf(n[0])));
      const oldKick = new Set(found.prev.filter(n => cls(drum, n[3]) === "kick").map(n => stepOf(n[0])));
      const newKick = new Set(found.next.filter(n => cls(drum, n[3]) === "kick").map(n => stepOf(n[0])));
      for (let bar = 0; bar < found.bars; bar++) for (const s of back) {
        backbeatBase++;
        if (nowSnare.has(bar * spb + s)) backbeatKept++;
        if (newKick.has(bar * spb + s)) kickOnBackbeat++;
        if (oldKick.has(bar * spb + s)) kickOnBackbeatOriginal++;
      }
      if (oldKick.has(0)) { downKickBase++; if (newKick.has(0)) downKickNow++; }
      // the statement bar (first bar of the phrase) keeps every drum note
      const first = (list: readonly Tuple[]) => list.filter(n => n[0] < grid.barTicks).map(n => `${n[0]}:${n[3]}`).sort().join(",");
      if (found.bars > 1 && !["fill-a", "fill-b"].includes(info.type)) { statementBase++; if (first(found.prev) === first(found.next)) statementSame++; }
      oldKick.forEach(s => kicksOld.add(s)); newKick.forEach(s => kicksNew.add(s));
    }
    if (drums.length) for (const bass of analysis.tracks.filter(track => track.role === "bass" && track.sections[info.type])) {
      const found = notesOf(bass, info.type)!;
      const near = (set: Set<number>, s: number) => set.has(s) || set.has(s - 1) || set.has(s + 1);
      for (const n of found.next) { lockAll++; if (near(kicksNew, stepOf(n[0]))) lockNow++; }
      for (const n of found.prev) { lockOldAll++; if (near(kicksOld, stepOf(n[0]))) lockOld++; }
    }
  }
  add("meter", outside === 0, `${outside} nốt ngoài ô nhịp`);
  add("backbeat", backbeatBase === 0 || backbeatKept / backbeatBase >= 0.98, `backbeat giữ ${backbeatBase ? fmt(backbeatKept / backbeatBase) : "n/a"}`);
  add("kick-vs-backbeat", kickOnBackbeat <= kickOnBackbeatOriginal, `kick trùng backbeat: ${kickOnBackbeat} (gốc ${kickOnBackbeatOriginal})`);
  add("downbeat-kick", downKickNow >= downKickBase, `kick ở phách 1: ${downKickNow}/${downKickBase}`);
  add("statement-bar", statementSame === statementBase, `ô nhịp mở đầu của trống giữ nguyên: ${statementSame}/${statementBase}`);
  add("bass-with-kick", lockAll === 0 || lockNow / lockAll >= lockOld / Math.max(1, lockOldAll) - 0.05, `bass đi cùng kick ${lockAll ? fmt(lockNow / lockAll) : "n/a"} (gốc ${lockOldAll ? fmt(lockOld / lockOldAll) : "n/a"})`);
  add("density", ratios.every(r => r >= 0.8 && r <= 1.25), `mật độ mỗi track ${fmt(Math.min(...ratios, 1))}–${fmt(Math.max(...ratios, 1))}`);
  const badStab = stabLength.filter(({ prev, next }) => next < prev * 0.7 || next > prev * 1.35);
  add("stab-length", badStab.length === 0, badStab.length ? badStab.map(item => `${item.where} ${Math.round(item.prev)}→${Math.round(item.next)}`).join("; ") : "độ dài stab trung bình đổi ≤ 35%");
  return checks;
}
