import type { PlayerPhase } from "../player";

export interface TransportDockProps {
  readonly phase: PlayerPhase;
  /** What Play will start, for example "Main A". */
  readonly sectionLabel?: string;
  readonly canPlay: boolean;
  readonly onPlay: () => void;
  readonly onStop: () => void;
  readonly onRestart: () => void;
  readonly repeat: boolean;
  readonly onRepeat: (value: boolean) => void;
  readonly tempo?: number;
  readonly onTempo: (value: number) => void;
  /** Chord, bar and position, already formatted. */
  readonly position?: string;
  /** 0 to 1 */
  readonly progress: number;
  readonly label?: string;
}

const phaseText: Readonly<Record<PlayerPhase, string>> = { stopped: "Đã dừng", loading: "Đang nạp âm sắc…", playing: "Đang phát", paused: "Tạm dừng" };

/**
 * Always on screen, on desktop and on a 390 px phone. Play, stop, restart, loop, tempo and the playing position
 * stay reachable however far the page is scrolled.
 */
export function TransportDock(props: TransportDockProps) {
  const busy = props.phase === "playing" || props.phase === "loading";
  const tempo = props.tempo ?? 0;
  return <aside className="transport-dock" aria-label="Điều khiển phát" data-testid="transport-dock">
    <div className="dock-progress" aria-hidden="true"><div style={{ width: `${Math.min(100, Math.max(0, props.progress * 100))}%` }} /></div>
    <div className="dock-row">
      <div className="dock-buttons">
        <button type="button" className="dock-play" aria-label={props.sectionLabel ? `Phát ${props.sectionLabel} từ thanh điều khiển` : "Phát từ thanh điều khiển"}
          disabled={!props.canPlay || busy} onClick={props.onPlay}>▶ {props.sectionLabel ?? "Play"}</button>
        <button type="button" className="dock-stop" aria-label="Dừng phát nhanh" disabled={props.phase === "stopped"} onClick={props.onStop}>■ Stop</button>
        <button type="button" className="dock-restart" aria-label="Phát lại từ đầu" disabled={!props.canPlay} onClick={props.onRestart}>↺ Restart</button>
      </div>
      <label className="dock-loop"><input type="checkbox" checked={props.repeat} onChange={event => props.onRepeat(event.target.checked)} /> Loop</label>
      <div className="dock-tempo" role="group" aria-label="Tempo phát">
        <button type="button" aria-label="Giảm tempo" disabled={!tempo} onClick={() => props.onTempo(Math.max(30, tempo - 1))}>−</button>
        <input type="number" inputMode="numeric" min={30} max={300} aria-label="Tempo phát (BPM)" value={tempo || ""} placeholder="BPM"
          onChange={event => { const value = Number(event.target.value); if (Number.isFinite(value) && value > 0) props.onTempo(Math.round(value)); }} />
        <button type="button" aria-label="Tăng tempo" disabled={!tempo} onClick={() => props.onTempo(Math.min(300, tempo + 1))}>+</button>
        <span>BPM</span>
      </div>
      <p className="dock-position" role="status" data-testid="dock-position">{props.position ?? phaseText[props.phase]}</p>
    </div>
  </aside>;
}
