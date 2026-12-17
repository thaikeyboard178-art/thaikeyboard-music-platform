/**
 * R17B · What the Module 5 tooltip says. Headings are the English control names used in a DAW; bodies are short Vietnamese explanations.
 * `keys` appears only where the control really has that shortcut. `off` says why the control cannot be used when it is disabled (a
 * control may also carry its own reason in `data-tip-off` or, as before R17B, in its `title`).
 */
export interface TipInfo {
  readonly title: string;
  readonly body?: string;
  readonly keys?: string;
  readonly off?: string;
  /** May a long press show it on a touch screen? False for sliders and other controls that are dragged. */
  readonly hold: boolean;
}
type Entry = Omit<TipInfo, "hold">;

const noProject = "Chưa có dự án. Chọn File ▸ Load Style để bắt đầu.";

/** By `data-testid`: the controls of the Studio, the Style Manager, the Import Lab and the Style Editor. */
export const tipsByTestId: Readonly<Record<string, Entry>> = {
  // — menu bar
  "menu-file": { title: "File", body: "Dự án: mới, mở, lưu, nhập/xuất tệp, xuất âm thanh và MIDI." },
  "menu-edit": { title: "Edit", body: "Các thao tác chỉnh sửa đang có trên dự án này." },
  "menu-view": { title: "View", body: "Chế độ Simple/Studio, Mixer và giao diện sáng/tối." },
  "menu-load-style": { title: "Load Style", body: "Mở thư viện Style để tìm, nghe thử và chọn Style cho dự án." },
  "welcome-load-style": { title: "Load Style", body: "Mở thư viện Style để chọn Style bắt đầu." },
  "welcome-open": { title: "Open Project", body: "Mở một dự án đã lưu trên thiết bị này." },
  "styles-close": { title: "Close", body: "Đóng thư viện Style." },
  "menu-tools": { title: "Tools", body: "Cài đặt đàn MIDI và micro để thu." },
  "menu-help": { title: "Help", body: "Hướng dẫn sử dụng ngắn." },
  "new-project": { title: "New Project", body: "Tạo dự án trống mới. Dự án hiện tại được hỏi lưu nếu chưa lưu." },
  "open-project": { title: "Open Project", body: "Mở một dự án đã lưu trên thiết bị này." },
  "save-project": { title: "Save Project", body: "Lưu dự án vào thiết bị này.", off: noProject },
  "save-copy": { title: "Save Project As", body: "Lưu thành một bản sao mới, giữ nguyên bản hiện có.", off: noProject },
  "import-file": { title: "Import Project", body: "Mở một tệp dự án (.tkarranger.json) đã xuất trước đó." },
  "export-project-menu": { title: "Export Project", body: "Tải về tệp dự án (.tkarranger.json) để sao lưu hoặc chuyển sang máy khác.", off: noProject },
  "export-menu": { title: "Export", body: "Xuất âm thanh (WAV / MP3), MIDI hoặc tệp dự án.", off: noProject },
  "export-audio-menu": { title: "Export Audio (WAV / MP3)", body: "Mở hộp xuất âm thanh: nhạc đệm, phần biểu diễn và bản thu.", off: noProject },
  "export-midi-menu": { title: "Export MIDI", body: "Mở hộp xuất MIDI: nhạc đệm và phần biểu diễn.", off: noProject },
  "studio-home": { title: "Home", body: "Về trang chủ THAIKEYBOARD. Nếu chưa lưu, bạn sẽ được hỏi trước." },
  "project-title": { title: "Project Name", body: "Tên dự án. Gõ để đổi tên." },
  "save-state": { title: "Project Status", body: "Saved: đã lưu trên thiết bị này. Unsaved: có thay đổi chưa lưu." },
  "mode-simple-ui": { title: "Simple Mode", body: "Giao diện gọn: hợp âm, Timeline và phát. Vẫn đủ công cụ chỉnh cấu trúc." },
  "mode-studio-ui": { title: "Studio Mode", body: "Không gian đầy đủ: thêm Pattern, Piano Roll và Mixer bên cạnh." },
  "theme-toggle": { title: "Light / Dark Mode", body: "Đổi giao diện sáng hoặc tối. Lưu theo thiết bị." },
  "toggle-mixer": { title: "Mixer", body: "Thu gọn hoặc mở cột Mixer." },
  // — transport
  "play": { title: "Play", body: "Phát bài từ vị trí hiện tại.", off: "Chưa có dự án hoặc đang có lỗi cần sửa." },
  "pause": { title: "Pause", body: "Tạm dừng, giữ nguyên vị trí." },
  "stop": { title: "Stop", body: "Dừng và quay về đầu bài.", off: "Bài đang ở đầu và chưa phát." },
  "tempo": { title: "Tempo", body: "Tốc độ bài, tính bằng BPM (số phách mỗi phút).", off: noProject },
  "transport-transpose": { title: "Transpose", body: "Dịch giọng cả bài theo nửa cung (bán cung). Tiếng trống không đổi." },
  "loop-mode": { title: "Loop", body: "Lặp cả bài hoặc chỉ Section đang chọn.", off: noProject },
  "metronome": { title: "Metronome", body: "Bật tiếng gõ nhịp khi phát và khi thu.", off: noProject },
  "count-in": { title: "Count-in", body: "Số ô đếm nhịp trước khi bắt đầu phát hoặc thu.", off: noProject },
  "transport-rec-midi": { title: "REC MIDI", body: "Ghi phần bạn chơi trên đàn MIDI thành một track riêng, cùng lúc với nhạc đệm." },
  "transport-rec-audio": { title: "REC AUDIO", body: "Thu giọng hát hoặc nhạc cụ qua micro, cùng lúc với nhạc đệm." },
  "transport-export": { title: "Export", body: "Mở hộp xuất âm thanh (WAV / MP3), MIDI và tệp dự án.", off: noProject },
  "now-chord": { title: "Chord", body: "Hợp âm đang vang (đã tính Transpose). Khi dừng: hợp âm tại vị trí hiện tại." },
  "now-position": { title: "Position", body: "Vị trí hiện tại: ô nhịp (Bar) và phách (Beat)." },
  "now-time": { title: "Time", body: "Thời gian đã phát / tổng thời lượng của bài." },
  // — chords
  "mode-global": { title: "Global Chords", body: "Vòng hợp âm chạy liên tục theo toàn bộ Timeline." },
  "mode-section": { title: "Section Chords", body: "Thiết lập vòng hợp âm riêng cho từng Section." },
  "add-bar": { title: "Add Bar", body: "Thêm một ô nhịp vào cuối vòng hợp âm." },
  "quick-open": { title: "Quick Entry", body: "Gõ cả vòng hợp âm bằng chữ, ví dụ C | Am | F | G7." },
  "quick-apply": { title: "Apply Chords", body: "Áp dụng chuỗi hợp âm vừa gõ." },
  // — recording
  "midi-connect": { title: "Connect MIDI", body: "Cho phép trình duyệt dùng đàn MIDI. Chỉ cần làm một lần." },
  "record": { title: "Record", body: "Thu vào các track đã arm.", off: "Chưa có track nào được arm." },
  "audio-connect": { title: "Connect Microphone", body: "Cho phép trình duyệt dùng micro hoặc thiết bị âm thanh." },
  "audio-record": { title: "Record Audio", body: "Bắt đầu hoặc dừng thu âm qua micro." },
  "performance-clear": { title: "Delete MIDI Take", body: "Xóa phần biểu diễn MIDI đã ghi." },
  "audio-clear": { title: "Delete Audio Take", body: "Xóa bản thu âm đã có." },
  "nudge-earlier": { title: "Nudge Earlier", body: "Dời toàn bộ nốt đã ghi sớm hơn 10 ms để khớp nhịp." },
  "nudge-later": { title: "Nudge Later", body: "Dời toàn bộ nốt đã ghi muộn hơn 10 ms để khớp nhịp." },
  "midi-latency": { title: "Input Latency", body: "Bù độ trễ của đàn khi ghi, tính bằng ms." },
  "audio-latency": { title: "Input Latency", body: "Bù độ trễ của micro khi thu, tính bằng ms." },
  // — mixer
  "mixer-reset": { title: "Reset Mixer", body: "Đưa Volume, Pan, Mute và Solo về mức của Style." },
  "mixer-scope": { title: "Mixer Scope", body: "Mixer chung cho cả bài hoặc riêng từng Section." },
  // — style editor
  "vse-edit-toggle": { title: "Edit", body: "Bật chế độ sửa MIDI của Style. Bản đã xuất bản không bị ghi đè: lưu thành bản nháp mới." },
  "vse-add-track": { title: "Add Track", body: "Thêm một track trống vào Section đang sửa." },
  "vse-validate": { title: "Validate", body: "Kiểm tra Style có lỗi nào trước khi lưu." },
  "vse-copy-section": { title: "Copy Section", body: "Sao chép Pattern sang Section khác." },
  // — admin
  "play-pinned": { title: "Preview", body: "Nghe thử đúng bản Style đang ghim." },
  "publish-check": { title: "Publish Check", body: "Danh sách điều kiện cần đạt trước khi Publish." },
  "download-backup": { title: "Factory backup", body: "Tải về bản sao lưu kho Factory (danh mục, Style, phiên bản, âm sắc, nhật ký). Không gồm Personal Style, Favorites hay Submission của học viên." },
  "dock-position": { title: "Position", body: "Vị trí phát hiện tại." },
};

/** By visible text or accessible name (Admin and Import Lab controls, which carry no test id). First match wins. */
const byName: readonly (readonly [RegExp, Entry])[] = [
  [/^(Xuất bản|Publish)( |$)/, { title: "Publish", body: "Xuất bản Style lên thư viện cho người dùng. Cần qua các kiểm tra xuất bản.", off: "Chưa đủ điều kiện xuất bản hoặc chưa có Style." }],
  [/^Lưu bản nháp$/, { title: "Save Draft", body: "Lưu Style thành bản nháp, chưa hiển thị cho người dùng.", off: "Chưa có Style hoặc còn lỗi cần sửa." }],
  [/^Xuất file$/, { title: "Export Style", body: "Tải Style về thành tệp để lưu trữ.", off: "Chưa có Style hoặc còn lỗi cần sửa." }],
  [/^Nhập Style/, { title: "Import Style", body: "Mở tệp Style Yamaha (.sty) để phân tích và nhập vào thư viện." }],
  [/^Lưu Style/, { title: "Save Style", body: "Lưu Style đang sửa vào thư viện." }],
  [/^Nâng cao$/, { title: "Advanced", body: "Hiện hoặc ẩn các công cụ chuyên sâu." }],
  [/^Mở kho$/, { title: "Style Library", body: "Mở kho Style đã lưu." }],
  [/^Tạo Basic Mix/, { title: "Basic Mix", body: "Tự cân Volume các track theo thể loại để có mức nghe cân bằng." }],
  [/^Áp dụng/, { title: "Apply", body: "Áp dụng kết quả đang xem vào Mixer." }],
  [/^Giữ nguyên Source Mix/, { title: "Keep Source Mix", body: "Giữ mức Volume gốc từ tệp Style." }],
  [/^Reset về mixer/, { title: "Reset Mixer", body: "Quay về Mixer trước khi chỉnh." }],
  [/^Nghe (TRƯỚC|SAU)/, { title: "A / B Compare", body: "So sánh âm thanh trước và sau khi áp dụng Basic Mix." }],
  [/^(Phát từ thanh|Phát .* từ thanh)/, { title: "Play", body: "Phát đoạn đang chọn của Style." }],
  [/^Dừng phát nhanh|^Dừng nghe liên tục/, { title: "Stop", body: "Dừng phát." }],
  [/^Phát lại từ đầu/, { title: "Restart", body: "Phát lại từ đầu." }],
  [/^Phát chuỗi section/, { title: "Play Sequence", body: "Phát liên tục chuỗi Section để kiểm tra chuyển đoạn và hòa âm." }],
  [/^(Giảm|Tăng) tempo|^Tempo (down|up)/, { title: "Tempo", body: "Giảm hoặc tăng 1 BPM." }],
  [/^Tempo/, { title: "Tempo", body: "Tốc độ phát, tính bằng BPM." }],
  [/^Volume/, { title: "Volume", body: "Âm lượng của track, tính bằng dB. 0 dB là mức gốc." }],
  [/^Pan/, { title: "Pan", body: "Vị trí trái–phải của track. 0 là giữa." }],
  [/^Mute/, { title: "Mute", body: "Tắt tiếng track này (chỉ khi nghe thử, không đổi Style đã xuất bản)." }],
  [/^Solo/, { title: "Solo", body: "Chỉ nghe track này." }],
  [/^Nghe thử/, { title: "Audition", body: "Nghe thử âm sắc đã chọn." }],
  [/^Âm sắc/, { title: "Instrument", body: "Âm sắc (preset) dùng cho track này." }],
  [/^Lưu voice/, { title: "Save Voice", body: "Ghi nhớ âm sắc này làm mặc định cho voice của Yamaha." }],
  [/^Lưu ánh xạ kit/, { title: "Save Kit Map", body: "Lưu ánh xạ tiếng trống của bộ gõ này." }],
  [/^Nghe phím MIDI/, { title: "Audition Key", body: "Nghe thử tiếng gõ thay thế cho phím MIDI này." }],
  [/^Mở file Yamaha/, { title: "Open Style File", body: "Mở tệp Yamaha .sty từ máy của bạn." }],
  [/^Mở Style trong kho/, { title: "Open from Library", body: "Mở một Style đã có trong kho." }],
  [/^Hủy đo/, { title: "Cancel", body: "Dừng việc đo đang chạy." }],
  [/^Thử lại$/, { title: "Retry", body: "Thử lại thao tác vừa lỗi." }],
  [/^(Đóng|Đóng thông báo|Close)$/, { title: "Close", body: "Đóng." }],
  [/^(Làm mới|Refresh)/, { title: "Refresh", body: "Tải lại danh sách." }],
  [/^(Giảm|Hạ) nửa cung|^Giảm giọng|^Transpose down/, { title: "Transpose −1", body: "Hạ giọng cả bài 1 nửa cung." }],
  [/^(Tăng|Nâng) nửa cung|^Tăng giọng|^Transpose up/, { title: "Transpose +1", body: "Nâng giọng cả bài 1 nửa cung." }],
  [/^Kết nối đàn MIDI/, { title: "Connect MIDI", body: "Cho phép trình duyệt dùng đàn MIDI." }],
];

/** Piano Roll / Pattern shortcuts that the Style Editor really handles (see its key handler). */
const editorKeys: Readonly<Record<string, string>> = { Undo: "Ctrl+Z", Redo: "Ctrl+Y", Copy: "Ctrl+C", Cut: "Ctrl+X", Paste: "Ctrl+V", Duplicate: "Ctrl+D", Delete: "Delete", "Select All": "Ctrl+A" };

const noHold = (element: HTMLElement) => element instanceof HTMLInputElement && (element.type === "range" || element.type === "number");

const nameOf = (element: HTMLElement) => (element.getAttribute("aria-label") ?? element.textContent ?? "").replace(/\s+/g, " ").trim();
/** An icon-only control has no words of its own; a tooltip is its only label. */
const iconOnly = (element: HTMLElement) => /^(BUTTON|A)$/.test(element.tagName) && !!element.getAttribute("aria-label") && !/[\p{L}]{3,}/u.test(element.textContent ?? "");

export function tipFor(element: HTMLElement): TipInfo | undefined {
  // The attributes of `title` are moved once: the browser's own tooltip would otherwise appear next to ours.
  const legacy = element.getAttribute("title");
  if (legacy !== null) {
    if (legacy) element.setAttribute("data-tip-legacy", legacy);
    if (!element.getAttribute("aria-label") && !element.textContent?.trim()) element.setAttribute("aria-label", legacy);
    element.removeAttribute("title");
  }
  const hold = !noHold(element);
  const explicit = element.getAttribute("data-tip");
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
