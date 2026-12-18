/**
 * R20D POLICY (owner request 17/12): a tooltip appears only when it is needed.
 *   A) the reason a control is locked, or an error (`off` / `data-tip-off`): always kept;
 *   B) an explanation of a term a beginner would not know (the list below): one short sentence;
 *   everything else (menus, Save / Open / Close, Play / Pause / Stop, buttons whose own words say what they do) shows no tooltip.
 * The list is closed: a new term needs the reviewer's approval (write it in the Audit under "Đề xuất" instead of adding it here).
 *
 * R17B · What the Module 5 tooltip says. Headings are the English control names used in a DAW; bodies are short Vietnamese explanations.
 * `keys` appears only where the control really has that shortcut. `off` says why the control cannot be used when it is disabled (a
 * control may also carry its own reason in `data-tip-off` or, as before R17B, in its `title`).
 */
import { toEnglish } from "../studio/i18n";

export interface TipInfo {
  readonly title: string;
  readonly body?: string;
  readonly keys?: string;
  readonly off?: string;
  /** May a long press show it on a touch screen? False for sliders and other controls that are dragged. */
  readonly hold: boolean;
  /** R20J: a control that always explains its purpose (and its key): Recording Editor tools, Play / Pause / Stop / Record / Export. Set by `data-tip-always`, never by the words on screen. */
  readonly always?: boolean;
}
type Entry = Omit<TipInfo, "hold">;

const noProject = "Chưa có dự án. Chọn File ▸ Load Style để bắt đầu.";

/** By `data-testid`: the controls of the Studio, the Style Manager, the Import Lab and the Style Editor. */
export const tipsByTestId: Readonly<Record<string, Entry>> = {
  // — menu bar
  "save-project": { title: "Save Project", body: "Lưu dự án vào thiết bị này.", off: noProject },
  "save-copy": { title: "Save Project As", body: "Lưu thành một bản sao mới, giữ nguyên bản hiện có.", off: noProject },
  "export-project-menu": { title: "Export Project", body: "Tải về tệp dự án (.tkarranger.json) để sao lưu hoặc chuyển sang máy khác.", off: noProject },
  "export-menu": { title: "Export", body: "Xuất âm thanh (WAV / MP3), MIDI hoặc tệp dự án.", off: noProject },
  "export-audio-menu": { title: "Export Audio (WAV / MP3)", body: "Mở hộp xuất âm thanh: nhạc đệm, phần biểu diễn và bản thu.", off: noProject },
  "export-midi-menu": { title: "Export MIDI", body: "Mở hộp xuất MIDI: nhạc đệm và phần biểu diễn.", off: noProject },
  // — transport
  "play": { title: "Play", body: "Phát bài từ vị trí hiện tại.", off: "Chưa có dự án hoặc đang có lỗi cần sửa." },
  "stop": { title: "Stop", body: "Dừng và quay về đầu bài.", off: "Bài đang ở đầu và chưa phát." },
  "tempo": { title: "Tempo", body: "Tốc độ bài, tính bằng BPM (số phách mỗi phút).", off: noProject },
  "transport-transpose": { title: "Transpose", body: "Dịch giọng cả bài theo nửa cung (bán cung). Tiếng trống không đổi." },
  "loop-mode": { title: "Loop", body: "Lặp cả bài hoặc chỉ Section đang chọn.", off: noProject },
  "metronome": { title: "Metronome", body: "Bật tiếng gõ nhịp khi phát và khi thu.", off: noProject },
  "count-in": { title: "Count-in", body: "Số ô đếm nhịp trước khi bắt đầu phát hoặc thu.", off: noProject },
  "transport-export": { title: "Export", body: "Mở hộp xuất âm thanh (WAV / MP3), MIDI và tệp dự án.", off: noProject },
  // — chords
  "mode-global": { title: "Global Chords", body: "Vòng hợp âm chạy liên tục theo toàn bộ Timeline." },
  "mode-section": { title: "Section Chords", body: "Thiết lập vòng hợp âm riêng cho từng Section." },
  "quick-open": { title: "Quick Entry", body: "Gõ cả vòng hợp âm bằng chữ, ví dụ C | Am | F | G7." },
  // — recording
  "record": { title: "Record", body: "Thu vào các track đã arm.", off: "Chưa có track nào được arm." },
  "midi-latency": { title: "Input Latency", body: "Bù độ trễ của đàn khi ghi, tính bằng ms." },
  "audio-latency": { title: "Input Latency", body: "Bù độ trễ của micro khi thu, tính bằng ms." },
  // — mixer
  // — style editor
  // — admin
};

/** By visible text or accessible name (Admin and Import Lab controls, which carry no test id). First match wins. */
const byName: readonly (readonly [RegExp, Entry])[] = [
  [/^(Xuất bản|Publish)( |$)/, { title: "Publish", body: "Xuất bản Style lên thư viện cho người dùng. Cần qua các kiểm tra xuất bản.", off: "Chưa đủ điều kiện xuất bản hoặc chưa có Style." }],
  [/^Lưu bản nháp$/, { title: "Save Draft", body: "Lưu Style thành bản nháp, chưa hiển thị cho người dùng.", off: "Chưa có Style hoặc còn lỗi cần sửa." }],
  [/^Xuất file$/, { title: "Export Style", body: "Tải Style về thành tệp để lưu trữ.", off: "Chưa có Style hoặc còn lỗi cần sửa." }],
  [/^Tạo Basic Mix/, { title: "Basic Mix", body: "Tự cân Volume các track theo thể loại để có mức nghe cân bằng." }],
  [/^Pan/, { title: "Pan", body: "Vị trí trái–phải của track. 0 là giữa." }],
  [/^Mute/, { title: "Mute", body: "Tắt tiếng track này (chỉ khi nghe thử, không đổi Style đã xuất bản)." }],
  [/^Solo/, { title: "Solo", body: "Chỉ nghe track này." }],
];

/** Piano Roll / Pattern shortcuts that the Style Editor really handles (see its key handler). */
const editorKeys: Readonly<Record<string, string>> = { Undo: "Ctrl+Z", Redo: "Ctrl+Y", Copy: "Ctrl+C", Cut: "Ctrl+X", Paste: "Ctrl+V", Duplicate: "Ctrl+D", Delete: "Delete", "Select All": "Ctrl+A" };

const noHold = (element: HTMLElement) => element instanceof HTMLInputElement && (element.type === "range" || element.type === "number");

const nameOf = (element: HTMLElement) => (element.getAttribute("aria-label") ?? element.textContent ?? "").replace(/\s+/g, " ").trim();
/** An icon-only control has no words of its own; a tooltip is its only label. */
const iconOnly = (element: HTMLElement) => /^(BUTTON|A)$/.test(element.tagName) && !!element.getAttribute("aria-label") && !/[\p{L}]{3,}/u.test(element.textContent ?? "");

function rawTip(element: HTMLElement): TipInfo | undefined {
  // The attributes of `title` are moved once: the browser's own tooltip would otherwise appear next to ours.
  const legacy = element.getAttribute("title");
  if (legacy !== null) {
    if (legacy) element.setAttribute("data-tip-legacy", legacy);
    if (!element.getAttribute("aria-label") && !element.textContent?.trim()) element.setAttribute("aria-label", legacy);
    element.removeAttribute("title");
  }
  const hold = !noHold(element);
  const explicit = element.getAttribute("data-tip");
  // R20J (owner 18/12): recognised by the attribute, so the tooltip is the same whatever language the words are in.
  if (explicit && element.hasAttribute("data-tip-always"))
    return { title: explicit, body: element.getAttribute("data-tip-body") ?? undefined, keys: element.getAttribute("data-tip-keys") ?? undefined, off: element.getAttribute("data-tip-off") ?? undefined, hold: true, always: true };
  const testId = element.getAttribute("data-testid") ?? "";
  const fromId = tipsByTestId[testId];
  const old = element.getAttribute("data-tip-legacy") ?? undefined;
  const off = element.getAttribute("data-tip-off") ?? undefined;
  if (explicit) return { title: explicit, body: element.getAttribute("data-tip-body") ?? undefined, keys: element.getAttribute("data-tip-keys") ?? undefined, off: off ?? old ?? fromId?.off, hold };
  const label = nameOf(element);
  const named = byName.find(([pattern]) => pattern.test(label))?.[1];
  const entry = fromId ?? (element.matches("button, select, input, [role='tab'], [role='button'], [role='meter'], summary, a") ? named : undefined);
  if (entry) return { ...entry, keys: entry.keys ?? editorKeys[entry.title], off: off ?? old ?? entry.off, hold };
  // Controls that only had a plain title before R17B, and icon-only controls: the title or accessible name is the tooltip.
  if (old) {
    const disabled = (element as HTMLButtonElement).disabled === true || !!element.closest("fieldset:disabled");
    const short = !!label && label !== old && label.length < 40;
    // On a disabled control the old title was the reason it cannot be used.
    if (disabled) return { title: short ? label : "Không dùng được", off: off ?? old, hold };
    return { title: short ? label : old, body: short ? old : undefined, off, hold };
  }
  if (iconOnly(element)) return { title: label, off, hold };
  // Every other control says at least its name; where the accessible name is fuller than the visible words, that fuller name is the explanation.
  if (element.matches("button, summary, select, input:not([type='hidden']), textarea, [role='tab'], [role='button']")) {
    const visible = (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement ? "" : element.textContent ?? "").replace(/\s+/g, " ").trim();
    const aria = (element.getAttribute("aria-label") ?? "").trim();
    if (visible && aria && aria !== visible && visible.length <= 32) return { title: visible, body: aria, off, hold };
    const name = aria || visible;
    if (name && name.length <= 48) return { title: name, off, hold };
  }
  return undefined;
}


/** The terms that keep a one-sentence explanation (type B). Matched on the English heading of the tooltip. */
export const explainedTerm = /^(Record Arm|Overdub|Count-in|Metronome|Transpose|Loop|Global Chords|Section Chords|Quick Entry|(Main|Fill) [A-D]|(Intro|Outro)\b.*|Arranger Bus|Arranger Mixer|Project Mixer|Solo|Mute|Pan|Snap\b.*|Quantize\b.*|Velocity\b.*|Glue\b.*|Split\b.*|Scissors|Range\b.*|Fade\b.*|Gain\b.*|(Input )?Latency\b.*|CASM|Mapping|Basic Mix|Calibration|GM\b.*|Bank\b.*|Program\b.*|Draft|Save Draft|Publish|Unpublish|Hard Revoke|Submission)$/i;

/**
 * Is the control locked right now? A button, field or menu item is locked only when it is disabled (its `data-tip-off` is then the
 * reason; while it works the same attribute must stay silent). A plain badge that is not a control (CLIP, Revoked, Out of range)
 * is "locked" when it carries its own reason in `data-tip-off`.
 */
export const isLocked = (element: HTMLElement): boolean => {
  if ((element as HTMLButtonElement).disabled === true || element.getAttribute("aria-disabled") === "true" || !!element.closest("fieldset:disabled")) return true;
  return !element.matches("button, input, select, textarea, summary, a, [role='button'], [role='menuitem'], [role='tab']") && element.hasAttribute("data-tip-off");
};

/** Things that belong to a drop-down menu, the menu bar, a track / context menu or a list box (R20I, owner 17/12): they never get a tooltip, locked or not. */
const menuSelector = "[role='menu'], [role='menubar'], [role='menuitem'], [role='menuitemradio'], [role='menuitemcheckbox'], [role='listbox'], [role='option'], .as-menu-list, .as-trackmenu, .as-menubar";
export const isInMenu = (element: Element): boolean => !!element.closest(menuSelector);

/** Is a menu open right now? While one is, no tooltip is shown anywhere on the page (R20I). */
export const isMenuOpen = (root: ParentNode = globalThis.document): boolean =>
  !!root.querySelector("[role='menu'], [role='listbox'], .as-menu-list, .as-trackmenu, [aria-haspopup][aria-expanded='true']");

/**
 * THE ONE RULE (R20F; owner 17/12 and Codex check of 89a51b8). What a tooltip may show:
 *   - the control is LOCKED and has a reason  → only the reason (plus the explanation when it is also a listed term);
 *   - not locked, but a listed term (type B)  → the explanation, no reason;
 *   - everything else                         → nothing, not even the heading (Save, Play, Export, Tempo… while they work);
 *   - R20I, above all: inside a menu / menu bar / list box → nothing at all; and while a menu is open → no tooltip anywhere.
 */
export function applyTipPolicy(info: TipInfo | undefined, locked = false, inMenu = false): TipInfo | undefined {
  if (!info || inMenu) return undefined; // R20I: nothing in a menu has a tooltip, reason (A) and term (B) included; a locked menu item is only dimmed
  // R20J (owner 18/12, replaces "Play / Stop have no tooltip" of R20F for these controls): purpose + key; when locked, the reason is added.
  if (info.always) return locked && info.off ? { title: info.title, body: info.body, keys: info.keys, off: info.off, hold: info.hold, always: true } : { title: info.title, body: info.body, keys: info.keys, hold: info.hold, always: true };
  const term = explainedTerm.test(toEnglish(info.title.trim())); // R20J: matched on the English of the title, so Vietnamese on screen gives the same answer
  if (locked) {
    if (term) return info;
    return info.off ? { title: info.title, off: info.off, hold: info.hold } : undefined;
  }
  if (term) { const { off: _reason, ...rest } = info; return rest; }
  return undefined;
}

export function tipFor(element: HTMLElement): TipInfo | undefined {
  return applyTipPolicy(rawTip(element), isLocked(element), isInMenu(element));
}
