/** MT-05V2.R16F · The editing tools of the Style Editor: the tool bar (undo, tool, grid, quantize, velocity, clipboard, restore, check) and the Track & Section panel. */
import { useState } from "react";
import type { StudioSectionType, StudioStyle } from "../model";
import { sectionLabels } from "../style-library/document";
import { addTrack, copySectionPattern, duplicateTrack, removeTrack, renameTrack, subdivisions, trackKind, type SubdivisionId } from "./edit";
import type { EditApi, InstrumentOption } from "./edit-context";
import { drumName } from "./drum-names";
import { sectionOrderForView } from "./model";
import type { EditValidation } from "./validate";

export interface EditBarProps {
  readonly api: EditApi;
  readonly tool: "select" | "draw";
  readonly onTool: (tool: "select" | "draw") => void;
  readonly snap: SubdivisionId | "off";
  readonly onSnap: (snap: SubdivisionId | "off") => void;
  readonly quantize: SubdivisionId;
  readonly onQuantize: (id: SubdivisionId) => void;
  readonly onRunQuantize: () => void;
  readonly selectedCount: number;
  readonly velocity: number | undefined;
  readonly onVelocity: (value: number) => void;
  readonly canPaste: boolean;
  readonly onCopy: () => void; readonly onCut: () => void; readonly onPaste: () => void; readonly onDuplicate: () => void; readonly onDelete: () => void;
  readonly onReset: () => void;
  readonly onValidate: () => void;
  readonly validation: EditValidation | undefined;
  readonly panelOpen: boolean;
  readonly onPanel: () => void;
  /** Drum track in view: sounds of its kit that can be added as a new row. */
  readonly drumChoices: readonly string[] | undefined;
  readonly onAddLane: (hit: string) => void;
  readonly barCopy: { readonly bars: number; readonly onCopy: (from: number, to: number) => void } | undefined;
  readonly message: string;
}

export function EditBar(props: EditBarProps) {
  const { api } = props;
  const [confirmReset, setConfirmReset] = useState(false);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(2);
  const [lane, setLane] = useState("");
  const none = props.selectedCount === 0;
  return <div className="vse-editbar" role="toolbar" aria-label="Công cụ chỉnh sửa MIDI" data-testid="vse-editbar">
    <div className="vse-eg"><button type="button" onClick={api.undo} disabled={!api.canUndo} aria-label="Hoàn tác" title="Hoàn tác (Ctrl/⌘+Z)">↶ Hoàn tác</button>
      <button type="button" onClick={api.redo} disabled={!api.canRedo} aria-label="Làm lại" title="Làm lại (Ctrl/⌘+Shift+Z hoặc Ctrl+Y)">↷ Làm lại</button></div>
    <div className="vse-eg" role="group" aria-label="Công cụ">
      <button type="button" className={props.tool === "select" ? "on" : ""} aria-pressed={props.tool === "select"} data-tool="select" onClick={() => props.onTool("select")} title="Chọn: bấm, Shift-bấm hoặc kéo khung để chọn; kéo nốt để dời, kéo mép phải để đổi độ dài">Chọn</button>
      <button type="button" className={props.tool === "draw" ? "on" : ""} aria-pressed={props.tool === "draw"} data-tool="draw" onClick={() => props.onTool("draw")} title="Vẽ: bấm vào vùng trống để thêm nốt (bấm đúp cũng thêm nốt)">Vẽ</button></div>
    <label className="vse-eg">Lưới <select aria-label="Snap to Grid" value={props.snap} onChange={event => props.onSnap(event.target.value as SubdivisionId | "off")}>
      <option value="off">Tắt</option>{subdivisions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    <div className="vse-eg"><label>Quantize <select aria-label="Độ chia Quantize" value={props.quantize} onChange={event => props.onQuantize(event.target.value as SubdivisionId)}>
      {subdivisions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <button type="button" onClick={props.onRunQuantize} disabled={none} title="Đưa các nốt đang chọn về đúng vạch lưới (chọn Ctrl+A để chọn hết track trong section)">Quantize</button></div>
    <label className="vse-eg">Velocity <input type="range" min={1} max={127} aria-label="Velocity của nốt đang chọn" value={props.velocity ?? 100} disabled={none} onChange={event => props.onVelocity(Number(event.target.value))} />
      <output data-testid="vse-velocity-value">{none ? "—" : props.velocity}</output></label>
    <div className="vse-eg">
      <button type="button" onClick={props.onCopy} disabled={none} aria-label="Sao chép nốt" title="Ctrl/⌘+C">Copy</button>
      <button type="button" onClick={props.onCut} disabled={none} aria-label="Cắt nốt" title="Ctrl/⌘+X">Cut</button>
      <button type="button" onClick={props.onPaste} disabled={!props.canPaste} aria-label="Dán nốt" title="Ctrl/⌘+V: dán tại con trỏ (vị trí vừa bấm) của track đang chọn">Paste</button>
      <button type="button" onClick={props.onDuplicate} disabled={none} aria-label="Nhân đôi nốt" title="Ctrl/⌘+D: nhân đôi ngay sau vùng chọn">Duplicate</button>
      <button type="button" onClick={props.onDelete} disabled={none} aria-label="Xóa nốt" title="Delete">Xóa</button></div>
    {props.drumChoices && <div className="vse-eg"><label>Thêm tiếng <select aria-label="Thêm tiếng trống vào track" value={lane} onChange={event => setLane(event.target.value)}>
      <option value="">Chọn tiếng…</option>{props.drumChoices.map(hit => <option key={hit} value={hit}>{drumName(hit)}</option>)}</select></label>
      <button type="button" disabled={!lane} onClick={() => { props.onAddLane(lane); setLane(""); }}>＋ Hàng</button></div>}
    {props.barCopy && props.barCopy.bars > 1 && <div className="vse-eg" role="group" aria-label="Sao chép nhóm tiết tấu">Ô <select aria-label="Ô nguồn" value={from} onChange={event => setFrom(Number(event.target.value))}>
      {Array.from({ length: props.barCopy.bars }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select> → <select aria-label="Ô đích" value={to} onChange={event => setTo(Number(event.target.value))}>
      {Array.from({ length: props.barCopy.bars }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
      <button type="button" onClick={() => props.barCopy!.onCopy(from - 1, to - 1)} title="Chép toàn bộ tiết tấu của track trong ô nguồn sang ô đích (thay nội dung ô đích)">Sao chép ô</button></div>}
    <div className="vse-eg vse-eg-end">
      <button type="button" className={props.panelOpen ? "on" : ""} aria-pressed={props.panelOpen} data-testid="vse-panel-toggle" onClick={props.onPanel}>Track &amp; Section</button>
      <button type="button" onClick={props.onValidate} data-testid="vse-validate">Kiểm tra</button>
      {confirmReset ? <><button type="button" className="danger" onClick={() => { setConfirmReset(false); props.onReset(); }}>Chắc chắn khôi phục?</button><button type="button" onClick={() => setConfirmReset(false)}>Giữ bản sửa</button></>
        : <button type="button" onClick={() => setConfirmReset(true)} disabled={!api.dirty} title="Bỏ mọi chỉnh sửa chưa lưu, trở về dữ liệu gốc đã lưu">Khôi phục bản gốc</button>}
      <span className={`vse-dirty${api.dirty ? " on" : ""}`} data-testid="vse-dirty">{api.dirty ? "Đã sửa · chưa lưu" : "Chưa sửa"}</span>
    </div>
    {(props.message || props.validation) && <div className="vse-messages" role="status" data-testid="vse-messages">
      {props.message && <p className="vse-msg">{props.message}</p>}
      {props.validation && (props.validation.errors.length === 0
        ? <p className="vse-msg ok" data-testid="vse-valid">Hợp lệ: Style dựng được trên mọi section có nốt.{props.validation.warnings.length ? ` (${props.validation.warnings.join(" ")})` : ""}</p>
        : <ul className="vse-msg bad" data-testid="vse-invalid">{props.validation.errors.map(item => <li key={item}>{item}</li>)}</ul>)}</div>}
  </div>;
}

export interface TrackPanelProps {
  readonly api: EditApi;
  readonly style: StudioStyle;
  readonly section: StudioSectionType;
  readonly trackId: string | undefined;
  readonly onSelectTrack: (trackId: string) => void;
  readonly onMessage: (text: string) => void;
  readonly onAddLanes: (trackId: string, lanes: readonly string[]) => void;
}

const preferred = ["kick", "snare", "hi-hat-closed"];

export function TrackPanel({ api, style, section, trackId, onSelectTrack, onMessage, onAddLanes }: TrackPanelProps) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"pitched" | "drum">("pitched");
  const [pick, setPick] = useState("");
  const [from, setFrom] = useState<StudioSectionType>("main-a");
  const [to, setTo] = useState<StudioSectionType>("main-b");
  const [scope, setScope] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<string>();
  const choices = (k: "pitched" | "drum"): readonly InstrumentOption[] => api.instruments.filter(item => item.kind === k);
  const guard = (fn: () => void) => { try { onMessage(""); fn(); } catch (error) { onMessage(error instanceof Error ? error.message : "Không thực hiện được."); } };
  const grouped = (list: readonly InstrumentOption[]) => { const map = new Map<string, InstrumentOption[]>(); for (const item of list) map.set(item.family, [...map.get(item.family) ?? [], item]); return [...map]; };
  const select = (list: readonly InstrumentOption[], value: string, onChange: (id: string) => void, label: string) => <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    {!list.some(item => item.id === value) && <option value={value}>{value || "Chọn âm sắc…"}</option>}
    {grouped(list).map(([family, items]) => <optgroup key={family} label={family}>{items.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}</optgroup>)}</select>;
  const newInstrument = pick || choices(kind)[0]?.id || "";
  return <div className="vse-trackpanel" data-testid="vse-trackpanel">
    <section aria-label="Track" className="vse-tp-tracks">
      <h4>Track <small>{style.tracks.length} track · không giới hạn số lượng</small></h4>
      <ul>
        {style.tracks.map(track => {
          const k = trackKind(style, track.id);
          return <li key={track.id} className={track.id === trackId ? "on" : ""} data-track-row={track.id}>
            <button type="button" className="vse-tp-pick" onClick={() => onSelectTrack(track.id)} aria-label={`Chọn track ${track.label ?? track.id}`}>{k === "drum" ? "🥁" : "♪"}</button>
            <input type="text" aria-label={`Tên track ${track.id}`} defaultValue={track.label ?? track.id} key={`${track.id}-${track.label}`} maxLength={60}
              onBlur={event => { if (event.target.value !== (track.label ?? track.id)) guard(() => api.commit(renameTrack(api.style, track.id, event.target.value))); }}
              onKeyDown={event => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }} />
            {select(choices(k), track.instrumentId, id => api.setInstrument(track.id, id), `Âm sắc của ${track.label ?? track.id}`)}
            <button type="button" onClick={() => guard(() => { const r = duplicateTrack(api.style, track.id); api.commit(r.style, { added: { trackId: r.trackId, cloneOf: track.id } }); onSelectTrack(r.trackId); })} aria-label={`Nhân bản ${track.label ?? track.id}`}>Nhân bản</button>
            {confirmRemove === track.id
              ? <><button type="button" className="danger" onClick={() => guard(() => { api.commit(removeTrack(api.style, track.id), { removed: track.id }); setConfirmRemove(undefined); })}>Xóa hẳn?</button><button type="button" onClick={() => setConfirmRemove(undefined)}>Hủy</button></>
              : <button type="button" onClick={() => setConfirmRemove(track.id)} aria-label={`Xóa track ${track.label ?? track.id}`}>Xóa</button>}
          </li>;
        })}
      </ul>
      <div className="vse-tp-add" role="group" aria-label="Thêm track">
        <input type="text" placeholder="Tên track mới" aria-label="Tên track mới" value={name} maxLength={60} onChange={event => setName(event.target.value)} />
        <select aria-label="Loại track mới" value={kind} onChange={event => { setKind(event.target.value as "pitched" | "drum"); setPick(""); }}>
          <option value="pitched">Nhạc cụ giai điệu</option><option value="drum">Trống / bộ gõ</option></select>
        {select(choices(kind), newInstrument, setPick, "Âm sắc của track mới")}
        <button type="button" data-testid="vse-add-track" disabled={!newInstrument} onClick={() => guard(() => {
          const option = api.instruments.find(item => item.id === newInstrument)!;
          const r = addTrack(api.style, { label: name || "Track mới", kind, instrumentId: newInstrument, ...(kind === "pitched" && option.keyRange ? { range: option.keyRange } : {}) });
          api.commit(r.style, { added: { trackId: r.trackId } });
          if (kind === "drum") { const sounds = api.drumSounds(newInstrument); onAddLanes(r.trackId, [...preferred.filter(hit => sounds.includes(hit)), ...sounds].slice(0, 3)); }
          onSelectTrack(r.trackId); setName("");
        })}>＋ Thêm track</button>
      </div>
      <p className="hint">Âm sắc được liệt kê theo loại track ({choices("pitched").length} nhạc cụ giai điệu + {choices("drum").length} bộ trống = {api.instruments.length} preset). Mixer bên cạnh dùng cùng lựa chọn.</p>
    </section>
    <section aria-label="Sao chép pattern giữa các section" className="vse-tp-sections">
      <h4>Sao chép pattern giữa các Section</h4>
      <div className="vse-tp-copy">
        <select aria-label="Section nguồn" value={from} onChange={event => setFrom(event.target.value as StudioSectionType)}>{sectionOrderForView.map(id => <option key={id} value={id}>{sectionLabels[id]}</option>)}</select>
        <span>→</span>
        <select aria-label="Section đích" value={to} onChange={event => setTo(event.target.value as StudioSectionType)}>{sectionOrderForView.map(id => <option key={id} value={id}>{sectionLabels[id]}</option>)}</select>
        <select aria-label="Track được sao chép" value={scope} onChange={event => setScope(event.target.value)}><option value="">Tất cả track</option>{style.tracks.map(track => <option key={track.id} value={track.id}>{track.label ?? track.id}</option>)}</select>
        <button type="button" data-testid="vse-copy-section" onClick={() => guard(() => {
          const r = copySectionPattern(api.style, from, to, scope ? [scope] : undefined);
          api.commit(r.style);
          onMessage(`Đã sao chép ${r.copied} track từ ${sectionLabels[from]} sang ${sectionLabels[to]}.${r.notes.length ? ` ${r.notes.join(" ")}` : ""}`);
        })}>Sao chép</button>
      </div>
      <p className="hint">Nội dung của track ở section đích được thay bằng bản sao. Intro chỉ nhận tiếng trống; Fill/Outro dài đúng 1 ô nên pattern dài hơn được cắt, mọi điều chỉnh đều được báo. Đang xem: {sectionLabels[section]}.</p>
    </section>
  </div>;
}
