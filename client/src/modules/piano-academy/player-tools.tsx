import React, { useLayoutEffect, useRef } from "react";
import { Music2, Piano, Timer, Volume2, ZoomIn } from "lucide-react";
import type { FloatingTool } from "./floating-window";
import { fullKeys, Keyboard } from "./keyboard";
import { MasterVolumeSlider, type PlayerVolume } from "./player-volume";

export const glossaryTitles = {
  2: "Nhóm hai phím đen",
  3: "Nhóm ba phím đen",
};
const explanations = {
  2: "Tìm hai phím đen đứng cạnh nhau. Nhìn sang phải qua khoảng trống rộng hơn, em sẽ thấy một nhóm ba.",
  3: "Tìm ba phím đen đứng cạnh nhau. Qua khoảng trống tiếp theo, nhóm hai lại xuất hiện. Quy luật này lặp lại dọc bàn phím.",
};
export type GlossaryTool = keyof typeof glossaryTitles;
export type Tool = GlossaryTool | FloatingTool;

export function ToolsMenu({
  open,
  master,
  shortcuts,
  setShortcuts,
}: {
  open: (tool: Tool) => void;
  master: PlayerVolume;
  shortcuts: boolean;
  setShortcuts: (enabled: boolean) => void;
}) {
  return (
    <div className="tools-menu">
      <div className="tools-primary">
        <section>
          <h3>Bàn phím</h3>
          <button
            type="button"
            className="entry tool-entry"
            data-tool="piano"
            onClick={() => open("piano")}
          >
            <Piano aria-hidden="true" /> Bàn phím ảo
          </button>
        </section>
        <section>
          <h3>Âm thanh</h3>
          <button
            type="button"
            className="entry tool-entry"
            data-tool="metronome"
            onClick={() => open("metronome")}
          >
            <Timer aria-hidden="true" /> Metronome
          </button>
        </section>
      </div>
      <label className="tool-master-level">
        Âm lượng tổng <MasterVolumeSlider master={master} />
      </label>
      <section>
        <h3>Tra cứu kiến thức</h3>
        <div className="tool-terms">
          {([2, 3] as const).map(group => (
            <button
              type="button"
              className="entry tool-entry"
              key={group}
              data-tool={group}
              onClick={() => open(group)}
            >
              {glossaryTitles[group]}
            </button>
          ))}
        </div>
      </section>
      <section className="tool-shortcuts">
        <label>
          <input
            type="checkbox"
            checked={shortcuts}
            onChange={event => setShortcuts(event.currentTarget.checked)}
          />
          Dùng phím tắt của Player
        </label>
        <p>
          ← / → đổi trang · F đổi chế độ hiển thị · M bật/tắt tiếng · Esc đóng
          công cụ đang chọn, hộp thoại hoặc thoát chế độ tập trung.
        </p>
      </section>
    </div>
  );
}

export function BlackKeyGlossary({ group }: { group: 2 | 3 }) {
  return (
    <>
      <p>{explanations[group]}</p>
      <Keyboard group={group} silent />
    </>
  );
}

export const defaultPianoSettings = {
  labels: false,
  zoom: 1,
  region: 4,
  group: 2,
};

type PianoSettings = typeof defaultPianoSettings;

export function PianoTool({
  settings,
  changeSettings,
  master,
}: {
  settings: PianoSettings;
  changeSettings: (change: Partial<PianoSettings>) => void;
  master: PlayerVolume;
}) {
  const { group, labels, zoom, region } = settings;
  const regionNote = region === 0 ? 21 : (region + 1) * 12;
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const position =
      fullKeys.find(key => key.midi === regionNote)?.position ?? 0;
    const centre = () => {
      const keyWidth = (el.scrollWidth - 10) / 52;
      el.scrollLeft = 5 + position * keyWidth - el.clientWidth / 4;
    };
    centre();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(centre);
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [zoom, regionNote]);
  return (
    <section className="instrument">
      <div className="piano-settings">
        <label>
          <input
            type="checkbox"
            checked={labels}
            onChange={event =>
              changeSettings({ labels: event.currentTarget.checked })
            }
          />
          Tên nốt
        </label>
        <label className="piano-level" title="Âm lượng tổng">
          <Volume2 aria-hidden="true" />
          <MasterVolumeSlider master={master} />
        </label>
        <label title="Thu phóng">
          <ZoomIn className="piano-setting-icon" aria-hidden="true" />
          <span className="piano-setting-label">Thu phóng</span>
          <select
            aria-label="Thu phóng"
            value={zoom}
            onChange={event =>
              changeSettings({ zoom: Number(event.currentTarget.value) })
            }
          >
            {[1, 1.5, 2, 3].map(value => (
              <option key={value} value={value}>
                {value}×
              </option>
            ))}
          </select>
        </label>
        <label title="Vùng đàn">
          <Music2 className="piano-setting-icon" aria-hidden="true" />
          <span className="piano-setting-label">Vùng đàn</span>
          <select
            aria-label="Vùng đàn"
            value={region}
            onChange={event => {
              const el = viewport.current;
              changeSettings({
                region: Number(event.currentTarget.value),
                zoom:
                  zoom === 1 &&
                  el &&
                  el.clientWidth > 0 &&
                  el.scrollWidth <= el.clientWidth
                    ? 2
                    : zoom,
              });
            }}
          >
            {Array.from({ length: 9 }, (_, n) => (
              <option value={n} key={n}>
                {n ? "Đô" + n : "La0"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div ref={viewport} className="piano-scroll">
        <div
          style={{
            width: zoom * 100 + "%",
            minWidth: "calc(var(--min-white) * " + 52 * zoom + ")",
          }}
        >
          <Keyboard
            full
            focusNote={regionNote}
            volume={master.level}
            group={group}
            labels={labels}
          />
        </div>
      </div>
      <div className="switches">
        <span>Đánh dấu</span>
        {[0, 2, 3].map(n => (
          <button
            type="button"
            key={n}
            aria-pressed={group === n}
            onClick={() => changeSettings({ group: n })}
          >
            {n ? n + " phím đen" : "Tắt"}
          </button>
        ))}
      </div>
      <p className="audio-credit">
        <a href="https://github.com/Tonejs/audio/tree/master/salamander">
          Salamander Grand Piano
        </a>
        {" · Alexander Holm · "}
        <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>
      </p>
    </section>
  );
}
