import { useMemo } from "react";
import { describeStyleCoverage, type PackForImport, type SectionMapping, type SffSource, type SffTrackSettings } from "../sff-style";

const statusText = { exact: "đúng hit", alias: "đúng hit (tên khác)", substituted: "thay thế cùng họ", skipped: "bỏ qua" } as const;

/**
 * R14 · One preflight report for the whole Style, inside the existing compatibility report: for every track the kit and key layout,
 * the instrument, the share of notes that sound, and every key with its status. All problems are listed at once, never just the first.
 */
export function CoverageReport({ source, mapping, settings, pack }: {
  source: SffSource;
  mapping: SectionMapping | undefined;
  settings: Readonly<Record<string, SffTrackSettings>>;
  pack: PackForImport;
}) {
  const coverage = useMemo(() => { try { return describeStyleCoverage(source, mapping, { soundPack: pack, tracks: settings }); } catch { return undefined; } }, [source, mapping, settings, pack]);
  if (!coverage || !coverage.tracks.length) return null;
  return <div className="coverage-report" data-testid="coverage-report">
    <h4>Độ phủ theo track · {Math.round(coverage.fraction * 100)}% nốt phát được ({coverage.playable}/{coverage.notes})</h4>
    <table>
      <thead><tr><th>Track</th><th>Loại</th><th>Âm sắc</th><th>Phát được</th></tr></thead>
      <tbody>{coverage.tracks.map(track => <tr key={track.trackId} data-track-coverage={track.trackId} className={track.blocked || track.belowThreshold ? "blocked" : undefined}>
        <td>{track.trackId} · {track.voice}</td>
        <td>{track.kind === "drum" ? `Kit${track.layout === "dance" ? " (Dance)" : track.layout === "sfx" ? " (SFX)" : ""}` : track.family ?? "Chưa rõ họ"}</td>
        <td>{track.instrumentId ?? "—"}{track.muted ? " · tắt tiếng" : ""}</td>
        <td>{track.notes ? `${Math.round(track.fraction * 100)}% (${track.playable}/${track.notes})` : "không có nốt"}</td>
      </tr>)}</tbody>
    </table>
    {coverage.tracks.filter(track => track.keys.some(key => key.status !== "exact")).map(track =>
      <details key={track.trackId} className="coverage-keys">
        <summary>{track.trackId} · các phím cần lưu ý</summary>
        <ul>{track.keys.filter(key => key.status !== "exact").map(key => <li key={key.midi}>
          MIDI {key.midi} · {key.label}{key.confidence === "convention" ? " (quy ước)" : ""} · {key.notes} nốt · {key.manual ? "bạn đã chọn" : statusText[key.status]}
          {key.via ? ` → ${key.via}` : ""}</li>)}</ul>
      </details>)}
  </div>;
}
