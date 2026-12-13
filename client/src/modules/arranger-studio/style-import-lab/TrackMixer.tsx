import React, { useMemo } from "react";
import type { MixerSettings, TrackMix } from "../model";
import type { MixLevels } from "../sampler";
import { LevelMeter } from "../style-manager/LevelMeter";
import { roleLabels, type MixRole } from "../style-library/basic-mix";
import { describeDrumKeys, describeDrumSounds, type SectionMapping, type SffLabTrack, type SffSource, type SffTrackSettings } from "../sff-style";
import { familyName, type AuditionRequest } from "./SoundAuditionPanel";
import { labInstrumentCatalog, labSoundPack } from "./sound-pack";

const bankTriple = /^(?:\d+|-)\/(?:\d+|-)\/\d+$/;
const instrumentInfo = (key: string) => labInstrumentCatalog.find(item => item.id === key);

function panDisplay(value: number): string {
  return value === 0 ? "Giữa" : `${value < 0 ? "T" : "P"} ${Math.round(Math.abs(value) * 100)}`;
}

function SourceDetails({ row, source }: { row: SffLabTrack; source: SffSource }) {
  const casmRules = useMemo(() => [...new Map(source.sections.flatMap(section => section.casm.rules)
    .filter(rule => rule.source === row.sourceChannel).map(rule => [JSON.stringify(rule), rule])).values()], [source, row.sourceChannel]);
  return <details className="track-source-details">
    <summary>Phạm vi và CASM</summary>
    <dl>
      <dt>Âm vực nguồn</dt><dd>{row.midiRange ? `MIDI ${row.midiRange.join("–")}` : "Chưa xác định"}</dd>
      <dt>Articulation</dt><dd>{row.articulations.join(", ") || "Mặc định"}</dd>
      {casmRules.length > 0 && <><dt>CASM</dt><dd>{casmRules.map(rule =>
        <div key={JSON.stringify(rule)}>
          Đích {rule.destination} · NTR {rule.regions.central.ntr} · NTT {rule.regions.central.ntt} · RTR {rule.regions.central.rtr}
          <br />Root {rule.enabledRootBits.length}/12 · Loại hợp âm {rule.enabledChordBits.length}/34
        </div>)}</dd></>}
    </dl>
  </details>;
}

function DrumMapping({ row, source, mapping, instrumentId, settings, locked, audition, setDrum, save }: {
  row: SffLabTrack;
  source: SffSource;
  mapping?: SectionMapping;
  instrumentId: string;
  settings: SffTrackSettings;
  locked: boolean;
  audition: (request: AuditionRequest) => void;
  setDrum: (midi: number, replacement?: string | null) => void;
  save: () => void;
}) {
  const sounds = useMemo(() => describeDrumSounds(labSoundPack, instrumentId), [instrumentId]);
  const keys = useMemo(() => describeDrumKeys(source, mapping, row.id, instrumentId, labSoundPack, settings.drumMap),
    [source, mapping, row.id, instrumentId, settings.drumMap]);
  const unresolved = keys.filter(key => key.targetKey === undefined || key.targetKey !== null && !sounds.some(sound => sound.key === key.targetKey)).length;
  return <details className="drum-mapping" data-drum-track={row.id}>
    <summary>Ánh xạ phím trống {keys.length > 0 && <small>{keys.length} phím{unresolved > 0 && ` · ${unresolved} cần chọn`}</small>}</summary>
    {!keys.length ? <p className="section-empty">Chọn section và bật quyền phát nếu cần để xem các phím trống.</p> : <>
      <div className="drum-rows">
        {keys.map(key => {
          const target = sounds.find(sound => sound.key === key.targetKey);
          const setting = settings.drumMap?.[String(key.midi)];
          return <div key={key.midi} className={`drum-key${key.targetKey === undefined ? " unresolved" : ""}`}>
            <div><strong>MIDI {key.midi}</strong><small>{key.sourceLabel}</small></div>
            <select aria-label={`Tiếng trống thay thế MIDI ${key.midi} kênh ${row.sourceChannel}`} disabled={locked}
              value={setting === null ? "@omit" : (setting ?? "@auto")} onChange={event => {
                const next = event.target.value;
                setDrum(key.midi, next === "@auto" ? undefined : next === "@omit" ? null : next);
              }}>
              <option value="@auto">{setting === undefined && target ? `Gợi ý · ${target.label}` : "Theo gợi ý"}</option>
              <option value="@omit">Bỏ qua phím này</option>
              {sounds.map(sound => <option value={sound.key} key={sound.key}>{sound.label}</option>)}
              {typeof setting === "string" && !sounds.some(sound => sound.key === setting) && <option value={setting} disabled>{setting} · thiếu mẫu</option>}
            </select>
            <button type="button" aria-label={`Nghe phím MIDI ${key.midi} kênh ${row.sourceChannel}`} disabled={!target}
              onClick={() => target && audition({ instrumentId, hit: target.hit, articulation: target.articulation, rootMidi: target.rootMidi, velocity: target.velocity })}>Nghe</button>
            {key.targetKey !== null && !target && <small className="track-warning">Cần chọn mẫu hoặc bỏ qua phím này.</small>}
          </div>;
        })}
      </div>
      <button type="button" className="save-drum" disabled={locked} onClick={save}>Lưu ánh xạ kit</button>
    </>}
  </details>;
}

function InstrumentFallbacks({ row, instrumentId, settings, setOptions, blockedRange, disabled }: {
  row: SffLabTrack;
  instrumentId: string;
  settings: SffTrackSettings;
  setOptions: (edit: SffTrackSettings) => void;
  blockedRange: boolean;
  disabled: boolean;
}) {
  const target = instrumentInfo(instrumentId);
  if (!target) return null;
  const missing = row.articulations.filter(articulation => !target.articulations?.includes(articulation));
  const outside = blockedRange || !!row.midiRange && !!target.keyRange && (row.midiRange[0] < target.keyRange[0] || row.midiRange[1] > target.keyRange[1]);
  // R13: the register choice is always shown in Advanced settings, so the automatic default (allowed) can be seen and changed.
  const registerChoice = outside || !!target.keyRange;
  if (!missing.length && !registerChoice) return null;
  return <div className="track-fallbacks">
    {missing.length > 0 && <label title={missing.join(", ")}><input type="checkbox" checked={!!settings.allowArticulationFallback} disabled={disabled}
      onChange={event => setOptions({ allowArticulationFallback: event.target.checked })} /> Thiếu {missing.join(", ")} · cho dùng articulation mặc định</label>}
    {registerChoice && <label><input type="checkbox" checked={settings.allowOutOfRange ?? true} disabled={disabled}
      onChange={event => setOptions({ allowOutOfRange: event.target.checked })} /> Ngoài âm vực · cho nội suy mẫu</label>}
  </div>;
}

/** Per-track technical detail (R13: Advanced settings): source voice and CASM, drum key mapping, sample and register handling. */
export function TrackAdvanced({ rows, source, mapping, settings, locked, setOptions, setDrum, saveDrum, saveVoice, audition, rangeBlocked = [], savedVoices }: {
  rows: readonly SffLabTrack[];
  source?: SffSource;
  mapping?: SectionMapping;
  settings: Readonly<Record<string, SffTrackSettings>>;
  locked: boolean;
  setOptions: (id: string, edit: SffTrackSettings) => void;
  setDrum: (id: string, midi: number, replacement?: string | null) => void;
  saveDrum: (row: SffLabTrack) => void;
  saveVoice: (row: SffLabTrack) => void;
  audition: (request: AuditionRequest) => void;
  rangeBlocked?: readonly string[];
  savedVoices: Readonly<Record<string, string>>;
}) {
  const alternates = (row: SffLabTrack) => rows.filter(other => other.id !== row.id && other.destinationChannels.some(channel => row.destinationChannels.includes(channel)));
  if (!rows.length) return <p className="section-empty">Chưa có track.</p>;
  return <div className="track-advanced-list" data-testid="track-advanced">
    {rows.map(row => {
      const choice = settings[row.id] ?? {};
      const instrument = choice.instrumentId ?? "";
      const compatible = !!instrument && row.compatibleInstruments.includes(instrument);
      return <details className="track-advanced" open key={row.id} data-track-advanced={row.id}>
        <summary>{row.sourceVoice || `Kênh ${row.sourceChannel}`} <small>Nguồn {row.sourceChannel}{row.destinationChannels.length > 0 ? ` → Đích ${row.destinationChannels.join(", ")}` : ""}{row.role ? ` · ${row.role}` : ""} · {instrumentInfo(instrument)?.displayName ?? (instrument || "chưa chọn âm sắc")}</small></summary>
        <div className="track-advanced-body">
          {row.sourcePrograms.length > 0 && <p className="hint">Chương trình nguồn {row.sourcePrograms.join(", ")}</p>}
          {alternates(row).length > 0 && <small className="casm-alternate" title="Chỉ một trong các track này phát tại một thời điểm, tùy hợp âm (CASM). Mỗi track có mixer riêng.">Thay thế theo CASM với kênh {alternates(row).map(other => other.sourceChannel).join(", ")}</small>}
          {source && <SourceDetails row={row} source={source} />}
          <div className="track-advanced-actions">
            {compatible && <button type="button" className="audition-track" aria-label={`Nghe thử âm sắc đã chọn cho kênh ${row.sourceChannel}`} onClick={() => audition({ instrumentId: instrument })}>Nghe thử âm sắc</button>}
            {compatible && bankTriple.test(row.sourceBank) && <button type="button" className="save-voice" disabled={locked} aria-label={`Lưu voice mặc định kênh ${row.sourceChannel}`}
              onClick={() => saveVoice(row)}>{savedVoices[row.sourceBank] === instrument ? "Đã lưu mặc định" : "Lưu mặc định"}</button>}
          </div>
          {row.kind === "drum" && source && compatible && <DrumMapping row={row} source={source} mapping={mapping} instrumentId={instrument}
            settings={choice} locked={locked} audition={audition} setDrum={(midi, replacement) => setDrum(row.id, midi, replacement)} save={() => saveDrum(row)} />}
          {row.kind === "pitched" && instrument && <InstrumentFallbacks row={row} instrumentId={instrument} settings={choice}
            disabled={locked} blockedRange={rangeBlocked.includes(row.id)} setOptions={edit => setOptions(row.id, edit)} />}
        </div>
      </details>;
    })}
  </div>;
}

export function TrackMixer({ rows, source, mapping, settings, mix, locked, setInstrument, setTrackMix, setOptions, setDrum, saveDrum, saveVoice, audition, rangeBlocked = [], savedVoices, levels, roles = {}, compact = false, heading, actions, focusTrackId, onFocusTrack }: {
  /** R16E: the track the Style Editor is showing; clicking a track's name shows it there. */
  focusTrackId?: string;
  onFocusTrack?: (trackId: string) => void;
  /** R13: the table of the Style's tracks without the technical detail (that is in Advanced settings). */
  compact?: boolean;
  heading?: string;
  actions?: React.ReactNode;
  rows: readonly SffLabTrack[];
  source?: SffSource;
  mapping?: SectionMapping;
  settings: Readonly<Record<string, SffTrackSettings>>;
  mix: MixerSettings;
  locked: boolean;
  setInstrument: (id: string, value: string) => void;
  setTrackMix: (id: string, edit: Partial<TrackMix>) => void;
  setOptions: (id: string, edit: SffTrackSettings) => void;
  setDrum: (id: string, midi: number, replacement?: string | null) => void;
  saveDrum: (row: SffLabTrack) => void;
  saveVoice: (row: SffLabTrack) => void;
  audition: (request: AuditionRequest) => void;
  rangeBlocked?: readonly string[];
  savedVoices: Readonly<Record<string, string>>;
  /** Live meter readings while the Style plays. */
  levels?: MixLevels;
  /** Musical role of each track (Basic Mix classification), shown beside the track name. */
  roles?: Readonly<Record<string, MixRole>>;
}) {
  const alternates = (row: SffLabTrack) => rows.filter(other => other.id !== row.id && other.destinationChannels.some(channel => row.destinationChannels.includes(channel)));
  const soloActive = rows.some(row => mix.tracks[row.id]?.solo && !mix.tracks[row.id]?.mute);
  return <section className="panel mixer-panel" aria-labelledby="mixer-heading">
    <header className="panel-heading"><div><h2 id="mixer-heading">{heading ?? "Track và âm sắc"}</h2></div><span>{rows.length} track</span>{actions}</header>
    {rows.length === 0 ? <p className="section-empty">Chọn một section nguồn để xem các track.</p> : <div className="mixer-table" role="table" aria-label="Mixer từng track">
      <div className="mixer-row mixer-table-heading" role="row"><span role="columnheader">Voice nguồn</span><span role="columnheader">Âm sắc phát</span><span role="columnheader">Volume</span><span role="columnheader">Mức</span><span role="columnheader">Pan</span><span role="columnheader">Solo / Mute</span></div>
      {rows.map(row => {
        const state = mix.tracks[row.id] ?? row.mix;
        const choice = settings[row.id] ?? {};
        const instrument = choice.instrumentId ?? "";
        const options = new Map<string, typeof labInstrumentCatalog[number][]>();
        for (const item of labInstrumentCatalog) {
          if (!row.compatibleInstruments.includes(item.id)) continue;
          const items = options.get(item.family) ?? [];
          items.push(item);
          options.set(item.family, items);
        }
        return <div className={`mixer-row${state.mute || (soloActive && !state.solo) ? " muted" : ""}${focusTrackId === row.id ? " focus" : ""}`} role="row" key={row.id} data-track-id={row.id}>
          <div role="cell" className="track-identity" {...(onFocusTrack ? { onClick: () => onFocusTrack(row.id), title: "Xem track này trong Style Editor" } : {})}><strong>{row.sourceVoice || `Kênh ${row.sourceChannel}`}{roles[row.id] && <span className="role-badge" data-role={roles[row.id]}>{roleLabels[roles[row.id]]}</span>}</strong>
            {!compact && alternates(row).length > 0 && <small className="casm-alternate" title="Chỉ một trong các track này phát tại một thời điểm, tùy hợp âm (CASM). Mỗi track có mixer riêng.">Thay thế theo CASM với kênh {alternates(row).map(other => other.sourceChannel).join(", ")}</small>}
            {!compact && <small>Nguồn {row.sourceChannel}{row.destinationChannels.length > 0 ? ` → Đích ${row.destinationChannels.join(", ")}` : ""}{row.role ? ` · ${row.role}` : ""}{row.sourcePrograms.length ? ` · ${row.sourcePrograms.join(", ")}` : ""}</small>}
            {!compact && source && <SourceDetails row={row} source={source} />}
          </div>
          <div role="cell" className="track-instrument-cell">
            <label className="mobile-mixer-label" htmlFor={`instrument-${row.id}`}>Âm sắc phát</label>
            <div className="track-instrument-select"><select id={`instrument-${row.id}`} aria-label={`Âm sắc kênh ${row.sourceChannel}`} value={instrument} disabled={locked}
              onChange={event => setInstrument(row.id, event.target.value)}><option value="" disabled>Chọn âm sắc</option>
              {Array.from(options, ([family, instruments]) => <optgroup label={familyName(family)} key={family}>
                {instruments.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
              </optgroup>)}
              {instrument && !row.compatibleInstruments.includes(instrument) && <option value={instrument} disabled>{instrument} · thiếu âm sắc tương thích</option>}
            </select></div>
            {!compact && instrument && row.compatibleInstruments.includes(instrument) &&
              <button type="button" className="audition-track" aria-label={`Nghe thử âm sắc đã chọn cho kênh ${row.sourceChannel}`} onClick={() => audition({ instrumentId: instrument })}>Nghe thử</button>}
            {!compact && instrument && row.compatibleInstruments.includes(instrument) && bankTriple.test(row.sourceBank) &&
              <button type="button" className="save-voice" disabled={locked} aria-label={`Lưu voice mặc định kênh ${row.sourceChannel}`}
                onClick={() => saveVoice(row)}>{savedVoices[row.sourceBank] === instrument ? "Đã lưu mặc định" : "Lưu mặc định"}</button>}
          </div>
          <label role="cell" className="track-volume"><span className="mobile-mixer-label">Volume</span><input type="range" min="-60" max="6" step="0.1" aria-label={`Volume kênh ${row.sourceChannel}`} value={state.gainDb}
            onChange={event => setTrackMix(row.id, { gainDb: Number(event.target.value) })} /><output>{Number(state.gainDb.toFixed(1))} dB</output></label>
          <div role="cell" className="track-meter"><LevelMeter reading={levels?.tracks[row.id]} label={`Mức kênh ${row.sourceChannel}`} />
            {levels?.tracks[row.id]?.clipped && <small className="track-warning" role="status">Clip ở kênh {row.sourceChannel}: hạ Volume.</small>}</div>
          <label role="cell" className="track-volume track-pan"><span className="mobile-mixer-label">Pan</span><input type="range" min="-1" max="1" step="0.01" aria-label={`Pan kênh ${row.sourceChannel}`} value={state.pan}
            onChange={event => setTrackMix(row.id, { pan: Number(event.target.value) })} /><output>{panDisplay(state.pan)}</output></label>
          <div role="cell" className="mix-toggles"><button type="button" className="toggle" aria-label={`Solo kênh ${row.sourceChannel}`} aria-pressed={state.solo} onClick={() => setTrackMix(row.id, { solo: !state.solo })}>Solo</button>
            <button type="button" className="toggle" aria-label={`Mute kênh ${row.sourceChannel}`} aria-pressed={state.mute} onClick={() => setTrackMix(row.id, { mute: !state.mute })}>Mute</button></div>
          {!compact && row.kind === "drum" && source && instrument && row.compatibleInstruments.includes(instrument) &&
            <div role="cell" className="mixer-row-detail"><DrumMapping row={row} source={source} mapping={mapping} instrumentId={instrument}
              settings={choice} locked={locked} audition={audition} setDrum={(midi, replacement) => setDrum(row.id, midi, replacement)} save={() => saveDrum(row)} /></div>}
          {!compact && row.kind === "pitched" && instrument && <div role="cell" className="mixer-row-detail pitched-row-detail"><InstrumentFallbacks row={row} instrumentId={instrument} settings={choice}
            disabled={locked} blockedRange={rangeBlocked.includes(row.id)} setOptions={edit => setOptions(row.id, edit)} /></div>}
        </div>;
      })}
    </div>}
  </section>;
}
