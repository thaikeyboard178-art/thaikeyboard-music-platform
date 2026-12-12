/**
 * MT-05V2.R16 · The structured output of a generator, and its checks. A proposal is DATA, never audio: the notes of each track per
 * section as [tick, duration, velocity, payload index]. The payload index refers to the track's vocabulary in the analysis of the base
 * Style, so a proposal can only ever use sounds, chord rules and strum shapes the Style already has. Whatever produces a proposal
 * (the local composer, or a model behind a server endpoint) goes through the same validation and the same engine validation.
 */
import { sectionTypes, styleSection, type PatternEvent, type StudioSectionType, type StudioStyle, type StyleSection } from "../model";
import { patternBarsForTrack, validateStyle } from "../style";
import { analyzeStyle, type StyleAnalysis } from "./analysis";

export const variantFormat = "thaikeyboard-style-variant";
export const variantSchemaVersion = 1;
export const creativityLevels = ["light", "medium", "high"] as const;
export type Creativity = (typeof creativityLevels)[number];
export const creativityLabel: Record<Creativity, string> = { light: "Nhẹ", medium: "Vừa", high: "Cao" };
export const maxProposalNotes = 40000;

/** [tick in the pattern, duration in ticks, velocity 1–127, payload index in the track's vocabulary] */
export type ProposedNote = readonly [number, number, number, number];

export interface StyleVariantProposal {
  readonly format: typeof variantFormat;
  readonly schemaVersion: typeof variantSchemaVersion;
  /** The Style the proposal was made for: a proposal is only valid for its fingerprint. */
  readonly base: { readonly styleId: string; readonly revision: string; readonly fingerprint: string };
  readonly level: Creativity;
  readonly seed: number;
  readonly generator: { readonly kind: "local-rules" | "remote-model"; readonly name: string; readonly version: string };
  readonly summary: readonly string[];
  readonly sections: Readonly<Partial<Record<StudioSectionType, Readonly<Record<string, readonly ProposedNote[]>>>>>;
}

export class ProposalError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(problems[0] ?? "Biến thể không hợp lệ.");
    this.name = "ProposalError";
  }
}

const isInt = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** Everything that can be checked without the engine. Returns the problems, empty when the proposal is acceptable. */
export function checkProposal(value: unknown, analysis: StyleAnalysis): string[] {
  const problems: string[] = [];
  const fail = (text: string) => { if (problems.length < 20) problems.push(text); };
  if (typeof value !== "object" || value === null) return ["Biến thể không phải đối tượng."];
  const proposal = value as Partial<StyleVariantProposal>;
  if (proposal.format !== variantFormat || proposal.schemaVersion !== variantSchemaVersion) return ["Định dạng biến thể không được hỗ trợ."];
  if (!proposal.base || proposal.base.fingerprint !== analysis.fingerprint || proposal.base.styleId !== analysis.styleId) {
    return ["Biến thể được tạo cho một phiên bản Style khác."];
  }
  if (!creativityLevels.includes(proposal.level as Creativity) || !isInt(proposal.seed, 0, 0xffffffff)) fail("Mức sáng tạo hoặc seed không hợp lệ.");
  if (!proposal.generator || (proposal.generator.kind !== "local-rules" && proposal.generator.kind !== "remote-model")) fail("Thiếu thông tin bộ sinh.");
  if (typeof proposal.sections !== "object" || proposal.sections === null) return [...problems, "Thiếu danh sách đoạn."];
  const tracks = new Map(analysis.tracks.map(track => [track.trackId, track]));
  let total = 0;
  for (const [type, perTrack] of Object.entries(proposal.sections)) {
    if (!(sectionTypes as readonly string[]).includes(type) || !analysis.sections.some(section => section.type === type)) { fail(`Đoạn “${type}” không có trong Style.`); continue; }
    if (typeof perTrack !== "object" || perTrack === null) { fail(`Đoạn ${type} không hợp lệ.`); continue; }
    for (const [trackId, notes] of Object.entries(perTrack)) {
      const track = tracks.get(trackId);
      const info = track?.sections[type as StudioSectionType];
      if (!track || !info) { fail(`${type}: track “${trackId}” không có trong Style.`); continue; }
      if (!Array.isArray(notes)) { fail(`${type}/${trackId}: danh sách nốt không hợp lệ.`); continue; }
      const length = info.bars * analysis.grid.barTicks;
      const limit = Math.max(24, Math.ceil(info.notes.length * 2.5), info.bars * analysis.grid.stepsPerBar * Math.max(1, track.polyphony));
      if (notes.length > limit) fail(`${type}/${trackId}: ${notes.length} nốt vượt giới hạn ${limit}.`);
      total += notes.length;
      const seen = new Set<string>();
      for (const note of notes as readonly ProposedNote[]) {
        if (!Array.isArray(note) || note.length !== 4) { fail(`${type}/${trackId}: một nốt không đủ 4 trường.`); break; }
        const [tick, duration, velocity, v] = note;
        const item = isInt(v, 0, track.vocabulary.length - 1) ? track.vocabulary[v] : undefined;
        if (!item) { fail(`${type}/${trackId}: chỉ số âm sắc ${String(v)} không có trong Style.`); break; }
        if (!isInt(tick, 0, length - 1) || !isInt(duration, 1, length) || tick + duration > length) { fail(`${type}/${trackId}: nốt ở tick ${String(tick)} nằm ngoài pattern.`); break; }
        if (!isInt(velocity, 1, 127)) { fail(`${type}/${trackId}: velocity ${String(velocity)} không hợp lệ.`); break; }
        if (duration < item.minDuration) { fail(`${type}/${trackId}: nốt ngắn hơn mức tối thiểu của âm sắc ${v}.`); break; }
        const id = `${tick}:${v}`;
        if (seen.has(id)) { fail(`${type}/${trackId}: hai nốt giống hệt tại tick ${tick}.`); break; }
        seen.add(id);
      }
      if (info.notes.length && !notes.length) fail(`${type}/${trackId}: track bị bỏ trống.`);
    }
  }
  if (total > maxProposalNotes) fail("Biến thể có quá nhiều nốt.");
  return problems;
}

/** Applies a proposal to its base Style: tracks, instruments, meter, tempo, sound pack, mix and every section length stay as they were. */
export function applyProposal(style: StudioStyle, proposal: StyleVariantProposal, analysis: StyleAnalysis = analyzeStyle(style)): StudioStyle {
  const problems = checkProposal(proposal, analysis);
  if (problems.length) throw new ProposalError(problems);
  const tracks = new Map(analysis.tracks.map(track => [track.trackId, track]));
  const sections = Object.fromEntries(sectionTypes.map(type => {
    const original = styleSection(style, type) as StyleSection;
    const proposed = proposal.sections[type];
    if (!proposed) return [type, original];
    const events: PatternEvent[] = [];
    // Tracks the proposal does not mention keep their original events.
    for (const event of original.events) if (!Object.hasOwn(proposed, event.trackId)) events.push(event);
    for (const [trackId, notes] of Object.entries(proposed)) {
      const vocabulary = tracks.get(trackId)!.vocabulary;
      for (const [tick, durationTicks, velocity, v] of notes) events.push({ ...vocabulary[v]!.payload, trackId, tick, durationTicks, velocity } as PatternEvent);
    }
    events.sort((a, b) => a.tick - b.tick || a.trackId.localeCompare(b.trackId));
    return [type, { ...original, events }];
  })) as unknown as StudioStyle["sections"];
  const next: StudioStyle = { ...style, id: `${style.id}+ai.${proposal.seed.toString(36)}`, revision: `${style.revision}+ai.${proposal.level}`,
    title: `${style.title} · AI ${creativityLabel[proposal.level]}`, sections };
  try {
    validateStyle(next);
  } catch (error) {
    throw new ProposalError([`Engine từ chối biến thể: ${(error as Error).message}`]);
  }
  for (const type of sectionTypes) {
    for (const track of style.tracks) {
      const a = styleSection(style, type), b = styleSection(next, type);
      if (a && b && patternBarsForTrack(a, track.id) !== patternBarsForTrack(b, track.id)) throw new ProposalError([`Độ dài pattern của ${type} đã bị đổi.`]);
    }
  }
  return next;
}

/** The shape check a project file gets when it is read; the full check against the base Style happens when the project opens. */
export function readStoredVariant(value: unknown, styleId: string): StyleVariantProposal | undefined {
  if (value === undefined || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const base = record.base as Record<string, unknown> | undefined;
  const ok = typeof value === "object" && !Array.isArray(value) && record.format === variantFormat && record.schemaVersion === variantSchemaVersion &&
    !!base && base.styleId === styleId && typeof base.fingerprint === "string" && typeof record.sections === "object" && record.sections !== null &&
    (creativityLevels as readonly unknown[]).includes(record.level) && Number.isSafeInteger(record.seed) && JSON.stringify(value).length <= 4_000_000;
  if (!ok) throw new Error("Biến thể AI của dự án không hợp lệ.");
  return value as StyleVariantProposal;
}
