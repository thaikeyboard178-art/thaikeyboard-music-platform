import React from "react";
import { takeLatencyRangeMs, takeSeconds, type ProjectAudioTake } from "./audio-take";
import { formatTime } from "./project";
import { takeStorageNotice } from "./take-storage";
import type { useAudioInput } from "./use-audio-input";

export interface AudioTakePanelProps {
  readonly input: ReturnType<typeof useAudioInput>;
  readonly take?: ProjectAudioTake;
  /** Whether the take's audio is on this device. */
  readonly audio: "none" | "loading" | "ready" | "missing";
  readonly barTicks: number;
  readonly recording: boolean;
  readonly recordedSeconds: number;
  /** Input level 0..1 while the microphone is open. */
  readonly level: number;
  /** Why recording cannot start now. */
  readonly blocked?: string;
  /** Why the take is not heard now (tempo changed). */
  readonly tempoNote?: string;
  readonly onResetTempo: () => void;
  readonly latencyMs: number;
  readonly onLatency: (ms: number) => void;
  readonly onRecord: () => void;
  readonly onNudge: (ms: number) => void;
  readonly onClear: () => void;
}

const levelDb = (level: number) => level > 0 ? Math.max(-60, 20 * Math.log10(level)) : -60;

/**
 * Recording a microphone or an audio interface over the accompaniment: one take per project, its own mixer strip, exported with
 * or without the accompaniment. Nothing here changes the chords or the Style.
 */
export function AudioTakePanel(props: AudioTakePanelProps) {
  const { input, take } = props;
  const db = levelDb(props.level);
  return <section className="as-performance as-audio-take" aria-labelledby="as-audio-title" data-testid="audio-panel">
    <div className="as-panel-head">
      <h2 id="as-audio-title">Thu âm (micro / audio interface)</h2>
      <span className="as-muted" data-testid="audio-summary">{props.recording ? `● Đang thu · ${formatTime(props.recordedSeconds)}`
        : !take ? "Chưa có bản thu."
          : `Bản thu ${formatTime(takeSeconds(take))} · từ ô ${Math.floor(Math.max(0, take.startTick) / props.barTicks) + 1} · ${take.tempoBpm} BPM`}</span>
    </div>
    <p className="as-hint">Thu giọng hát hoặc nhạc cụ qua micro hay audio interface, cùng lúc với nhạc đệm, thành một track âm thanh riêng. Dùng tai nghe khi thu để tiếng nhạc đệm không lọt vào micro.</p>
    {input.status === "unsupported" ? <p className="as-warn" data-testid="audio-unsupported">Trình duyệt này không thu âm được (thiếu getUserMedia hoặc AudioWorklet). Hãy dùng Chrome, Edge, Firefox hoặc Safari bản mới.</p>
      : input.status !== "ready" ? <div className="as-row as-performance-connect">
        <button type="button" data-testid="audio-connect" disabled={input.status === "asking"} onClick={() => void input.connect()}>{input.status === "asking" ? "Đang hỏi quyền…" : "Cho phép micro"}</button>
        {input.status === "denied" && <span className="as-error" role="alert" data-testid="audio-denied">Không mở được micro{input.error ? ` (${input.error})` : ""}. Cho phép micro cho trang này trong cài đặt trình duyệt, kiểm tra thiết bị đã cắm, rồi thử lại.</span>}
      </div>
      : <div className="as-performance-grid">
        <label><span>Thiết bị thu</span>
          <select aria-label="Thiết bị thu" data-testid="audio-device" value={input.deviceId} disabled={props.recording} onChange={event => void input.setDeviceId(event.target.value)}>
            {input.devices.length === 0 && <option value={input.deviceId}>{input.deviceName || "Micro mặc định"}</option>}
            {input.devices.map(device => <option key={device.id} value={device.id}>{device.name}</option>)}
          </select>
        </label>
        <label><span>Bù trễ khi thu (ms)</span>
          <input type="number" aria-label="Bù trễ khi thu (ms)" data-testid="audio-latency" min={takeLatencyRangeMs[0]} max={takeLatencyRangeMs[1]} step={1} value={props.latencyMs} disabled={props.recording}
            onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= takeLatencyRangeMs[0] && value <= takeLatencyRangeMs[1]) props.onLatency(value); }} />
        </label>
        {props.recording && <div className="as-input-level"><span>Mức vào</span>
          <div className="as-input-meter" role="meter" aria-label="Mức tín hiệu micro" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(db)} data-testid="audio-level">
            <i style={{ width: `${(db + 60) / 60 * 100}%` }} className={db > -1 ? "is-hot" : ""} /></div>
        </div>}
      </div>}
    <div className="as-row as-performance-actions">
      {input.status === "ready" && <button type="button" className={props.recording ? "as-record is-recording" : "as-record"} data-testid="audio-record" aria-pressed={props.recording}
        disabled={!props.recording && (!input.stream || !!props.blocked)} title={props.blocked} onClick={props.onRecord}>{props.recording ? "■ Dừng thu" : take ? "● Thu lại" : "● Thu"}</button>}
      {take && <>
        <button type="button" className="as-ghost" data-testid="audio-nudge-earlier" disabled={props.recording} onClick={() => props.onNudge(-10)} title="Dời bản thu sớm hơn 10 ms">−10 ms</button>
        <button type="button" className="as-ghost" data-testid="audio-nudge-later" disabled={props.recording} onClick={() => props.onNudge(10)} title="Dời bản thu muộn hơn 10 ms">+10 ms</button>
        <button type="button" className="as-ghost" data-testid="audio-clear" disabled={props.recording} onClick={props.onClear}>Xóa bản thu</button>
      </>}
    </div>
    {take && props.audio === "missing" && <p className="as-warn" data-testid="audio-missing">Âm thanh của bản thu không có trên thiết bị này (bản thu chỉ lưu trong trình duyệt đã thu). Thu lại hoặc xóa bản thu.</p>}
    {take && props.tempoNote && <p className="as-warn" data-testid="audio-tempo">{props.tempoNote} <button type="button" className="as-ghost" data-testid="audio-reset-tempo" onClick={props.onResetTempo}>Đặt lại {take.tempoBpm} BPM</button></p>}
    {input.status === "ready" && <p className="as-hint">Thu bắt đầu từ vị trí hiện tại (sau phần Đếm vào nếu bật); thu lại sẽ thay bản thu cũ. Khi thu, chế độ Lặp tạm tắt. Bản thu chỉ phát ở đúng tempo đã thu.
      {props.blocked && !props.recording ? <> <b>{props.blocked}</b></> : null}</p>}
    <p className="as-hint" data-testid="audio-storage">{takeStorageNotice}</p>
  </section>;
}
