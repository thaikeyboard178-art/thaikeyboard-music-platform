import type { StudioSectionType } from "../model";
import { formatTime, maxMainBars, maxRepeat, type SectionCapability, type StudioSection, type TimelineEntry } from "./project";

export interface TimelineEditorProps {
  readonly entries: readonly TimelineEntry[];
  readonly capabilities: readonly SectionCapability[];
  readonly selected?: string;
  readonly onSelect: (id: string) => void;
  readonly onChange: (sections: StudioSection[]) => void;
  readonly onAdd: (type: StudioSectionType) => void;
  readonly totalBars: number;
  readonly totalSeconds?: number;
  /** Playhead, 0..1 of the whole song, while playing. */
  readonly progress?: number;
  readonly playingSection?: string;
  readonly onSeekSection: (id: string) => void;
}

/**
 * The arrangement timeline: sections the Style really has, in order, each with its length and repeat count. Main A/B take any
 * length; Intro, Fill and Outro last one pattern (the engine's rule), so only their repeat count changes.
 */
export function TimelineEditor(props: TimelineEditorProps) {
  const sections = props.entries.map(entry => entry.section);
  const total = Math.max(1, props.totalBars);
  function update(id: string, edit: Partial<StudioSection>) {
    props.onChange(sections.map(section => section.id === id ? { ...section, ...edit } : section));
  }
  function move(index: number, offset: number) {
    const next = [...sections];
    const [item] = next.splice(index, 1);
    next.splice(index + offset, 0, item);
    props.onChange(next);
  }
  function duplicate(index: number) {
    const next = [...sections];
    const source = sections[index];
    next.splice(index + 1, 0, { ...source, id: `${source.type}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, progression: source.progression.map(bar => ({ chords: bar.chords.map(chord => ({ ...chord })) })) });
    props.onChange(next);
  }
  return <div className="as-timeline" data-testid="timeline">
    <div className="as-panel-head">
      <h2>Cấu trúc bài</h2>
      <p className="as-total" data-testid="song-length">Tổng: <b>{props.totalBars}</b> ô{props.totalSeconds !== undefined && <> · <b>{formatTime(props.totalSeconds)}</b></>}</p>
    </div>
    <div className="as-strip" role="list" aria-label="Dòng thời gian bài">
      {props.entries.map(entry => <button key={entry.section.id} type="button" role="listitem" className={`as-block t-${entry.section.type}${props.selected === entry.section.id ? " is-selected" : ""}${!entry.available ? " is-missing" : ""}${props.playingSection === entry.section.id ? " is-playing" : ""}`}
        style={{ flexGrow: entry.bars, flexBasis: `${entry.bars / total * 100}%` }} title={`${entry.label} · ô ${entry.startBar}–${entry.endBar}`}
        aria-label={`${entry.label}, ô ${entry.startBar} đến ${entry.endBar}`} onClick={() => props.onSelect(entry.section.id)} onDoubleClick={() => props.onSeekSection(entry.section.id)}>
        <b>{entry.label}</b><small>{entry.section.repeat > 1 ? `${entry.bars / entry.section.repeat}×${entry.section.repeat}` : entry.bars}</small>
      </button>)}
      {props.progress !== undefined && <i className="as-playhead" style={{ left: `${Math.min(100, Math.max(0, props.progress * 100))}%` }} aria-hidden="true" />}
    </div>
    <div className="as-add-sections" role="group" aria-label="Thêm đoạn">
      {props.capabilities.map(capability => <button key={capability.type} type="button" className={`t-${capability.type}`} data-testid={`add-${capability.type}`}
        onClick={() => props.onAdd(capability.type)}>＋ {capability.label}</button>)}
    </div>
    <ol className="as-section-rows" aria-label="Các đoạn trong bài">
      {props.entries.map((entry, index) => {
        const { section } = entry;
        const capability = props.capabilities.find(item => item.type === section.type);
        const name = `${entry.label} (đoạn ${index + 1})`;
        return <li key={section.id} data-section-id={section.id} data-section-type={section.type} className={`${props.selected === section.id ? "is-selected" : ""}${!entry.available ? " is-missing" : ""}`}>
          <button type="button" className={`as-dot t-${section.type}`} aria-label={`Chọn ${name}`} onClick={() => props.onSelect(section.id)} />
          <span className="as-row-name"><b>{entry.label}</b><small>ô {entry.startBar}–{entry.endBar}{!entry.harmony ? " · chỉ trống" : ""}</small></span>
          {!entry.available ? <span className="as-error">Style này không có {entry.label}</span> : capability?.flexible
            ? <label className="as-num">Số ô<input type="number" min={1} max={maxMainBars} aria-label={`Số ô ${name}`} value={section.bars ?? capability.patternBars}
              onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= 1 && value <= maxMainBars) update(section.id, { bars: value }); }} /></label>
            : <span className="as-fixed">{capability?.patternBars ?? 1} ô</span>}
          <label className="as-num">Lặp<select aria-label={`Số lần lặp ${name}`} value={section.repeat} onChange={event => update(section.id, { repeat: Number(event.target.value) })}>
            {Array.from({ length: maxRepeat }, (_, i) => i + 1).map(count => <option key={count} value={count}>×{count}</option>)}</select></label>
          <span className="as-row-tools">
            <button type="button" aria-label={`Đưa ${name} lên`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
            <button type="button" aria-label={`Đưa ${name} xuống`} disabled={index === sections.length - 1} onClick={() => move(index, 1)}>↓</button>
            <button type="button" aria-label={`Nhân bản ${name}`} onClick={() => duplicate(index)}>⧉</button>
            <button type="button" aria-label={`Xóa ${name}`} onClick={() => props.onChange(sections.filter(item => item.id !== section.id))}>✕</button>
          </span>
        </li>;
      })}
    </ol>
    {props.entries.length === 0 && <p className="as-empty">Chưa có đoạn nào. Bấm “＋ Main A” để bắt đầu.</p>}
  </div>;
}
