import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { t, useLang } from "./i18n";
import { coreInstrumentCatalog } from "../core-sound-library";
import { latencyRangeMs } from "./performance";
import { maxMainBars, maxRepeat, type SectionCapability, type TimelineEntry } from "./project";
import type { useMidiInputs } from "./use-midi";

/** A small window opened right where the person clicked: below the click when there is room, above otherwise, always inside the Studio. */
export function Popover({ anchor, onClose, label, className, testId, children, width }: {
  readonly anchor: { readonly left: number; readonly top: number; readonly bottom: number };
  readonly onClose: () => void; readonly label: string; readonly className: string; readonly testId: string; readonly children: ReactNode; readonly width?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number }>({ left: anchor.left, top: anchor.bottom + 6 });
  const host = globalThis.document.querySelector<HTMLElement>(".arranger-studio");
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || !host) return;
    const area = host.getBoundingClientRect();
    const left = Math.max(area.left + 6, Math.min(anchor.left, area.right - element.offsetWidth - 6));
    const below = anchor.bottom + 6;
    const top = below + element.offsetHeight > window.innerHeight - 8 ? Math.max(8, anchor.top - element.offsetHeight - 6) : below;
    setPlace(old => old.left === left && old.top === top ? old : { left, top });
  });
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) onClose(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } };
    globalThis.document.addEventListener("pointerdown", outside, true);
    globalThis.document.addEventListener("keydown", key, true);
    return () => { globalThis.document.removeEventListener("pointerdown", outside, true); globalThis.document.removeEventListener("keydown", key, true); };
  }, [onClose]);
  if (!host) return null;
  return createPortal(<div ref={box} className={`as-popover ${className}`} role="dialog" aria-label={label} data-testid={testId} style={{ left: place.left, top: place.top, ...(width ? { width } : {}) }}>{children}</div>, host);
}

/** Click on a Section of the Arranger Track: its length, repeats, copy and removal, right there. Intro, Fill and Outro keep the length the Style gives them. */
export function SectionPopup({ entry, capability, anchor, onChange, onDuplicate, onDelete, onClose }: {
  readonly entry: TimelineEntry; readonly capability?: SectionCapability; readonly anchor: DOMRect;
  readonly onChange: (patch: { bars?: number; repeat?: number }) => void; readonly onDuplicate: () => void; readonly onDelete: () => void; readonly onClose: () => void;
}) {
  useLang();
  const { section } = entry;
  const passBars = capability?.flexible ? section.bars ?? capability.patternBars : capability?.patternBars ?? Math.max(1, entry.bars / section.repeat);
  return <Popover anchor={anchor} onClose={onClose} label={t("Edit {name}", { name: entry.label })} className="as-sectionpop" testId="section-popup">
    <header className="as-chordpop-head"><b data-testid="section-popup-title">{entry.label}</b>
      <span className="as-chordpop-scope">{t("bars {from}–{to}", { from: entry.startBar, to: entry.endBar })}</span>
      <button type="button" className="as-ghost as-chordpop-close" aria-label={t("Close")} onClick={onClose}>✕</button></header>
    {!entry.available && <p className="as-error" role="alert">{t("This Style has no {name}.", { name: entry.label })}</p>}
    <div className="as-chordpop-form">
      {capability?.flexible
        ? <label>{t("Bars")}<input type="number" min={1} max={maxMainBars} aria-label={t("Bars of {name}", { name: entry.label })} data-testid="section-bars" value={passBars}
          onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= 1 && value <= maxMainBars) onChange({ bars: value }); }} /></label>
        : <p className="as-hint" data-testid="section-fixed">{t("{name} lasts {n} bar(s), as the Style plays it.", { name: entry.label, n: passBars })}</p>}
      <label>{t("Repeat")}<select aria-label={t("Repeat {name}", { name: entry.label })} data-testid="section-repeat" value={section.repeat} onChange={event => onChange({ repeat: Number(event.target.value) })}>
        {Array.from({ length: maxRepeat }, (_, i) => i + 1).map(count => <option key={count} value={count}>×{count}</option>)}</select></label>
    </div>
    <p className="as-hint" data-testid="section-total">{t("Plays {n} bars in the song.", { n: entry.bars })}</p>
    <div className="as-chordpop-tools">
      <button type="button" data-testid="section-duplicate" onClick={() => { onDuplicate(); onClose(); }}>{t("Duplicate")}</button>
      <button type="button" className="as-danger" data-testid="section-delete" onClick={() => { onDelete(); onClose(); }}>{t("Delete")}</button>
    </div>
  </Popover>;
}

const familyNames: Readonly<Record<string, string>> = {
  piano: "Piano", "electric-piano": "Electric Piano", organ: "Organ", "electric-guitar": "Electric Guitar", "acoustic-guitar": "Acoustic Guitar", bass: "Bass",
  strings: "Strings", brass: "Brass", woodwind: "Woodwind", synth: "Synth", percussion: "Percussion", pad: "Pads", lead: "Lead", mallet: "Mallet",
};
const familyName = (family: string) => familyNames[family] ?? family.replace(/-/g, " ").replace(/^./, letter => letter.toUpperCase());

/** Click on the sound name of a MIDI track: search, groups of instruments, listen, choose. Only the 126-sound library that already exists. */
export function SoundSelector({ anchor, current, canListen, listenOff, onChoose, onListen, onClose }: {
  readonly anchor: DOMRect; readonly current?: string; readonly canListen: boolean; readonly listenOff?: string;
  readonly onChoose: (id: string) => void; readonly onListen: (id: string) => void; readonly onClose: () => void;
}) {
  useLang();
  const sounds = useMemo(() => coreInstrumentCatalog.filter(item => item.kind === "pitched").map(item => ({ id: item.id, name: item.displayName, family: item.family })), []);
  const families = useMemo(() => [...new Set(sounds.map(sound => sound.family))], [sounds]);
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<string>("all");
  const shown = sounds.filter(sound => (family === "all" || sound.family === family) && (!query.trim() || `${sound.name} ${familyName(sound.family)}`.toLowerCase().includes(query.trim().toLowerCase())));
  const listed = useRef<HTMLUListElement>(null);
  useEffect(() => { listed.current?.querySelector<HTMLElement>(".is-current")?.scrollIntoView({ block: "nearest" }); }, []);
  return <Popover anchor={anchor} onClose={onClose} label={t("Choose a sound")} className="as-soundpop" testId="sound-selector" width={340}>
    <header className="as-chordpop-head"><b>{t("Sound")}</b>
      <span className="as-chordpop-scope" data-testid="sound-current">{t("Now: {name}", { name: sounds.find(sound => sound.id === current)?.name ?? current ?? "" })}</span>
      <button type="button" className="as-ghost as-chordpop-close" aria-label={t("Close")} onClick={onClose}>✕</button></header>
    <input type="search" className="as-sound-search" autoFocus placeholder={t("Search sounds…")} aria-label={t("Search sounds")} data-testid="sound-search" value={query} onChange={event => setQuery(event.target.value)} />
    <div className="as-sound-families" role="tablist" aria-label={t("Instrument groups")}>
      <button type="button" role="tab" aria-selected={family === "all"} onClick={() => setFamily("all")}>{t("All")}</button>
      {families.map(item => <button key={item} type="button" role="tab" aria-selected={family === item} data-testid={`sound-family-${item}`} onClick={() => setFamily(item)}>{familyName(item)}</button>)}
    </div>
    <ul className="as-sound-list" ref={listed} aria-label={t("Sounds")} data-testid="sound-list">
      {shown.map(sound => <li key={sound.id} className={sound.id === current ? "is-current" : ""}>
        <button type="button" className="as-sound-pick" data-testid={`sound-${sound.id}`} aria-pressed={sound.id === current} onClick={() => onChoose(sound.id)}><b>{sound.name}</b><small>{familyName(sound.family)}</small></button>
        <button type="button" className="as-ghost as-sound-listen" aria-label={t("Listen to {name}", { name: sound.name })} data-testid={`sound-listen-${sound.id}`} disabled={!canListen}
          data-tip="Listen" data-tip-body={t("Plays a short chord with this sound.")} data-tip-off={listenOff} onClick={() => onListen(sound.id)}>▶</button>
      </li>)}
      {shown.length === 0 && <li className="as-empty">{t("No sound matches.")}</li>}
    </ul>
  </Popover>;
}

/** Tools ▸ MIDI Settings: the one MIDI keyboard shared by every MIDI track (connect, choose the input, correct the delay). */
export function MidiSettingsDialog({ midi, offsetMs, onOffset, recording, onClose }: {
  readonly midi: ReturnType<typeof useMidiInputs>; readonly offsetMs: number; readonly onOffset: (ms: number) => void; readonly recording: boolean; readonly onClose: () => void;
}) {
  useLang();
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } };
    globalThis.document.addEventListener("keydown", key, true);
    return () => globalThis.document.removeEventListener("keydown", key, true);
  }, [onClose]);
  return <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-midi-title" data-testid="midi-settings">
    <div className="as-dialog-card">
      <div className="as-panel-head"><h2 id="as-midi-title">{t("MIDI Settings")}</h2><button type="button" className="as-ghost" aria-label={t("Close")} data-testid="midi-settings-close" onClick={onClose}>✕</button></div>
      <p className="as-hint">{t("One MIDI keyboard serves every MIDI track. Arm a MIDI track and press Record to play into it.")}</p>
      <p className="as-hint" data-testid="midi-status" data-status={midi.status}>{t("Status")}: <b>{midi.status === "ready" ? (midi.inputId ? t("Connected") : t("Allowed, no keyboard found")) : midi.status === "denied" ? t("Blocked") : midi.status === "unsupported" ? t("Not supported by this browser") : midi.status === "asking" ? t("Asking permission…") : t("Not connected")}</b></p>
      {midi.status === "unsupported" ? <p className="as-warn" data-testid="midi-unsupported">{t("This browser has no Web MIDI. Use Chrome or Edge on a computer to record from a MIDI keyboard. Recorded clips still play and export.")}</p>
        : midi.status !== "ready" ? <div className="as-row"><button type="button" className="as-primary" data-testid="midi-connect" disabled={midi.status === "asking"} onClick={() => void midi.connect()}>{midi.status === "asking" ? t("Asking permission…") : t("Connect MIDI keyboard")}</button>
          {midi.status === "denied" && <span className="as-error" role="alert" data-testid="midi-denied">{t("The browser blocked MIDI{detail}. Allow MIDI for this page, then try again.", { detail: midi.error ? ` (${midi.error})` : "" })}</span>}</div>
          : <>
            <label className="as-quick-target">{t("MIDI input")}{midi.inputs.length
              ? <select aria-label={t("MIDI input")} data-testid="midi-input" value={midi.inputId} disabled={recording} onChange={event => midi.setInputId(event.target.value)}>
                {midi.inputs.map(input => <option key={input.id} value={input.id}>{input.name}</option>)}</select>
              : <span className="as-warn" data-testid="midi-none">{t("No MIDI keyboard found. Plug one in and wait a moment.")}</span>}</label>
            <label className="as-quick-target">{t("Record offset (ms)")}<input type="number" aria-label={t("MIDI record offset (ms)")} data-testid="midi-latency" min={latencyRangeMs[0]} max={latencyRangeMs[1]} step={1} value={offsetMs}
              onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= latencyRangeMs[0] && value <= latencyRangeMs[1]) onOffset(value); }} /></label>
          </>}
      <div className="as-row"><button type="button" className="as-ghost" onClick={onClose}>{t("Close")}</button></div>
    </div>
  </div>;
}
