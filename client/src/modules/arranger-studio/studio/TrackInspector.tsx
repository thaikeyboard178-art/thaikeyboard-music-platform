import { latencyRangeMs } from "./performance";
import { t, useLang } from "./i18n";
import { takeLatencyRangeMs } from "./audio-take";
import { clipBlocked, clipLengthTicks, type Clip, type RecTrack } from "./tracks";
import { formatTime } from "./project";
import type { useAudioInput } from "./use-audio-input";
import { takeStorageNotice } from "./take-storage";
import { barBeatAt } from "./waveform";
import { instrumentLabels } from "../style-import-lab/sound-pack";

const midi_connected = (props: { midiConnected: boolean }) => props.midiConnected ? "as-hint" : "as-warn";

export interface TrackInspectorProps {
  readonly track?: RecTrack;
  readonly clip?: Clip;
  /** Where the shared MIDI keyboard is set up (Tools ▸ MIDI Settings). */
  readonly onMidiSettings: () => void;
  readonly midiConnected: boolean;
  readonly audio: ReturnType<typeof useAudioInput>;
  readonly armed: boolean;
  readonly recording: boolean;
  readonly barTicks: number;
  readonly beatTicks: number;
  readonly secondsPerTick: number;
  readonly tempoBpm: number;
  readonly audioOffsetMs: number;
  readonly onAudioOffset: (ms: number) => void;
  readonly onEditTrack: (edit: Partial<Pick<RecTrack, "inputId" | "inputLabel">>) => void;
  readonly onArm: () => void;
  readonly onRenameClip: (name: string) => void;
  readonly onNudgeClip: (ms: number) => void;
  readonly onDuplicateClip: () => void;
  readonly onDeleteClip: () => void;
  readonly onClose: () => void;
}

/**
 * R18B · the advanced settings of the selected track and clip (record input, arm, clip details). Name, colour, sound, copy and delete are on the Track List,
 * and the MIDI keyboard is set up once in Tools ▸ MIDI Settings, so nothing basic needs this panel. Every control here is real.
 */
export function TrackInspector(props: TrackInspectorProps) {
  const { track, clip, audio } = props;
  if (!track) return <aside className="as-inspector" data-testid="inspector" aria-label={t("Track Inspector")}>
    <div className="as-panel-head"><h2>{t("Inspector")}</h2><button type="button" className="as-ghost" aria-label={t("Close Inspector")} onClick={props.onClose}>✕</button></div>
    <p className="as-empty">{t("Select a track to see its settings.")}</p></aside>;
  const owned = clip && clip.trackId === track.id ? clip : undefined;
  return <aside className="as-inspector" data-testid="inspector" aria-label={t("Track Inspector")}>
    <div className="as-panel-head"><h2>{t("Inspector")} · {track.name}</h2><button type="button" className="as-ghost" aria-label={t("Close Inspector")} data-testid="inspector-close" onClick={props.onClose}>✕</button></div>
    <div className="as-insp-grid">
      <p className="as-hint as-insp-kind" data-testid="insp-kind">{track.kind === "midi" ? t("MIDI track · sound: {sound}", { sound: instrumentLabels[track.instrumentId ?? ""] ?? track.instrumentId ?? "" }) : t("Audio track")}</p>
      {track.kind === "midi" ? <>
        <div className="as-row"><span className={midi_connected(props)}>{props.midiConnected ? t("MIDI keyboard connected.") : t("No MIDI keyboard connected yet.")}</span>
          <button type="button" className="as-ghost" data-testid="insp-midi-settings" onClick={props.onMidiSettings}>{t("MIDI Settings…")}</button></div>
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
