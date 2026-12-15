import { Fragment } from "react";
import { t, useLang } from "./i18n";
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
  /** R18: which kind of strip a track is. Strips are grouped Arranger, then the student's MIDI and Audio tracks, then Master. */
  readonly kindOf?: (trackId: string) => "arranger" | "midi" | "audio";
  readonly colorOf?: (trackId: string, index: number) => string;
}
const groupTitle = (kind: "arranger" | "midi" | "audio") => t(kind === "arranger" ? "Arranger tracks" : kind === "midi" ? "MIDI tracks" : "Audio tracks");

const panText = (pan: number) => Math.abs(pan) < 0.005 ? t("Center") : pan < 0 ? t("Left {n}", { n: Math.round(-pan * 100) }) : t("Right {n}", { n: Math.round(pan * 100) });
const dbText = (db: number) => `${db > 0 ? "+" : ""}${db.toFixed(1)} dB`;

/**
 * The student's mixer. One strip per track the chosen Style really has, initialised from the Admin Style Mix. Changes belong to
 * this project only; Solo belongs to this session only. Nothing here can change the Style in the library.
 */
export function StudioMixer(props: StudioMixerProps) {
  const anySolo = Object.values(props.mixer.tracks).some(mix => mix.solo);
  return <div className="as-mixer" data-testid="studio-mixer">
    <div className="as-panel-head">
      <h2>{t("Mixer")}</h2>
      <button type="button" className="as-ghost" data-testid="mixer-reset" disabled={!props.customized} onClick={props.onReset}>{t("Reset to Style mix")}</button>
    </div>
    <p className="as-hint" data-testid="mixer-scope" data-tip={props.customized ? t("Project mix") : t("Style mix")} data-tip-body="Thay đổi chỉ lưu vào dự án của bạn, không sửa Style trong thư viện.">{props.customized ? t("Project mix") : t("Style mix")}</p>
    <ul className="as-strips">
      {props.tracks.map((track, index) => {
        const kind = props.kindOf?.(track.id) ?? "arranger";
        const previous = index > 0 ? props.kindOf?.(props.tracks[index - 1].id) ?? "arranger" : undefined;
        const heading = props.kindOf && kind !== previous ? <li key={`group-${kind}`} className="as-strip-group" data-testid={`mixer-group-${kind}`} role="presentation"><h3>{groupTitle(kind)}</h3></li> : null;
        const mix = props.mixer.tracks[track.id] ?? { gainDb: 0, pan: 0, mute: false, solo: false };
        const name = track.label ?? track.id;
        const outside = props.outOfRange?.includes(track.id) ?? false;
        const silent = outside || mix.mute || (anySolo && !mix.solo);
        return <Fragment key={track.id}>{heading}<li data-track-id={track.id} data-gain-db={mix.gainDb} data-pan={mix.pan} data-out-of-range={outside || undefined} data-strip-kind={kind} className={silent ? "is-silent" : ""}>
          <div className="as-strip-head">
            <span><b><i className="as-trk" style={{ background: props.colorOf?.(track.id, index) ?? trackColor(index) }} aria-hidden="true" />{name}</b><small>{track.role === "audio" ? t("Audio input") : instrumentLabels[track.instrumentId] ?? track.instrumentId}</small>
              {outside && <small className="as-range-badge" title={t("Notes are outside the sound's range — track muted for now")}>{t("Out of range · muted")}</small>}</span>
            <span className="as-ms">
              <button type="button" className="as-mute" aria-pressed={mix.mute} aria-label={t("Mute {name}", { name })} onClick={() => props.onTrack(track.id, { mute: !mix.mute })}>M</button>
              <button type="button" className="as-solo" aria-pressed={mix.solo} aria-label={t("Solo {name}", { name })} onClick={() => props.onSolo(track.id)}>S</button>
            </span>
          </div>
          <LevelMeter reading={props.levels?.tracks[track.id]} label={t("Level {name}", { name })} />
          <label className="as-fader"><span>{t("Volume")}</span>
            <input type="range" min={-60} max={6} step={0.1} value={mix.gainDb} aria-label={t("Volume {name}", { name })} aria-valuetext={dbText(mix.gainDb)}
              onChange={event => props.onTrack(track.id, { gainDb: Number(event.target.value) })} />
            <output>{dbText(mix.gainDb)}</output></label>
          <label className="as-fader"><span>{t("Pan")}</span>
            <input type="range" min={-1} max={1} step={0.01} value={mix.pan} aria-label={t("Pan {name}", { name })} aria-valuetext={panText(mix.pan)}
              onChange={event => props.onTrack(track.id, { pan: Number(event.target.value) })} onDoubleClick={() => props.onTrack(track.id, { pan: 0 })} />
            <output>{panText(mix.pan)}</output></label>
        </li></Fragment>;
      })}
    </ul>
    <div className="as-master" data-gain-db={props.mixer.masterGainDb}>
      <div className="as-strip-head"><span><b>{t("Master")}</b><small>{t("Master")}</small></span>
        <button type="button" className="as-ghost" onClick={props.onClearClip} aria-label={t("Clear clip warning")}>{t("Clear clip")}</button></div>
      <LevelMeter reading={props.levels?.master} label={t("Master level")} master />
      <label className="as-fader"><span>{t("Master volume")}</span>
        <input type="range" min={-32} max={6} step={0.1} value={props.mixer.masterGainDb} aria-label={t("Master volume")} aria-valuetext={dbText(props.mixer.masterGainDb)}
          onChange={event => props.onMaster(Number(event.target.value))} />
        <output>{dbText(props.mixer.masterGainDb)}</output></label>
    </div>
  </div>;
}
