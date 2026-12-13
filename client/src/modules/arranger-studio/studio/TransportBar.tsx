import type { ReactNode } from "react";
import type { PlayerPhase } from "../player";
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
    readonly recMidi: RecordButton;
    readonly recAudio: RecordButton;
    readonly onExport: () => void;
  };
}

export type RecordStatus = "offline" | "ready" | "recording" | "has-take";

export interface RecordButton {
  readonly kind: "midi" | "audio";
  /** Chưa kết nối thiết bị · Sẵn sàng thu · Đang thu · Đã có bản thu. */
  readonly status: RecordStatus;
  /** Real elapsed recording time, shown next to REC while recording. */
  readonly elapsed?: string;
  /** What the button does now and why it may not (the tooltip body). */
  readonly note: string;
  readonly disabled: boolean;
  /** Why the button is disabled (shown by the tooltip). */
  readonly off?: string;
  readonly onClick: () => void;
  /** Opens the panel that holds the take: listen, nudge, delete, record again. */
  readonly onShowTake?: () => void;
}

const phaseText: Readonly<Record<PlayerPhase, string>> = { stopped: "Stopped", loading: "Loading…", playing: "Playing", paused: "Paused" };
const statusText: Readonly<Record<RecordStatus, string>> = { offline: "Chưa kết nối", ready: "Sẵn sàng thu", recording: "Đang thu", "has-take": "Đã có bản thu" };

/** Fixed at the bottom on every screen size: Play/Stop and where the music is stay reachable. Groups: Play · Chord/Position/Time · Tempo · Transpose · Loop/Metro/Count-in · Rec · Export. */
export function TransportBar(props: TransportBarProps) {
  const busy = props.phase === "playing" || props.phase === "loading";
  const ws = props.workstation;
  const shownChord = props.countingIn ? "Count-in" : props.chord ?? (props.hasProject ? "No chord" : "No project");
  return <footer className="as-transport" aria-label="Điều khiển phát" data-testid="studio-transport" data-phase={props.phase}>
    <input className="as-seek" type="range" min={0} max={1000} step={1} value={Math.round(props.progress * 1000)} aria-label="Vị trí trong bài" data-tip="Seek" data-tip-body="Kéo để chuyển đến vị trí khác trong bài."
      disabled={!props.canPlay} onChange={event => props.onSeek(Number(event.target.value) / 1000)} />
    <div className="as-transport-row">
      <div className="as-buttons as-tgroup" role="group" aria-label="Play, Pause, Stop">
        <button type="button" className={`as-play${props.phase === "playing" ? " is-on" : ""}`} data-testid="play" aria-label="Phát" disabled={busy || !props.canPlay} data-tip-off={props.reason} onClick={props.onPlay}>▶</button>
        <button type="button" className="as-pause" data-testid="pause" aria-label="Tạm dừng" disabled={!busy} onClick={props.onPause}>❚❚</button>
        <button type="button" className="as-stop" data-testid="stop" aria-label="Dừng" disabled={props.phase === "stopped" && props.progress === 0} onClick={props.onStop}>■</button>
      </div>
      <div className="as-readout" role="status" aria-live="off" data-testid="now-playing">
        <div className="as-lcd as-lcd-chord"><span className="as-tlabel">Chord</span>
          <b className="as-now-chord" data-testid="now-chord" data-idle={props.idleReadout || undefined} data-long={shownChord.length > 6 || undefined}>{shownChord}</b>
          <small className="as-now-section" data-testid="now-section">{props.section ?? (props.hasProject ? "Section" : "")}</small></div>
        <div className="as-lcd as-lcd-pos"><span className="as-tlabel">Position</span>
          <b className="as-now-pos" data-testid="now-position" data-idle={props.idleReadout || undefined}>{props.bar ? `Bar ${props.bar} : Beat ${props.beat}` : phaseText[props.phase]}</b>
          <small>Bar : Beat</small></div>
        <div className="as-lcd as-lcd-time"><span className="as-tlabel">Time</span>
          <b className="as-now-time" data-testid="now-time">{formatTime(props.seconds)}<small> / {props.totalSeconds !== undefined ? formatTime(props.totalSeconds) : "0:00"}</small></b>
          <small>{props.phase === "playing" ? "Playing" : props.phase === "paused" ? "Paused" : props.phase === "loading" ? "Loading" : "Stopped"}</small></div>
      </div>
      <div className="as-controls">
        <fieldset className="as-settings" disabled={!props.hasProject}>
          <div className="as-tgroup as-tg-tempo"><span className="as-tlabel">Tempo</span>
            <div className="as-tempo" role="group" aria-label="Tempo">
              <button type="button" aria-label="Giảm tempo" onClick={() => props.onTempo(Math.max(tempoRange[0], props.tempo - 1))}>−</button>
              <input type="number" min={tempoRange[0]} max={tempoRange[1]} aria-label="Tempo (BPM)" data-testid="tempo" value={props.hasProject ? props.tempo : ""} placeholder="BPM"
                onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= tempoRange[0] && value <= tempoRange[1]) props.onTempo(value); }} />
              <button type="button" aria-label="Tăng tempo" onClick={() => props.onTempo(Math.min(tempoRange[1], props.tempo + 1))}>+</button>
              <span>BPM</span>
            </div></div>
          {ws && <div className="as-tgroup as-tg-transpose"><span className="as-tlabel">Transpose</span>
            <div className="as-tempo as-tr-transpose" role="group" aria-label="Transpose" data-tip="Transpose" data-tip-body="Dịch giọng cả bài theo nửa cung (bán cung). Tiếng trống không đổi.">
              <button type="button" aria-label="Hạ nửa cung" disabled={ws.transpose <= transposeRange[0]} onClick={() => ws.onTranspose(ws.transpose - 1)}>−</button>
              <output data-testid="transpose-value" aria-label="Giọng hiện tại của bài">{ws.transpose > 0 ? `+${ws.transpose}` : ws.transpose}</output>
              <button type="button" aria-label="Nâng nửa cung" disabled={ws.transpose >= transposeRange[1]} onClick={() => ws.onTranspose(ws.transpose + 1)}>+</button>
              <span>st</span>
            </div></div>}
          <div className="as-tgroup as-tg-play"><span className="as-tlabel">Loop</span>
            <select aria-label="Chế độ lặp" data-testid="loop-mode" value={props.loop} onChange={event => props.onLoop(event.target.value as LoopMode)}>
              <option value="off">Off</option><option value="song">Cả bài</option>
              <option value="section" disabled={!props.loopSectionLabel}>{props.loopSectionLabel ? `Section: ${props.loopSectionLabel}` : "Section đang chọn"}</option></select></div>
          <div className="as-tgroup as-tg-metro"><span className="as-tlabel">Metronome</span>
            <button type="button" className="as-toggle" aria-pressed={props.metronome} data-testid="metronome" onClick={() => props.onMetronome(!props.metronome)}>{props.metronome ? "On" : "Off"}</button></div>
          <div className="as-tgroup as-tg-count"><span className="as-tlabel">Count-in</span>
            <select aria-label="Đếm vào" data-testid="count-in" value={props.countIn} onChange={event => props.onCountIn(Number(event.target.value) as 0 | 1 | 2)}>
              <option value={0}>Off</option><option value={1}>1 bar</option><option value={2}>2 bars</option></select></div>
        </fieldset>
        {ws && <fieldset className="as-settings as-ws-controls" disabled={!props.hasProject}>
          <div className="as-tgroup as-tg-rec"><span className="as-tlabel">Recording</span>
            <div className="as-rec-pair">
              <RecButton data={ws.recMidi} testId="transport-rec-midi" label="REC MIDI" icon={<KeyboardIcon />} />
              <RecButton data={ws.recAudio} testId="transport-rec-audio" label="REC AUDIO" icon={<MicIcon />} />
            </div></div>
          <div className="as-tgroup as-tg-export"><span className="as-tlabel">Export</span>
            <button type="button" data-testid="transport-export" aria-label="Xuất âm thanh hoặc MIDI" onClick={ws.onExport}>⤓ Export</button></div>
        </fieldset>}
      </div>
    </div>
    {props.reason && !props.canPlay && <p className="as-transport-note" data-testid="play-blocked">{props.reason}</p>}
  </footer>;
}

function RecButton({ data, testId, label, icon }: { readonly data: RecordButton; readonly testId: string; readonly label: string; readonly icon: ReactNode }) {
  const recording = data.status === "recording";
  return <span className={`as-rec-wrap is-${data.status}`} data-status={data.status}>
    <button type="button" className={`as-rec${recording ? " is-on" : ""}`} data-testid={testId} aria-pressed={recording} aria-label={label} disabled={data.disabled}
      data-tip={recording ? `Stop ${label}` : label} data-tip-body={recording ? "Dừng thu và giữ lại bản thu." : data.note} data-tip-off={data.off} onClick={data.onClick}>
      <span className="as-rec-dot" aria-hidden="true">●</span>{icon}<b>{label}</b>
      {recording && <span className="as-rec-live" data-testid={`${testId}-live`}><i>REC</i><time>{data.elapsed ?? "0:00"}</time></span>}
    </button>
    {data.status === "has-take" && data.onShowTake
      ? <button type="button" className="as-rec-state as-ghost" data-testid={`${testId}-take`} data-tip="Take" data-tip-body="Mở phần chứa bản thu để nghe lại (Play), dời nhịp, xóa hoặc thu lại." onClick={data.onShowTake}>{statusText["has-take"]} ›</button>
      : <small className="as-rec-state" data-testid={`${testId}-state`}>{statusText[data.status]}</small>}
  </span>;
}

const KeyboardIcon = () => <svg className="as-rec-icon" viewBox="0 0 20 14" width="16" height="12" aria-hidden="true" focusable="false"><rect x=".75" y=".75" width="18.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M5 1v12M10 1v12M15 1v12" stroke="currentColor" strokeWidth="1.2" /><path d="M3.6 1v6.5h2.8V1M8.6 1v6.5h2.8V1M13.6 1v6.5h2.8V1" fill="currentColor" /></svg>;
const MicIcon = () => <svg className="as-rec-icon" viewBox="0 0 14 18" width="12" height="15" aria-hidden="true" focusable="false"><rect x="4.5" y=".75" width="5" height="9.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M1.5 8.5a5.5 5.5 0 0 0 11 0M7 14v3M4 17.25h6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
