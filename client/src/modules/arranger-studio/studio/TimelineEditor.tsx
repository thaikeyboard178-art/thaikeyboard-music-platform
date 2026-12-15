import { useCallback, useEffect, useRef, useState } from "react";
import { t, useLang } from "./i18n";
import type { StudioSectionType } from "../model";
import { formatTime, maxMainBars, maxRepeat, type SectionCapability, type StudioSection, type TimelineEntry } from "./project";

export interface TimelineEditorProps {
  readonly entries: readonly TimelineEntry[];
  readonly capabilities: readonly SectionCapability[];
  readonly selected?: string;
  readonly onSelect: (id: string) => void;
  readonly onChange: (sections: StudioSection[]) => void;
  /** Adds a new Section of this type at `index` (the end when undefined). */
  readonly onAdd: (type: StudioSectionType, index?: number) => void;
  readonly totalBars: number;
  readonly totalSeconds?: number;
  /** Playhead, 0..1 of the whole song, while playing. */
  readonly progress?: number;
  readonly playingSection?: string;
  readonly onSeekSection: (id: string) => void;
}

/** What is being dragged: a new Section from the palette, or a Section already on the Timeline. */
type Drag =
  | { readonly kind: "new"; readonly type: StudioSectionType; readonly label: string; x: number; y: number; index?: number }
  | { readonly kind: "move"; readonly id: string; readonly label: string; x: number; y: number; index?: number };

interface Pending { start: { x: number; y: number }; make: () => Drag; timer?: number; touch: boolean; pointerId: number }
const dragSlop = 6;
const touchHoldMs = 260;

/**
 * The arrangement Timeline, shared by Simple and Studio Mode. Each block is as wide as its bars; Sections come from the palette (drag or
 * click) and are re-ordered by dragging, with mouse, pen or touch (touch: press and hold, then drag). The rows below hold the same
 * operations as buttons (bars, repeat, move, duplicate, delete) for the keyboard. Main A/B take any length; Intro, Fill and Outro last one
 * pattern (the engine's rule), so only their repeat count changes.
 */
export function useSectionDrag(props: TimelineEditorProps) {
  const sections = props.entries.map(entry => entry.section);
  const strip = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag>();
  const dragRef = useRef<Drag | undefined>(undefined);
  const pending = useRef<Pending | undefined>(undefined);
  const justDragged = useRef(false);
  const latest = useRef(props);
  latest.current = props;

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

  /** Where a drop at this pointer position would insert: the number of blocks whose centre is left of it; undefined when off the Timeline. */
  const insertionAt = useCallback((x: number, y: number): number | undefined => {
    const box = strip.current?.getBoundingClientRect();
    if (!box || y < box.top - 28 || y > box.bottom + 28 || x < box.left - 28 || x > box.right + 28) return undefined;
    const blocks = Array.from(strip.current!.querySelectorAll<HTMLElement>("[data-block]"));
    let index = 0;
    for (const block of blocks) { const rect = block.getBoundingClientRect(); if (x > rect.left + rect.width / 2) index += 1; }
    return index;
  }, []);

  const finish = useCallback((commit: boolean) => {
    const current = dragRef.current;
    const wait = pending.current;
    if (wait?.timer) window.clearTimeout(wait.timer);
    pending.current = undefined;
    dragRef.current = undefined;
    setDrag(undefined);
    if (!current) return;
    justDragged.current = true;
    window.setTimeout(() => { justDragged.current = false; }, 0);
    if (!commit || current.index === undefined) return;
    const api = latest.current;
    if (current.kind === "new") { api.onAdd(current.type, current.index); return; }
    const list = api.entries.map(entry => entry.section);
    const from = list.findIndex(section => section.id === current.id);
    if (from < 0) return;
    const [item] = list.splice(from, 1);
    const to = current.index > from ? current.index - 1 : current.index;
    list.splice(Math.max(0, Math.min(list.length, to)), 0, item!);
    if (list.some((section, position) => section.id !== api.entries[position]?.section.id)) api.onChange(list);
  }, []);

  // One set of listeners for the whole gesture: pointer move/up/cancel, Escape to cancel, and (touch) no page scroll once the drag has begun.
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const wait = pending.current;
      if (wait && !dragRef.current && event.pointerId === wait.pointerId) {
        const distance = Math.hypot(event.clientX - wait.start.x, event.clientY - wait.start.y);
        if (wait.touch) { if (distance > 9) { if (wait.timer) window.clearTimeout(wait.timer); pending.current = undefined; } }
        else if (distance > dragSlop) { const next = wait.make(); next.x = event.clientX; next.y = event.clientY; dragRef.current = next; setDrag({ ...next }); }
      }
      const current = dragRef.current;
      if (!current) return;
      current.x = event.clientX; current.y = event.clientY; current.index = insertionAt(event.clientX, event.clientY);
      setDrag({ ...current });
    };
    const onUp = (event: PointerEvent) => {
      if (dragRef.current) { const current = dragRef.current; current.index = insertionAt(event.clientX, event.clientY); finish(true); }
      else if (pending.current) { if (pending.current.timer) window.clearTimeout(pending.current.timer); pending.current = undefined; }
    };
    const onCancel = () => { if (dragRef.current || pending.current) finish(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && dragRef.current) { event.preventDefault(); finish(false); } };
    const stopScroll = (event: TouchEvent) => { if (dragRef.current) event.preventDefault(); };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchmove", stopScroll, { passive: false });
    return () => {
      window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey); window.removeEventListener("touchmove", stopScroll);
    };
  }, [finish, insertionAt]);

  /** Starts the gesture: a mouse drags after a few pixels; touch must be held for a moment first, so scrolling still works. */
  function begin(event: React.PointerEvent, make: () => Drag) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const touch = event.pointerType === "touch";
    const state = { start: { x: event.clientX, y: event.clientY }, make, touch, pointerId: event.pointerId } as Pending;
    if (touch) {
      state.timer = window.setTimeout(() => {
        if (pending.current !== state) return;
        const next = make(); next.x = state.start.x; next.y = state.start.y; next.index = insertionAt(next.x, next.y);
        dragRef.current = next; setDrag({ ...next });
        navigator.vibrate?.(8);
      }, touchHoldMs);
    }
    pending.current = state;
  }

  const marker = (() => {
    if (!drag || drag.index === undefined || !strip.current) return undefined;
    const box = strip.current.getBoundingClientRect();
    const blocks = Array.from(strip.current.querySelectorAll<HTMLElement>("[data-block]"));
    const at = drag.index >= blocks.length ? (blocks.length ? blocks[blocks.length - 1]!.getBoundingClientRect().right + 1 : box.left + 6) : blocks[drag.index]!.getBoundingClientRect().left - 2;
    return Math.max(2, Math.min(box.width - 4, at - box.left));
  })();

  return { props, sections, strip, drag, begin, justDragged, marker, update, move, duplicate };
}

export type SectionDrag = ReturnType<typeof useSectionDrag>;

/** The Section buttons: click adds at the end, drag drops where wanted. */
export function SectionPalette({ ctl }: { readonly ctl: SectionDrag }) {
  const { props, begin, justDragged } = ctl;
  return <div className="as-add-sections" role="group" aria-label={t("Sections")} data-testid="section-palette">
    {props.capabilities.map(capability => <button key={capability.type} type="button" className={`t-${capability.type}`} data-testid={`add-${capability.type}`}
      data-tip={capability.label} data-tip-body="Click to add at the end of the Timeline, or drag it where you want it."
      onPointerDown={event => begin(event, () => ({ kind: "new", type: capability.type, label: capability.label, x: 0, y: 0 }))}
      onClick={() => { if (!justDragged.current) props.onAdd(capability.type); }}>＋ {capability.label}</button>)}
  </div>;
}

/**
 * The strip of Section blocks. Without `pxPerBar` each block is as wide as its share of the song (Simple Mode); with it every bar has
 * the same width in pixels, so this lane lines up with the bar ruler of the track area (Studio Mode).
 */
export function SectionStrip({ ctl, pxPerBar }: { readonly ctl: SectionDrag; readonly pxPerBar?: number }) {
  const { props, strip, drag, begin, justDragged, marker } = ctl;
  const total = Math.max(1, props.totalBars);
  return <div className={`as-strip${pxPerBar ? " is-scaled" : ""}`} ref={strip} role="list" aria-label={t("Timeline")} data-testid="timeline-strip" style={pxPerBar ? { width: total * pxPerBar } : undefined}>
    {props.entries.map(entry => <button key={entry.section.id} type="button" role="listitem" data-block data-section-id={entry.section.id}
      className={`as-block t-${entry.section.type}${props.selected === entry.section.id ? " is-selected" : ""}${!entry.available ? " is-missing" : ""}${props.playingSection === entry.section.id ? " is-playing" : ""}${drag?.kind === "move" && drag.id === entry.section.id ? " is-lifted" : ""}`}
      style={pxPerBar ? { flex: "0 0 auto", width: entry.bars * pxPerBar - 3 } : { flexGrow: entry.bars, flexBasis: `${entry.bars / total * 100}%` }}
      data-tip={entry.label} data-tip-body={t("Bar {from}–{to}. Drag to reorder; double-click to jump there.", { from: entry.startBar, to: entry.endBar })}
      aria-label={`${entry.label}, bars ${entry.startBar} to ${entry.endBar}`}
      onPointerDown={event => begin(event, () => ({ kind: "move", id: entry.section.id, label: entry.label, x: 0, y: 0 }))}
      onClick={() => { if (!justDragged.current) props.onSelect(entry.section.id); }} onDoubleClick={() => props.onSeekSection(entry.section.id)}>
      <b>{entry.label}</b>
      <small>{entry.section.repeat > 1 ? `${entry.bars / entry.section.repeat}×${entry.section.repeat}` : entry.bars} {t(entry.bars === 1 ? "bar" : "bars")}</small>
      <em>{entry.startBar === entry.endBar ? entry.startBar : `${entry.startBar}–${entry.endBar}`}</em>
    </button>)}
    {props.entries.length === 0 && <span className="as-strip-empty">{t("Drop a Section here")}</span>}
    {marker !== undefined && <i className="as-drop-marker" data-testid="drop-marker" style={{ left: marker }} aria-hidden="true" />}
    {!pxPerBar && props.progress !== undefined && <i className="as-playhead" style={{ left: `${Math.min(100, Math.max(0, props.progress * 100))}%` }} aria-hidden="true" />}
  </div>;
}

/** The same operations as buttons (bars, repeat, move, duplicate, delete) for the keyboard. */
export function SectionRows({ ctl }: { readonly ctl: SectionDrag }) {
  const { props, sections, update, move, duplicate } = ctl;
  return <>
    <ol className="as-section-rows" aria-label={t("Sections in the song")}>
      {props.entries.map((entry, index) => {
        const { section } = entry;
        const capability = props.capabilities.find(item => item.type === section.type);
        const name = `${entry.label} (section ${index + 1})`;
        return <li key={section.id} data-section-id={section.id} data-section-type={section.type} className={`${props.selected === section.id ? "is-selected" : ""}${!entry.available ? " is-missing" : ""}`}>
          <button type="button" className={`as-dot t-${section.type}`} aria-label={`Select ${name}`} onClick={() => props.onSelect(section.id)} />
          <span className="as-row-name"><b>{entry.label}</b><small>{t("bars {from}–{to}", { from: entry.startBar, to: entry.endBar })}{!entry.harmony ? ` · ${t("drums only")}` : ""}</small></span>
          {!entry.available ? <span className="as-error">This Style has no {entry.label}</span> : capability?.flexible
            ? <label className="as-num">{t("Bars")}<input type="number" min={1} max={maxMainBars} aria-label={`Bars ${name}`} value={section.bars ?? capability.patternBars}
              onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= 1 && value <= maxMainBars) update(section.id, { bars: value }); }} /></label>
            : <span className="as-fixed">{capability?.patternBars ?? 1} {(capability?.patternBars ?? 1) === 1 ? "bar" : "bars"}</span>}
          <label className="as-num">{t("Repeat")}<select aria-label={`Repeat ${name}`} value={section.repeat} onChange={event => update(section.id, { repeat: Number(event.target.value) })}>
            {Array.from({ length: maxRepeat }, (_, i) => i + 1).map(count => <option key={count} value={count}>×{count}</option>)}</select></label>
          <span className="as-row-tools">
            <button type="button" aria-label={t("Move {name} up", { name })} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
            <button type="button" aria-label={t("Move {name} down", { name })} disabled={index === sections.length - 1} onClick={() => move(index, 1)}>↓</button>
            <button type="button" aria-label={t("Duplicate {name}", { name })} onClick={() => duplicate(index)}>⧉</button>
            <button type="button" aria-label={t("Delete {name}", { name })} onClick={() => props.onChange(sections.filter(item => item.id !== section.id))}>✕</button>
          </span>
        </li>;
      })}
    </ol>
    {props.entries.length === 0 && <p className="as-empty">{t("Timeline is empty. Add a Main A to start.")}</p>}
  </>;
}

/** The floating block that follows the pointer during a drag. */
export function DragGhost({ ctl }: { readonly ctl: SectionDrag }) {
  const { drag, props } = ctl;
  if (!drag) return null;
  return <div className={`as-drag-ghost t-${drag.kind === "new" ? drag.type : props.entries.find(entry => entry.section.id === drag.id)?.section.type ?? "main-a"}`} style={{ left: drag.x, top: drag.y }} aria-hidden="true" data-testid="drag-ghost">{drag.label}</div>;
}

export function TimelineEditor(props: TimelineEditorProps) {
  const ctl = useSectionDrag(props);
  const { drag } = ctl;
  return <div className={`as-timeline${drag ? " is-dragging" : ""}`} data-testid="timeline" data-dragging={drag ? drag.kind : undefined}>
    <div className="as-panel-head">
      <h2>{t("Timeline")}</h2>
      <p className="as-total" data-testid="song-length">{t("Total:")} <b>{props.totalBars}</b> {t("bars")}{props.totalSeconds !== undefined && <> · <b>{formatTime(props.totalSeconds)}</b></>}</p>
    </div>
    <SectionPalette ctl={ctl} />
    <SectionStrip ctl={ctl} />
    <SectionRows ctl={ctl} />
    <DragGhost ctl={ctl} />
  </div>;
}
