import { useMemo, useState } from "react";
import type { MixerSettings } from "../model";
import { classifyRoles, computeBasicMix, defaultSourceWeight, genreGroups, genreLabels, mixRoles, roleLabels, type BasicMixResult, type GenreGroup, type MixRole } from "../style-library/basic-mix";
import { sameStoredMixer } from "../style-library/mixer-state";
import type { StemMeasurements } from "./measure-stems";
import { toBasicTracks, type MixTrackInfo } from "./mix-input";

export type MixListening = "before" | "after";

export interface BasicMixPanelProps {
  readonly tracks: readonly MixTrackInfo[];
  readonly mixer: MixerSettings;
  /** Mixer at the moment the editor opened it (importer faders, or the stored revision): "Reset" goes back here. */
  readonly baseline: MixerSettings;
  /** Source Mix: the faders the Style came with. "Giữ nguyên Source Mix" goes back here, whatever was edited since. */
  readonly sourceMixer: MixerSettings;
  readonly genre: GenreGroup;
  readonly onGenre: (genre: GenreGroup) => void;
  /** Renders each track alone through the real engine and measures it. Absent when the Style cannot be played yet. */
  readonly measure?: (onProgress: (done: number, total: number) => void, signal: AbortSignal) => Promise<StemMeasurements>;
  readonly unavailable?: string;
  readonly locked: boolean;
  /** Mixer before the latest Basic Mix was applied; present only after an apply. */
  readonly before?: MixerSettings;
  readonly listening: MixListening;
  readonly onListening: (value: MixListening) => void;
  readonly onApply: (gains: Readonly<Record<string, number>>, result: BasicMixResult) => void;
  readonly onKeepSource: () => void;
  readonly onReset: () => void;
}

const fixed = (value: number) => (value > 0 ? "+" : "") + value.toFixed(1);

/**
 * Basic Mix: genre, role, Instrument Calibration, Source Mix and the loudness measured in the audition produce a STARTING mixer.
 * Nothing changes until the administrator presses Apply; the result is listed track by track first. The administrator then listens
 * (Before/After), edits by hand, and saves the Admin Style Mix. No AI is involved.
 */
export function BasicMixPanel(props: BasicMixPanelProps) {
  const { tracks, mixer, baseline, sourceMixer, genre, onGenre, measure, unavailable, locked, before, listening, onListening, onApply, onKeepSource, onReset } = props;
  const [weight, setWeight] = useState(Math.round(defaultSourceWeight * 100));
  const [measured, setMeasured] = useState<{ values: Readonly<Record<string, number | null>>; for: string }>();
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<BasicMixResult>();
  const [overrides, setOverrides] = useState<Readonly<Record<string, MixRole>>>({});
  const [abort, setAbort] = useState<AbortController>();

  const automaticRoles = useMemo(() => classifyRoles(tracks.map(track => track.evidence)), [tracks]);
  const roles = useMemo(() => ({ ...automaticRoles, ...overrides }), [automaticRoles, overrides]);
  const signature = useMemo(() => JSON.stringify(tracks.map(track => [track.id, track.evidence.instrumentId])), [tracks]);
  // A measurement belongs to the instruments it was taken with. Changing an instrument makes it stale.
  const fresh = measured?.for === signature ? measured.values : undefined;

  function compute(values = fresh): BasicMixResult {
    return computeBasicMix(toBasicTracks(tracks, roles, mixer, values), { genre, sourceWeight: weight / 100 });
  }

  async function runMeasure() {
    if (!measure) return;
    const controller = new AbortController();
    setAbort(controller);
    setError("");
    setProgress({ done: 0, total: tracks.length });
    try {
      const result = await measure((done, total) => setProgress({ done, total }), controller.signal);
      const values = Object.fromEntries(Object.entries(result).map(([id, stem]) => [id, stem.lufs]));
      setMeasured({ values, for: signature });
      setPreview(compute(values));
    } catch (failure) {
      if ((failure as Error).name !== "AbortError") setError(failure instanceof Error ? failure.message : "Không đo được.");
    } finally {
      setProgress(undefined);
      setAbort(undefined);
    }
  }

  const busy = !!progress;
  const atBaseline = sameStoredMixer(mixer, baseline);
  const atSource = sameStoredMixer(mixer, sourceMixer);

  return <section className="panel basic-mix" aria-labelledby="basic-mix-heading" data-testid="basic-mix">
    <header className="panel-heading"><div><h2 id="basic-mix-heading">Basic Mix</h2>
      <p>Bản mix khởi điểm theo thể loại, vai trò và hiệu chuẩn âm sắc. Chỉ đổi Volume; Pan, Mute và nốt nhạc giữ nguyên.</p></div></header>
    <div className="basic-mix-controls">
      <label><span>Thể loại</span><select aria-label="Thể loại cho Basic Mix" value={genre} disabled={locked || busy} onChange={event => { onGenre(event.target.value as GenreGroup); setPreview(undefined); }}>
        {genreGroups.map(group => <option key={group} value={group}>{genreLabels[group]}</option>)}</select></label>
      <label><span>Giữ ý đồ Source Mix <output>{weight}%</output></span>
        <input type="range" min="0" max="100" step="5" aria-label="Mức giữ ý đồ Source Mix" value={weight} disabled={locked || busy} onChange={event => { setWeight(Number(event.target.value)); setPreview(undefined); }} /></label>
    </div>
    <div className="basic-mix-actions">
      <button type="button" disabled={locked || busy || !measure} data-tip="Basic Mix" data-tip-off={unavailable} onClick={() => void runMeasure()}>
        {fresh ? "Đo lại mức khi nghe thử" : "Đo mức khi nghe thử"}</button>
      <button type="button" className="primary" disabled={locked || busy || !tracks.length} onClick={() => setPreview(compute())}>Tạo Basic Mix</button>
      {busy && <button type="button" onClick={() => abort?.abort()}>Hủy đo</button>}
      <span className="basic-mix-status" role="status">{busy ? `Đang đo ${progress.done}/${progress.total} track…`
        : fresh ? "Đã đo mức từng track trên đoạn nghe thử." : unavailable ?? "Chưa đo: kết quả sẽ là ước lượng từ bảng hiệu chuẩn."}</span>
    </div>
    {error && <p className="error" role="alert">{error}</p>}

    {preview && <div className="basic-mix-preview" data-testid="basic-mix-preview">
      <table>
        <caption>Xem trước ({preview.confidence === "measured" ? "dựa trên số đo" : preview.confidence === "partly-measured" ? "một phần số đo" : "ước lượng"}) · độ lớn tổng giữ nguyên{preview.headroomShiftDb !== 0 ? `, hạ chung ${fixed(preview.headroomShiftDb)} dB để chừa headroom` : ""}</caption>
        <thead><tr><th>Track</th><th>Vai trò</th><th>Trước</th><th>Sau</th><th>Đổi</th></tr></thead>
        <tbody>{tracks.map(track => {
          const row = preview.tracks[track.id];
          if (!row) return null;
          return <tr key={track.id} data-preview-track={track.id}>
            <td>{track.label}<small> {track.id}</small></td>
            <td><select aria-label={`Vai trò của ${track.label} (${track.id})`} value={roles[track.id]} disabled={busy}
              onChange={event => { setOverrides(previous => ({ ...previous, [track.id]: event.target.value as MixRole })); setPreview(undefined); }}>
              {mixRoles.map(role => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></td>
            <td>{fixed(row.beforeDb)} dB</td><td><strong>{fixed(row.afterDb)} dB</strong>{row.clamped ? <small title="Chạm giới hạn thanh trượt (-60..+6 dB)"> giới hạn</small> : null}</td>
            <td className={row.deltaDb === 0 ? "" : row.deltaDb > 0 ? "up" : "down"}>{fixed(row.deltaDb)}{row.basis !== "measured" ? " *" : ""}</td></tr>;
        })}</tbody>
      </table>
      {preview.notes.map(note => <p className="hint" key={note}>{note}</p>)}
      <div className="basic-mix-actions">
        <button type="button" className="primary" disabled={locked} onClick={() => { onApply(Object.fromEntries(Object.values(preview.tracks).map(row => [row.id, row.afterDb])), preview); setPreview(undefined); }}>Áp dụng Basic Mix</button>
        <button type="button" onClick={() => setPreview(undefined)}>Bỏ xem trước</button>
      </div>
    </div>}

    <div className="basic-mix-actions secondary">
      <button type="button" disabled={locked || atSource} onClick={onKeepSource}>Giữ nguyên Source Mix</button>
      <button type="button" disabled={locked || atBaseline} onClick={onReset}>Reset về mixer trước khi chỉnh</button>
      {before && <span className="compare" role="group" aria-label="So sánh trước và sau Basic Mix">
        <button type="button" aria-pressed={listening === "before"} onClick={() => onListening("before")}>Nghe TRƯỚC</button>
        <button type="button" aria-pressed={listening === "after"} onClick={() => onListening("after")}>Nghe SAU</button></span>}
    </div>
    {before && listening === "before" && <p className="compare-banner" role="status">Đang nghe mixer TRƯỚC khi áp dụng Basic Mix. Kéo bất kỳ thanh trượt nào để quay lại bản đang chỉnh.</p>}
  </section>;
}
