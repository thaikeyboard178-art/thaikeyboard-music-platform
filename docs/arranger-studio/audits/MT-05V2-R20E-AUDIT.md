# MT-05V2-R20E — Chữ hiện sẵn thay cho biểu tượng, bỏ title gốc, đàn tự nhận

Nhánh `mt-05v2-arranger-studio`, xuất phát từ `612525b` (R20D). Chỉ sửa trong Module 5, docs và `PROJECT_STATUS.md`. Không đụng engine, đăng nhập, DB, Worker. Không deploy, không merge main.

## 1. Nút chỉ có biểu tượng đã được thêm chữ

Nguyên tắc (chủ dự án): không bắt người dùng rê chuột để đoán biểu tượng. Chữ hiện sẵn cạnh biểu tượng, qua `t()` (EN/VI); aria-label dài vẫn giữ cho trình đọc màn hình.

| Nơi | Trước | Sau |
|---|---|---|
| Recording Editor – công cụ | ➤ ⊏⊐ ✂ ⛓ ⌫ ✎ | ➤ Chọn · ⊏⊐ Vùng · ✂ Cắt · ⛓ Nối · ⌫ Xóa · ✎ Vẽ (EN: Select / Range / Split / Glue / Erase / Draw) |
| Recording Editor – Undo / Redo | ↶ ↷ | ↶ Hoàn tác · ↷ Làm lại |
| Recording Editor – zoom piano roll | − + | Thu phóng − / Thu phóng + |
| Recording Editor – nốt | ♭ ♯ (title "Transpose") | ♭ −1 · ♯ +1 (aria-label "Xuống/Lên nửa cung") |
| ChordEditor (mỗi ô nhịp) | ＋♪ ⧉ ✕ | ＋♪ Hợp âm · ⧉ Nhân đôi · ✕ Xóa |
| Track Area – zoom | − ＋ | Thu phóng − · Thu phóng ＋ |
| Track Area – track | ● ⋯ | ● Arm · ⋯ Menu |
| Track Area, Studio Mixer | M S | Tắt tiếng (Mute) · Solo |
| Thanh tiêu đề | ☀ / ☾ | ☀ Sáng · ☾ Tối (đã chỉnh CSS: nút tự co giãn, không bị cắt ở 1024 px) |
| Cột Mixer (đang thu gọn/mở) | › | › Mixer · ‹ Mixer |
| Thư viện Style | ↻ | ↻ Làm mới |
| Style Editor (Admin) – chọn track | 🥁 ♪ | 🥁 Chọn · ♪ Chọn |
| Admin – thứ tự danh mục, prototype | ↑ ↓ | ↑ Lên · ↓ Xuống |

Có một test quét mã nguồn (`studio/labels.test.ts`) và một kiểm tra Chromium (`check-r17b-ux`, mục 8b) giữ quy tắc này.

## 2. Ngoại lệ (không thêm chữ)

Chỉ những ký hiệu ai cũng hiểu, hoặc không phải nút biểu tượng:
- `▶` `■` `❚❚` của thanh Transport (Play / Stop / Pause) và `▶` nghe thử âm sắc trong bộ chọn âm.
- `✕` và `×` đóng hộp thoại, popup hoặc panel (Close của Styles, Chord popup, Key Commands, MIDI Settings, Preferences, Inspector, Guide, Piano Roll editor).
- `−` / `+` cạnh ô số Tempo và Transpose (TransportBar), cạnh ô Zoom của Style Editor và Dock phát (Admin; có chữ "Zoom"/ô tempo ngay cạnh).
- Ô hợp âm của Chord Track (`chord-block`: ký hiệu hợp âm C, Dm, F… chính là nội dung; `chord-cell`: ô trống bấm để sửa hợp âm).
- Các nút số Loop Length 4 / 8 / 12 / 16 (con số là chữ).
- Khối nốt của Piano Roll (`roll-note`) và thanh velocity: là hình vẽ của dữ liệu, không phải nút điều khiển; số liệu pitch/velocity hiện ở ô sửa khi chọn nốt.

## 3. Thuộc tính `title` gốc

Trình duyệt tự hiện tooltip mặc định nếu còn `title`. Lớp tooltip của ứng dụng chuyển `title` thành `data-tip-legacy` ngay khi rê chuột, nhưng không bảo đảm trước lúc đó, nên bỏ hẳn trong Studio. Kết quả: không còn `title=` nào trong `client/src/modules/arranger-studio/studio/*.tsx` (test `labels.test.ts` giữ điều này; ngoại lệ duy nhất là prop `title` của `ChordQuickEntry`, không phải thuộc tính HTML).

| Vị trí cũ | Xử lý | Lý do |
|---|---|---|
| RecordingEditor 432 (Quantize), 454 (công cụ), 465/473 (Undo/Redo) | Bỏ | Có chữ hiện sẵn; phím tắt ở menu và Key Commands |
| RecordingEditor 780 ("Transpose" cho ♭/♯) | Bỏ, thêm chữ "−1 / +1" và aria-label | Loại C |
| RecordingEditor 933 (pitch · velocity của nốt), 963 (velocity) | Bỏ | Thông tin nốt đã hiện ở ô Velocity / phím khi chọn nốt; aria-label giữ lại |
| ChordEditor 160–162 | Bỏ | Có chữ hiện sẵn |
| workstation (tab Chords & Timeline / Pattern) | Bỏ | Tab đã có chữ |
| StudioMixer 44 ("Ngoài tầm âm, track tạm tắt") | Chuyển sang `data-tip-off` | Loại A: lý do/lỗi |
| LevelMeter "CLIP" | Chuyển sang `data-tip-off` | Loại A: lỗi tín hiệu chạm 0 dBFS |
| StyleCatalogAdmin 224 (lý do thu hồi) | Chuyển sang `data-tip-off` | Loại A |
| BasicMixPanel 92 (`unavailable`, lý do nút Đo bị khóa) | Chuyển sang `data-tip-off` | Loại A: lý do bị khóa |
| style-editor/EditPanels (phím tắt trong title của Undo/Redo/Copy/Cut/Paste/Duplicate/Xóa) | Bỏ | Phím tắt không đưa lại vào tooltip |
| ArrangerStudio 1632 | Giữ | Đây là prop `title` của hộp Quick Entry, không phải thuộc tính HTML |

**Giữ (ngoài danh sách của Reviewer, nêu rõ):** các `title` trong Style Editor (`PatternView`, `PianoRollView`, `ArrangementView`, `StyleEditor`, một số ô của EditPanels), Style Import Lab, TrackMixer, MappingControls, TransportDock, EditorToolbar, StyleHeader, prototype. Đây là màn hình Admin; vẫn nằm trong phạm vi lớp tooltip của app (được chuyển thành tooltip của app khi rê chuột, bị bộ lọc R20D chặn nếu không phải loại A/B, nên không có tooltip gốc nào hiện lâu). Nhiều test Admin hiện dùng chính các `title` này làm dữ liệu kiểm tra (`check-r16d/e/f`, `check-r17-ui`). Bỏ chúng cần một đợt riêng cho Admin; xem mục Đề xuất.

Một kỳ vọng test đổi vì quy tắc này: `check-edits.mjs` dùng `title` của nốt Piano Roll làm "dấu vân tay" để biết nốt đã đổi; nay đọc `aria-label` (cùng nội dung "MIDI pitch · velocity").

## 4. MIDI tự nhận đàn

Sự kiện `statechange` đã có từ trước; không cần đổi mã. Chromium (đàn giả) xác nhận: Arm khi chưa có đàn → câu «Chưa thấy đàn MIDI…» → cắm đàn → câu biến mất và Record bấm được ngay → rút đàn → câu hiện lại → cắm lại → biến mất. Nút Thử lại vẫn còn.

## 5. Bố cục

Thanh công cụ Recording Editor (`.re-bar`) trước đó cuộn ngang bên trong khi chật; chữ làm nó rộng hơn nên đổi thành xuống dòng (`flex-wrap`). Kiểm tra Chromium ở 1440, 1024 và 390 px: không có thanh cuộn ngang toàn trang, thanh công cụ không tràn (khi mở được). Ở 390 px ứng dụng chạy Simple/Studio theo chế độ người dùng chọn; đã bấm Studio để mở thử.

Ảnh (ngoài Git): `deliver/r20e/` — `r20e-studio-{1440,1024,390}.png` (Chord Track, Recording Editor), `r20e-recording-tools-{1440,1024}.png`. Ảnh cắt thanh công cụ ở 390 px bị thanh tiêu đề dính che nên không dùng; thay bằng ảnh toàn trang `r20e-studio-390.png` và phép đo số (`scrollWidth − clientWidth ≤ 1`).

## 6. Kiểm thử

Máy 8 GB: V8 old-space 1024 MiB, Miniflare 3, mẫu âm `sound-assets-r18c`, `pnpm build:sites` trước.

| Hạng mục | Lượt đầu | Retry |
|---|---|---|
| tsc | sạch | — |
| Vitest Module 5 | 665 đạt (+3 bỏ qua); +2 test quét nhãn/title | — |
| Vitest toàn bộ | 2.262 đạt (+3 bỏ qua) | — |
| Hồi quy toàn bộ (`run-all.sh r20e`, gồm build:sites, test:sites) | tất cả bước exit 0 | — |
| `check-r18-multitrack` | **thất bại 6 lần** trước khi xanh, từng lần một nguyên nhân: (1) `check-edits.mjs` đọc `title` của nốt, đã bỏ → đọc `aria-label` (mục 3); (2) ca bố cục: lúc đổi cỡ cửa sổ trình sửa bị đóng → mở lại ở mỗi cỡ; (3) ca bố cục: ở 390 px ứng dụng ở Simple → bấm Studio rồi mở; (4) **lỗi thật do R20E**: thanh công cụ Recording Editor tràn 361 px ở 390 px → đổi sang xuống dòng; (5) một lần fail ngẫu nhiên ở bước "Saving the old project writes schema 2" (đọc kho lưu trước khi Save xong; không liên quan; chạy lại qua); (6) lượt xanh. | 34/34 |
| `check-r18-multitrack` bản `ARRANGER_TEST_PERSONAL=1` | 35/35 | — |
| `check-r17b-ux` | thất bại 2 lần trước khi xanh: `CLIP` còn `title` (chuyển sang `data-tip-off`); bộ kiểm tra nút chỉ-biểu-tượng chưa loại ô hợp âm / ô số (kỳ vọng của chính kiểm tra mới). Xanh 13/13, và 13/13 trong hồi quy toàn bộ | 13/13 |
| `check-r18b-workflow` | 22/22 (trong hồi quy toàn bộ) | — |
| `check-r20b-studio` | 7/7 | — |

Ca Chromium mới: (a) cắm đàn sau khi Arm → câu báo tự biến mất, Record bấm được; rút đàn → câu hiện lại; (b) mọi nút của Recording Editor có chữ, thanh công cụ và trang không cuộn ngang ở 1440 / 1024 / 390 px; (c) `check-r17b-ux` 8b: không còn `title` gốc, không nút chỉ-biểu-tượng ngoài ngoại lệ.

Các kỳ vọng test đổi và quy tắc đã đổi chúng: `check-edits.mjs` (title → aria-label, bỏ `title` theo R20E); `check-r17b-ux` (thêm kiểm nhãn chữ / không title). Không nới assertion, không tăng timeout.

## 7. Đề xuất
- Một đợt riêng cho Admin Style Editor / Import Lab: thay các `title` còn lại bằng chữ hiện sẵn hoặc `data-tip-off`, rồi sửa các test Admin đang dùng title làm dữ liệu.
- Nút `M` / `S` đã đổi thành chữ đầy đủ; nếu hàng track quá chật ở Mixer hẹp, cân nhắc chỉ giữ chữ đầy đủ ở màn rộng.
