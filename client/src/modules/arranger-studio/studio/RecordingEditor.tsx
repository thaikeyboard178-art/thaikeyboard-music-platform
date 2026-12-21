import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as Pointer,
} from "react";

import { getLang, t } from "./i18n";
import { keyLabel } from "./key-store";
import type { CommandId } from "./keys";
import {
  clipEndTick,
  clipLengthTicks,
  maxClips,
  newTrackId,
  type Clip,
  type TrackSet,
  type AudioClip,
  type MidiClip,
} from "./tracks";
import {
  audioSlice,
  bound,
  glue,
  grids,
  gridTicks,
  offset,
  quantized,
  resize,
  snap,
  split,
  withNotes,
} from "./editing";
import type { PerformanceNote as Note } from "./performance";
import { WaveView } from "./TrackArea";
import "./editing.css";

const quantGridKey = "arranger-studio.quantize-grid", quantPctKey = "arranger-studio.quantize-percent";
function stored(key: string, fallback: string, ok: (v: string) => boolean): string {
  try { const v = window.localStorage.getItem(key); return v !== null && ok(v) ? v : fallback; } catch { return fallback; }
}
function remember(key: string, value: string) { try { window.localStorage.setItem(key, value); } catch { /* this session only */ } }
const tools = [
  "selectTool",
  "rangeTool",
  "splitTool",
  "glueTool",
  "eraseTool",
  "drawTool",
] as const;
type Tool = (typeof tools)[number];
const icons = ["➤", "⊏⊐", "✂", "⛓", "⌫", "✎"];
/** R20E: the short word shown next to each tool icon (the long description stays as the accessible name). */
const toolWords = (): string[] => [tr("Select", "Chọn"), tr("Range", "Vùng"), tr("Split clip", "Cắt clip"), tr("Glue clip", "Nối clip"), tr("Erase clip", "Xóa clip"), tr("Draw clip", "Vẽ clip")];
const toolNames = toolWords; // R20J (owner 18/12) replaces R20H here: every Recording Editor button shows a word again, ✂ Split and ✎ Draw included
const tr = (en: string, vi: string) => (getLang() === "vi" ? vi : en);
type Action = "copy" | "cut" | "paste" | "duplicate" | "delete" | "quantize";
type Options = {
  set: TrackSet;
  selected?: string;
  track?: string;
  projectId?: string;
  bar: number;
  spt: number;
  tick: number;
  snapOn: boolean;
  locked: boolean;
  edit: (fn: (set: TrackSet) => TrackSet) => void;
  select: (id?: string) => void;
  selectTrack: (id: string) => void;
  sample: (c: AudioClip) => Float32Array | undefined;
  audition: (key: number, v: number) => void;
  seek: (tick: number) => void;
  undo?: () => void;
  redo?: () => void;
  toggleSnap: () => void;
};
function drag(
  e: Pointer,
  move: (x: number, y: number) => void,
  finish: (x: number, y: number) => void
) {
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  const update = (p: PointerEvent) =>
    move(p.clientX - e.clientX, p.clientY - e.clientY);
  const stop = (p: PointerEvent) => {
    el.removeEventListener("pointermove", update);
    el.removeEventListener("pointerup", stop);
    el.removeEventListener("lostpointercapture", stop);
    if (p.type === "pointerup")
      finish(p.clientX - e.clientX, p.clientY - e.clientY);
  };
  el.addEventListener("pointermove", update);
  el.addEventListener("pointerup", stop);
  el.addEventListener("lostpointercapture", stop);
}
export function useRecordingEditor(o: Options) {
  const [tool, pick] = useState<Tool>("selectTool"),
    [resolution, grid] = useState("4"),
    [quantGrid, quantGridSet] = useState(() => stored(quantGridKey, "16", v => (grids as readonly string[]).includes(v))),
    [strength, powerSet] = useState(() => +stored(quantPctKey, "100", v => v !== "" && +v >= 0 && +v <= 100));
  // R20N (owner 19–21/12): Quantize has its OWN grid (default 1/16) and strength, both kept on this device; the clip grid above only serves dragging, splitting and drawing.
  const power = (v: number) => { powerSet(v); remember(quantPctKey, String(v)); };
  const quantGridPick = (v: string) => { quantGridSet(v); remember(quantGridKey, v); };
  const [ids, multi] = useState<string[]>([]),
    [open, show] = useState(false),
    [notes, choose] = useState<number[]>([]);
  const [copies, copy] = useState<Clip[]>([]),
    [buffer, store] = useState<Note[]>([]);
  const [range, mark] = useState<number[]>([]),
    [warning, warn] = useState("");
  const c = o.set.clips.find(x => x.id === o.selected);
  const selected = c
    ? o.set.clips.filter(
        x => x.id === c.id || (ids.includes(c.id) && ids.includes(x.id))
      )
    : [];
  const step = gridTicks(resolution, o.bar),
    qstep = gridTicks(quantGrid, o.bar),
    unit = o.snapOn ? step : 0;
  const end = (x: Clip) => clipEndTick(x, o.spt);
  useEffect(() => {
    show(false);
    multi([]);
    copy([]);
    store([]);
    pick("selectTool");
  }, [o.projectId]);
  useEffect(() => {
    choose([]);
    warn("");
  }, [c?.id]);
  const select = (list: Clip[]) => {
    multi(list.map(x => x.id));
    o.select(list[0]?.id);
    if (list.length) o.selectTrack(list[0].trackId);
  };
  function replace(old: Clip[], next: Clip[]) {
    if (o.locked) return;
    if (o.set.clips.length - old.length + next.length > maxClips) {
      warn(tr("Clip limit", "Đã đạt giới hạn clip"));
      return;
    }
    const map = new Map(next.map(x => [x.id, x]));
    o.edit(s => ({
      ...s,
      clips: [
        ...s.clips.flatMap(x =>
          old.includes(x) ? (map.has(x.id) ? [map.get(x.id)!] : []) : [x]
        ),
        ...next.filter(x => !old.some(a => a.id === x.id)),
      ],
    }));
    warn("");
  }
  const update = (clip: Clip) => {
    if (c) replace([c], [clip]);
  };
  function cutAt(x: Clip, at: number) {
    const parts = split(x, at, o.spt);
    if (parts.length === 2) {
      replace([x], parts);
      select(parts.slice(0, 1));
      choose([]);
      mark([]);
    }
  }
  function join(list: Clip[]) {
    const result = glue(list, o.spt);
    if (!result) {
      warn(
        tr(
          "Select MIDI clips on one track or contiguous slices of one take with identical settings.",
          "Chọn clip MIDI cùng track hoặc các đoạn liền nhau cùng bản thu và thiết lập."
        )
      );
      return;
    }
    replace(list, [result]);
    select([result]);
    choose([]);
    mark([]);
  }
  function press(e: Pointer<HTMLElement>, x: Clip, scale: number) {
    if (o.locked || e.button !== 0) return true;
    if (tool === "drawTool") return true;
    const box = e.currentTarget.getBoundingClientRect(),
      dx = e.clientX - box.left;
    const at = snap(x.startTick + dx * scale, unit);
    if (tool === "rangeTool") return false;
    if (tool === "splitTool") {
      cutAt(x, at);
      return true;
    }
    if (tool === "eraseTool") {
      replace([x], []);
      return true;
    }
    if (tool === "glueTool") {
      const other = o.set.clips
        .filter(a => a.trackId === x.trackId && a.startTick > x.startTick)
        .sort((a, b) => a.startTick - b.startTick)[0];
      join(
        selected.includes(x) && selected.length > 1
          ? selected
          : other
            ? [x, other]
            : []
      );
      return true;
    }
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      select(
        selected.includes(x) ? selected.filter(a => a !== x) : [x, ...selected]
      );
      return true;
    }
    if (!selected.includes(x)) multi([]);
    if (
      tool === "selectTool" &&
      box.width > 16 &&
      (dx < 6 || box.width - dx < 6)
    ) {
      const left = dx < 6;
      drag(
        e,
        () => {},
        d => {
          if (Math.abs(d) > 1)
            replace(
              [x],
              [
                resize(
                  x,
                  left,
                  snap((left ? x.startTick : end(x)) + d * scale, unit),
                  o.spt
                ),
              ]
            );
        }
      );
      return true;
    }
    return false;
  }
  function lane(e: Pointer<HTMLElement>, trackId: string, scale: number) {
    if (tool === "selectTool" && e.target === e.currentTarget) {
      select([]);
      o.selectTrack(trackId);
      return;
    }
    if (
      e.button !== 0 ||
      o.locked ||
      (tool !== "drawTool" && tool !== "rangeTool")
    )
      return;
    const start = Math.max(
      0,
      snap(
        (e.clientX - e.currentTarget.getBoundingClientRect().left) * scale,
        unit
      )
    );
    const extent = (d: number) =>
      [start, Math.max(0, snap(start + d * scale, unit))].sort((a, b) => a - b);
    drag(
      e,
      d => mark(extent(d)),
      d => {
        const [a, b] = extent(d);
        if (tool === "rangeTool") {
          mark([a, b]);
          select(
            o.set.clips.filter(
              x => x.trackId === trackId && end(x) > a && x.startTick < b
            )
          );
          o.seek(a);
        } else if (
          o.set.recTracks.some(x => x.id === trackId && x.kind === "midi")
        ) {
          const x: MidiClip = {
            kind: "midi",
            trackId,
            id: newTrackId("clp"),
            name: "MIDI",
            startTick: a,
            lengthTicks: b - a || o.bar,
            notes: [],
          };
          replace([], [x]);
          select([x]);
          pick("selectTool");
        }
      }
    );
  }
  function move(id: string, tick: number, trackId: string) {
    const x = o.set.clips.find(a => a.id === id);
    if (!x) return;
    const list = selected.includes(x) ? selected : [x];
    const d = Math.max(
      tick - x.startTick,
      -Math.min(...list.map(a => a.startTick))
    );
    replace(
      list,
      list.map(a => ({
        ...a,
        startTick: a.startTick + d,
        trackId: list.length === 1 ? trackId : a.trackId,
      }))
    );
  }
  const [noteFocus, focus] = useState(false);
  const midi = open && c?.kind === "midi" ? c : undefined;
  function action(cmd: Action) {
    if (o.locked) return;
    if (midi && noteFocus && (notes.length || cmd !== "quantize")) {
      const list = midi.notes.filter((_, i) => notes.includes(i));
      if (cmd === "copy" || cmd === "cut") {
        store(list);
        copy([]);
      }
      if (cmd === "delete" || cmd === "cut") {
        update({
          ...midi,
          notes: midi.notes.filter((_, i) => !notes.includes(i)),
        });
        choose([]);
      }
      if (cmd === "quantize")
        update(
          withNotes(
            midi,
            midi.notes.map((n, i) =>
              notes.includes(i)
                ? quantized(n, midi.startTick, qstep, strength)
                : n
            )
          )
        );
      if (cmd === "duplicate" || cmd === "paste") {
        const src = cmd === "paste" ? buffer : list;
        if (!src.length) return;
        const d =
          (cmd === "paste"
            ? Math.max(0, o.tick - midi.startTick)
            : Math.max(...src.map(n => n.endTick))) -
          Math.min(...src.map(n => n.startTick));
        update(
          withNotes(midi, [
            ...midi.notes,
            ...src.map(n => ({
              ...n,
              startTick: n.startTick + d,
              endTick: n.endTick + d,
            })),
          ])
        );
        choose(src.map((_, i) => midi.notes.length + i));
      }
      return;
    }
    if (cmd === "quantize") {
      const list = selected.filter((x): x is MidiClip => x.kind === "midi");
      if (list.length)
        replace(
          list,
          list.map(x =>
            withNotes(
              x,
              x.notes.map(n => quantized(n, x.startTick, qstep, strength))
            )
          )
        );
    }
    if (cmd === "copy" || cmd === "cut") {
      copy(selected);
      store([]);
    }
    if (cmd === "delete" || cmd === "cut") {
      replace(selected, []);
      select([]);
    }
    if (cmd === "paste" || cmd === "duplicate") {
      const list = cmd === "paste" ? copies : selected;
      if (!list.length) return;
      const d =
        (cmd === "paste" ? Math.max(0, o.tick) : Math.max(...list.map(end))) -
        Math.min(...list.map(x => x.startTick));
      const next = list.map(x => ({
        ...x,
        id: newTrackId("clp"),
        startTick: x.startTick + d,
        trackId:
          cmd === "paste" && list.length === 1
            ? (o.set.recTracks.find(a => a.id === o.track && a.kind === x.kind)
                ?.id ?? x.trackId)
            : x.trackId,
      }));
      if (next.every(x => o.set.recTracks.some(a => a.id === x.trackId))) {
        replace([], next);
        select(next);
      }
    }
  }
  const keys: Partial<Record<CommandId, () => void>> = {
    undo: o.undo,
    redo: o.redo,
    redoAlt: o.redo,
  };
  for (const k of tools) keys[k] = () => pick(k);
  if (c)
    for (const k of ["copy", "cut", "duplicate", "delete", "quantize"] as const)
      keys[k] = () => action(k);
  if (copies.length || (midi && noteFocus && buffer.length))
    keys.paste = () => action("paste");
  const labels = [
    tr("Select · drag or resize edges", "Chọn · kéo hoặc chỉnh mép"),
    tr("Range · drag across time", "Vùng · kéo chọn thời gian"),
    tr("Split at cursor", "Cắt tại con trỏ"),
    tr("Glue to next or selection", "Nối với clip sau hoặc nhóm đã chọn"),
    tr("Erase clip", "Xóa clip"),
    tr("Draw clip", "Vẽ clip"),
  ];
  // R20J (owner 18/12): every control here shows a word AND has a tooltip saying what it is for (with its key). The tooltip is recognised by `data-tip-always`,
  // not by the English words on screen, so it is the same in English and in Vietnamese. A locked control says why instead.
  const purposes = [
    tr("Pick clips, drag them or drag their edges.", "Chọn clip, kéo clip hoặc kéo mép clip."),
    tr("Select a span of time across the tracks.", "Chọn một đoạn thời gian xuyên qua các track."),
    tr("Cut the selected clip in two at the cursor.", "Cắt clip đang chọn làm đôi tại con trỏ."),
    tr("Join the selected clip to the next one.", "Nối clip đang chọn với clip kế tiếp."),
    tr("Click a clip to delete it. You can undo it.", "Bấm vào clip để xóa nó. Hoàn tác được."),
    tr("Drag on a MIDI track to make a new clip. Double-click a clip to add notes.", "Kéo trên track MIDI để tạo clip mới. Bấm đúp vào clip để thêm nốt."),
  ];
  const canQuantize =
    !o.locked &&
    ((!!midi && noteFocus && notes.length > 0) ||
      selected.some(x => x.kind === "midi" && x.notes.length > 0));
  // R20N: Quantize button, its own grid and its strength: one group, no tooltips, all three dim together when nothing with MIDI notes is selected.
  const quantizeGroup = (
    <span className="re-group re-quantize" role="group" aria-label="Quantize" data-testid="quantize-group" data-tip-none="true" data-locked={canQuantize ? undefined : "true"}>
      <button data-testid="re-quantize" disabled={!canQuantize} onClick={() => action("quantize")}>
        Quantize
      </button>
      <select data-testid="re-quantize-grid" aria-label="Quantize grid" disabled={!canQuantize} value={quantGrid} onChange={e => quantGridPick(e.target.value)}>
        {grids.map(g => (
          <option key={g} value={g}>
            {g === "bar" ? tr("1 bar", "1 ô") : "1/" + g}
          </option>
        ))}
      </select>
      <input
        data-testid="re-quantize-percent"
        aria-label="Quantize %"
        disabled={!canQuantize}
        type="number"
        min={0}
        max={100}
        value={strength}
        onChange={e => power(bound(+e.target.value, 0, 100))}
      />
      <span aria-hidden="true">%</span>
    </span>
  );
  const gridSelect = (
    <select
      data-testid="re-grid"
      aria-label={tr("Grid", "Lưới")}
      data-tip-always="true"
      data-tip={tr("Grid", "Lưới")}
      data-tip-body={tr("The step that clips and notes snap to when you drag, split or draw them.", "Bước mà clip và nốt bám vào khi bạn kéo, cắt hoặc vẽ.")}
      value={resolution}
      onChange={e => grid(e.target.value)}
    >
      {grids.map(g => (
        <option key={g} value={g}>
          {g === "bar" ? tr("1 bar", "1 ô") : "1/" + g}
        </option>
      ))}
    </select>
  );
  // R20N (owner 19–21/12): row 1 of the Track area, grouped by function: Clip tools │ Snap · Grid │ Quantize │ Undo · Redo │ Zoom · Inspector.
  const toolbar = (parts: { snap: React.ReactNode; tail: React.ReactNode }) => (
    <div className="re-bar" data-testid="recording-tools" role="toolbar" aria-label={tr("Tools", "Công cụ")}>
      <span className="re-group" role="group" aria-label={tr("Clip", "Clip")} data-testid="tool-group-clip">
        <b className="re-group-label">{tr("Clip", "Clip")}</b>
        {tools.map((k, i) => (
          <button
            key={k}
            data-testid={`re-${k}`}
            aria-label={labels[i]}
            data-tip-always="true"
            data-tip={toolWords()[i] || labels[i]}
            data-tip-body={purposes[i]}
            data-tip-keys={keyLabel(k) || undefined}
            aria-pressed={tool === k}
            onClick={() => pick(k)}
          >
            <span aria-hidden="true">{icons[i]}</span>{" " + toolNames()[i]}
          </button>
        ))}
      </span>
      <span className="re-sep" aria-hidden="true" />
      <span className="re-group" role="group" aria-label="Snap" data-testid="tool-group-snap">
        {parts.snap}
        {gridSelect}
      </span>
      <span className="re-sep" aria-hidden="true" />
      {quantizeGroup}
      <span className="re-sep" aria-hidden="true" />
      <span className="re-group" role="group" aria-label={tr("History", "Lịch sử")} data-testid="tool-group-history">
      <button
        data-testid="re-undo"
        aria-label={t("Undo")}
        data-tip-always="true"
        data-tip={t("Undo")}
        data-tip-body={tr("Takes back your last edit.", "Hoàn tác thao tác sửa vừa làm.")}
        data-tip-keys={keyLabel("undo") || undefined}
        data-tip-off={!o.undo ? tr("Nothing to undo.", "Chưa có gì để hoàn tác.") : undefined}
        disabled={!o.undo}
        onClick={o.undo}
      >
        <span aria-hidden="true">↶</span> {t("Undo")}
      </button>
      <button
        data-testid="re-redo"
        aria-label={t("Redo")}
        data-tip-always="true"
        data-tip={t("Redo")}
        data-tip-body={tr("Puts back the edit you just undid.", "Làm lại thao tác vừa hoàn tác.")}
        data-tip-keys={keyLabel("redo") || undefined}
        data-tip-off={!o.redo ? tr("Nothing to redo.", "Chưa có gì để làm lại.") : undefined}
        disabled={!o.redo}
        onClick={o.redo}
      >
        <span aria-hidden="true">↷</span> {t("Redo")}
      </button>
      </span>
      <span className="re-sep" aria-hidden="true" />
      {parts.tail}
      {warning && <small role="status">{warning}</small>}
    </div>
  );
  return {
    step,
    toolbar,
    keys,
    action,
    copies,
    move,
    press,
    lane,
    ids: selected.map(x => x.id),
    tool,
    range,
    activate: () => focus(false),
    open: () => {
      show(true);
      focus(true);
      multi([]);
      pick("selectTool");
    },
    zone:
      open && c ? (
        <Zone
          key={c.id}
          {...{
            c,
            o,
            unit,
            step,
            notes,
            choose,
            update,
            action,
            join: () => join(selected),
            cutAt,
            focus,
            close: () => {
              show(false);
              focus(false);
            },
          }}
        />
      ) : null,
  };
}
function Zone({
  c,
  o,
  unit,
  step,
  notes,
  choose,
  update,
  action,
  join,
  cutAt,
  focus,
  close,
}: {
  c: Clip;
  o: Options;
  unit: number;
  step: number;
  notes: number[];
  choose: (ids: number[]) => void;
  update: (x: Clip) => void;
  action: (cmd: Action) => void;
  join: () => void;
  cutAt: (x: Clip, tick: number) => void;
  focus: (on: boolean) => void;
  close: () => void;
}) {
  const [zoom, setZoom] = useState(1),
    [span, setSpan] = useState<number[]>([]),
    [height, size] = useState(280);
  const [preview, previewNotes] = useState<Note[]>();
  const roll = useRef<HTMLDivElement>(null),
    scroller = useRef<HTMLDivElement>(null);
  const length = clipLengthTicks(c, o.spt),
    width = Math.max(560, Math.min(24000, (length / o.bar) * 320)) * zoom;
  const px = width / length,
    play = (o.tick - c.startTick) * px;
  const row = 15;
  useEffect(() => {
    scroller.current?.parentElement?.scrollIntoView({ block: "nearest" });
    if (roll.current)
      roll.current.scrollTop =
        (127 - (c.kind === "midi" ? (c.notes[0]?.key ?? 60) : 60)) * row - 56;
  }, [c.id]);
  useEffect(() => {
    const el = scroller.current;
    if (
      el &&
      play >= 0 &&
      play < width &&
      (play > el.scrollLeft + el.clientWidth - 48 || play < el.scrollLeft)
    )
      el.scrollLeft = play;
  }, [play, width]);
  const pos = (e: Pointer) =>
    bound(e.clientX - e.currentTarget.getBoundingClientRect().left, 0, width);
  const align = (x: number) =>
    Math.max(0, snap(c.startTick + x, unit) - c.startTick);
  const list = c.kind === "midi" ? c.notes : [];
  const first = list[notes[0]];
  function change(fn: (n: Note) => Note, ids = notes) {
    if (c.kind === "midi")
      update(
        withNotes(
          c,
          list.map((n, i) => (ids.includes(i) ? fn(n) : n))
        )
      );
  }
  function start(e: Pointer, i: number) {
    e.stopPropagation();
    if (e.button !== 0) return;
    const n = list[i];
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      choose(notes.includes(i) ? notes.filter(j => j !== i) : [...notes, i]);
      return;
    }
    const ids = notes.includes(i) ? notes : [i];
    choose(ids);
    o.audition(n.key, n.velocity);
    const stretch = (e.target as HTMLElement).tagName === "I";
    function moved(dx: number, dy: number) {
      const d =
        Math.abs(dx) < 2
          ? 0
          : align((stretch ? n.endTick : n.startTick) + dx / px) -
            (stretch ? n.endTick : n.startTick);
      return list.map((x, j) => {
        if (!ids.includes(j)) return x;
        if (stretch)
          return { ...x, endTick: Math.max(x.startTick + 1, x.endTick + d) };
        const startTick = Math.max(0, x.startTick + d);
        return {
          ...x,
          key: bound(x.key - Math.round(dy / row), 0, 127),
          startTick,
          endTick: startTick + (x.endTick - x.startTick),
        };
      });
    }
    drag(
      e,
      (x, y) => previewNotes(moved(x, y)),
      (x, y) => {
        previewNotes(undefined);
        if (c.kind === "midi" && (Math.abs(x) > 1 || Math.abs(y) > 3))
          update(withNotes(c, moved(x, y)));
      }
    );
  }
  const a = c.kind === "audio" ? c : undefined,
    source = a && o.sample(a);
  const left = span.length
    ? Math.round((span[0] / length) * (a?.frames ?? 0))
    : 0;
  const right = span.length
    ? Math.round((span[1] / length) * (a?.frames ?? 0))
    : 0;
  const barLines = Array.from(
    {
      length: Math.min(
        1000,
        Math.ceil((length + (c.startTick % o.bar)) / o.bar)
      ),
    },
    (_, i) => i + Math.floor(c.startTick / o.bar)
  );
  const head = <i className="re-head" style={{ left: play }} />;
  return (
    <section
      className="re-zone"
      style={{ height }}
      onPointerDownCapture={() => focus(c.kind === "midi")}
      data-testid="recording-editor"
    >
      <div
        className="re-resize"
        onPointerDown={e =>
          drag(
            e,
            (_, dy) => size(bound(height - dy, 190, window.innerHeight * 0.65)),
            () => {}
          )
        }
      />
      <div className="re-bar">
        <strong>{a ? "Audio" : "Piano Roll"}</strong>
        <button
          onClick={close}
          aria-label={tr("Close editor", "Đóng trình sửa")}
        >
          ×
        </button>
        <button onClick={() => setZoom(Math.max(0.5, zoom / 2))}>{tr("Zoom", "Thu phóng")} −</button>
        <button onClick={() => setZoom(Math.min(8, zoom * 2))}>{tr("Zoom", "Thu phóng")} +</button>
        <button aria-pressed={o.snapOn} onClick={o.toggleSnap}>
          Snap
        </button>
        {a ? (
          <>
            <button
              disabled={right <= left}
              onClick={() => {
                update(
                  audioSlice(a, offset(a) + left, offset(a) + right, o.spt)
                );
                setSpan([]);
              }}
            >
              Trim
            </button>
            <button
              onClick={() => {
                cutAt(a, span.length ? a.startTick + span[0] : o.tick);
                setSpan([]);
              }}
            >
              {tr("Split", "Cắt")}
            </button>
            {(["fadeIn", "fadeOut"] as const).map(k => (
              <label key={k}>
                {k === "fadeIn" ? "Fade In" : "Fade Out"} ms
                <input
                  type="number"
                  min="0"
                  value={Math.round(
                    ((a[k]?.length ?? 0) * 1000) / a.sampleRate
                  )}
                  onChange={e => {
                    const frames = bound(
                      Math.round((+e.target.value * a.sampleRate) / 1000),
                      0,
                      a.frames
                    );
                    update({
                      ...a,
                      [k]: frames
                        ? {
                            at: offset(a) + (k === "fadeOut" ? a.frames : 0),
                            length: frames,
                          }
                        : undefined,
                    });
                  }}
                />
              </label>
            ))}
            <label>
              Gain dB
              <input
                type="number"
                min="-60"
                max="24"
                value={a.gainDb ?? 0}
                onChange={e =>
                  update({ ...a, gainDb: bound(+e.target.value, -60, 24) })
                }
              />
            </label>
            <button
              aria-pressed={!!a.muted}
              onClick={() => update({ ...a, muted: !a.muted })}
            >
              Mute
            </button>
            <button onClick={join}>{tr("Glue", "Nối")}</button>
          </>
        ) : (
          <>
            <label>
              Velocity
              <input
                type="number"
                min="1"
                max="127"
                disabled={!first}
                value={first?.velocity ?? 0}
                onChange={e =>
                  change(n => ({
                    ...n,
                    velocity: bound(Math.round(+e.target.value), 1, 127),
                  }))
                }
              />
            </label>
            {[-1, 1].map(d => (
              <button
                key={d}
                disabled={!first}
                aria-label={d > 0 ? tr("Raise one semitone", "Lên nửa cung") : tr("Lower one semitone", "Xuống nửa cung")}
                onClick={() =>
                  change(n => ({ ...n, key: bound(n.key + d, 0, 127) }))
                }
              >
                {d > 0 ? "♯ +1" : "♭ −1"}
              </button>
            ))}
            <button onClick={() => action("delete")}>
              {tr("Delete", "Xóa")}
            </button>
          </>
        )}
        <button onClick={() => action("duplicate")}>
          {tr("Duplicate", "Nhân bản")}
        </button>
      </div>
      <div className="re-scroll" ref={scroller}>
        <div
          style={{
            width: width + 44,
            height: "100%",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            className="re-ruler"
            onPointerDown={e => o.seek(c.startTick + align(pos(e) / px))}
          >
            {barLines.map(i => (
              <span key={i} style={{ left: (i * o.bar - c.startTick) * px }}>
                {i + 1}
              </span>
            ))}
            {head}
          </div>
          {a ? (
            <div
              className="re-audio"
              onPointerDown={e => {
                const x = pos(e),
                  points = (d: number) =>
                    [x, x + d]
                      .map(v =>
                        v <= 0
                          ? 0
                          : v >= width
                            ? length
                            : bound(align(v / px), 0, length)
                      )
                      .sort((a, b) => a - b);
                drag(
                  e,
                  d => setSpan(points(d)),
                  d => {
                    setSpan(points(d));
                    o.seek(a.startTick + points(d)[0]);
                  }
                );
              }}
            >
              {source && <WaveView samples={source} width={width} />}
              {span.length > 0 && (
                <b
                  style={{
                    left: span[0] * px,
                    width: (span[1] - span[0]) * px,
                  }}
                />
              )}
              {head}
            </div>
          ) : (
            <>
              <div className="re-roll" ref={roll}>
                <div style={{ height: 128 * row, display: "flex" }}>
                  <div className="re-piano">
                    {Array.from({ length: 128 }, (_, i) => 127 - i).map(k => (
                      <button
                        key={k}
                        style={{ height: row }}
                        className={
                          [1, 3, 6, 8, 10].includes(k % 12) ? "black" : ""
                        }
                        onPointerDown={() => o.audition(k, 96)}
                      >
                        {k % 12 === 0 ? "C" + (k / 12 - 1) : ""}
                      </button>
                    ))}
                  </div>
                  <div
                    className="re-grid"
                    style={{
                      width,
                      backgroundSize: step * px + "px " + row + "px",
                      backgroundPositionX: -(c.startTick % step) * px,
                    }}
                    onPointerDown={e => {
                      if (e.button !== 0) return;
                      const x = pos(e),
                        y =
                          e.clientY -
                          e.currentTarget.getBoundingClientRect().top;
                      const key = bound(127 - Math.floor(y / row), 0, 127);
                      drag(
                        e,
                        () => {},
                        (dx, dy) => {
                          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                            choose(
                              list.flatMap((n, i) =>
                                n.endTick * px >= Math.min(x, x + dx) &&
                                n.startTick * px <= Math.max(x, x + dx) &&
                                Math.abs(n.key - key + dy / row / 2) <=
                                  Math.abs(dy / row / 2) + 0.5
                                  ? [i]
                                  : []
                              )
                            );
                            return;
                          }
                          if (c.kind === "midi") {
                            const startTick = align(x / px);
                            update(
                              withNotes(c, [
                                ...list,
                                {
                                  key,
                                  velocity: 96,
                                  startTick,
                                  endTick: startTick + step,
                                },
                              ])
                            );
                            choose([list.length]);
                            o.audition(key, 96);
                          }
                        }
                      );
                    }}
                  >
                    {(preview ?? list).map((n, i) => (
                      <button
                        key={i}
                        data-testid="roll-note"
                        aria-pressed={notes.includes(i)}
                        style={{
                          left: n.startTick * px,
                          top: (127 - n.key) * row,
                          width: Math.max(5, (n.endTick - n.startTick) * px),
                        }}
                        aria-label={"MIDI " + n.key + " · " + n.velocity}
                        onPointerDown={e => start(e, i)}
                        onContextMenu={e => {
                          e.preventDefault();
                          if (c.kind === "midi") {
                            update({
                              ...c,
                              notes: list.filter((_, j) => j !== i),
                            });
                            choose([]);
                          }
                        }}
                      >
                        <i />
                      </button>
                    ))}
                    {head}
                  </div>
                </div>
              </div>
              <div className="re-vel">
                {list.map((n, i) => (
                  <button
                    key={i}
                    aria-label={"Velocity " + n.velocity}
                    aria-pressed={notes.includes(i)}
                    style={{
                      left: n.startTick * px,
                      height: (n.velocity / 127) * 100 + "%",
                    }}
                    onPointerDown={e => {
                      const ids = notes.includes(i) ? notes : [i];
                      choose(ids);
                      const box =
                        e.currentTarget.parentElement!.getBoundingClientRect();
                      drag(
                        e,
                        () => {},
                        (_, d) =>
                          change(
                            x => ({
                              ...x,
                              velocity: bound(
                                Math.round(
                                  ((box.bottom - e.clientY - d) / box.height) *
                                    127
                                ),
                                1,
                                127
                              ),
                            }),
                            ids
                          )
                      );
                    }}
                  />
                ))}
                {head}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
