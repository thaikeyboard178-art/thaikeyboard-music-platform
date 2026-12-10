import { useRef } from "react";

export interface EditorToolbarProps {
  readonly name: string;
  readonly onName: (value: string) => void;
  readonly tempo?: number;
  readonly onTempo: (value: number | undefined) => void;
  readonly meter?: string;
  /** Where the open Style stands in the library, for example "Bản nháp · bản 1". */
  readonly libraryStatus: string;
  readonly dirty: boolean;
  readonly disabled?: boolean;
  readonly advancedOpen: boolean;
  readonly onAdvanced: () => void;
  readonly onSave: () => void;
  readonly onOpenFile?: () => void;
  readonly onOpenLibrary: () => void;
}

/** One toolbar for both editor modes: Open Style, name, tempo, time signature, Save, Advanced. */
export function EditorToolbar(props: EditorToolbarProps) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = (action: () => void) => () => { if (menu.current) menu.current.open = false; action(); };
  return <section className="panel editor-toolbar" aria-label="Thanh công cụ Style" data-testid="editor-toolbar">
    <details className="open-menu" ref={menu}>
      <summary>Mở Style</summary>
      <div className="open-menu-list">
        {props.onOpenFile && <button type="button" onClick={close(props.onOpenFile)}>Mở file Yamaha (.sty)…</button>}
        <button type="button" onClick={close(props.onOpenLibrary)}>Mở Style trong kho…</button>
      </div>
    </details>
    <label className="toolbar-field toolbar-name"><span>Tên Style</span>
      <input type="text" aria-label="Tên Style" value={props.name} maxLength={80} disabled={props.disabled} onChange={event => props.onName(event.target.value)} /></label>
    <label className="toolbar-field toolbar-tempo"><span>Tempo mặc định</span>
      <input type="number" inputMode="numeric" min={30} max={300} aria-label="Tempo mặc định (BPM)" value={props.tempo ?? ""} disabled={props.disabled}
        onChange={event => props.onTempo(event.target.value === "" ? undefined : Math.round(Number(event.target.value)))} /></label>
    <div className="toolbar-field toolbar-meter"><span>Số chỉ nhịp</span><strong data-testid="meter-label" title="Lấy từ dữ liệu Style, không đổi ở đây">{props.meter ?? "—"}</strong></div>
    <p className="library-status" data-testid="library-status">{props.libraryStatus}{props.dirty ? " · có thay đổi chưa lưu" : ""}</p>
    <div className="toolbar-actions">
      <button type="button" className="primary" onClick={props.onSave} disabled={props.disabled}>Lưu Style…</button>
      <button type="button" aria-pressed={props.advancedOpen} onClick={props.onAdvanced}>Nâng cao</button>
    </div>
  </section>;
}
