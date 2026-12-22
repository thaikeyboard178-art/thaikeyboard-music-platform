import { Fragment, useState } from "react";
import { t, useLang } from "./i18n";
import { arrangerBusOf, isUserStrip, type MixerSettings, type StyleTrack, type TrackMix } from "../model";
import type { LevelReading, MixLevels } from "../sampler";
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
  /** R18B: the Arranger Bus (the whole backing). Its Volume, Pan and Mute are stored in the project, its Solo is session-only. */
  readonly onBus: (edit: { gainDb?: number; pan?: number; mute?: boolean }) => void;
  readonly onBusSolo: () => void;
  /** Studio shows two tabs (Arranger Mixer, Project Mixer); Simple shows the Arranger Mixer only. */
  readonly tabs?: boolean;
  readonly onReset: () => void;
  readonly onClearClip: () => void;
  /** R18: which kind of strip a track is. Strips are grouped Arranger, then the student's MIDI and Audio tracks, then Master. */
  readonly kindOf?: (trackId: string) => "arranger" | "midi" | "audio";
  readonly colorOf?: (trackId: string, index: number) => string;
}
const groupTitle = (kind: "arranger" | "midi" | "audio") => t(kind === "arranger" ? "Arranger tracks" : kind === "midi" ? "MIDI tracks" : "Audio tracks");

const panText = (pan: number) => Math.abs(pan) < 0.005 ? t("Center") : pan < 0 ? t("Left {n}", { n: Math.round(-pan * 100) }) : t("Right {n}", { n: Math.round(pan * 100) });
const dbText = (db: number) => `${db > 0 ? "+" : ""}${db.toFixed(1)} dB`;


/** One strip: name, M/S, meter, Volume, Pan. The same markup serves an instrument, a student's track and the Arranger Bus. */
function strip(name: string, sub: string, mix: TrackMix, color: string, reading: LevelReading | undefined, onEdit: (edit: { gainDb?: number; pan?: number; mute?: boolean }) => void, onSolo: () => void, key: string, outside = false, pan = true) {
  const isBus = key === "@arranger-bus";
  const label = isBus ? t("Arranger Bus") : name;
  return <>
    <div className="as-strip-head">
      <span><b><i className="as-trk" style={{ background: color }} aria-hidden="true" />{label}</b><small>{sub}</small>
        {outside && <small className="as-range-badge" data-tip="Out of range" data-tip-off={t("Notes are outside the sound's range — track muted for now")}>{t("Out of range · muted")}</small>}</span>
      <span className="as-ms">
        <button type="button" className="as-mute" aria-pressed={mix.mute} aria-label={t("Mute {name}", { name: label })} data-testid={isBus ? "bus-mute" : undefined} onClick={() => onEdit({ mute: !mix.mute })}>{t("Mute")}</button>
        <button type="button" className="as-solo" aria-pressed={mix.solo} aria-label={t("Solo {name}", { name: label })} data-testid={isBus ? "bus-solo" : undefined} onClick={onSolo}>{t("Solo")}</button>
      </span>
    </div>
    <LevelMeter reading={reading} label={t("Level {name}", { name: label })} />
    <label className="as-fader"><span>{t("Volume")}</span>
      <input type="range" min={-60} max={6} step={0.1} value={mix.gainDb} aria-label={t("Volume {name}", { name: label })} aria-valuetext={dbText(mix.gainDb)} data-testid={isBus ? "bus-volume" : undefined}
        onChange={event => onEdit({ gainDb: Number(event.target.value) })} />
      <output>{dbText(mix.gainDb)}</output></label>
    {pan && <label className="as-fader"><span>{t("Pan")}</span>
      <input type="range" min={-1} max={1} step={0.01} value={mix.pan} aria-label={t("Pan {name}", { name: label })} aria-valuetext={panText(mix.pan)} data-testid={isBus ? "bus-pan" : undefined}
        onChange={event => onEdit({ pan: Number(event.target.value) })} onDoubleClick={() => onEdit({ pan: 0 })} />
      <output>{panText(mix.pan)}</output></label>}
  </>;
}

/**
 * The student's mixer. One strip per track the chosen Style really has, initialised from the Admin Style Mix. Changes belong to
 * this project only; Solo belongs to this session only. Nothing here can change the Style in the library.
 */
export function StudioMixer(props: StudioMixerProps) {
  useLang();
  const [tab, setTab] = useState<"arranger" | "project">("arranger");
  const showing = props.tabs ? tab : "arranger";
  const anySolo = Object.values(props.mixer.tracks).some(mix => mix.solo) || arrangerBusOf(props.mixer).solo;
  const shown = props.tracks.map((track, index) => ({ track, index })).filter(({ track }) => (showing === "arranger") !== isUserStrip(track.id));
  const bus = arrangerBusOf(props.mixer);
  const busStrip = <li key="arranger-bus" className={`as-strip-bus${bus.mute || (anySolo && !bus.solo && !Object.entries(props.mixer.tracks).some(([id, mix]) => mix.solo && !isUserStrip(id))) ? " is-silent" : ""}`}
    data-testid="mixer-bus" data-track-id="@arranger-bus" data-gain-db={bus.gainDb} data-pan={bus.pan} data-strip-kind="bus">
    {strip("Arranger Bus", t("Everything the Style plays, before the Master."), bus, "#FF583B", props.levels?.arrangerBus, props.onBus, props.onBusSolo, "@arranger-bus", false, !!props.tabs)}</li>;
  return <div className="as-mixer" data-testid="studio-mixer" data-mixer-tab={showing}>
    <div className="as-panel-head">
      <h2>{t("Mixer")}</h2>
      {props.tabs && <button type="button" className="as-ghost" data-testid="mixer-reset" disabled={!props.customized} onClick={props.onReset}>{t("Reset to Style mix")}</button>}
    </div>
    {props.tabs && <div className="as-mixer-tabs" role="tablist" aria-label={t("Mixer")}>
      <button type="button" role="tab" aria-selected={tab === "arranger"} data-testid="mixer-tab-arranger" data-tip="Arranger Mixer" data-tip-body="One strip for each instrument of the Style, and the Arranger Bus for the whole backing." onClick={() => setTab("arranger")}>{t("Arranger Mixer")}</button>
      <button type="button" role="tab" aria-selected={tab === "project"} data-testid="mixer-tab-project" data-tip="Project Mixer" data-tip-body="The Arranger Bus, each MIDI and Audio Track, and the Master." onClick={() => setTab("project")}>{t("Project Mixer")}</button>
    </div>}
    <p className="as-hint" data-testid="mixer-scope" data-tip={props.customized ? t("Project mix") : t("Style mix")} data-tip-body="Thay đổi chỉ lưu vào dự án của bạn, không sửa Style trong thư viện.">{props.customized ? t("Project mix") : t("Style mix")}</p>
    <ul className="as-strips">
      {showing === "project" && busStrip}
      {showing === "project" && !shown.length && <li className="as-empty" role="presentation">{t("Add a MIDI or Audio Track to see its strip here.")}</li>}
      {shown.map(({ track, index }, position) => {
        const kind = props.kindOf?.(track.id) ?? "arranger";
        const previous = position > 0 ? props.kindOf?.(shown[position - 1].track.id) ?? "arranger" : undefined;
        const heading = showing === "project" && props.kindOf && kind !== previous ? <li key={`group-${kind}`} className="as-strip-group" data-testid={`mixer-group-${kind}`} role="presentation"><h3>{groupTitle(kind)}</h3></li> : null;
        const mix = props.mixer.tracks[track.id] ?? { gainDb: 0, pan: 0, mute: false, solo: false };
        const name = track.label ?? track.id;
        const outside = props.outOfRange?.includes(track.id) ?? false;
        const user = isUserStrip(track.id);
        const innerSolo = Object.entries(props.mixer.tracks).some(([id, other]) => other.solo && !isUserStrip(id));
        const silent = outside || mix.mute || (anySolo && !mix.solo && (user || !(bus.solo && !innerSolo)));
        return <Fragment key={track.id}>{heading}<li data-track-id={track.id} data-gain-db={mix.gainDb} data-pan={mix.pan} data-out-of-range={outside || undefined} data-strip-kind={kind} className={silent ? "is-silent" : ""}>
          {strip(name, track.role === "audio" ? t("Audio input") : instrumentLabels[track.instrumentId] ?? track.instrumentId, mix, props.colorOf?.(track.id, index) ?? trackColor(index), props.levels?.tracks[track.id],
            edit => props.onTrack(track.id, edit), () => props.onSolo(track.id), track.id, outside, !!props.tabs)}
        </li></Fragment>;
      })}
      {showing === "arranger" && busStrip}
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
