import type { Creativity, StyleVariantProposal } from "../ai-style/proposal";
import { t, useLang } from "./i18n";
import { creativityLabel, creativityLevels } from "../ai-style/proposal";
import type { VariantReport } from "../ai-style/variant";
import type { VariantState } from "../ai-style/apply";

export interface Candidate {
  readonly proposal: StyleVariantProposal;
  readonly report: VariantReport;
}

export interface AiStylePanelProps {
  readonly ready: boolean;
  readonly level: Creativity;
  readonly busy: boolean;
  readonly error?: string;
  readonly candidate?: Candidate;
  /** The student hears the original Style instead of the candidate (A/B). */
  readonly hearOriginal: boolean;
  readonly saved: VariantState;
  readonly savedProposal?: StyleVariantProposal;
  readonly onLevel: (level: Creativity) => void;
  readonly onGenerate: () => void;
  readonly onHearOriginal: (original: boolean) => void;
  readonly onUse: () => void;
  readonly onCancel: () => void;
  readonly onRevert: () => void;
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

/** R16 · The AI Style Generator's panel: level, generate, audition (A/B), use / regenerate / cancel, back to the original Style. */
export function AiStylePanel(props: AiStylePanelProps) {
  const { candidate, saved, savedProposal } = props;
  return <div className="as-ai-panel" data-testid="ai-panel">
    <div className="as-ai-row">
      <b>{t("AI Variant")}</b>
      <span role="radiogroup" aria-label={t("Creativity")} className="as-ai-levels">
        {creativityLevels.map(level => <label key={level} className={props.level === level ? "on" : ""}>
          <input type="radio" name="ai-level" value={level} checked={props.level === level} disabled={props.busy} data-testid={`ai-level-${level}`}
            onChange={() => props.onLevel(level)} />{creativityLabel[level]}
        </label>)}
      </span>
      <button type="button" data-testid="ai-generate" disabled={!props.ready || props.busy} onClick={props.onGenerate}>
        {props.busy ? "Generating…" : candidate ? "Regenerate" : "Generate"}
      </button>
    </div>
    <small className="as-muted">
      {props.level === "light" ? "Nhẹ: thay đổi nhỏ, giữ sát groove gốc." : props.level === "medium" ? "Vừa: soạn lại các mẫu nhưng giữ tính cách của Style." : "Cao: sắp xếp lại phần đệm trong cùng phong cách."}
      {" "}Giữ nguyên thể loại, tempo, nhịp, nhạc cụ, cấu trúc đoạn, vòng hợp âm và Mixer của bạn. Bộ soạn chạy ngay trên máy (theo luật và phân tích Style, không phải mô hình ngôn ngữ); không gửi dữ liệu ra ngoài.
    </small>
    {props.error && <p className="as-error" role="alert" data-testid="ai-error">{props.error}</p>}
    {candidate && <div className="as-ai-candidate" data-testid="ai-candidate" data-hearing={props.hearOriginal ? "original" : "variant"}>
      <span>Bản thử · mức {creativityLabel[candidate.proposal.level]} · seed {candidate.proposal.seed} · khác bản gốc {percent(candidate.report.difference)} · giữ phách nhấn {percent(candidate.report.backbeatKept)}</span>
      <span role="group" aria-label={t("Compare")}>
        <button type="button" className={props.hearOriginal ? "" : "as-on"} data-testid="ai-hear-variant" onClick={() => props.onHearOriginal(false)}>{t("Variant")}</button>
        <button type="button" className={props.hearOriginal ? "as-on" : ""} data-testid="ai-hear-original" onClick={() => props.onHearOriginal(true)}>{t("Original")}</button>
      </span>
      <span className="as-ai-actions">
        <button type="button" data-testid="ai-use" onClick={props.onUse}>{t("Use")}</button>
        <button type="button" className="as-ghost" data-testid="ai-cancel" onClick={props.onCancel}>{t("Cancel")}</button>
      </span>
      <small className="as-muted">{t("Đang nghe thử, nhạc không bị ngắt. Style gốc trong thư viện không bị thay đổi.")}</small>
    </div>}
    {saved.status === "active" && savedProposal && <div className="as-ai-saved" data-testid="ai-saved">
      <span>Dự án đang dùng biến thể AI · mức {creativityLabel[savedProposal.level]} · seed {savedProposal.seed} (lưu cùng dự án của bạn, không đưa vào thư viện chung).</span>
      <button type="button" className="as-ghost" data-testid="ai-revert" onClick={props.onRevert}>{t("Back to original")}</button>
    </div>}
    {saved.status === "invalid" && <div className="as-warn" role="alert" data-testid="ai-invalid">
      Biến thể đã lưu không còn khớp với Style này nên đang phát Style gốc ({saved.reason}).
      <button type="button" className="as-ghost" data-testid="ai-revert" onClick={props.onRevert}>{t("Discard variant")}</button>
    </div>}
  </div>;
}
