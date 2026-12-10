import React, { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { compileArrangement, positionAt, type Arrangement } from "../arrangement";
import { PPQ, mixForTrack, type MixerSettings, type TrackMix } from "../model";
import { ArrangerPlayer } from "../player";
import { readProgressionText } from "../progression-text";
import { compileSffStyle, describeSffTracks, describeSffWarnings, suggestSectionMapping, type SectionMapping, type SffSource, type SffTrackSettings } from "../sff-style";
import { instrumentLabels, labApi, labSoundPack, resolveLabSoundPack } from "./sound-pack";

const sections = [
  { id: "main-a", label: "Main A" }, { id: "main-b", label: "Main B" },
  { id: "fill-a", label: "Fill A" }, { id: "fill-b", label: "Fill B" },
] as const;
type SectionId = typeof sections[number]["id"];
type Fixture = "sff2" | "sff1";
type SourceSelection = { fixture: Fixture } | { file: File; authorized: boolean };
type Row = ReturnType<typeof describeSffTracks>[number];

const defaultChords = "Cmaj7 | Am7 | G/B | F";
const phaseLabels = { stopped: "Đã dừng", loading: "Đang nạp âm sắc…", playing: "Đang phát", paused: "Tạm dừng" };

function describeMix(rows: readonly Row[], edits: Record<string, Partial<TrackMix>>, masterGainDb: number, score?: Arrangement): MixerSettings {
  const byId = new Map(score?.style.tracks.map(track => [track.id, track.defaultMix]));
  const tracks = Object.fromEntries(rows.map(row => [row.id, { ...row.mix, ...byId.get(row.id), ...edits[row.id] }]));
  return { masterGainDb, tracks };
}

async function loadSource(selection: SourceSelection, signal: AbortSignal): Promise<SffSource> {
  if ("file" in selection && (selection.file.size <= 0 || selection.file.size > 4 * 1024 * 1024)) {
    throw new Error("Chọn file có dung lượng từ 1 byte đến 4 MiB.");
  }
  if (import.meta.env.PROD) {
    const { requestFixture, requestImport } = await import("./browser-import");
    return "fixture" in selection
      ? requestFixture(selection.fixture, signal)
      : requestImport(await selection.file.arrayBuffer(), selection.authorized, signal);
  }
  const response = "fixture" in selection
    ? await fetch(`${labApi}/fixture?format=${selection.fixture}`, { signal })
    : await fetch(`${labApi}/analyze?authorized=${selection.authorized ? "1" : "0"}`, {
      method: "POST", body: await selection.file.arrayBuffer(), signal, headers: { "Content-Type": "application/octet-stream" },
    });
  const result = await response.json().catch(() => { throw new Error("Không đọc được phản hồi từ Style Import Lab."); }) as SffSource & { error?: string };
  if (!response.ok || result.error) throw new Error(result.error || "Không đọc được file SFF.");
  if (!Array.isArray(result.sections) || !Array.isArray(result.warnings)) throw new Error("Báo cáo phân tích không hợp lệ.");
  return result;
}

function mixerOptions(row: Row) {
  return Object.entries(instrumentLabels).filter(([id]) => row.compatibleInstruments.includes(id));
}

function Mixer({ rows, instruments, mix, locked, setInstrument, setTrackMix }: {
  rows: readonly Row[];
  instruments: Record<string, string>;
  mix: MixerSettings;
  locked: boolean;
  setInstrument: (id: string, value: string) => void;
  setTrackMix: (id: string, edit: Partial<TrackMix>) => void;
}) {
  const soloActive = rows.some(row => mix.tracks[row.id]?.solo);
  return <section className="panel mixer-panel" aria-labelledby="mixer-heading">
    <header className="panel-heading"><div><h2 id="mixer-heading">Track và âm sắc</h2><p>Đổi âm sắc và điều chỉnh từng track.</p></div><span>{rows.length} track</span></header>
    {rows.length === 0 ? <p className="section-empty">Chọn một section nguồn để xem các track.</p> : <div className="mixer-table" role="table" aria-label="Mixer từng track">
      <div className="mixer-row mixer-table-heading" role="row"><span role="columnheader">Voice nguồn</span><span role="columnheader">Âm sắc phát</span><span role="columnheader">Volume</span><span role="columnheader">Solo / Mute</span></div>
      {rows.map(row => {
        const state = mix.tracks[row.id] ?? row.mix;
        const instrument = instruments[row.id] ?? row.suggestedInstrumentId ?? "";
        return <div className={`mixer-row${state.mute || (soloActive && !state.solo) ? " muted" : ""}`} role="row" key={row.id} data-track-id={row.id}>
          <div role="cell" className="track-identity"><strong>{row.sourceVoice || `Kênh ${row.sourceChannel}`}</strong>
            <small>Nguồn {row.sourceChannel}{row.destinationChannels.length > 0 ? ` → Đích ${row.destinationChannels.join(", ")}` : ""}{row.role ? ` · ${row.role}` : ""}{row.sourcePrograms.length ? ` · ${row.sourcePrograms.join(", ")}` : ""}</small>
          </div>
          <div role="cell"><label className="mobile-mixer-label" htmlFor={`instrument-${row.id}`}>Âm sắc phát</label><select id={`instrument-${row.id}`} aria-label={`Âm sắc kênh ${row.sourceChannel}`} value={instrument} disabled={locked}
            onChange={event => setInstrument(row.id, event.target.value)}><option value="" disabled>{row.compatibleInstruments.length ? "Chọn âm sắc" : "Thiếu âm sắc phù hợp"}</option>
            {mixerOptions(row).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
          <label role="cell" className="track-volume"><input type="range" min="-60" max="6" step="0.1" aria-label={`Volume kênh ${row.sourceChannel}`} value={state.gainDb}
            onChange={event => setTrackMix(row.id, { gainDb: Number(event.target.value) })} /><output>{Number(state.gainDb.toFixed(1))} dB</output></label>
          <div role="cell" className="mix-toggles"><button type="button" className="toggle" aria-label={`Solo kênh ${row.sourceChannel}`} aria-pressed={state.solo} onClick={() => setTrackMix(row.id, { solo: !state.solo })}>Solo</button>
            <button type="button" className="toggle" aria-label={`Mute kênh ${row.sourceChannel}`} aria-pressed={state.mute} onClick={() => setTrackMix(row.id, { mute: !state.mute })}>Mute</button></div>
        </div>;
      })}
    </div>}
  </section>;
}

export function StyleImportLab() {
  const [selection, setSelection] = useState<SourceSelection>({ fixture: "sff2" });
  const [source, setSource] = useState<SffSource>();
  const [sourceError, setSourceError] = useState("");
  const [loading, setLoading] = useState(true);
  const [mapping, setMapping] = useState<SectionMapping>({});
  const [instruments, setInstruments] = useState<Record<string, string>>({});
  const [mixEdits, setMixEdits] = useState<Record<string, Partial<TrackMix>>>({});
  const [masterGainDb, setMasterGainDb] = useState(-9);
  const [chords, setChords] = useState(defaultChords);
  const [playError, setPlayError] = useState("");
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const [active, setActive] = useState<{ id: SectionId; score: Arrangement }>();
  const [snapshot, setSnapshot] = useState<ReturnType<ArrangerPlayer["snapshot"]>>({ phase: "stopped", tick: 0, error: "" });
  const [player] = useState(() => {
    const session = new ArrangerPlayer(() => setSnapshot(session.snapshot()), resolveLabSoundPack);
    return session;
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const rememberedSource = useRef<Fixture | File | undefined>(undefined);

  useEffect(() => {
    const abort = new AbortController();
    const prior = "fixture" in selection ? selection.fixture : selection.file;
    const changedFile = prior !== rememberedSource.current;
    player.stop();
    setActive(undefined);
    setPlayError("");
    setWarnings([]);
    setLoading(true);
    setSourceError("");
    if (changedFile) {
      setSource(undefined);
      setMapping({});
      setInstruments({});
      setMixEdits({});
    }
    void loadSource(selection, abort.signal).then(result => {
      if (abort.signal.aborted) return;
      rememberedSource.current = prior;
      setSource(result);
      if (changedFile) {
        const suggestions = suggestSectionMapping(result);
        setMapping(Object.fromEntries(sections.map(({ id }) => [id, suggestions[id]])));
      }
    }).catch(error => {
      if (abort.signal.aborted) return;
      setSourceError(error instanceof Error ? error.message : "Không đọc được file SFF.");
    }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [selection, player]);

  useEffect(() => {
    if (snapshot.phase !== "playing") return;
    const clock = window.setInterval(() => setSnapshot(player.snapshot()), 80);
    return () => window.clearInterval(clock);
  }, [player, snapshot.phase]);

  useEffect(() => {
    const suspend = () => { if (document.hidden) player.pause(); };
    document.addEventListener("visibilitychange", suspend);
    return () => {
      document.removeEventListener("visibilitychange", suspend);
      player.dispose();
    };
  }, [player]);

  const { rows, mappingError, preflightWarnings } = useMemo(() => {
    if (!source) return { rows: [], mappingError: "", preflightWarnings: [] };
    try {
      const mapped = Object.values(mapping).some(Boolean) ? mapping : undefined;
      return { rows: describeSffTracks(source, mapped), mappingError: "", preflightWarnings: describeSffWarnings(source, mapped) };
    } catch (error) {
      return { rows: describeSffTracks(source), mappingError: error instanceof Error ? error.message : "Ánh xạ section không hợp lệ.", preflightWarnings: source.warnings };
    }
  }, [source, mapping]);
  const mix = useMemo(() => describeMix(rows, mixEdits, masterGainDb, active?.score), [rows, mixEdits, masterGainDb, active]);
  useEffect(() => { player.setMix(mix); }, [player, mix]);

  const now = active && snapshot.phase !== "stopped" ? positionAt(active.score, snapshot.tick) : undefined;
  const sourceSections = source?.sections ?? [];
  const tempo = active?.score.tempoBpm ?? sourceSections.find(section => section.name === mapping["main-a"])?.bpm;
  const locked = snapshot.phase === "playing" || snapshot.phase === "loading";
  const problem = mappingError || playError || snapshot.error;
  const notes = [...new Set([...preflightWarnings, ...warnings])];
  const file = "file" in selection ? selection.file : undefined;
  const sourceName = file?.name ?? `Fixture nguyên bản ${"fixture" in selection && selection.fixture === "sff1" ? "SFF1" : "SFF2"}`;
  const ready = !loading && !sourceError && !mappingError && source?.playbackAuthorized === true && ("fixture" in selection || selection.authorized);

  function resetPlay() {
    player.stop();
    setActive(undefined);
    setPlayError("");
    setWarnings([]);
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const newFile = input.files?.[0];
    if (newFile) {
      resetPlay();
      setSelection({ file: newFile, authorized: false });
      input.value = "";
    }
  }

  function setTrackMix(id: string, edit: Partial<TrackMix>) {
    setMixEdits(previous => ({ ...previous, [id]: { ...previous[id], ...edit } }));
  }

  function play(id: SectionId) {
    if (!source || !ready || !mapping[id]) return;
    resetPlay();
    try {
      const tracks: Record<string, SffTrackSettings> = Object.fromEntries(Object.entries(instruments).filter(([, instrumentId]) => instrumentId).map(([row, instrumentId]) => [row, { instrumentId }]));
      const { style, warnings: messages } = compileSffStyle(source, { sections: { [id]: mapping[id] }, tracks, soundPack: labSoundPack, title: sourceName });
      setWarnings(messages);
      const progression = readProgressionText(chords, PPQ * 4 * style.meter.numerator / style.meter.denominator);
      const sectionMix: MixerSettings = { masterGainDb, tracks: Object.fromEntries(style.tracks.map(track => [track.id, {
        ...mixForTrack({ masterGainDb, tracks: {} }, track), ...mixEdits[track.id],
      }])) };
      const score = compileArrangement(style, {
        schemaVersion: 1, id: "style-import-lab", revision: 1, title: sourceName, style, tempoBpm: style.defaultTempoBpm, transposeSemitones: 0,
        sections: [{ id, type: id }], harmony: { mode: "global", progression }, mixer: sectionMix,
      });
      if (!score.events.length) throw new Error("Không có nốt phát cho section và hợp âm đã chọn. Kiểm tra điều kiện CASM.");
      setActive({ id, score });
      void player.play(score, score.tempoBpm, sectionMix);
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : "Không phát được section.");
    }
  }

  return <main className="lab">
    <header className="lab-heading">
      <p className="brand">THAIKEYBOARD <span>ARRANGER STUDIO</span></p>
      <h1>Style Import Lab</h1>
      <p>Ánh xạ section, chọn âm sắc và nghe thử SFF với hòa âm của bạn.</p>
    </header>

    <section className="panel source-panel" aria-labelledby="source-heading">
      <div className="source-information"><h2 id="source-heading">Style nguồn</h2><strong>{sourceName}</strong>
        <p role="status">{loading ? "Đang đọc file…" : sourceError ? "Đọc file thất bại" : source ? `${source.format} · ${source.ppq} PPQ · ${sourceSections.length} section` : "Chọn một file hoặc fixture."}{file && import.meta.env.PROD ? " · Xử lý trong trình duyệt" : ""}</p>
      </div>
      <div className="source-actions">
        <button type="button" disabled={loading && "fixture" in selection && selection.fixture === "sff2"} className="subtle" onClick={() => setSelection({ fixture: "sff2" })}>Fixture SFF2</button>
        <button type="button" disabled={loading && "fixture" in selection && selection.fixture === "sff1"} className="subtle" onClick={() => setSelection({ fixture: "sff1" })}>Fixture SFF1</button>
        <button type="button" className="primary upload" onClick={() => fileInput.current?.click()}>Mở file style</button>
        <input ref={fileInput} type="file" accept=".sty,.prs,.sst,.bcs,.mid,.sff,.sff2,application/octet-stream" onChange={selectFile} aria-label="Tải lên file style" hidden />
      </div>
      {file && <label className="authorization"><input type="checkbox" checked={"authorized" in selection && selection.authorized} onChange={event => {
        resetPlay();
        setSelection({ file, authorized: event.target.checked });
      }} /><span>Tôi có quyền dựng và phát thử file này.</span></label>}
      {sourceSections.length > 0 && <details className="discovered-sections"><summary>Danh sách section</summary>
        <ul>{sourceSections.map((section, index) => <li key={`${index}-${section.name}`}>{section.name} <small>{section.bars} ô · {section.bpm} BPM</small></li>)}</ul></details>}
      {sourceError && <p role="alert" className="error">{sourceError}</p>}
    </section>

    <div className="audition-grid">
      <section className="panel sections-panel" aria-labelledby="sections-heading">
        <header className="panel-heading"><div><h2 id="sections-heading">Ánh xạ section</h2><p>{sourceSections.length > 0 ? `Đã phát hiện ${sourceSections.length} section nguồn` : "Mở file style để đọc các section."}</p></div></header>
        <div className="section-options" data-testid="section-mapping">
          {sections.map(({ id, label }) => <label className="section-choice" key={id}>
            <span>{label}</span><select aria-label={`Section nguồn cho ${label}`} value={mapping[id] ?? ""} disabled={loading || locked || !sourceSections.length} onChange={event => {
              resetPlay();
              setMapping(previous => ({ ...previous, [id]: event.target.value || undefined }));
            }}>
              <option value="">Chưa gán</option>
              {sourceSections.map((section, index) => <option key={`${index}-${section.name}`} value={section.name}>{section.name} · {section.bars} ô</option>)}
            </select>
          </label>)}
        </div>
      </section>

      <section className="transport" aria-labelledby="audition-heading">
        <header className="transport-heading"><div><h2 id="audition-heading">Nghe thử</h2><p>{tempo ? `${tempo} BPM · ` : ""}{now ? `${now.chord?.symbol ?? "—"} · Ô ${now.bar} · Phách ${now.beat}` : "Chọn section để phát"}</p></div>
          <button type="button" className="stop" disabled={snapshot.phase === "stopped"} onClick={resetPlay}>Dừng</button>
        </header>
        <div className="progress" aria-hidden="true"><div style={{ width: active ? `${Math.min(100, snapshot.tick / active.score.durationTicks * 100)}%` : "0%" }} /></div>
        <div className="play-grid" aria-label="Phát section">
          {sections.map(({ id, label }) => <button key={id} type="button" aria-label={`Phát ${label}`} className={active?.id === id && locked ? "playing" : ""} disabled={!ready || !mapping[id] || (active?.id === id && locked)} onClick={() => play(id)}>
            <span className="play-icon" aria-hidden="true" /> {label}
          </button>)}
        </div>
        <label className="chord-input"><span>Hợp âm</span><input type="text" inputMode="text" spellCheck={false} placeholder={defaultChords} value={chords} disabled={locked}
          onChange={event => { setChords(event.target.value); setPlayError(""); }} aria-describedby="chord-help" /></label>
        <p className="chord-help" id="chord-help">Tách ô bằng dấu |. Viết G/B để thử bass đảo.</p>
        <div className="transport-foot"><p role="status" data-testid="playback-status">{!ready && file && !loading && !sourceError ? "Đang ở chế độ phân tích." : phaseLabels[snapshot.phase]}</p>
          <label className="master-volume"><span>Master</span><input type="range" min="-32" max="0" step="1" value={masterGainDb} aria-label="Master volume" onChange={event => setMasterGainDb(Number(event.target.value))}/><output>{masterGainDb} dB</output></label></div>
        {problem && <p className="error" role="alert">{problem}</p>}
      </section>
    </div>

    <Mixer rows={rows} mix={mix} instruments={instruments} locked={locked || loading} setInstrument={(id, value) => {
      resetPlay(); setInstruments(previous => ({ ...previous, [id]: value }));
    }} setTrackMix={setTrackMix}/>

    {notes.length > 0 && <details className="panel warnings">
      <summary>Cảnh báo tương thích <span>{notes.length}</span></summary>
      <ul>{notes.map(note => <li key={note}>{note}</li>)}</ul>
    </details>}
  </main>;
}
