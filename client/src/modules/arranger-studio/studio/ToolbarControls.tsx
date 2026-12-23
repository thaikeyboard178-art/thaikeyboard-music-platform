import { Magnet, PanelRight, ZoomIn, ZoomOut } from "lucide-react";
import { getLang, t } from "./i18n";
import { keyLabel } from "./key-store";

export function SnapButton({ on, toggle }: { on: boolean; toggle: (on: boolean) => void }) {
  const label = getLang() === "vi" ? "Snap — bám lưới" : "Snap";
  return (
    <button type="button" aria-label={label} aria-pressed={on} data-testid="snap-toggle"
      data-tip-always="true" data-tip-keys={keyLabel("snap") || undefined}
      data-tip={label} data-tip-body={t("Clips snap to the grid when you move them.")}
      onClick={() => toggle(!on)}>
      <Magnet size={16} aria-hidden="true" />
      <span className="re-lamp" aria-hidden="true" />
    </button>
  );
}

type Zoom = { in: () => void; out: () => void; fit: () => void };
export function ToolbarTail({ zoom, open, toggle }: { zoom: Zoom; open: boolean; toggle: (open: boolean) => void }) {
  const vi = getLang() === "vi";
  return <>
    <ZoomGroup zoom={zoom}/>
    <span className="re-group">
      <button type="button" aria-pressed={open} data-testid="toggle-inspector" data-tip-always="true"
        data-tip="Inspector" data-tip-body={vi ? "Hiện hoặc ẩn cài đặt của track và clip đang chọn." : "Show or hide settings for the selected track and clip."}
        onClick={() => toggle(!open)}>
        <PanelRight size={16} aria-hidden="true" />{t("Inspector")}
      </button>
    </span>
  </>;
}

export function ZoomGroup({zoom}:{zoom:Zoom}) {
 const vi=getLang()==="vi";
 return (    <span className="re-group" role="group" aria-label={t("Zoom")}>
      <button type="button" aria-label={t("Zoom out")} data-testid="zoom-out"
        data-tip-always="true" data-tip-keys={keyLabel("zoomOut") || undefined} data-tip={t("Zoom out")}
        data-tip-body={vi ? "Hiện nhiều ô nhịp hơn." : "Show more bars at once."} onClick={zoom.out}>
        <ZoomOut size={16} aria-hidden="true" />
      </button>
      <button type="button" aria-label={t("Fit song")} data-testid="zoom-fit" data-tip-always="true"
        data-tip={t("Fit song")} data-tip-body={vi ? "Hiện toàn bài trong cửa sổ." : "Show the entire song."} onClick={zoom.fit}>
        {t("Fit")}
      </button>
      <button type="button" aria-label={t("Zoom in")} data-testid="zoom-in"
        data-tip-always="true" data-tip-keys={keyLabel("zoomIn") || undefined} data-tip={t("Zoom in")}
        data-tip-body={vi ? "Phóng to để chỉnh chi tiết." : "Enlarge the timeline for precise edits."} onClick={zoom.in}>
        <ZoomIn size={16} aria-hidden="true" />
      </button>
    </span>
);
}
