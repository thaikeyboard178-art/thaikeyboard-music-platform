import "./test-react-global";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { SnapButton, ToolbarTail } from "./ToolbarControls";
import { useRecordingEditor } from "./RecordingEditor";
import { setLang, t } from "./i18n";

const noop = () => {};
function Toolbar() {
  const editor = useRecordingEditor({
    set: { recTracks: [], clips: [] }, bar: 1920, tick: 0, spt: .001, snapOn: true, locked: false,
    edit: noop, select: noop, selectTrack: noop, sample: () => undefined, audition: noop, seek: noop, toggleSnap: noop,
  });
  return editor.toolbar({
    snap: <SnapButton on toggle={noop} />,
    tail: <ToolbarTail zoom={{ in: noop, out: noop, fit: noop }} open={false} toggle={noop} />,
  });
}
afterEach(() => setLang("en"));
for (const lang of ["en", "vi"] as const) {
  it(`R20O ${lang}: short labels, toggle semantics, named icons and tooltip policy`, () => {
    setLang(lang);
    const html = renderToStaticMarkup(<Toolbar />);
    const tag = (id: string) => {
      const control = html.match(new RegExp(`<[^<>]*data-testid="${id}"[^>]*>`))?.[0];
      expect(control, id).toBeDefined();
      return control!;
    };
    expect(tag("tool-group-clip")).toContain('role="group"');
    expect(tag("tool-group-clip")).toContain('aria-label="Clip"');
    const labels = lang === "en" ? "Select Range Split Glue Erase Draw" : "Chọn Vùng Tách Nối Tẩy Vẽ";
    const text = html.split("</button>").slice(0, 6).map(s => s.split("</svg>").at(-1)?.trim());
    expect(text).toEqual(labels.split(" "));
    expect(new Set([...text, t("Cut"), t("Delete")]).size).toBe(8);
    if (lang === "vi") {
      expect(t("Cut")).toBe("Cắt");
      expect(tag("re-splitTool")).toContain('data-tip-body="Tách clip tại vị trí bấm."');
    }
    for (const name of ["select", "range", "split", "glue", "erase", "draw"]) {
      const btn = tag("re-" + name + "Tool");
      expect(btn).toContain(`aria-pressed="${name === "select"}"`);
      expect(btn).toMatch(/data-tip-body="[^"]*clip/i);
      expect(btn).toContain("data-tip-keys=");
    }
    const icons = lang === "en" ? ["Snap", "Zoom out", "Zoom in"] : ["Snap — bám lưới", "Thu nhỏ", "Phóng to"];
    ["snap-toggle", "zoom-out", "zoom-in"].forEach((id, i) => expect(tag(id)).toContain(`aria-label="${icons[i]}"`));
    expect(tag("snap-toggle")).toContain('aria-pressed="true"');
    expect(tag("toggle-inspector")).toContain('aria-pressed="false"');
    for (const id of ["snap-toggle", "re-grid", "re-undo", "re-redo", "zoom-out", "zoom-fit", "zoom-in", "toggle-inspector"]) {
      expect(tag(id)).toContain('data-tip-always="true"');
      expect(tag(id)).toContain("data-tip-body=");
    }
    expect(tag("quantize-group")).toContain('data-tip-none="true"');
    for (const id of ["re-quantize", "re-quantize-grid", "re-quantize-percent"]) {
      expect(tag(id)).toContain("disabled");
      expect(tag(id)).not.toContain("data-tip=");
    }
  });
}
