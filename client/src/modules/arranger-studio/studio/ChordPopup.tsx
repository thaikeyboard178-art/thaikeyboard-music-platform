import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t, useLang } from "./i18n";
import { keyLabel } from "./key-store";
import { barCells, deleteBar, editChord, insertBar, nextFreeBeat, putChord, removeChord, type BarSource, type Edited } from "./chord-lane";
import { chordKinds, chordRoots, joinChord, splitChord } from "./chord-parts";
import { barsToText, chordError, heardSymbol, maxBarsInProgression, textToBars, type ChordBar, type Meter } from "./project";

export interface ChordPopupProps {
  readonly container: HTMLElement;
  /** Where the click happened, in viewport pixels: the popup opens right there. */
  readonly anchor: { readonly left: number; readonly top: number; readonly bottom: number };
  readonly source: BarSource;
  /** Song bars that play the same source bar (a change reaches all of them). */
  readonly sharing: readonly number[];
  readonly modeLabel: string;
  /** The source loop being edited. */
  readonly bars: readonly ChordBar[];
  readonly meter: Meter;
  readonly transpose: number;
  readonly initialPosition?: number;
  /** What Copy / Cut put aside (a chord name), for Paste. */
  readonly clipboard?: string;
  readonly onClipboard: (symbol: string | undefined) => void;
  /** Every accepted change is applied at once; the Chord Track behind the popup updates while it stays open. */
  readonly onApply: (bars: ChordBar[]) => void;
  readonly onSelect: (position: number | undefined) => void;
  readonly onClose: () => void;
}

/**
 * R18B · the popup that edits the chords of ONE bar of the Chord Track, right where it was clicked. The beat strip shows how the bar is
 * shared between chords; a chord is chosen by Root, Type and Slash Bass (or typed), and every change is checked before it is applied.
 */
export function ChordPopup(props: ChordPopupProps) {
  useLang();
  const { bars, meter, source } = props;
  const units = meter.numerator;
  const box = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<number | undefined>(props.initialPosition);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<string>();
  const [place, setPlace] = useState<{ left: number; top: number }>({ left: props.anchor.left, top: props.anchor.bottom + 6 });
  const bar = bars[source.index];
  const current = selected === undefined ? undefined : bar?.chords.find(chord => chord.position === selected);
  const parts = current ? splitChord(current.symbol) : undefined;
  const knownSuffix = !!parts && chordKinds.some(kind => kind.suffix === parts.suffix);
  const cells = barCells(bar, units);

  // The popup stays inside the window: below the click when there is room, above it otherwise.
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const host = props.container.getBoundingClientRect();
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const left = Math.max(host.left + 6, Math.min(props.anchor.left, host.right - width - 6));
    const below = props.anchor.bottom + 6;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, props.anchor.top - height - 6) : below;
    setPlace({ left, top });
  }, [props.anchor, props.container, selected, error]);

  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node) && !(event.target as HTMLElement).closest?.("[data-chord-block], [data-chord-cell]")) props.onClose(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); props.onClose(); } };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", outside, true); document.removeEventListener("keydown", key, true); };
  }, [props.onClose]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setDraft(undefined); }, [selected, current?.symbol]);
  useEffect(() => { setSelected(props.initialPosition); setError(""); }, [props.initialPosition, source.bar]);

  const choose = (position: number | undefined) => { setSelected(position); props.onSelect(position); setError(""); };
  const apply = (result: Edited, then?: () => void) => {
    if (result.error !== undefined) { setError(result.error); return false; }
    setError("");
    props.onApply(result.bars);
    then?.();
    return true;
  };
  const addAt = (position: number, symbol?: string) => {
    const before = bar ? [...bar.chords].sort((a, b) => a.position - b.position).filter(chord => chord.position < position).at(-1)?.symbol : undefined;
    apply(putChord(bars, source.index, position, symbol ?? before ?? current?.symbol ?? "C", meter), () => choose(position));
  };
  const addNext = () => {
    const free = nextFreeBeat(bar, selected ?? 0, units);
    if (free === undefined) { setError(t("Every beat of this bar already has a chord.")); return; }
    addAt(free, current?.symbol);
  };
  const change = (next: { symbol?: string; position?: number }) => {
    if (selected === undefined) return;
    apply(editChord(bars, source.index, selected, next, meter), () => { if (next.position !== undefined) choose(next.position); });
  };
  const remove = () => { if (selected !== undefined) apply(removeChord(bars, source.index, selected, meter), () => choose(undefined)); };
  const copy = (cut: boolean) => { if (!current) return; props.onClipboard(current.symbol); if (cut) remove(); };
  const paste = () => {
    if (!props.clipboard) return;
    if (selected !== undefined && !current) { addAt(selected, props.clipboard); return; }
    const free = selected !== undefined && !current ? selected : nextFreeBeat(bar, selected ?? 0, units);
    if (free === undefined) { setError(t("Every beat of this bar already has a chord.")); return; }
    addAt(free, props.clipboard);
  };
  const duplicate = () => {
    if (!current) return;
    const free = nextFreeBeat(bar, current.position, units);
    if (free === undefined) { setError(t("Every beat of this bar already has a chord.")); return; }
    addAt(free, current.symbol);
  };
  const commitDraft = () => {
    if (draft === undefined || !current) return;
    const symbol = draft.trim();
    if (!symbol || symbol === current.symbol) { setDraft(undefined); return; }
    const problem = chordError(symbol);
    if (problem) { setError(problem); return; }
    change({ symbol });
  };

  return createPortal(<div className="as-chordpop" ref={box} role="dialog" aria-label={t("Edit chords of bar {bar}", { bar: source.bar })} data-testid="chord-popup"
    style={{ left: place.left, top: place.top }} data-scope={source.scope.kind} onClick={event => event.stopPropagation()}>
    <header className="as-chordpop-head">
      <b>{t("Bar {bar}", { bar: source.bar })}</b>
      <span className="as-chordpop-scope" data-testid="chord-popup-scope">{props.modeLabel}{source.scope.kind === "section" ? ` · ${source.sectionLabel}` : ""}</span>
      <button type="button" className="as-ghost as-chordpop-close" aria-label={t("Close")} data-testid="chord-popup-close" onClick={props.onClose}>✕</button>
    </header>
    {source.length > 0 && <p className="as-chordpop-note" data-testid="chord-popup-note">
      {source.length > 0 && props.sharing.length > 1
        ? t("This is bar {index} of a {length}-bar chord loop. Changing it also changes bars {bars}.", { index: source.index + 1, length: source.length, bars: props.sharing.join(", ") })
        : t("This is bar {index} of a {length}-bar chord loop.", { index: source.index + 1, length: source.length })}</p>}
    <div className="as-beatstrip" role="group" aria-label={t("Beats of the bar")} style={{ gridTemplateColumns: `repeat(${units}, minmax(0, 1fr))` }} data-testid="beat-strip">
      {cells.map(cell => cell.chord
        ? <button key={`c${cell.chord.position}`} type="button" className={`as-beatcell is-chord${selected === cell.chord.position ? " is-selected" : ""}${chordError(cell.chord.symbol) ? " is-invalid" : ""}`}
          style={{ gridColumn: `${cell.from} / ${cell.to + 1}` }} aria-pressed={selected === cell.chord.position} data-testid="beat-chord" data-position={cell.chord.position}
          aria-label={t("Beat {beat}: {chord}", { beat: cell.chord.position, chord: heardSymbol(cell.chord.symbol, props.transpose) })} onClick={() => choose(cell.chord!.position)}>
          <b>{heardSymbol(cell.chord.symbol, props.transpose)}</b><small>{cell.chord.position === cell.to ? cell.chord.position : `${cell.chord.position}–${cell.to}`}</small></button>
        : Array.from({ length: cell.to - cell.from + 1 }, (_, at) => cell.from + at).map(beat =>
          <button key={`e${beat}`} type="button" className={`as-beatcell is-empty${selected === beat ? " is-selected" : ""}`} style={{ gridColumn: `${beat} / ${beat + 1}` }} data-testid="beat-empty" data-position={beat}
            aria-label={t("Add a chord at beat {beat}", { beat })} data-tip={t("Add a chord at beat {beat}", { beat })} onClick={() => addAt(beat)}>＋<small>{beat}</small></button>))}
    </div>
    {bar && bar.chords.length === 0 && <p className="as-chordpop-note">{t("This bar holds the chord before it. Click a beat to start a chord here.")}</p>}
    {current && parts && <div className="as-chordpop-form" data-testid="chord-form" role="group" aria-label={t("Edit chord")}>
      <label>{t("Root")}<select aria-label={t("Root")} value={parts.root} onChange={event => change({ symbol: joinChord({ ...parts, root: event.target.value }) })}>
        {chordRoots.map(root => <option key={root} value={root}>{root}</option>)}</select></label>
      <label>{t("Chord type")}<select aria-label={t("Chord type")} value={knownSuffix ? parts.suffix : "__custom"} onChange={event => { if (event.target.value !== "__custom") change({ symbol: joinChord({ ...parts, suffix: event.target.value }) }); }}>
        {chordKinds.map(kind => <option key={kind.suffix} value={kind.suffix}>{kind.label}</option>)}
        {!knownSuffix && <option value="__custom">{t("Other: {suffix}", { suffix: parts.suffix })}</option>}</select></label>
      <label>{t("Slash bass")}<select aria-label={t("Bass note")} value={parts.bass} onChange={event => change({ symbol: joinChord({ ...parts, bass: event.target.value }) })}>
        <option value="">{t("— (same as root)")}</option>{chordRoots.map(root => <option key={root} value={root}>/{root}</option>)}</select></label>
      <label>{t("Starts on beat")}<select aria-label={t("Beat in bar")} value={current.position} onChange={event => change({ position: Number(event.target.value) })}>
        {Array.from({ length: units }, (_, i) => i + 1).map(position => <option key={position} value={position} disabled={position !== current.position && !!bar?.chords.some(chord => chord.position === position)}>{position}</option>)}</select></label>
      <label className="as-chordpop-symbol">{t("Symbol")}<input aria-label={t("Chord symbol")} data-testid="chord-symbol" value={draft ?? current.symbol} spellCheck={false} autoComplete="off"
        onChange={event => setDraft(event.target.value)} onBlur={commitDraft} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); commitDraft(); } }} /></label>
    </div>}
    <div className="as-chordpop-tools" role="toolbar" aria-label={t("Chord actions")}>
      <button type="button" data-testid="chord-add" disabled={nextFreeBeat(bar, selected ?? 0, units) === undefined} data-tip="Add Chord" data-tip-body="Adds a chord on the next free beat of this bar." onClick={addNext}>{t("Add Chord")}</button>
      <button type="button" disabled={!current} aria-label={t("Delete this chord")} data-testid="chord-delete" data-tip="Delete Chord" data-tip-keys={keyLabel("delete") || undefined} onClick={remove}>{t("Delete")}</button>
      <button type="button" disabled={!current} data-testid="chord-copy" data-tip="Copy Chord" data-tip-keys={keyLabel("copy") || undefined} onClick={() => copy(false)}>{t("Copy")}</button>
      <button type="button" disabled={!current} data-testid="chord-cut" data-tip="Cut Chord" data-tip-keys={keyLabel("cut") || undefined} onClick={() => copy(true)}>{t("Cut")}</button>
      <button type="button" disabled={!props.clipboard} data-testid="chord-paste" data-tip="Paste Chord" data-tip-body={props.clipboard ? t("Pastes {chord} on the next free beat of this bar.", { chord: props.clipboard }) : t("Copy or cut a chord first.")} data-tip-keys={keyLabel("paste") || undefined} onClick={paste}>{t("Paste")}</button>
      <button type="button" disabled={!current} data-testid="chord-duplicate" data-tip="Duplicate Chord" data-tip-keys={keyLabel("duplicate") || undefined} onClick={duplicate}>{t("Duplicate")}</button>
    </div>
    {error && <p className="as-error" role="alert" data-testid="chord-popup-error">{error}</p>}
    <div className="as-chordpop-bars" role="group" aria-label={t("Chord loop")}>
      <small>{t("Chord loop")}: {t("{n} bars", { n: Math.max(bars.length, 1) })}</small>
      <button type="button" data-testid="loop-bar-insert" disabled={bars.length >= maxBarsInProgression} data-tip="Insert Bar" data-tip-body="Adds an empty bar after this one in the chord loop." onClick={() => apply(insertBar(bars, source.index, false, meter, maxBarsInProgression))}>{t("Insert bar")}</button>
      <button type="button" data-testid="loop-bar-duplicate" disabled={bars.length >= maxBarsInProgression || !bar} data-tip="Duplicate Bar" data-tip-body="Adds a copy of this bar after it in the chord loop." onClick={() => apply(insertBar(bars, source.index, true, meter, maxBarsInProgression))}>{t("Duplicate bar")}</button>
      <button type="button" data-testid="loop-bar-delete" disabled={bars.length <= 1} data-tip="Delete Bar" data-tip-body="Removes this bar from the chord loop." onClick={() => apply(deleteBar(bars, source.index, meter), () => choose(undefined))}>{t("Delete bar")}</button>
    </div>
  </div>, props.container);
}

/** Quick Entry: the whole chord loop as text, in a small dialog (kept for typing a whole progression at once). */
export function ChordQuickEntry(props: {
  readonly meter: Meter; readonly bars: readonly ChordBar[]; readonly title: string;
  readonly targets?: readonly { readonly id: string; readonly label: string }[]; readonly target?: string; readonly onTarget?: (id: string) => void;
  readonly onApply: (bars: ChordBar[]) => void; readonly onClose: () => void;
}) {
  useLang();
  const [text, setText] = useState(() => barsToText(props.bars));
  const [error, setError] = useState("");
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); props.onClose(); } };
    globalThis.document.addEventListener("keydown", key, true);
    return () => globalThis.document.removeEventListener("keydown", key, true);
  }, [props.onClose]);
  useEffect(() => { setText(barsToText(props.bars)); setError(""); }, [props.target]); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = () => {
    try { props.onApply(textToBars(text, props.meter)); props.onClose(); } catch (failure) { setError((failure as Error).message); }
  };
  return <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-quick-title" data-testid="quick-dialog">
    <div className="as-dialog-card as-quick-card">
      <div className="as-panel-head"><h2 id="as-quick-title">{t("Quick Entry")}</h2><button type="button" className="as-ghost" aria-label={t("Close")} onClick={props.onClose}>✕</button></div>
      <p className="as-chord-using" data-testid="quick-title">{props.title}</p>
      {props.targets && props.targets.length > 0 && <label className="as-quick-target">{t("Section being edited")}
        <select aria-label={t("Section being edited")} data-testid="quick-target" value={props.target ?? ""} onChange={event => props.onTarget?.(event.target.value)}>
          {props.targets.map(target => <option key={target.id} value={target.id}>{target.label}</option>)}</select></label>}
      <label>{t("Type the chords: separate bars with “|”, several chords in a bar with commas, “@3” is the beat, “%” keeps the chord before.")}
        <textarea aria-label={t("Quick Entry")} data-testid="quick-text" rows={3} spellCheck={false} value={text} onChange={event => setText(event.target.value)} /></label>
      <div className="as-row">
        <button type="button" className="as-primary" data-testid="quick-apply" onClick={apply}>{t("Apply")}</button>
        <button type="button" className="as-ghost" data-testid="quick-cancel" onClick={props.onClose}>{t("Cancel")}</button>
      </div>
      {error && <p className="as-error" role="alert" data-testid="quick-error">{error}</p>}
    </div>
  </div>;
}
