import type { MixerSettings, StyleTrack } from "../model";
import type { MixLevels } from "../sampler";
import { instrumentLabels } from "../style-import-lab/sound-pack";
import { trackColor } from "../style-editor/layout";
import { LevelMeter } from "../style-manager/LevelMeter";

export interface StudioMixerProps {
  readonly tracks: readonly StyleTrack[];
  /** What is heard now, Solo included. */
  readonly mixer: MixerSettings;
  /** Tracks left out of playback because their notes leave the sound's range (see silenceTracks). */
  readonly outOfRange?: readonly string[];
  readonly customized: boolean;
  readonly levels?: MixLevels;
  readonly onTrack: (trackId: string, edit: { gainDb?: number; pan?: number; mute?: boolean }) => void;
  readonly onSolo: (trackId: string) => void;
  readonly onMaster: (gainDb: number) => void;
  readonly onReset: () => void;
  readonly onClearClip: () => void;
}

const panText = (pan: number) => Math.abs(pan) < 0.005 ? "Center" : pan < 0 ? `Left ${Math.round(-pan * 100)}` : `Right ${Math.round(pan * 100)}`;
const dbText = (db: number) => `${db > 0 ? "+" : ""}${db.toFixed(1)} dB`;

/**
 * The student's mixer. One strip per track the chosen Style really has, initialised from the Admin Style Mix. Changes belong to
 * this project only; Solo belongs to this session only. Nothing here can change the Style in the library.
 */
export function StudioMixer(props: StudioMixerProps) {
  const anySolo = Object.values(props.mixer.tracks).some(mix => mix.solo);
  return <div className="as-mixer" data-testid="studio-mixer">
    <div className="as-panel-head">
      <h2>Mixer</h2>
      <button type="button" className="as-ghost" data-testid="mixer-reset" disabled={!props.customized} onClick={props.onReset}>Reset to Style mix</button>
    </div>
    <p className="as-hint" data-testid="mixer-scope" data-tip={props.customized ? "Project mix" : "Style mix"} data-tip-body="Thay đổi chỉ lưu vào dự án của bạn, không sửa Style trong thư viện.">{props.customized ? "Project mix" : "Style mix"}</p>
    <ul className="as-strips">
      {props.tracks.map((track, index) => {
        const mix = props.mixer.tracks[track.id] ?? { gainDb: 0, pan: 0, mute: false, solo: false };
        const name = track.label ?? track.id;
        const outside = props.outOfRange?.includes(track.id) ?? false;
        const silent = outside || mix.mute || (anySolo && !mix.solo);
        return <li key={track.id} data-track-id={track.id} data-gain-db={mix.gainDb} data-pan={mix.pan} data-out-of-range={outside || undefined} className={silent ? "is-silent" : ""}>
          <div className="as-strip-head">
            <span><b><i className="as-trk" style={{ background: trackColor(index) }} aria-hidden="true" />{name}</b><small>{track.role === "audio" ? "Micro / audio interface" : instrumentLabels[track.instrumentId] ?? track.instrumentId}</small>
              {outside && <small className="as-range-badge" title="Nốt nhạc vượt âm vực của âm sắc — track tạm tắt">Out of range · muted</small>}</span>
            <span className="as-ms">
              <button type="button" className="as-mute" aria-pressed={mix.mute} aria-label={`Mute ${name}`} onClick={() => props.onTrack(track.id, { mute: !mix.mute })}>M</button>
              <button type="button" className="as-solo" aria-pressed={mix.solo} aria-label={`Solo ${name}`} onClick={() => props.onSolo(track.id)}>S</button>
            </span>
          </div>
          <LevelMeter reading={props.levels?.tracks[track.id]} label={`Mức âm ${name}`} />
          <label className="as-fader"><span>Volume</span>
            <input type="range" min={-60} max={6} step={0.1} value={mix.gainDb} aria-label={`Volume ${name}`} aria-valuetext={dbText(mix.gainDb)}
              onChange={event => props.onTrack(track.id, { gainDb: Number(event.target.value) })} />
            <output>{dbText(mix.gainDb)}</output></label>
          <label className="as-fader"><span>Pan</span>
            <input type="range" min={-1} max={1} step={0.01} value={mix.pan} aria-label={`Pan ${name}`} aria-valuetext={panText(mix.pan)}
              onChange={event => props.onTrack(track.id, { pan: Number(event.target.value) })} onDoubleClick={() => props.onTrack(track.id, { pan: 0 })} />
            <output>{panText(mix.pan)}</output></label>
        </li>;
      })}
    </ul>
    <div className="as-master" data-gain-db={props.mixer.masterGainDb}>
      <div className="as-strip-head"><span><b>Master</b><small>Master</small></span>
        <button type="button" className="as-ghost" onClick={props.onClearClip} aria-label="Clear clip warning">Clear clip</button></div>
      <LevelMeter reading={props.levels?.master} label="Master level" master />
      <label className="as-fader"><span>Master volume</span>
        <input type="range" min={-32} max={6} step={0.1} value={props.mixer.masterGainDb} aria-label="Master volume" aria-valuetext={dbText(props.mixer.masterGainDb)}
          onChange={event => props.onMaster(Number(event.target.value))} />
        <output>{dbText(props.mixer.masterGainDb)}</output></label>
    </div>
  </div>;
}
