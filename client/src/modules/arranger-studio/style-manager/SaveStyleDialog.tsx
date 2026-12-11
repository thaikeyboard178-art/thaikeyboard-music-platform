import { useEffect, useId, useMemo, useRef, useState } from "react";
import { makeExport } from "../style-library/document";
import { rightsBases, type RightsBasis, type RightsInfo, type StyleCategory, type StyleDocument } from "../style-library/model";
import { mutedTrackLabels, mutePublishWarning } from "../style-library/mixer-state";
import type { StyleCatalogStore, StyleDetail } from "../style-library/store";
import type { Issue } from "../style-library/validate";
import { downloadConfiguration } from "../style-import-lab/MappingControls";
import { describeError, saveStateOf, saveStateText, testAdmin, type SaveState } from "./catalog-instance";

export interface SaveForm {
  readonly name: string;
  readonly categoryId: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly tempoBpm?: number;
  readonly rights: RightsInfo;
}

export interface SavedResult {
  readonly styleId: string;
  readonly revision: number;
  /** The Style's version token after the operation. The next save must be based on it. */
  readonly version: number;
  readonly action: "draft" | "publish" | "save-as-new" | "unpublish";
}

export interface SaveStyleDialogProps {
  readonly catalog: StyleCatalogStore;
  /** Builds the document for the current editor state. It throws a readable Error when the state cannot be stored. */
  readonly buildDocument: (form: SaveForm) => StyleDocument;
  readonly initial: Partial<Omit<SaveForm, "tags">> & { readonly tags?: readonly string[]; readonly name: string };
  readonly meter: string;
  readonly sourceLabel: string;
  /** The library revision the editor is based on, and the version token it was opened or last saved with. */
  readonly link?: { readonly styleId: string; readonly revision: number; readonly version: number };
  readonly onSaved: (result: SavedResult) => void;
  /** After a data conflict: close this dialog and open the newest data of the Style. Nothing is overwritten. */
  readonly onReopen?: (styleId: string) => void;
  readonly onClose: () => void;
  /** R13: which of the three header buttons opened the dialog. The matching action is highlighted so one more click completes it. */
  readonly intent?: "draft" | "publish" | "export";
}

const basisLabels: Readonly<Record<RightsBasis, string>> = {
  original: "Nguyên bản do dự án tự tạo", licensed: "Có giấy phép sử dụng", "public-domain": "Phạm vi công cộng", permission: "Có sự cho phép của chủ sở hữu",
};

const parseTags = (text: string) => [...new Set(text.split(",").map(tag => tag.trim()).filter(Boolean))];

export function SaveStyleDialog(props: SaveStyleDialogProps) {
  const { catalog, initial, link } = props;
  const id = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const [categories, setCategories] = useState<readonly StyleCategory[]>([]);
  const [detail, setDetail] = useState<StyleDetail>();
  const [name, setName] = useState(initial.name);
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? "");
  const [tempo, setTempo] = useState(initial.tempoBpm === undefined ? "" : String(initial.tempoBpm));
  const [description, setDescription] = useState(initial.description ?? "");
  const [tagText, setTagText] = useState((initial.tags ?? []).join(", "));
  const [basis, setBasis] = useState<RightsBasis | "">(initial.rights?.basis ?? "");
  const [statement, setStatement] = useState(initial.rights?.statement ?? "");
  const [confirmed, setConfirmed] = useState(initial.rights?.confirmed ?? false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [issues, setIssues] = useState<{ draft: readonly Issue[]; publish: readonly Issue[] }>({ draft: [], publish: [] });
  const [documentWarnings, setDocumentWarnings] = useState<readonly string[]>([]);
  const [buildError, setBuildError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: string; issues: readonly string[]; error?: boolean }>();
  const [saveState, setSaveState] = useState<SaveState>("idle");
  // The version token travels with every change to an existing Style. It follows each confirmed save made from this dialog.
  const [token, setToken] = useState(link?.version);
  useEffect(() => { setToken(link?.version); }, [link?.styleId, link?.version]);

  // A read that cannot reach the server is shown in the dialog, not left as an uncaught error. The save itself re-validates on the server.
  const [problem, setProblem] = useState("");
  useEffect(() => {
    void catalog.listCategories().then(list => {
      setCategories(list);
      setCategoryId(current => current || list[0]?.id || "");
    }, error => setProblem(`Không tải được danh mục: ${describeError(error).message}`));
  }, [catalog]);
  useEffect(() => {
    if (!link) { setDetail(undefined); return; }
    void catalog.getStyle(link.styleId).then(setDetail, () => setDetail(undefined));
  }, [catalog, link]);
  useEffect(() => { dialog.current?.querySelector<HTMLInputElement>("input")?.focus(); }, []);

  const form = useMemo((): SaveForm => ({
    name, categoryId, description, tags: parseTags(tagText), ...(tempo.trim() && Number.isFinite(Number(tempo)) ? { tempoBpm: Number(tempo) } : {}),
    rights: { basis: basis || null, statement: statement.trim(), confirmed, ...(confirmed ? { confirmedBy: testAdmin.id, confirmedAt: new Date().toISOString() } : {}) },
  }), [name, categoryId, description, tagText, tempo, basis, statement, confirmed]);

  const built = useMemo(() => {
    try {
      return { document: props.buildDocument(form), error: "" };
    } catch (error) {
      return { document: undefined, error: error instanceof Error ? error.message : "Chưa dựng được Style để lưu." };
    }
  // buildDocument reads the editor state at the moment the dialog opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  useEffect(() => {
    setBuildError(built.error);
    setDocumentWarnings(built.document?.warnings ?? []);
    if (!built.document || !categoryId) { setIssues({ draft: [], publish: [] }); return; }
    let current = true;
    void catalog.preflight(categoryId, built.document).then(next => { if (current) { setIssues(next); setProblem(""); } },
      error => { if (current) setProblem(`Chưa kiểm tra trước được với máy chủ: ${describeError(error).message}`); });
    return () => { current = false; };
  }, [built, catalog, categoryId]);

  const category = categories.find(item => item.id === categoryId);
  const draftBlockers = issues.draft.filter(issue => issue.severity === "error");
  const publishBlockers = issues.publish.filter(issue => issue.severity === "error");
  const warnings = issues.publish.filter(issue => issue.severity === "warning");
  const published = detail?.status === "published";
  const needsAcknowledgement = documentWarnings.length > 0;
  const canDraft = !!built.document && !busy && !buildError && draftBlockers.length === 0;
  const mutedLabels = built.document ? mutedTrackLabels(built.document) : [];
  // The Mute warning informs, it does not gate: Mute is a stored part of the Admin Style Mix (R06 owner decision) and the administrator may intend it.
  const canPublish = canDraft && publishBlockers.length === 0 && (!needsAcknowledgement || acknowledged);
  const where = catalog.environment.savesToServer ? "lên server" : "vào kho thử nghiệm cục bộ — CHƯA lưu lên server";

  async function run(action: SavedResult["action"]) {
    if (!built.document) return;
    setBusy(true);
    setResult(undefined);
    setSaveState("saving");
    try {
      if (action === "unpublish") {
        if (!link) return;
        const record = await catalog.unpublish(link.styleId, testAdmin, { ...(token === undefined ? {} : { expectedVersion: token }) });
        setToken(record.version);
        setSaveState("saved");
        setResult({ message: `Đã gỡ xuất bản. Người dùng không còn thấy Style; dữ liệu và lịch sử vẫn nằm ${where.replace("CHƯA lưu lên server", "chưa lên server")}.`, issues: [] });
        props.onSaved({ styleId: link.styleId, revision: link.revision, version: record.version, action });
        return;
      }
      const document = built.document;
      const stored = action === "save-as-new"
        ? await catalog.saveAsNew({ categoryId, document, ...(link ? { derivedFrom: link } : {}) }, testAdmin)
        : await catalog.saveDraft({ ...(link ? { styleId: link.styleId, expectedRevision: link.revision, ...(token === undefined ? {} : { expectedVersion: token }) } : {}), categoryId, document }, testAdmin);
      if (action !== "save-as-new") setToken(stored.styleVersion);
      if (action === "publish") {
        try {
          const live = await catalog.publish(stored.styleId, stored.revision, testAdmin, { acknowledgedWarnings: acknowledged, expectedVersion: stored.styleVersion });
          setToken(live.styleVersion);
          setSaveState("saved");
          setResult({ message: `Đã xuất bản bản ${live.revision} ${where}.`, issues: [] });
          props.onSaved({ styleId: live.styleId, revision: live.revision, version: live.styleVersion, action });
        } catch (error) {
          const { message, issues: reasons } = describeError(error);
          setSaveState(saveStateOf(error));
          setResult({ message: `Đã lưu bản nháp ${stored.revision} nhưng chưa xuất bản: ${message}`, issues: reasons, error: true });
          props.onSaved({ styleId: stored.styleId, revision: stored.revision, version: stored.styleVersion, action: "draft" });
        }
        return;
      }
      // The copy starts with unconfirmed rights (the catalog enforces it); the form shows the same state.
      if (action === "save-as-new") { setConfirmed(false); setAcknowledged(false); }
      setSaveState("saved");
      setResult({ message: action === "save-as-new"
        ? `Đã tạo Style mới “${stored.document.meta.name}” (bản nháp 1) ${where}. Cần xác nhận quyền sử dụng lại trước khi xuất bản.`
        : `Đã lưu bản nháp ${stored.revision} ${where}. Người dùng chưa thấy bản này.`, issues: [] });
      props.onSaved({ styleId: stored.styleId, revision: stored.revision, version: stored.styleVersion, action });
    } catch (error) {
      const { message, issues: reasons } = describeError(error);
      setSaveState(saveStateOf(error));
      setResult({ message, issues: reasons, error: true });
    } finally {
      setBusy(false);
    }
  }

  function exportFile() {
    if (!built.document) return;
    const origin = link && detail ? detail.revisions.find(item => item.revision === link.revision) : undefined;
    const exported = makeExport(built.document, new Date().toISOString(), origin ? { styleId: origin.styleId, revision: origin.revision, state: origin.state } : undefined);
    downloadConfiguration(`${(built.document.meta.name || "style").replace(/[^a-zA-Z0-9_.-]+/g, "-")}.thaikeyboard-style.json`, exported);
    setResult({ message: "Đã tải file xuất. Xuất file không phải là lưu vào thư viện.", issues: [] });
  }

  return <div className="dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) props.onClose(); }}>
    <div className="save-dialog" ref={dialog} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}
      onKeyDown={event => { if (event.key === "Escape" && !busy) props.onClose(); }}>
      <header><h2 id={`${id}-title`}>Lưu Style</h2><button type="button" className="subtle" onClick={props.onClose} disabled={busy}>Đóng</button></header>
      <p className="store-notice" role="note">{catalog.environment.label}</p>

      <div className="dialog-grid">
        <label className="wide"><span>Tên Style</span><input type="text" value={name} maxLength={80} onChange={event => setName(event.target.value)} /></label>
        <label><span>Danh mục</span><select value={categoryId} onChange={event => setCategoryId(event.target.value)} aria-label="Danh mục Style">
          {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label><span>Tempo mặc định (BPM)</span><input type="number" inputMode="numeric" min={30} max={300} value={tempo} onChange={event => setTempo(event.target.value)} aria-label="Tempo mặc định trong hộp thoại" /></label>
        <div className="static-field"><span>Số chỉ nhịp</span><strong>{props.meter}</strong></div>
        <p className="library-path wide" data-testid="library-path">Style Library / {category?.name ?? "…"} / {name.trim() || "…"}</p>
        <label className="wide"><span>Mô tả</span><textarea rows={2} maxLength={600} value={description} onChange={event => setDescription(event.target.value)} /></label>
        <label className="wide"><span>Tag (cách nhau bằng dấu phẩy)</span><input type="text" value={tagText} onChange={event => setTagText(event.target.value)} /></label>
      </div>

      <fieldset className="rights">
        <legend>Quyền sử dụng nguồn</legend>
        <p className="source-line">Nguồn: {props.sourceLabel}</p>
        <label><span>Căn cứ</span><select value={basis} onChange={event => setBasis(event.target.value as RightsBasis | "")} aria-label="Căn cứ quyền sử dụng">
          <option value="">Chưa nêu</option>{rightsBases.map(item => <option key={item} value={item}>{basisLabels[item]}</option>)}</select></label>
        <label><span>Ghi chú về quyền</span><textarea rows={2} value={statement} onChange={event => setStatement(event.target.value)} aria-label="Ghi chú về quyền sử dụng" /></label>
        <label className="confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
          <span>Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.</span></label>
      </fieldset>

      <section className="checks" aria-label="Kiểm tra trước khi lưu" aria-live="polite">
        {buildError && <p className="error" role="alert">{buildError}</p>}
        {draftBlockers.length > 0 && <div className="error" role="alert"><strong>Chưa thể lưu bản nháp:</strong><ul>{draftBlockers.map(issue => <li key={issue.message}>{issue.message}</li>)}</ul></div>}
        {draftBlockers.length === 0 && publishBlockers.length > 0 && <div className="notice" data-testid="publish-blockers"><strong>Chưa thể xuất bản:</strong>
          <ul>{publishBlockers.map(issue => <li key={issue.message}>{issue.message}</li>)}</ul></div>}
        {warnings.some(issue => issue.code !== "import-warnings") && <ul className="warn-list">{warnings.filter(issue => issue.code !== "import-warnings").map(issue => <li key={issue.message}>{issue.message}</li>)}</ul>}
        {needsAcknowledgement && <details className="warn-details" open><summary>{documentWarnings.length} cảnh báo khi nhập và dựng Style (được lưu cùng Style)</summary>
          <ul>{documentWarnings.map(item => <li key={item}>{item}</li>)}</ul></details>}
        {needsAcknowledgement && <label className="confirm"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />
          <span>Tôi đã xem các cảnh báo trên trước khi xuất bản.</span></label>}
        {mutedLabels.length > 0 && <div className="notice mute-warning" role="alert" data-testid="mute-warning"><strong>Track đang Mute</strong><p>{mutePublishWarning(mutedLabels)}</p></div>}
      </section>

      {problem && <p className="error" role="alert" data-testid="dialog-problem">{problem}</p>}
      {detail && <p className="revision-line" data-testid="dialog-revision">Style đang mở: bản {link?.revision} · trạng thái {detail.status === "published" ? `đang xuất bản (bản ${detail.record.publishedRevision})` : detail.status === "unpublished" ? "đã gỡ xuất bản" : "bản nháp"}.
        {published && " Lưu sẽ mở bản nháp mới; bản đang xuất bản không bị thay đổi."}</p>}

      {saveState !== "idle" && <p className={`save-state ${saveState}`} role="status" aria-live="polite" data-testid="save-state" data-state={saveState}>{saveStateText(saveState, catalog.environment)}</p>}
      {result && <div className={result.error ? "error" : "success"} role={result.error ? "alert" : "status"} data-testid="save-result"><p>{result.message}</p>
        {result.issues.length > 0 && <ul>{result.issues.map(item => <li key={item}>{item}</li>)}</ul>}</div>}
      {saveState === "conflict" && link && props.onReopen && <p><button type="button" data-testid="reopen-fresh" onClick={() => props.onReopen?.(link.styleId)}>Mở lại dữ liệu mới nhất</button></p>}
      <div className="dialog-actions">
        <button type="button" data-action="draft" className={props.intent === "draft" ? "primary" : undefined} onClick={() => void run("draft")} disabled={!canDraft}>Lưu bản nháp</button>
        <button type="button" data-action="publish" className={props.intent && props.intent !== "publish" ? undefined : "primary"} onClick={() => void run("publish")} disabled={!canPublish}>{published ? "Cập nhật và xuất bản bản mới" : "Xuất bản"}</button>
        <button type="button" onClick={() => void run("save-as-new")} disabled={!canDraft}>Lưu thành Style mới</button>
        {published && <button type="button" onClick={() => void run("unpublish")} disabled={busy}>Gỡ xuất bản</button>}
        <button type="button" data-action="export" className={props.intent === "export" ? "primary" : undefined} onClick={exportFile} disabled={!built.document}>Xuất file (không lưu vào thư viện)</button>
      </div>
    </div>
  </div>;
}
