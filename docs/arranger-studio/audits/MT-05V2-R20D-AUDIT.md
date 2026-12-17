# MT-05V2-R20D — Ghi âm dùng được ngay + tooltip chỉ khi cần

Nhánh `mt-05v2-arranger-studio`, xuất phát từ `7a47ce6`. Không đụng engine, đăng nhập, DB, Worker. Không deploy, không merge main.

## 1. Vì sao bấm Record chỉ hiện tooltip (nguyên nhân gốc)

Quyền đàn MIDI / micro chỉ được xin ở hai nơi: Tools ▸ MIDI Settings (`midi-connect`) và Inspector (`audio-connect`, Inspector đóng sẵn). Nút Arm và nút Record **không** gọi `midi.connect()` / `audioInput.connect()`, và nút Record bị tắt (`disabled`) khi thiếu đầu vào, nên không có cú bấm nào của người dùng tới được hộp xin quyền của trình duyệt (trình duyệt chỉ cho hỏi trong một cú bấm). Đó là lý do Chrome không bao giờ hỏi micro.

## 2. Phần 1 — đã làm

- **Arm là cú bấm xin quyền.** `toggleArm` gọi `midi.connect()` hoặc `audioInput.connect()` ngay trong cú bấm khi đầu vào còn `idle` hoặc `denied`. Record cũng không còn bị tắt chỉ vì thiếu đầu vào: bấm Record thì xin lại (vẫn tắt khi chưa arm track nào, chưa có dự án, hoặc chưa có nhạc đệm).
- **Câu báo ngay tại track** (`studio/input-help.ts`, hàm thuần `inputProblem`, hiện trong làn của track đang arm, có nút Thử lại hoặc liên kết tab mới). Mỗi trường hợp một câu, có cả EN và VI:
  | Trường hợp | Câu (EN) | Nút |
  |---|---|---|
  | Không có Web MIDI | Trình duyệt này không hỗ trợ đàn MIDI. Hãy dùng Chrome hoặc Edge trên máy tính. | — |
  | Có quyền nhưng chưa thấy đàn | Chưa thấy đàn MIDI. Cắm đàn qua USB rồi bấm Thử lại. | Thử lại |
  | Bị từ chối (MIDI / micro) | Bấm biểu tượng ổ khóa trên thanh địa chỉ → MIDI hoặc Micro → Cho phép, rồi tải lại trang. | — |
  | Trang nằm trong khung không có quyền (`permissionsPolicy.allowsFeature` hoặc không đọc được) | Hãy mở trang trực tiếp trong tab mới. | Liên kết "Mở trong tab mới" |
  | Không có micro (`NotFoundError`) | Không thấy micro. Cắm micro hoặc thiết bị âm thanh rồi bấm Thử lại. | Thử lại |
  | Micro đang bận (`NotReadableError`) | Micro đang được ứng dụng khác dùng… | Thử lại |
  | Trình duyệt không thu được micro | Trình duyệt này không thu được từ micro… | — |
- Câu "Chưa thấy đàn MIDI. Cắm đàn qua USB rồi bấm Thử lại." đúng nguyên văn yêu cầu.
- **Chuỗi tiếng Việt cứng trong hook** (`"không tìm thấy micro"`) đã bỏ; hook giờ trả `errorName` và câu hiển thị đi qua `t()`.
- **Dòng 1375 cũ** (`Records into: …`, `Armed: …`, `Arm a track first.`) đã đi qua `t()` với cặp EN/VI trong từ điển. Đã quét: không còn chuỗi trộn ngôn ngữ trong tooltip và thông báo thu âm (hai câu hướng dẫn trong Guide cũng được sửa).
- Tools ▸ MIDI Settings và Inspector vẫn còn để chọn thiết bị.

## 3. Phần 2 — Tooltip chỉ khi cần

Chính sách nằm một chỗ: `applyTipPolicy` trong `ui/tips.ts`, mọi tooltip đều đi qua đó.
- **Loại A (giữ hết):** lý do nút bị khóa / lỗi (`off`, `data-tip-off`) — chỉ hiện lý do, không kèm lời thừa.
- **Loại B (danh sách đóng `explainedTerm`):** đúng danh sách người dùng duyệt (Record Arm, Overdub, Count-in, Metronome, Transpose, Loop, Global/Section Chords, Quick Entry, Main/Fill A–D, Intro/Outro, Arranger Bus, Arranger/Project Mixer, Solo, Mute, Pan, Snap, Quantize, Velocity, Glue, Split, Scissors, Range, Fade, Gain, Latency; Admin: CASM, Mapping, Basic Mix, Calibration, GM/Bank-Program, Draft, Publish, Unpublish, Hard Revoke, Submission).
- Mọi thứ khác không hiện tooltip. Các thuộc tính `data-tip` còn nằm trong mã chỉ là dữ liệu; bộ lọc chính sách quyết định có hiện hay không (một điểm duy nhất, có test).
- Sổ đăng ký `tipsByTestId` / `byName` đã cắt chỉ còn mục loại A hoặc B.

### Bảng KEEP / REMOVE theo testid (sổ đăng ký `ui/tips.ts`)

**GIỮ**

| testid / mẫu tên | Tiêu đề | Lý do giữ |
|---|---|---|
| `save-project` | Save Project | Lý do bị khóa (loại A) |
| `save-copy` | Save Project As | Lý do bị khóa (loại A) |
| `export-project-menu` | Export Project | Lý do bị khóa (loại A) |
| `export-menu` | Export | Lý do bị khóa (loại A) |
| `export-audio-menu` | Export Audio (WAV / MP3) | Lý do bị khóa (loại A) |
| `export-midi-menu` | Export MIDI | Lý do bị khóa (loại A) |
| `play` | Play | Lý do bị khóa (loại A) |
| `stop` | Stop | Lý do bị khóa (loại A) |
| `tempo` | Tempo | Lý do bị khóa (loại A) |
| `transport-transpose` | Transpose | Thuật ngữ (loại B) |
| `loop-mode` | Loop | Lý do bị khóa (loại A) |
| `metronome` | Metronome | Lý do bị khóa (loại A) |
| `count-in` | Count-in | Lý do bị khóa (loại A) |
| `transport-export` | Export | Lý do bị khóa (loại A) |
| `mode-global` | Global Chords | Thuật ngữ (loại B) |
| `mode-section` | Section Chords | Thuật ngữ (loại B) |
| `quick-open` | Quick Entry | Thuật ngữ (loại B) |
| `record` | Record | Lý do bị khóa (loại A) |
| `midi-latency` | Input Latency | Thuật ngữ (loại B) |
| `audio-latency` | Input Latency | Thuật ngữ (loại B) |
| `/^(Xuất bản|Publish)( |$)/` | Publish | Lý do bị khóa (loại A) |
| `/^Lưu bản nháp$/` | Save Draft | Lý do bị khóa (loại A) |
| `/^Xuất file$/` | Export Style | Lý do bị khóa (loại A) |
| `/^Tạo Basic Mix/` | Basic Mix | Thuật ngữ (loại B) |
| `/^Pan/` | Pan | Thuật ngữ (loại B) |
| `/^Mute/` | Mute | Thuật ngữ (loại B) |
| `/^Solo/` | Solo | Thuật ngữ (loại B) |

Ngoài sổ đăng ký, các nút gắn trực tiếp `data-tip` theo tên thuật ngữ cũng còn tooltip nhờ danh sách B: `arm-<id>` (Record Arm), `mute-<id>`, `solo-<id>`, `snap-toggle` (Snap to Grid), nút Main/Fill/Intro/Outro ở thanh Available Sections, các công cụ Split / Glue / Range của Piano Roll, `mode-global`/`mode-section`. Mọi nút bị khóa vẫn giữ lý do (loại A).

**BỎ** (không còn tooltip, trừ khi nút bị khóa — khi đó chỉ còn lý do)

| testid / mẫu tên | Tiêu đề cũ |
|---|---|
| `menu-file` | File |
| `menu-edit` | Edit |
| `menu-view` | View |
| `menu-load-style` | Load Style |
| `welcome-load-style` | Load Style |
| `welcome-open` | Open Project |
| `styles-close` | Close |
| `menu-tools` | Tools |
| `menu-help` | Help |
| `new-project` | New Project |
| `open-project` | Open Project |
| `import-file` | Import Project |
| `studio-home` | Home |
| `project-title` | Project Name |
| `save-state` | Project Status |
| `mode-simple-ui` | Simple Mode |
| `mode-studio-ui` | Studio Mode |
| `theme-toggle` | Light / Dark Mode |
| `toggle-mixer` | Mixer |
| `pause` | Pause |
| `transport-rec-midi` | REC MIDI |
| `transport-rec-audio` | REC AUDIO |
| `now-chord` | Chord |
| `now-position` | Position |
| `now-time` | Time |
| `add-bar` | Add Bar |
| `quick-apply` | Apply Chords |
| `midi-connect` | Connect MIDI |
| `audio-connect` | Connect Microphone |
| `audio-record` | Record Audio |
| `performance-clear` | Delete MIDI Take |
| `audio-clear` | Delete Audio Take |
| `nudge-earlier` | Nudge Earlier |
| `nudge-later` | Nudge Later |
| `mixer-reset` | Reset Mixer |
| `mixer-scope` | Mixer Scope |
| `vse-edit-toggle` | Edit |
| `vse-add-track` | Add Track |
| `vse-validate` | Validate |
| `vse-copy-section` | Copy Section |
| `play-pinned` | Preview |
| `publish-check` | Publish Check |
| `download-backup` | Factory backup |
| `dock-position` | Position |
| `/^Nhập Style/` | Import Style |
| `/^Lưu Style/` | Save Style |
| `/^Nâng cao$/` | Advanced |
| `/^Mở kho$/` | Style Library |
| `/^Áp dụng/` | Apply |
| `/^Giữ nguyên Source Mix/` | Keep Source Mix |
| `/^Reset về mixer/` | Reset Mixer |
| `/^Nghe (TRƯỚC|SAU)/` | A / B Compare |
| `/^(Phát từ thanh|Phát .* từ thanh)/` | Play |
| `/^Dừng phát nhanh|^Dừng nghe liên tục/` | Stop |
| `/^Phát lại từ đầu/` | Restart |
| `/^Phát chuỗi section/` | Play Sequence |
| `/^(Giảm|Tăng) tempo|^Tempo (down|up)/` | Tempo |
| `/^Tempo/` | Tempo |
| `/^Volume/` | Volume |
| `/^Nghe thử/` | Audition |
| `/^Âm sắc/` | Instrument |
| `/^Lưu voice/` | Save Voice |
| `/^Lưu ánh xạ kit/` | Save Kit Map |
| `/^Nghe phím MIDI/` | Audition Key |
| `/^Mở file Yamaha/` | Open Style File |
| `/^Mở Style trong kho/` | Open from Library |
| `/^Hủy đo/` | Cancel |
| `/^Thử lại$/` | Retry |
| `/^(Đóng|Đóng thông báo|Close)$/` | Close |
| `/^(Làm mới|Refresh)/` | Refresh |
| `/^(Giảm|Hạ) nửa cung|^Giảm giọng|^Transpose down/` | Transpose −1 |
| `/^(Tăng|Nâng) nửa cung|^Tăng giọng|^Transpose up/` | Transpose +1 |
| `/^Kết nối đàn MIDI/` | Connect MIDI |

Cũng bỏ (không đăng ký theo testid): menu Edit/View/Tools/Help và mọi mục menu, Close, Save, Open, New, Rename, Copy/Cut/Paste/Duplicate/Delete (cả trong ChordPopup), Home, tên dự án, Simple/Studio, EN/VI, Light/Dark, Play/Pause/Stop, Zoom In/Out/Fit, Inspector, Track Menu, Add MIDI/Audio Track, Refresh, Reset, Undo/Redo, công cụ Select/Erase/Draw.

### Phím tắt không bị mất
Menu vẫn ghi phím cạnh từng mục và Edit ▸ Key Commands liệt kê tất cả. Phím tắt chỉ được báo qua tooltip trước đây: Play (Space), công cụ Piano Roll (Select/Erase/Draw), Undo/Redo, Zoom In/Out, Copy/Cut/Duplicate trên ChordPopup. Cả 27 lệnh đều có trong Key Commands (`keys.ts`), nên không mất đường tìm; chỉ không còn hiện khi rê chuột.

### Vì sao kỳ vọng test cũ đổi (yêu cầu của chủ dự án 17/12)
`ui/tips.test.ts` cũ đòi mọi menu / transport / nút file đều có tooltip và "phủ các nút chủ dự án đã nêu" (R17B). Theo yêu cầu 17/12 điều đó bị đảo ngược. Test mới kiểm tra: nút hiển nhiên không có tooltip; mục trong danh sách B có; mọi nút có thể bị khóa có lý do; không có phím tắt bịa; sổ đăng ký chỉ còn mục A hoặc B. `check-r17b-ux.mjs` đổi các điểm sau, mỗi điểm ghi nguồn quy tắc trong mã:
- Readout Chord (`now-chord`): từ "có tooltip" thành "không có".
- Các phép thử hành vi tooltip (độ trễ, Esc, bàn phím, mép màn hình, hai theme) chuyển từ Tempo/Export/Save sang Metronome / Count-in / Snap (thuật ngữ trong danh sách B).
- Khu Piano Roll và Admin: từ "mỗi nút đều có tooltip" thành "mỗi tooltip hiện ra phải là thuật ngữ trong danh sách hoặc lý do bị khóa".
- Cảm ứng (nhấn giữ): từ nút Simple/Studio thành lý do bị khóa của Play khi chưa có dự án.
- Một kỳ vọng **cũ không liên quan tooltip**: menu File thiếu mục "Save as My Style…" (thêm từ commit `1cc5a19`, tính năng Personal Style, chưa ai cập nhật `check-r17b-ux`). Đã sửa đúng một dòng, ghi chú rõ trong mã.

## 4. Kiểm thử

Máy 8 GB: Chromium V8 old-space 1024 MiB, Miniflare 3, mẫu âm `sound-assets-r18c`, `pnpm build:sites` trước.

| Hạng mục | Lần chạy đầu | Chạy lại |
|---|---|---|
| tsc | exit 0 | — |
| Vitest Module 5 | 663 passed + 3 skipped (645 trước R20D; +18: `input-help.test.ts` 11, `tips.test.ts` +7 mới) | — |
| Vitest toàn bộ | 2.260 passed + 3 skipped | — |
| build:sites, test:sites | exit 0 | — |
| Hồi quy toàn bộ (`run-all.sh r20d`, 33 bước) | tất cả exit 0 | — |
| `check-r18-multitrack` | 32/32 (28 cũ + 4 ca R20D) | — |
| `check-r18b-workflow` | 22/22 | — |
| `check-r17b-ux` | **lần đầu thất bại** (readout Chord không còn tooltip, kỳ vọng cũ). Sau đó thất bại thêm 4 lần, mỗi lần một điểm trong chính phần kỳ vọng tooltip/menu: menu File thiếu "Save as My Style…" (lỗi có sẵn từ `1cc5a19`); tab Admin không có nút Publish để rê chuột; trên điện thoại chưa có dự án thì `metronome` rồi `mode-section` đều không có trên màn hình. Lần thứ sáu xanh 12/12 | 12/12 (lần thứ sáu); 12/12 lại trong hồi quy toàn bộ |
| `check-r20b-studio` | 7/7 | — |
| `check-r20b-storage` | 5/5 | — |
| `check-r18-multitrack` bản `ARRANGER_TEST_PERSONAL=1` | 33/33 (29 cũ + 4 ca R20D) | — |

Các ca Chromium mới trong `check-r18-multitrack` (thiết bị giả, không phải phần cứng thật):
1. Arm Audio track lần đầu → `getUserMedia` được gọi ngay trong cú bấm, Inspector đóng; được phép thì track không có câu báo.
2. Micro bị từ chối → câu "ổ khóa" hiện ở track.
3. Không có Web MIDI → câu "Chrome hoặc Edge" ở track.
4. **Ca của chủ dự án**: MIDI được phép nhưng không đàn → «Chưa thấy đàn MIDI. Cắm đàn qua USB rồi bấm Thử lại.» ở track (giao diện tiếng Việt); Record vẫn bấm được và hỏi lại; nút Thử lại hỏi lại.

Các ca cũ "Record vẫn bị tắt khi MIDI/micro bị từ chối" vẫn xanh vì trong các ca đó chưa arm track nào (nút Record bị tắt vì chưa arm — đúng quy tắc). Kỳ vọng không phải đổi.

Ảnh chụp (ngoài Git): `deliver/r20d/`.

## 5. Ghi chú về môi trường
Mọi kiểm thử Chromium dùng thư mục mẫu âm `sound-assets-r18c` (khớp manifest R18C, nằm ngoài Git) và `pnpm build:sites` chạy trước, theo bài học R20C. Hai dòng `redirector.gvt1.com 403` trong log là tiếng ồn của Chromium, không phải lỗi ứng dụng.

## 6. Giới hạn trung thực
- Test dùng đàn/micro **giả**; chưa thử trên máy chủ dự án với phần cứng thật. Hộp xin quyền thật của Chrome chỉ do trình duyệt vẽ; test kiểm chứng là hàm xin quyền được gọi đúng trong cú bấm.
- Nếu người dùng đã chọn "Chặn" vĩnh viễn, trình duyệt không hỏi lại: lúc đó câu hướng dẫn ổ khóa là đường duy nhất (đã có).
- **Ảnh "trước" chưa chụp.** Mã trước R20D không có khối thông báo ở track: bấm Arm chỉ hiện chữ "Đã arm. Bấm Record." và nút Record bị tắt, tooltip nói "… has no audio input". Chụp lại cảnh đó cần dựng lại cả môi trường kiểm thử trên mã cũ (khoảng 15 phút chạy), nên tôi không làm; báo cáo bằng chữ thay cho ảnh. Ảnh "sau" có hai tệp.
- Không chạy lại ảnh Guide: ảnh Guide không chứa tooltip (script chụp không rê chuột).

## 7. Đề xuất (cần Reviewer duyệt, chưa làm)
- Thêm tooltip cho **Loop Length (4/8/12/16 ô)** của Simple, nếu người mới chưa hiểu "ô nhịp".
- Thêm tooltip cho **Transpose −1 / +1** (hoặc để một Transpose chung đã đủ).
- **Erase clip / Draw MIDI clip / Select clips** trong Piano Roll đã mất tooltip cùng phím tắt; nếu muốn giữ phím tắt hiện khi rê chuột, cần duyệt thêm vào danh sách B.
- **Loop Length** và **Fit Song** chưa nằm trong danh sách B của chủ dự án.
- Quét đàn lại tự động: hiện chỉ có nút Thử lại; có thể tự thử lại khi cắm đàn (sự kiện `statechange` đã có sẵn) — cần quyết định hành vi.
