import React from "react";
import { defaultPerformanceInstrument, describePerformance, latencyRangeMs, type ProjectPerformance } from "./performance";
import type { useMidiInputs } from "./use-midi";

export interface PerformancePanelProps {
  readonly midi: ReturnType<typeof useMidiInputs>;
  readonly performance?: ProjectPerformance;
  readonly barTicks: number;
  readonly instruments: readonly { readonly id: string; readonly name: string }[];
  readonly recording: boolean;
  readonly liveNotes: number;
  /** Why recording cannot start now (no Style, harmony error, nothing to record into). */
  readonly blocked?: string;
  readonly latencyMs: number;
  readonly onLatency: (ms: number) => void;
  readonly onRecord: () => void;
  readonly onInstrument: (instrumentId: string) => void;
  readonly onNudge: (ms: number) => void;
  readonly onClear: () => void;
}

/**
 * The student's own playing on a MIDI keyboard, recorded over the accompaniment into a separate track. It never changes the
 * chords: the accompaniment follows only the chords written in the Hòa âm panel.
 */
export function PerformancePanel(props: PerformancePanelProps) {
  const { midi, performance } = props;
  const notes = performance?.notes ?? [];
  const ready = midi.status === "ready" && !!midi.inputId;
  return <section className="as-performance" aria-labelledby="as-performance-title" data-testid="performance-panel">
    <div className="as-panel-head">
      <h2 id="as-performance-title">MIDI Performance</h2>
      <span className="as-muted" data-testid="performance-summary">{props.recording ? `● Recording · ${props.liveNotes} notes` : describePerformance(notes, props.barTicks)}</span>
    </div>
    <p className="as-hint">Ghi phần bạn chơi trên đàn MIDI thành một track riêng, cùng lúc với nhạc đệm. Phần biểu diễn <b>không điều khiển hợp âm</b>: nhạc đệm chỉ theo các hợp âm bạn viết ở phần Hòa âm.</p>
    {midi.status === "unsupported" ? <p className="as-warn" data-testid="midi-unsupported">Trình duyệt này không hỗ trợ Web MIDI. Hãy dùng Chrome hoặc Edge trên máy tính để ghi từ đàn MIDI.
      {notes.length ? " Phần biểu diễn đã ghi vẫn phát, chỉnh và xuất được." : ""}</p>
      : midi.status !== "ready" ? <div className="as-row as-performance-connect">
        <button type="button" data-testid="midi-connect" disabled={midi.status === "asking"} onClick={() => void midi.connect()}>{midi.status === "asking" ? "Asking permission…" : "Connect MIDI"}</button>
        {midi.status === "denied" && <span className="as-error" role="alert" data-testid="midi-denied">Trình duyệt không cho dùng MIDI{midi.error ? ` (${midi.error})` : ""}. Cho phép MIDI cho trang này trong cài đặt trình duyệt rồi thử lại.</span>}
      </div>
      : <div className="as-performance-grid">
        <label><span>MIDI device</span>
          {midi.inputs.length ? <select aria-label="MIDI device" data-testid="midi-input" value={midi.inputId} disabled={props.recording} onChange={event => midi.setInputId(event.target.value)}>
            {midi.inputs.map(input => <option key={input.id} value={input.id}>{input.name}</option>)}
          </select> : <span className="as-warn" data-testid="midi-none">Chưa thấy đàn MIDI nào. Cắm đàn vào máy rồi đợi một chút.</span>}
        </label>
        <label><span>Record offset (ms)</span>
          <input type="number" aria-label="Record offset (ms)" data-testid="midi-latency" min={latencyRangeMs[0]} max={latencyRangeMs[1]} step={1} value={props.latencyMs} disabled={props.recording}
            onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= latencyRangeMs[0] && value <= latencyRangeMs[1]) props.onLatency(value); }} />
        </label>
      </div>}
    <div className="as-row as-performance-actions">
      {midi.status === "ready" && <button type="button" className={props.recording ? "as-record is-recording" : "as-record"} data-testid="record" aria-pressed={props.recording}
        disabled={!props.recording && (!ready || !!props.blocked)} title={props.blocked} onClick={props.onRecord}>{props.recording ? "■ Stop recording" : "● Record"}</button>}
      <label className="as-performance-sound"><span>Sound</span>
        <select aria-label="Performance sound" data-testid="performance-instrument" value={performance?.instrumentId ?? defaultPerformanceInstrument} disabled={props.recording}
          onChange={event => props.onInstrument(event.target.value)}>
          {props.instruments.map(instrument => <option key={instrument.id} value={instrument.id}>{instrument.name}</option>)}
        </select>
      </label>
      {notes.length > 0 && <>
        <button type="button" className="as-ghost" data-testid="nudge-earlier" disabled={props.recording} onClick={() => props.onNudge(-10)} title="Dời toàn bộ nốt sớm hơn 10 ms">−10 ms</button>
        <button type="button" className="as-ghost" data-testid="nudge-later" disabled={props.recording} onClick={() => props.onNudge(10)} title="Dời toàn bộ nốt muộn hơn 10 ms">+10 ms</button>
        <button type="button" className="as-ghost" data-testid="performance-clear" disabled={props.recording} onClick={props.onClear}>Delete MIDI take</button>
      </>}
    </div>
    {midi.status === "ready" && <p className="as-hint">Ghi bắt đầu từ vị trí hiện tại (sau phần Đếm vào nếu bật) và thay các nốt cũ từ đó đến lúc dừng; phần trước giữ nguyên. Khi ghi, chế độ Lặp tạm tắt.
      {props.blocked && !props.recording ? <> <b>{props.blocked}</b></> : null}</p>}
  </section>;
}
