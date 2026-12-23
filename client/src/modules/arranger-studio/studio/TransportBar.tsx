import { useSyncExternalStore } from "react";
import type { PlayerPhase } from "../player";
import { t, useLang } from "./i18n";
import { keyLabel } from "./key-store";
import { formatTime, tempoRange, transposeRange, type LoopMode } from "./project";

export interface TransportBarProps {
  /** Without a project the settings have nothing to change: they are shown disabled. */
  readonly hasProject: boolean;
  readonly phase: PlayerPhase;
  readonly countingIn: boolean;
  readonly canPlay: boolean;
  readonly reason?: string;
  readonly onPlay: () => void;
  readonly onPause: () => void;
  readonly onStop: () => void;
  readonly loop: LoopMode;
  readonly loopSectionLabel?: string;
  readonly onLoop: (mode: LoopMode) => void;
  /** The Style's meter (e.g. 4/4), shown read-only. */
  readonly meter?: string;
  readonly tempo: number;
  readonly onTempo: (bpm: number) => void;
  readonly metronome: boolean;
  readonly onMetronome: (on: boolean) => void;
  readonly countIn: 0 | 1 | 2;
  readonly onCountIn: (bars: 0 | 1 | 2) => void;
  readonly section?: string;
  readonly chord?: string;
  readonly bar?: number;
  readonly beat?: number;
  readonly seconds: number;
  readonly totalSeconds?: number;
  readonly progress: number;
  readonly onSeek: (fraction: number) => void;
  /** True when the readouts show the real position of a stopped song (start of the bar the cursor is on) rather than a running one. */
  readonly idleReadout?: boolean;
  /** R17B · Transpose, recording and export live in the transport. The same project state as the Harmony panel; nothing is kept here. */
  readonly workstation?: {
    readonly transpose: number;
    readonly onTranspose: (semitones: number) => void;
    /** The one Record button (Studio only). Undefined in Simple Mode: no recording tools there. */
    readonly record?: RecordButton;
    readonly onExport?: () => void;
  };
}

export type RecordStatus = "offline" | "ready" | "recording";

export interface RecordButton {
  /** No armed track · Ready to record · Recording. */
  readonly status: RecordStatus;
  /** Names of the armed tracks, shown under the button. */
  readonly armedText?: string;
  /** Real elapsed recording time, shown next to REC while recording. */
  readonly elapsed?: string;
  /** What the button does now and why it may not (the tooltip body). */
  readonly note: string;
  readonly disabled: boolean;
  /** Why the button is disabled (shown by the tooltip). */
  readonly off?: string;
  readonly onClick: () => void;
}

const phaseText = (): Readonly<Record<PlayerPhase, string>> => ({ stopped: t("Stopped"), loading: t("Loading…"), playing: t("Playing"), paused: t("Paused") });
const statusText = (): Readonly<Record<RecordStatus, string>> => ({ offline: t("No armed track"), ready: t("Ready"), recording: t("Recording") });

// R20N: Tempo and Transpose become value boxes (a popover opens the steppers) from 1279 px down, so the cluster of six left functions stays clear of the chat button at 1024 px.
const compactQuery = "(max-width: 1279px)";
function watchCompact(change: () => void) {
  const query = window.matchMedia?.(compactQuery);
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
}

/** Fixed at the bottom on every screen size: Play/Stop and where the music is stay reachable. Groups: Play · Chord/Position/Time · Tempo · Transpose · Loop/Metro/Count-in · Rec · Export. */
export function TransportBar(props: TransportBarProps) {
  const compact = useSyncExternalStore(watchCompact, () => !!window.matchMedia?.(compactQuery).matches, () => false);
  const busy = props.phase === "playing" || props.phase === "loading";
  const ws = props.workstation;
  const emptyChord=!props.countingIn && (!props.chord || props.chord==="Empty");
  const lang=useLang();
  const shownChord = emptyChord ? "—" : props.countingIn ? "Count-in" : props.chord ?? (props.hasProject ? "No chord" : "No project");
  return <footer className="as-transport" aria-label={t("Transport controls")} data-testid="studio-transport" data-phase={props.phase}>
    <input className="as-seek" type="range" min={0} max={1000} step={1} value={Math.round(props.progress * 1000)} aria-label={t("Song position")} data-tip="Seek" data-tip-body="Kéo để chuyển đến vị trí khác trong bài."
      disabled={!props.canPlay} onChange={event => props.onSeek(Number(event.target.value) / 1000)} />
    <div className="as-transport-row">
      {/* R20M (owner 19/12): the three frames stand together as ONE centred cluster on one row. R20J (owner 18/12): three frames by function. Left: tempo / key / what is playing. Middle: the buttons. Right: loop, metronome, count-in, export. */}
      <section className="as-frame as-frame-left" aria-label={t("Tempo and position")} data-testid="frame-left">
        <fieldset className="as-settings" disabled={!props.hasProject}>
          <div className="as-tgroup as-tg-tempo"><span className="as-tlabel">{t("Tempo")}</span>
            <button type="button" className="as-adjust" popoverTarget="adjust-Tempo" aria-label={t("Tempo")}>{props.tempo}</button>
            <div className="as-tempo" id="adjust-Tempo" popover={compact ? "auto" : undefined} role="group" aria-label={t("Tempo")}>
              <button type="button" aria-label={t("Tempo down")} onClick={() => props.onTempo(Math.max(tempoRange[0], props.tempo - 1))}>−</button>
              <input type="number" min={tempoRange[0]} max={tempoRange[1]} aria-label={t("Tempo (BPM)")} data-testid="tempo" value={props.hasProject ? props.tempo : ""} placeholder={t("BPM")}
                onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= tempoRange[0] && value <= tempoRange[1]) props.onTempo(value); }} />
              <button type="button" aria-label={t("Tempo up")} onClick={() => props.onTempo(Math.min(tempoRange[1], props.tempo + 1))}>+</button>
              <span>{t("BPM")}</span>
            </div></div>
          {ws && <div className="as-tgroup as-tg-transpose"><span className="as-tlabel">{t("Transpose")}</span>
            <button type="button" className="as-adjust" popoverTarget="adjust-Transpose" aria-label={t("Transpose")}>{ws.transpose}</button>
            <div className="as-tempo as-tr-transpose" id="adjust-Transpose" popover={compact ? "auto" : undefined} role="group" aria-label={t("Transpose")} data-tip="Transpose" data-tip-body="Dịch giọng cả bài theo nửa cung (bán cung). Tiếng trống không đổi.">
              <button type="button" aria-label={t("Transpose down")} disabled={ws.transpose <= transposeRange[0]} onClick={() => ws.onTranspose(ws.transpose - 1)}>−</button>
              <output data-testid="transpose-value" aria-label={t("Current Transpose")}>{ws.transpose > 0 ? `+${ws.transpose}` : ws.transpose}</output>
              <button type="button" aria-label={t("Transpose up")} disabled={ws.transpose >= transposeRange[1]} onClick={() => ws.onTranspose(ws.transpose + 1)}>+</button>
              <span>{t("st")}</span>
            </div></div>}
          {/* R20N (owner 19–21/12): the Meter is shown, never edited here: it follows the Style. */}
          <div className="as-tgroup as-tg-meter"><span className="as-tlabel">{t("Meter")}</span>
            <output className="as-vbox" data-testid="meter-display" aria-label={t("Meter")}>{props.meter ?? "—"}</output></div>
        </fieldset>
      <div className="as-readout" role="status" aria-live="off" data-testid="now-playing">
        <div className="as-tgroup as-lcd as-lcd-chord"><span className="as-tlabel">{t("Chord")}</span>
          <b className="as-vbox as-now-chord" data-testid="now-chord" aria-label={emptyChord?(lang==="vi"?"Không có hợp âm":"No chord"):undefined} data-idle={props.idleReadout || undefined} data-long={shownChord.length > 6 || undefined} data-size={shownChord.length > 9 ? "xs" : shownChord.length > 6 ? "s" : undefined}>{shownChord}</b>
          <small className="as-sr" data-testid="now-section">{props.section ?? (props.hasProject ? "Section" : "")}</small></div>
        <div className="as-tgroup as-lcd as-lcd-pos"><span className="as-tlabel" data-compact={`${t("Bar")} · ${t("Beat")}`}>{t("Position")}</span>
          {/* R20N1: full text from 1024 px; below that the compact "bar · beat" pair is drawn from data-compact (CSS, silent for screen readers) and the label reads "Bar · Beat". */}
          <b className="as-vbox as-now-pos" data-testid="now-position" data-idle={props.idleReadout || undefined} data-compact={props.bar ? `${props.bar} · ${props.beat ?? 1}` : undefined}>{props.bar ? t("Bar {bar} : Beat {beat}", { bar: props.bar ?? 0, beat: props.beat ?? 1 }) : phaseText()[props.phase]}</b></div>
        <div className="as-tgroup as-lcd as-lcd-time"><span className="as-tlabel">{t("Time")}</span>
          <b className="as-vbox as-now-time" data-testid="now-time">{formatTime(props.seconds)}<small> / {props.totalSeconds !== undefined ? formatTime(props.totalSeconds) : "0:00"}</small></b></div>
      </div>
      </section>
      <section className="as-frame as-frame-mid" aria-label={t("Play, Pause, Stop, Record")} data-testid="frame-mid">
      <div className="as-buttons as-tgroup" role="group" aria-label={t("Play, Pause, Stop")}>
        <button type="button" className={`as-play${props.phase === "playing" ? " is-on" : ""}`} data-testid="play" data-tip-always="true" data-tip={t("Play / Pause")} data-tip-body={t("Plays the song from the current position.")} data-tip-keys={keyLabel("play") || undefined} aria-label={t("Play")} disabled={busy || !props.canPlay} data-tip-off={props.reason} onClick={props.onPlay}>▶</button>
        <button type="button" className="as-pause" data-testid="pause" data-tip-always="true" data-tip={t("Pause")} data-tip-body={t("Pauses here. Press Play to continue from the same place.")} data-tip-keys={keyLabel("play") || undefined} data-tip-off={t("Nothing is playing.")} aria-label={t("Pause")} disabled={!busy} onClick={props.onPause}>❚❚</button>
        <button type="button" className="as-stop" data-testid="stop" data-tip-always="true" data-tip={t("Stop, return to start")} data-tip-body={t("Stops and returns to the start of the song.")} data-tip-keys={keyLabel("stop") || undefined} data-tip-off={t("Already stopped at the start.")} aria-label={t("Stop")} disabled={props.phase === "stopped" && props.progress === 0} onClick={props.onStop}>■</button>
      </div>
        {ws && ws.record && <fieldset className="as-settings as-ws-controls" disabled={!props.hasProject}>
          {ws.record && <div className="as-tgroup as-tg-rec">
            <div className="as-rec-pair"><RecButton data={ws.record} testId="record" label={t("Record")} /></div></div>}
        </fieldset>}
      </section>
      <section className="as-frame as-frame-right" aria-label={ws?.onExport ? t("Loop, Metronome, Count-in, Export") : t("Loop")} data-testid="frame-right">
        <fieldset className="as-settings" disabled={!props.hasProject}>
          <div className="as-tgroup as-tg-play"><span className="as-tlabel">{t("Loop")}</span>
            <select aria-label={t("Loop mode")} data-testid="loop-mode" data-tip-keys={keyLabel("loop") || undefined} value={props.loop} onChange={event => props.onLoop(event.target.value as LoopMode)}>
              <option value="off">{t("Off")}</option><option value="song">{t("Song")}</option>
              <option value="section" disabled={!props.loopSectionLabel}>{props.loopSectionLabel ?? t("Selected Section")}</option></select></div>
          <div className="as-tgroup as-tg-metro"><span className="as-tlabel">{t("Metronome")}</span>
            <button type="button" className="as-toggle" aria-pressed={props.metronome} data-testid="metronome" data-tip-keys={keyLabel("metronome") || undefined} onClick={() => props.onMetronome(!props.metronome)}>{props.metronome ? t("On") : t("Off")}</button></div>
          <div className="as-tgroup as-tg-count"><span className="as-tlabel">{t("Count-in")}</span>
            <select aria-label={t("Count-in")} data-testid="count-in" value={props.countIn} onChange={event => props.onCountIn(Number(event.target.value) as 0 | 1 | 2)}>
              <option value={0}>{t("Off")}</option><option value={1}>{compact && lang==="vi" ? "1 ô" : t("1 bar")}</option><option value={2}>{compact && lang==="vi" ? "2 ô" : t("2 bars")}</option></select></div>
        </fieldset>
        {ws?.onExport && <fieldset className="as-settings as-ws-controls" disabled={!props.hasProject}>
          <div className="as-tgroup as-tg-export"><span className="as-tlabel">{t("Export")}</span>
            <button type="button" data-testid="transport-export" data-tip-always="true" data-tip={t("Export")} data-tip-body={t("Opens the dialog to export audio (WAV / MP3), MIDI or the project file.")} data-tip-off={t("Load a Style first.")} aria-label={t("Export audio or MIDI")} onClick={ws.onExport}><span aria-hidden="true">⤓</span></button></div>
        </fieldset>}
      </section>
    </div>
    {props.reason && !props.canPlay && <p className="as-transport-note" data-testid="play-blocked">{props.reason}</p>}
  </footer>;
}

function RecButton({ data, testId, label }: { readonly data: RecordButton; readonly testId: string; readonly label: string }) {
  const recording = data.status === "recording";
  return <span className={`as-rec-wrap is-${data.status}`} data-status={data.status}>
    <button type="button" className={`as-rec${recording ? " is-on" : ""}`} data-testid={testId} data-tip-keys={keyLabel("record") || undefined} aria-pressed={recording} aria-label={label} disabled={data.disabled}
      data-tip-always="true" data-tip={recording ? t("Stop Recording") : label} data-tip-body={recording ? t("Stops recording and keeps the new clip.") : data.note} data-tip-off={data.off} onClick={data.onClick}>
      <span className="as-rec-dot" aria-hidden="true">●</span>
      {recording && <span className="as-rec-live" data-testid="record-live"><i>{t("REC")}</i><time>{data.elapsed ?? "0:00"}</time></span>}
    </button>
    <small className="as-rec-state" data-testid="record-state" data-status={data.status}>{recording || !data.armedText ? statusText()[data.status] : data.armedText}</small>
  </span>;
}
