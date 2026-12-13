import { useEffect, useState } from "react";
import { barsToText, barUnits, chordError, heardSymbol, maxBarsInProgression, progressionIssues, sortedChords, textToBars, type ChordBar, type Meter } from "./project";

const roots = ["C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B"];
/** The chord kinds a student picks from. Every suffix is one the existing chord parser supports. */
export const chordKinds: readonly { readonly suffix: string; readonly label: string }[] = [
  { suffix: "", label: "Trưởng (Major)" }, { suffix: "m", label: "Thứ (Minor)" }, { suffix: "7", label: "Bảy át (Dom7)" },
  { suffix: "maj7", label: "Trưởng bảy (Maj7)" }, { suffix: "m7", label: "Thứ bảy (Min7)" }, { suffix: "6", label: "Sáu (6)" },
  { suffix: "m6", label: "Thứ sáu (m6)" }, { suffix: "sus4", label: "Treo 4 (sus4)" }, { suffix: "sus2", label: "Treo 2 (sus2)" },
  { suffix: "7sus4", label: "Bảy treo 4 (7sus4)" }, { suffix: "add9", label: "Thêm 9 (add9)" }, { suffix: "9", label: "Chín (9)" },
  { suffix: "maj9", label: "Trưởng chín (maj9)" }, { suffix: "m9", label: "Thứ chín (m9)" }, { suffix: "m7b5", label: "Nửa giảm (m7b5)" },
  { suffix: "dim", label: "Giảm (dim)" }, { suffix: "dim7", label: "Giảm bảy (dim7)" }, { suffix: "aug", label: "Tăng (aug)" },
  { suffix: "7(b9)", label: "Bảy, chín giáng (7b9)" }, { suffix: "7(#9)", label: "Bảy, chín thăng (7#9)" }, { suffix: "mMaj7", label: "Thứ, bảy trưởng (mMaj7)" },
  { suffix: "5", label: "Quãng 5 (power)" },
];

export interface ChordParts { readonly root: string; readonly suffix: string; readonly bass: string }

export function splitChord(symbol: string): ChordParts | undefined {
  const match = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(symbol.trim());
  return match ? { root: match[1], suffix: match[2], bass: match[3] ?? "" } : undefined;
}

export const joinChord = (parts: ChordParts) => `${parts.root}${parts.suffix}${parts.bass ? `/${parts.bass}` : ""}`;

export interface HarmonyTarget {
  readonly id: string;
  readonly label: string;
}

export interface ChordEditorProps {
  readonly meter: Meter;
  readonly mode: "global" | "section";
  readonly onMode: (mode: "global" | "section") => void;
  /** Section Mode: the harmonic sections, and which one is being edited. */
  readonly targets: readonly HarmonyTarget[];
  readonly target?: string;
  readonly onTarget: (id: string) => void;
  readonly onCopyGlobal?: () => void;
  readonly bars: readonly ChordBar[];
  readonly onChange: (bars: ChordBar[]) => void;
  /** Transposition only changes how the chords are shown here (heard names); it is set in the transport. */
  readonly transpose: number;
  /** The Section being edited, and the length of the Global Chords loop: what the status line says is in use. */
  readonly targetLabel?: string;
  readonly globalBars?: number;
  /** Index of the bar of THIS progression that sounds now. */
  readonly activeBar?: number;
  readonly activeChord?: string;
  /** Section Mode: bars of the edited section, to show where the progression loops or is cut. */
  readonly sectionBars?: number;
  readonly hasHarmony: boolean;
}

export function ChordEditor(props: ChordEditorProps) {
  const { meter, bars, onChange, transpose } = props;
  const units = barUnits(meter);
  const [selected, setSelected] = useState<{ bar: number; index: number }>();
  const [quick, setQuick] = useState<string>();
  const [quickError, setQuickError] = useState("");
  useEffect(() => { setSelected(undefined); setQuick(undefined); setQuickError(""); }, [props.target, props.mode]);
  const issues = progressionIssues(bars, meter);
  const current = selected && bars[selected.bar] ? sortedChords(bars[selected.bar])[selected.index] : undefined;

  function setBar(index: number, bar: ChordBar) {
    onChange(bars.map((item, i) => i === index ? bar : item));
  }
  function addBar(after = bars.length - 1) {
    if (bars.length >= maxBarsInProgression) return;
    const previous = bars[after];
    const next = [...bars];
    next.splice(after + 1, 0, { chords: previous && previous.chords.length ? [{ symbol: sortedChords(previous).at(-1)!.symbol, position: 1 }] : [{ symbol: "C", position: 1 }] });
    onChange(next);
    setSelected({ bar: after + 1, index: 0 });
  }
  function duplicateBar(index: number) {
    if (bars.length >= maxBarsInProgression) return;
    const next = [...bars];
    next.splice(index + 1, 0, { chords: bars[index].chords.map(chord => ({ ...chord })) });
    onChange(next);
  }
  function deleteBar(index: number) {
    if (bars.length <= 1) return;
    onChange(bars.filter((_, i) => i !== index));
    setSelected(undefined);
  }
  function addChord(barIndex: number) {
    const bar = bars[barIndex];
    const used = new Set(bar.chords.map(chord => chord.position));
    const last = sortedChords(bar).at(-1);
    let position = 1;
    if (used.size) {
      // Next free position after the last chord: half way through the bar first (beat 3 in 4/4, 4 in 6/8), then the next free one.
      const half = Math.floor(units / 2) + 1;
      position = !used.has(half) && (last?.position ?? 0) < half ? half : Array.from({ length: units }, (_, i) => i + 1).find(p => !used.has(p) && p > (last?.position ?? 0)) ??
        Array.from({ length: units }, (_, i) => i + 1).find(p => !used.has(p)) ?? 0;
    }
    if (!position) return;
    const chords = [...bar.chords, { symbol: last?.symbol ?? "C", position }];
    setBar(barIndex, { chords });
    setSelected({ bar: barIndex, index: [...chords].sort((a, b) => a.position - b.position).findIndex(chord => chord.position === position) });
  }
  function editChord(edit: { symbol?: string; position?: number }) {
    if (!selected || !current) return;
    const bar = bars[selected.bar];
    const chords = sortedChords(bar).map((chord, i) => i === selected.index ? { ...chord, ...edit } : chord);
    if (edit.position !== undefined && chords.filter(chord => chord.position === edit.position).length > 1) return;
    setBar(selected.bar, { chords });
    if (edit.position !== undefined) setSelected({ bar: selected.bar, index: [...chords].sort((a, b) => a.position - b.position).findIndex(chord => chord.position === edit.position) });
  }
  function removeChord() {
    if (!selected) return;
    const bar = bars[selected.bar];
    setBar(selected.bar, { chords: sortedChords(bar).filter((_, i) => i !== selected.index) });
    setSelected(undefined);
  }
  function applyQuick() {
    try {
      onChange(textToBars(quick ?? "", meter));
      setQuick(undefined);
      setQuickError("");
      setSelected(undefined);
    } catch (error) {
      setQuickError((error as Error).message);
    }
  }

  const parts = current ? splitChord(current.symbol) : undefined;
  const knownSuffix = parts && chordKinds.some(kind => kind.suffix === parts.suffix);
  return <div className="as-harmony" data-testid="chord-editor">
    <div className="as-panel-head">
      <h2>Chords</h2>
      <div className="as-segmented" role="group" aria-label="Chord Mode">
        <button type="button" aria-pressed={props.mode === "global"} data-testid="mode-global" onClick={() => props.onMode("global")}>Global Chords</button>
        <button type="button" aria-pressed={props.mode === "section"} data-testid="mode-section" onClick={() => props.onMode("section")}>Section Chords</button>
      </div>
    </div>
    <p className="as-chord-using" data-testid="chord-using" role="status">
      {props.mode === "global"
        ? <>Đang dùng: <b>Global Chords</b> · một vòng {props.globalBars ?? bars.length} ô cho cả bài{props.hasHarmony ? "" : ""}</>
        : <>Đang dùng: <b>Section Chords</b> · {props.targetLabel ? <>đang chỉnh vòng riêng của <b data-testid="chord-editing-section">{props.targetLabel}</b></> : "chọn một Section bên dưới để nhập hợp âm"}</>}
    </p>
    <ul className="as-mode-help" data-testid="chord-mode-help">
      <li className={props.mode === "global" ? "is-current" : ""}><b>Global Chords</b>: một vòng hợp âm chạy liên tục xuyên suốt các Section có dùng hòa âm. Đổi Section không quay lại đầu vòng.</li>
      <li className={props.mode === "section" ? "is-current" : ""}><b>Section Chords</b>: mỗi Section dùng vòng hợp âm riêng, bắt đầu lại từ ô đầu của Section. Vòng ngắn hơn Section sẽ lặp lại.</li>
    </ul>
    <p className="as-hint">{meter.denominator === 8 ? `Nhịp ${meter.numerator}/${meter.denominator}: vị trí tính theo nốt móc đơn (1–${units}).` : `Nhịp ${meter.numerator}/${meter.denominator}: vị trí 1–${units} theo phách.`}{transpose !== 0 ? ` Đang Transpose ${transpose > 0 ? "+" : ""}${transpose}: ô hợp âm hiện tên hợp âm nghe được, tên gốc ở dòng nhỏ.` : ""}</p>
    {props.mode === "section" && <div className="as-targets" role="tablist" aria-label="Section đang nhập hòa âm">
      {props.targets.length === 0 && <span className="as-empty">Cấu trúc bài chưa có đoạn dùng hợp âm.</span>}
      {props.targets.map(target => <button key={target.id} type="button" role="tab" aria-selected={props.target === target.id} onClick={() => props.onTarget(target.id)}>{target.label}</button>)}
      {props.target && props.onCopyGlobal && <button type="button" className="as-ghost" onClick={props.onCopyGlobal}>Copy Global Chords → Section này</button>}
    </div>}
    {!props.hasHarmony ? <p className="as-empty">Cấu trúc bài hiện chỉ có đoạn trống (Intro). Thêm Main để nhập hợp âm.</p> : props.mode === "section" && !props.target ? null : <>
      <ol className="as-bars" aria-label="Các ô hợp âm">
        {bars.map((bar, barIndex) => {
          const chords = sortedChords(bar);
          const beyond = props.sectionBars !== undefined && barIndex >= props.sectionBars;
          return <li key={barIndex} className={`as-bar${props.activeBar === barIndex ? " is-playing" : ""}${beyond ? " is-beyond" : ""}`} data-bar={barIndex + 1}
            aria-current={props.activeBar === barIndex ? "true" : undefined}>
            <div className="as-bar-head">
              <span>Ô {barIndex + 1}</span>
              <span className="as-bar-tools">
                <button type="button" aria-label={`Thêm hợp âm vào ô ${barIndex + 1}`} title="Thêm hợp âm trong ô" disabled={bar.chords.length >= units} onClick={() => addChord(barIndex)}>＋♪</button>
                <button type="button" aria-label={`Nhân bản ô ${barIndex + 1}`} title="Nhân bản ô" onClick={() => duplicateBar(barIndex)}>⧉</button>
                <button type="button" aria-label={`Xóa ô ${barIndex + 1}`} title="Xóa ô" disabled={bars.length <= 1} onClick={() => deleteBar(barIndex)}>✕</button>
              </span>
            </div>
            <div className="as-bar-body" style={{ gridTemplateColumns: `repeat(${units}, minmax(0, 1fr))` }}>
              {chords.length === 0 && <span className="as-hold" style={{ gridColumn: `1 / span ${units}` }}>giữ hợp âm trước</span>}
              {chords.map((chord, index) => {
                const next = chords[index + 1]?.position ?? units + 1;
                const isSelected = selected?.bar === barIndex && selected.index === index;
                const invalid = !!chordError(chord.symbol);
                const heard = heardSymbol(chord.symbol, transpose);
                return <button key={`${chord.position}-${index}`} type="button" className={`as-chord${isSelected ? " is-selected" : ""}${invalid ? " is-invalid" : ""}${props.activeBar === barIndex && props.activeChord === heard ? " is-sounding" : ""}`}
                  style={{ gridColumn: `${chord.position} / ${next}` }} aria-pressed={isSelected}
                  aria-label={`Ô ${barIndex + 1}, vị trí ${chord.position}: ${heard}`} onClick={() => setSelected(isSelected ? undefined : { bar: barIndex, index })}>
                  <b>{heard}</b>{transpose !== 0 && <small>{chord.symbol}</small>}{chord.position !== 1 && <i>@{chord.position}</i>}
                </button>;
              })}
            </div>
          </li>;
        })}
        <li className="as-bar as-bar-add"><button type="button" data-testid="add-bar" disabled={bars.length >= maxBarsInProgression} onClick={() => addBar()}>＋ Thêm ô</button></li>
      </ol>
      {current && selected && parts && <div className="as-chord-form" data-testid="chord-form" role="group" aria-label={`Sửa hợp âm ô ${selected.bar + 1}`}>
        <strong>Ô {selected.bar + 1}</strong>
        <label>Nốt gốc<select aria-label="Nốt gốc" value={parts.root} onChange={event => editChord({ symbol: joinChord({ ...parts, root: event.target.value }) })}>
          {roots.map(root => <option key={root} value={root}>{root}</option>)}</select></label>
        <label>Loại hợp âm<select aria-label="Loại hợp âm" value={knownSuffix ? parts.suffix : "__custom"} onChange={event => { if (event.target.value !== "__custom") editChord({ symbol: joinChord({ ...parts, suffix: event.target.value }) }); }}>
          {chordKinds.map(kind => <option key={kind.suffix} value={kind.suffix}>{kind.label}</option>)}
          {!knownSuffix && <option value="__custom">Khác: {parts.suffix}</option>}</select></label>
        <label>Bass (hợp âm chéo)<select aria-label="Nốt bass" value={parts.bass} onChange={event => editChord({ symbol: joinChord({ ...parts, bass: event.target.value }) })}>
          <option value="">— (như nốt gốc)</option>{roots.map(root => <option key={root} value={root}>/{root}</option>)}</select></label>
        <label>Vị trí<select aria-label="Vị trí trong ô" value={current.position} onChange={event => editChord({ position: Number(event.target.value) })}>
          {Array.from({ length: units }, (_, i) => i + 1).map(position => <option key={position} value={position}
            disabled={position !== current.position && bars[selected.bar].chords.some(chord => chord.position === position)}>{position}</option>)}</select></label>
        <label>Ký hiệu<input aria-label="Ký hiệu hợp âm" value={current.symbol} spellCheck={false} onChange={event => editChord({ symbol: event.target.value.trim() })} /></label>
        <button type="button" className="as-danger" aria-label="Xóa hợp âm này" onClick={removeChord}>Xóa hợp âm</button>
        {chordError(current.symbol) && <p className="as-error" role="alert">{chordError(current.symbol)}</p>}
      </div>}
      <div className="as-quick">
        {quick === undefined
          ? <button type="button" className="as-ghost" data-testid="quick-open" onClick={() => setQuick(barsToText(bars))}>Nhập nhanh bằng chữ…</button>
          : <>
            <label>Nhập nhanh (tùy chọn) — ngăn ô bằng “|”, nhiều hợp âm trong ô cách nhau dấu phẩy, “@3” là vị trí, “%” giữ hợp âm trước:
              <textarea aria-label="Nhập nhanh hợp âm" data-testid="quick-text" rows={2} spellCheck={false} value={quick} onChange={event => setQuick(event.target.value)} /></label>
            <div className="as-row">
              <button type="button" className="as-primary" data-testid="quick-apply" onClick={applyQuick}>Áp dụng</button>
              <button type="button" className="as-ghost" onClick={() => { setQuick(undefined); setQuickError(""); }}>Hủy</button>
            </div>
            {quickError && <p className="as-error" role="alert" data-testid="quick-error">{quickError}</p>}
          </>}
      </div>
      {issues.length > 0 && <ul className="as-issues" role="alert" data-testid="harmony-issues">{issues.slice(0, 4).map(issue => <li key={issue}>{issue}</li>)}</ul>}
    </>}
  </div>;
}
