import { latencyRangeMs } from "./performance";
import { t, useLang } from "./i18n";
import { takeLatencyRangeMs } from "./audio-take";
import { clipBlocked, clipLengthTicks, type Clip, type RecTrack } from "./tracks";
import { formatTime } from "./project";
import type { useAudioInput } from "./use-audio-input";
import type { useMidiInputs } from "./use-midi";
import { takeStorageNotice } from "./take-storage";
import { barBeatAt } from "./waveform";

export interface TrackInspectorProps {
  readonly track?: RecTrack;
  readonly clip?: Clip;
  readonly instruments: readonly { readonly id: string; readonly name: string }[];
  readonly midi: ReturnType<typeof useMidiInputs>;
  readonly audio: ReturnType<typeof useAudioInput>;
  readonly armed: boolean;
  readonly recording: boolean;
  readonly barTicks: number;
  readonly beatTicks: number;
  readonly secondsPerTick: number;
  readonly tempoBpm: number;
  readonly midiOffsetMs: number;
  readonly audioOffsetMs: number;
  readonly onMidiOffset: (ms: number) => void;
  readonly onAudioOffset: (ms: number) => void;
  readonly onEditTrack: (edit: Partial<Pick<RecTrack, "name" | "color" | "instrumentId" | "inputId" | "inputLabel">>) => void;
  readonly onArm: () => void;
  readonly onDuplicateTrack: () => void;
  readonly onDeleteTrack: () => void;
  readonly onRenameClip: (name: string) => void;
  readonly onNudgeClip: (ms: number) => void;
  readonly onDuplicateClip: () => void;
  readonly onDeleteClip: () => void;
  readonly onClose: () => void;
}

const colors = ["#e05d5d", "#e0955d", "#d6c14a", "#6bbf6b", "#4ab8b0", "#5d94e0", "#8f6be0", "#d460a8"];

/** Collapsible settings of the selected track and, when one is selected, of its clip. Every control here is real: nothing is shown that does not work. */
export function TrackInspector(props: TrackInspectorProps) {
  const { track, clip, midi, audio } = props;
  if (!track) return <aside className="as-inspector" data-testid="inspector" aria-label={t("Track Inspector")}>
    <div className="as-panel-head"><h2>{t("Inspector")}</h2><button type="button" className="as-ghost" aria-label={t("Close Inspector")} onClick={props.onClose}>✕</button></div>
    <p className="as-empty">{t("Select a track to see its settings.")}</p></aside>;
  const owned = clip && clip.trackId === track.id ? clip : undefined;
  return <aside className="as-inspector" data-testid="inspector" aria-label={t("Track Inspector")}>
    <div className="as-panel-head"><h2>{t("Inspector")} · {track.name}</h2><button type="button" className="as-ghost" aria-label={t("Close Inspector")} data-testid="inspector-close" onClick={props.onClose}>✕</button></div>
    <div className="as-insp-grid">
      <label><span>{t("Name")}</span><input type="text" aria-label={t("Track name")} data-testid="insp-name" value={track.name} maxLength={60} disabled={props.recording}
        onChange={event => props.onEditTrack({ name: event.target.value || track.name })} /></label>
      <div className="as-insp-colors" role="group" aria-label={t("Track colour")}>
        {colors.map(color => <button key={color} type="button" className={track.color === color ? "is-on" : ""} aria-label={t("Colour {color}", { color })} aria-pressed={track.color === color} style={{ background: color }} onClick={() => props.onEditTrack({ color })} />)}
      </div>
      {track.kind === "midi" ? <>
        <label><span>{t("Sound")}</span>
          <select aria-label={t("Track sound")} data-testid="insp-instrument" value={track.instrumentId} disabled={props.recording} onChange={event => props.onEditTrack({ instrumentId: event.target.value })}>
            {props.instruments.map(instrument => <option key={instrument.id} value={instrument.id}>{instrument.name}</option>)}</select></label>
        {midi.status === "unsupported" ? <p className="as-warn" data-testid="midi-unsupported">{t("This browser has no Web MIDI. Use Chrome or Edge on a computer to record from a MIDI keyboard. Recorded clips still play and export.")}</p>
          : midi.status !== "ready" ? <div className="as-row"><button type="button" data-testid="midi-connect" disabled={midi.status === "asking"} onClick={() => void midi.connect()}>{midi.status === "asking" ? t("Asking permission…") : t("Connect MIDI")}</button>
            {midi.status === "denied" && <span className="as-error" role="alert" data-testid="midi-denied">{t("The browser blocked MIDI{detail}. Allow MIDI for this page, then try again.", { detail: midi.error ? ` (${midi.error})` : "" })}</span>}</div>
            : <>
              <label><span>{t("MIDI input")}</span>{midi.inputs.length
                ? <select aria-label={t("MIDI input")} data-testid="midi-input" value={midi.inputId} disabled={props.recording} onChange={event => midi.setInputId(event.target.value)}>
                  {midi.inputs.map(input => <option key={input.id} value={input.id}>{input.name}</option>)}</select>
                : <span className="as-warn" data-testid="midi-none">{t("No MIDI keyboard found. Plug one in and wait a moment.")}</span>}</label>
              <label><span>{t("Record offset (ms)")}</span><input type="number" aria-label={t("MIDI record offset (ms)")} data-testid="midi-latency" min={latencyRangeMs[0]} max={latencyRangeMs[1]} step={1} value={props.midiOffsetMs} disabled={props.recording}
                onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= latencyRangeMs[0] && value <= latencyRangeMs[1]) props.onMidiOffset(value); }} /></label>
            </>}
      </> : <>
        {audio.status === "unsupported" ? <p className="as-warn" data-testid="audio-unsupported">{t("This browser cannot record audio (no microphone access or AudioWorklet). Use a recent Chrome, Edge, Firefox or Safari.")}</p>
          : audio.status !== "ready" ? <div className="as-row"><button type="button" data-testid="audio-connect" disabled={audio.status === "asking"} onClick={() => void audio.connect()}>{audio.status === "asking" ? t("Asking permission…") : t("Allow microphone")}</button>
            {audio.status === "denied" && <span className="as-error" role="alert" data-testid="audio-denied">{t("Could not open the microphone{detail}. Allow it for this page, check the device is plugged in, then try again.", { detail: audio.error ? ` (${audio.error})` : "" })}</span>}</div>
            : <>
              <label><span>{t("Audio input")}</span>
                <select aria-label={t("Audio input")} data-testid="audio-device" value={track.inputId ?? audio.deviceId} disabled={props.recording}
                  onChange={event => { const id = event.target.value; const label = audio.devices.find(device => device.id === id)?.name ?? ""; props.onEditTrack({ inputId: id, inputLabel: label }); void audio.setDeviceId(id); }}>
                  {audio.devices.length === 0 && <option value={audio.deviceId}>{audio.deviceName || t("Default microphone")}</option>}
                  {audio.devices.map(device => <option key={device.id} value={device.id}>{device.name}</option>)}</select></label>
              <label><span>{t("Record offset (ms)")}</span><input type="number" aria-label={t("Audio record offset (ms)")} data-testid="audio-latency" min={takeLatencyRangeMs[0]} max={takeLatencyRangeMs[1]} step={1} value={props.audioOffsetMs} disabled={props.recording}
                onChange={event => { const value = Math.round(Number(event.target.value)); if (value >= takeLatencyRangeMs[0] && value <= takeLatencyRangeMs[1]) props.onAudioOffset(value); }} /></label>
            </>}
        <p className="as-hint" data-testid="audio-storage">{t(takeStorageNotice)}</p>
      </>}
      <div className="as-row as-insp-actions">
        <button type="button" className={props.armed ? "as-primary" : ""} aria-pressed={props.armed} data-testid="insp-arm" onClick={props.onArm}>{props.armed ? t("Armed for recording") : t("Record Arm")}</button>
        <button type="button" className="as-ghost" data-testid="insp-duplicate-track" disabled={props.recording} onClick={props.onDuplicateTrack}>{t("Duplicate Track")}</button>
        <button type="button" className="as-ghost" data-testid="insp-delete-track" disabled={props.recording} onClick={props.onDeleteTrack}>{t("Delete Track")}</button>
      </div>
    </div>
    {owned && <div className="as-insp-clip" data-testid="insp-clip">
      <h3>{t("Clip")}</h3>
      <label><span>{t("Name")}</span><input type="text" aria-label={t("Clip name")} data-testid="clip-name" value={owned.name} maxLength={80} onChange={event => props.onRenameClip(event.target.value)} /></label>
      {(() => {
        const at = barBeatAt(owned.startTick, props.barTicks, props.beatTicks);
        const length = clipLengthTicks(owned, props.secondsPerTick);
        const blocked = clipBlocked(owned, props.tempoBpm, t);
        return <>
          <p className="as-hint" data-testid="clip-info">{t("Starts at bar {bar}, beat {beat}", { bar: at.bar, beat: at.beat })} · {formatTime(length * props.secondsPerTick)}{owned.kind === "midi" ? ` · ${t("{n} notes", { n: owned.notes.length })}` : ` · ${t("recorded at {bpm} BPM", { bpm: owned.tempoBpm })}`}</p>
          {blocked && <p className="as-warn" data-testid="clip-blocked">{blocked}</p>}
        </>;
      })()}
      <div className="as-row">
        <button type="button" className="as-ghost" data-testid="clip-earlier" onClick={() => props.onNudgeClip(-10)} data-tip="Move 10 ms earlier">{t("−10 ms")}</button>
        <button type="button" className="as-ghost" data-testid="clip-later" onClick={() => props.onNudgeClip(10)} data-tip="Move 10 ms later">{t("+10 ms")}</button>
        <button type="button" className="as-ghost" data-testid="clip-duplicate" onClick={props.onDuplicateClip}>{t("Duplicate Clip")}</button>
        <button type="button" className="as-ghost" data-testid="clip-delete" onClick={props.onDeleteClip}>{t("Delete Clip")}</button>
      </div>
    </div>}
  </aside>;
}
