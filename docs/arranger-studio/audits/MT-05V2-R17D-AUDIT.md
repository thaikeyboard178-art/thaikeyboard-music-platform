# MT-05V2-R17D — Timeline kéo thả, bỏ cột Style, menu/header gọn, giao diện tiếng Anh

Nền: R17C (`0bcf6ef`). Chỉ sửa Module 5 (`client/src/modules/arranger-studio/`, `docs/arranger-studio/`). Không đổi Engine, Sound Library, AI, dữ liệu đã lưu; không đụng Module 1–4, Piano Academy, Auth, shared DB, App Router.

## 1. Đã làm
### Timeline dùng chung (Simple và Studio)
- Một `TimelineEditor` duy nhất cho cả hai chế độ (không có bản thứ hai). Simple vẫn giữ mặc định R17C (Count-in 1, Loop, Main A 3 · Fill A · Main B 3 · Fill B, không Intro/Outro) nhưng sửa được toàn bộ: thêm Intro/Outro (nếu Style có), đổi số ô Main, thêm / xóa / đổi thứ tự Section. Mặc định Studio giữ nguyên.
- Dải Timeline: mỗi Section một màu (cùng màu Studio), chiều rộng theo đúng số ô, ghi tên, số ô và vị trí ("5–7").
- Kéo thả bằng pointer: kéo từ danh sách Section vào đầu / giữa / cuối; kéo khối đang có để đổi thứ tự; vạch chèn (`drop-marker`) và bóng kéo (`drag-ghost`) hiện khi đang kéo; Esc huỷ. Cảm ứng: nhấn giữ ~260 ms rồi kéo (vuốt nhanh vẫn cuộn trang, không kéo nhầm). Cùng một loại Section dùng nhiều lần. Ví dụ Main A 7 ô + Fill A 1 ô đã kiểm.
- Các nút Move / Duplicate / Delete / Bars / Repeat trong danh sách giữ nguyên (cách thay thế chính xác bằng bàn phím).
- Kéo thả sửa dữ liệu thật: dự án lưu, thứ tự phát, độ dài file MIDI đều đi theo (xem mục 3).

### Bỏ cột Style Library
- Hai chế độ không còn cột trái. File ▸ **Load Style…** mở hộp chọn Style dùng lại `StudioLibrary` cũ (tìm kiếm, lọc thể loại, nghe thử có nút Stop, chọn). Nhãn "Current" / "Load".
- File menu: New Project · Open Project… · Save Project · Save Project As… · Load Style… · Import Project… · Export Project · Export Audio… · Export MIDI… (chỉ chức năng thật).
- Đổi Style trên dự án đang mở dùng `switchStyle` cũ: giữ Section, hợp âm, tên dự án, tempo, bản thu; mixer giữ nếu cùng track; khác nhịp (4/4 → 3/4) thì thay hợp âm/Section bằng của Style mới (có hỏi xác nhận như trước).

### Menu và header
- Trái: File Edit View Tools Help · giữa: tên dự án (+ ● Unsaved / ✓ Saved) · phải: Save, Simple / Studio, nút sáng/tối. Cao 32 px, cùng một hàng, cùng tâm dọc.
- Danh sách menu dựng bằng Portal ra ngoài (`position: fixed`, z-index 2000) nên không còn bị panel bên dưới che hay cắt ở mép màn hình.
- Tablet (1024): thêm nút **Mixer** trong dải tên Style, vì thanh "Khu vực" cũ đã bỏ.

### Ngôn ngữ
- Nhãn, nút, tiêu đề, menu, tab, trạng thái trong Studio đều bằng tiếng Anh (Simple, Untitled, Current, Load, All, Bar N, Total: N bars, Take …, Recording …). Tooltip: tiêu đề tiếng Anh, lời giải thích ngắn tiếng Việt.
- **Giữ tiếng Việt có chủ đích**: nội dung hướng dẫn, cảnh báo/lỗi, thân tooltip, Quick Guide, câu "Chưa có dự án…", ô Quick Entry (câu dài). Tên Style/dự án của người dùng không đổi. Admin / Style Manager không đổi.

### Bỏ thông tin thừa
- Bỏ dòng "dự án đang dùng đúng bản Style…", thanh preview-status dưới trang (nay nằm trong hộp Load Style), thông báo "Dự án mới (chưa lưu)". Giữ cảnh báo lỗi, dữ liệu, phát.
- Hai chế độ hợp âm: bỏ các đoạn giải thích dài; chỉ còn tooltip — Global Chords: "Vòng hợp âm chạy liên tục theo toàn bộ Timeline." · Section Chords: "Thiết lập vòng hợp âm riêng cho từng Section." Giữ dòng trạng thái "Current: …".

## 2. Test cũ đổi theo thiết kế mới (không sửa chỉ để PASS)
Giao diện đổi nhãn và bỏ cột Style nên 10 test Chromium cũ phải đổi cách gọi:
- Chọn Style: `Dùng Style X` → File ▸ Load Style ▸ `Load Style X` (helper `loadStyleDialog`). Thư viện chỉ kiểm khi hộp mở; kiểm "Draft ẩn với Member" xong thì đóng hộp.
- Nhãn đổi sang tiếng Anh (transport, mixer, hợp âm, timeline `Bars X (section N)`, `Move … up`, `Select …`, export `WAV · backing`, `Take …`, `Recording`, `Not connected`, `Open …` / `Delete …`).
- Thiết kế cũ được thay, ghi rõ: (a) `check-r17-ui`: Simple có tab Timeline và `timeline` (cũ: "không có timeline chi tiết trong Simple"); còn hai cột (workspace + Mixer) thay vì ba; thu gọn cột Mixer cho +200 px (cũ +300 với hai cột bên); (b) `check-r17b-ux`: danh sách File menu mới; không còn `chord-mode-help` (kiểm tooltip thay vào); View ▸ Style Browser thành File ▸ Load Style; (c) `check-r07-studio`: tablet mở Mixer bằng nút `open-mixer`; chờ "Đã mở …" khi mở dự án (cũ chờ chữ "Đang tải Style" không còn).
- Vitest: `performance.test.ts` (chuỗi tóm tắt biểu diễn đổi sang "4 notes · bars 1–4", "No performance yet."). Bản sao dự án nay có hậu tố "(copy)" thay "(bản sao)".
- Test cũ được dùng lại nguyên: logic phát, mixer, MIDI/audio/MP3, AI, hòa âm, mặc định R17C.

## 3. Kiểm thử
- Vitest mới (2): `switchStyle` cùng nhịp giữ Section/hợp âm/tên; đổi thứ tự Section đổi marker trong MIDI xuất ra.
- Chromium mới `tools/check-r17d-ux.mjs` (24 mục): không còn cột Style; File menu; hộp Load Style (tìm, lọc, preview + Stop, Current); Simple và Studio cùng một editor; kéo chuột từ danh sách vào đầu/giữa/cuối, vạch chèn + bóng kéo; kéo đổi thứ tự; Main A 7 ô; xóa; lưu ⇒ thứ tự lưu = thứ tự trên màn hình; phát đúng thứ tự `Main A → Fill A → Main B → Main A → Fill B`; MIDI xuất 14 ô × 4 × 960 = 53760 tick (đo 53766) và marker đúng thứ tự; tải lại + Open Project khôi phục; Duplicate/Move; kéo cảm ứng (CDP, giữ rồi kéo; vuốt nhanh không kéo); đổi Style cùng nhịp giữ dữ liệu và phát; đổi 4/4 → 3/4 phát; header (1440, 1024, 390, 844×390: menu < tên (giữa) < Save/mode; cùng hàng, cùng cao); cả 5 menu nằm trong màn hình và `elementFromPoint` không bị panel che; tooltip hai chế độ hợp âm; quét ngôn ngữ (không còn tiếng Việt ở nhãn/nút/tiêu đề/tab/menu/option); không banner dài.
- Lần chạy đầu của `check-r17d-ux` có 4 lỗi trong chính test (loại ô tìm kiếm, chờ bất đồng bộ, tên nhãn Section, bộ chọn menu portal) và **1 lỗi sản phẩm thật**: ở 1024 px tên dự án đè lên menu Help (cột giữa quá rộng). Đã sửa CSS (cột trái/phải không co dưới nội dung); các lỗi còn lại sửa trong test.
- Hồi quy toàn bộ `run-all.sh`: lần đầu (e1) 24/34 bước đạt, 10 test cũ Chromium rớt vì nhãn/cột Style đổi (mong đợi, xem mục 2) — sau khi cập nhật, lần g2: **34/34 bước đạt**. Số liệu g2: Arranger Vitest 545 (+3 bỏ qua), full 2142 (+3 bỏ qua), r07 30, r08 10, r09 12, r10 12, r11 8, r12 10, r13 17, r16-ai 10, r17-ui 14, r17b 13, r17c 9, r17d 24.
- Sau g2 chỉ sửa chữ hướng dẫn (Quick Guide: "File → Load Style") và comment; đã chạy lại kiểu (tsc) sạch.

## 4. Giới hạn trung thực
- Chromium chỉ có Style thử nghiệm Pop (Main A/B, Fill A/B) và Waltz; không có Intro/Outro, nên khả năng thêm Intro/Outro vào Timeline Simple chỉ được chứng minh bằng Vitest/logic `sectionCapabilities`, chưa bằng trình duyệt.
- Cảm ứng kiểm bằng sự kiện giả lập (CDP) — chưa thử trên điện thoại thật.
- Không nghe được âm thanh; "phát đúng thứ tự" kiểm qua nhãn đoạn đang chạy và độ dài/marker MIDI, không phải nghe.
- Một số nhãn còn tiếng Việt có chủ đích (mục 1). Admin/Style Manager vẫn tiếng Việt vì ngoài phạm vi.
- Chưa triển khai staging: đẩy nhánh để Codex cập nhật.

## 5. Nghiệm thu bổ sung trong R18

- Chạy lại 24 ca Chromium R17D trên R18. Menu, Load Style, Header, Tooltip, Timeline, xuất MIDI và mở lại dự án đều đạt. Đồng bộ assertion Tooltip với nội dung sau khi chuyển hover.
- Fixture SFF2 nguyên bản được bổ sung Intro và Outro, mỗi Section một ô. Chromium kiểm thêm kéo Intro và Outro vào đầu/cuối Timeline Simple, đổi sang Studio, lưu và tải lại. Thứ tự cả sáu Section giữ nguyên.
- Ca bổ sung chạy riêng đạt sau khi đặt tên dự án rõ ràng trước khi lưu để chọn đúng mục khi mở lại.
