import { genreGroups, genreLabels, type GenreGroup } from "../style-library/basic-mix";

export interface StyleHeaderProps {
  readonly name: string;
  readonly onName: (value: string) => void;
  readonly genre: GenreGroup;
  readonly onGenre: (value: GenreGroup) => void;
  readonly tempo?: number;
  readonly onTempo: (value: number | undefined) => void;
  readonly meter?: string;
  /** One plain sentence: what the system did or is doing. */
  readonly status: string;
  readonly statusKind: "idle" | "working" | "ready" | "error";
  readonly sourceName?: string;
  readonly libraryStatus: string;
  readonly dirty: boolean;
  /** Developer-only fixtures. Absent in the normal admin UI. */
  readonly fixtures?: readonly { readonly id: string; readonly label: string; readonly disabled?: boolean; readonly onChoose: () => void }[];
  readonly onImport: () => void;
  readonly importing: boolean;
  /** The checkbox of an uploaded file. Absent for fixtures. */
  readonly rights?: { readonly checked: boolean; readonly onChange: (checked: boolean) => void };
  readonly canSave: boolean;
  readonly onSave: (intent: "draft" | "publish" | "export") => void;
  readonly onOpenLibrary: () => void;
  readonly advancedOpen: boolean;
  readonly onAdvanced: () => void;
  readonly notices: number;
  readonly onShowNotices: () => void;
}

/** Area A: which Style this is, what the system made of it, and the three ways to keep it. Everything here has an automatic value. */
export function StyleHeader(props: StyleHeaderProps) {
  return <section className="panel style-header" aria-label="Thông tin Style" data-testid="editor-toolbar">
    <div className="header-row">
      <button type="button" className="primary import-button" disabled={props.importing} onClick={props.onImport}>Nhập Style…</button>
      <label className="toolbar-field toolbar-name"><span>Tên Style</span>
        <input type="text" aria-label="Tên Style" value={props.name} maxLength={80} onChange={event => props.onName(event.target.value)} /></label>
      <label className="toolbar-field toolbar-genre"><span>Thể loại</span>
        <select aria-label="Thể loại" value={props.genre} onChange={event => props.onGenre(event.target.value as GenreGroup)}>
          {genreGroups.map(group => <option key={group} value={group}>{genreLabels[group]}</option>)}</select></label>
      <label className="toolbar-field toolbar-tempo"><span>Tempo</span>
        <input type="number" inputMode="numeric" min={30} max={300} aria-label="Tempo mặc định (BPM)" value={props.tempo ?? ""}
          onChange={event => props.onTempo(event.target.value === "" ? undefined : Math.round(Number(event.target.value)))} /></label>
      <div className="toolbar-field toolbar-meter"><span>Nhịp</span><strong data-testid="meter-label" title="Lấy từ file Style">{props.meter ?? "—"}</strong></div>
      <div className="header-actions">
        <button type="button" disabled={!props.canSave} onClick={() => props.onSave("draft")}>Lưu bản nháp</button>
        <button type="button" disabled={!props.canSave} onClick={() => props.onSave("export")}>Xuất file</button>
        <button type="button" className="primary" disabled={!props.canSave} onClick={() => props.onSave("publish")}>Xuất bản</button>
      </div>
    </div>
    <div className="header-row header-status">
      <p className={`process-status ${props.statusKind}`} role="status" data-testid="process-status" data-state={props.statusKind}>
        {props.sourceName && <strong>{props.sourceName}</strong>} {props.status}
        {props.notices > 0 && <> · <button type="button" className="link" onClick={props.onShowNotices}>{props.notices} lưu ý</button></>}
      </p>
      {props.rights && <label className="authorization"><input type="checkbox" checked={props.rights.checked} onChange={event => props.rights!.onChange(event.target.checked)} />
        <span>Tôi có quyền dựng và phát thử file này.</span></label>}
      <p className="library-status" data-testid="library-status">{props.libraryStatus}{props.dirty ? " · có thay đổi chưa lưu" : ""} <button type="button" className="link" onClick={props.onOpenLibrary}>Mở kho</button>
        {" · "}<button type="button" className="link" aria-pressed={props.advancedOpen} onClick={props.onAdvanced}>Nâng cao</button></p>
      {props.fixtures && <span className="dev-fixtures" data-testid="dev-fixtures" title="Chỉ có trong môi trường phát triển">Dev: {props.fixtures.map(fixture =>
        <button key={fixture.id} type="button" className="subtle" disabled={fixture.disabled} onClick={fixture.onChoose}>{fixture.label}</button>)}</span>}
    </div>
  </section>;
}
