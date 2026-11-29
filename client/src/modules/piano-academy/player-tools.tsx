import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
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

type PianoMode = "compact" | "wide";

export type PianoSettings = {
  mode: PianoMode;
  labels: boolean;
  zoom: number;
  regions: Record<PianoMode, number>;
  group: number;
};

export const defaultPianoSettings: PianoSettings = {
  mode: "wide",
  labels: false,
  zoom: 1,
  regions: { compact: 4, wide: 2 },
  group: 2,
};

type PianoToolProps = {
  settings: PianoSettings;
  changeSettings: (change: Partial<PianoSettings>) => void;
  master: PlayerVolume;
};

export function PianoToolSettings({
  settings,
  changeSettings,
  master,
}: PianoToolProps) {
  const { labels, zoom, group, mode, regions } = settings;
  return (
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
          value={regions[mode]}
          onChange={event =>
            changeSettings({
              regions: {
                ...regions,
                [mode]: Number(event.currentTarget.value),
              },
            })
          }
        >
          {Array.from({ length: 9 }, (_, n) => (
            <option value={n} key={n}>
              {n ? "Đô" + n : "La0"}
            </option>
          ))}
        </select>
      </label>
      {mode === "wide" && (
        <select
          aria-label="Đánh dấu nhóm phím đen"
          value={group}
          onChange={event =>
            changeSettings({ group: Number(event.currentTarget.value) })
          }
        >
          <option value={0}>Tắt đánh dấu</option>
          <option value={2}>2 phím đen</option>
          <option value={3}>3 phím đen</option>
        </select>
      )}
    </div>
  );
}

const whiteKeys = fullKeys.filter(key => !key.black);
const wideWhiteKeys = 5 * 7 + 1; // Five octaves and the closing C.
const whiteNoteLetters = [
  "C",
  "",
  "D",
  "",
  "E",
  "F",
  "",
  "G",
  "",
  "A",
  "",
  "B",
];

function whiteNoteName(index: number) {
  const { midi } = whiteKeys[index];
  return whiteNoteLetters[midi % 12] + (Math.floor(midi / 12) - 1);
}

export type PianoScrollPositions = Partial<
  Record<PianoMode, { region: number; firstWhite: number }>
>;

export function PianoTool({
  settings,
  changeSettings,
  master,
  scrollPositions,
}: PianoToolProps & {
  scrollPositions: React.RefObject<PianoScrollPositions>;
}) {
  const { group, labels, zoom, mode, regions } = settings;
  const wide = mode === "wide";
  const region = regions[mode];
  const regionNote = region === 0 ? 21 : (region + 1) * 12;
  const viewport = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState({ range: "", percent: 0 });

  const updateRange = useCallback(() => {
    const el = viewport.current;
    const whiteWidth =
      (board.current?.getBoundingClientRect().width ?? 0) / whiteKeys.length;
    if (!el?.clientWidth || !whiteWidth) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const scrollLeft = Math.max(0, Math.min(el.scrollLeft, maxScroll));
    scrollPositions.current[mode] = {
      region,
      firstWhite: scrollLeft / whiteWidth,
    };
    if (mode !== "wide") return;

    // Allow for sub-pixel rounding at the edge of the viewport.
    const lastKey = whiteKeys.length - 1;
    const first = Math.min(lastKey, Math.floor((scrollLeft + 1) / whiteWidth));
    const last = Math.min(
      lastKey,
      Math.ceil((scrollLeft + el.clientWidth - 1) / whiteWidth) - 1
    );
    const range =
      whiteNoteName(first) + "–" + whiteNoteName(Math.max(first, last));
    const percent = Math.round((100 * scrollLeft) / Math.max(1, maxScroll));
    setVisible(previous =>
      previous.range === range && previous.percent === percent
        ? previous
        : { range, percent }
    );
  }, [mode, region, scrollPositions]);

  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const position =
      fullKeys.find(key => key.midi === regionNote)?.position ?? 0;
    function restore() {
      const whiteWidth =
        (board.current?.getBoundingClientRect().width ?? 0) / whiteKeys.length;
      if (!el?.clientWidth || !whiteWidth) return;
      const remembered = scrollPositions.current[mode];
      el.scrollLeft =
        remembered?.region === region
          ? remembered.firstWhite * whiteWidth
          : position * whiteWidth - (wide ? 0 : el.clientWidth / 4);
      updateRange();
    }
    restore();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(restore);
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [mode, region, regionNote, scrollPositions, updateRange, wide, zoom]);

  return (
    <section className="instrument">
      {!wide && (
        <PianoToolSettings
          settings={settings}
          changeSettings={changeSettings}
          master={master}
        />
      )}
      <div ref={viewport} className="piano-scroll" onScroll={updateRange}>
        <div
          ref={board}
          style={{
            width:
              (wide ? whiteKeys.length / wideWhiteKeys : 1) * zoom * 100 + "%",
            minWidth:
              "calc(var(--min-white) * " + whiteKeys.length * zoom + ")",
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
      {!wide && (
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
      )}
      <div className="piano-footer">
        {wide && (
          <div className="piano-position">
            <output aria-label="Dải phím đang thấy" aria-live="off">
              {visible.range}
            </output>
            <input
              type="range"
              aria-label="Cuộn dải phím"
              aria-valuetext={visible.range || undefined}
              min={0}
              max={100}
              value={visible.percent}
              onChange={event => {
                const el = viewport.current;
                if (!el) return;
                el.scrollLeft =
                  ((el.scrollWidth - el.clientWidth) *
                    event.currentTarget.valueAsNumber) /
                  100;
                updateRange();
              }}
            />
          </div>
        )}
        <p className="audio-credit">
          <a href="https://github.com/Tonejs/audio/tree/master/salamander">
            Salamander Grand Piano
          </a>
          {" · Alexander Holm · "}
          <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>
        </p>
      </div>
    </section>
  );
}
