import type { PlayerPhase } from "../player";
import { formatTime, tempoRange, type LoopMode } from "./project";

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
}

const phaseText: Readonly<Record<PlayerPhase, string>> = { stopped: "Dừng", loading: "Đang nạp âm sắc…", playing: "Đang phát", paused: "Tạm dừng" };

/** Fixed at the bottom on every screen size: Play/Stop and where the music is stay reachable. */
export function TransportBar(props: TransportBarProps) {
  const busy = props.phase === "playing" || props.phase === "loading";
  return <footer className="as-transport" aria-label="Điều khiển phát" data-testid="studio-transport">
    <input className="as-seek" type="range" min={0} max={1000} step={1} value={Math.round(props.progress * 1000)} aria-label="Vị trí trong bài"
      disabled={!props.canPlay} onChange={event => props.onSeek(Number(event.target.value) / 1000)} />
    <div className="as-transport-row">
      <div className="as-buttons">
        {busy
          ? <button type="button" className="as-play" data-testid="pause" aria-label="Tạm dừng" onClick={props.onPause}>❚❚</button>
          : <button type="button" className="as-play" data-testid="play" aria-label="Phát" disabled={!props.canPlay} title={props.reason} onClick={props.onPlay}>▶</button>}
        <button type="button" className="as-stop" data-testid="stop" aria-label="Dừng" disabled={props.phase === "stopped" && props.progress === 0} onClick={props.onStop}>■</button>
      </div>
      <div className="as-readout" role="status" aria-live="off" data-testid="now-playing">
        <span className="as-now-chord" data-testid="now-chord">{props.countingIn ? "Đếm…" : props.chord ?? "—"}</span>
        <span className="as-now-meta">
          <b data-testid="now-section">{props.section ?? "—"}</b>
          <small data-testid="now-position">{props.bar ? `Ô ${props.bar} · phách ${props.beat}` : phaseText[props.phase]}</small>
        </span>
        <span className="as-now-time" data-testid="now-time">{formatTime(props.seconds)}<small> / {props.totalSeconds !== undefined ? formatTime(props.totalSeconds) : "–:––"}</small></span>
      </div>
      <div className="as-controls">
        <fieldset className="as-settings" disabled={!props.hasProject}>
        <label className="as-loop"><span>Lặp</span><select aria-label="Chế độ lặp" data-testid="loop-mode" value={props.loop} onChange={event => props.onLoop(event.target.value as LoopMode)}>
          <option value="off">Tắt</option><option value="song">Cả bài</option>
          <option value="section" disabled={!props.loopSectionLabel}>{props.loopSectionLabel ? `Đoạn: ${props.loopSectionLabel}` : "Đoạn đang chọn"}</option></select></label>
        <div className="as-tempo" role="group" aria-label="Tempo">
          <button type="button" aria-label="Giảm tempo" onClick={() => props.onTempo(Math.max(tempoRange[0], props.tempo - 1))}>−</button>
          <input type="number" min={tempoRange[0]} max={tempoRange[1]} aria-label="Tempo (BPM)" data-testid="tempo" value={props.hasProject ? props.tempo : ""} placeholder="—"
            onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= tempoRange[0] && value <= tempoRange[1]) props.onTempo(value); }} />
          <button type="button" aria-label="Tăng tempo" onClick={() => props.onTempo(Math.min(tempoRange[1], props.tempo + 1))}>+</button>
          <span>BPM</span>
        </div>
        <button type="button" className="as-toggle" aria-pressed={props.metronome} data-testid="metronome" onClick={() => props.onMetronome(!props.metronome)}>Metronome</button>
        <label className="as-loop"><span>Đếm vào</span><select aria-label="Đếm vào" data-testid="count-in" value={props.countIn} onChange={event => props.onCountIn(Number(event.target.value) as 0 | 1 | 2)}>
          <option value={0}>Không</option><option value={1}>1 ô</option><option value={2}>2 ô</option></select></label>
        </fieldset>
      </div>
    </div>
    {props.reason && !props.canPlay && <p className="as-transport-note" data-testid="play-blocked">{props.reason}</p>}
  </footer>;
}
