# MT-05V2-R17B — Workstation UX Polish (Audit ngắn)

Nhiệm vụ hoàn thiện trải nghiệm sử dụng, không thêm tính năng. Không đổi Arranger Engine, Sound Library, Auto Mapping, cấu trúc dữ liệu, Recording Engine, hay thuật toán hòa âm. Không AI, không sửa Module 1–4 / Piano Academy, không sửa file dùng chung ngoài Module 5.

## 1. Đã làm

| Yêu cầu | Kết quả |
|---|---|
| **Main Menu** | Thanh menu `File · Edit · View · Tools · Help` thay cho nhóm nút rải rác. File: New / Open / Save / Save As / Import Project File / Export Project File / Export Audio (WAV/MP3) / Export MIDI. Edit: Rename Project, Reset Transpose, Copy Global Chords to Section, Reset Mixer, Delete MIDI Take, Delete Audio Take (chỉ những thao tác thật đã có). View: Simple/Studio, Style Browser, Mixer, Light/Dark. Tools: MIDI Setup, Audio Setup. Help: hướng dẫn nhanh tiếng Việt. Mục không dùng được thì mờ và nói lý do. Điều khiển bằng bàn phím (Enter/↑↓/←→/Home/End/Esc). Nút **Save** nhanh, tên dự án và **Saved / Unsaved** luôn hiện. |
| **Transport Bar** | Nhóm có nhãn cố định: Play · Pause · Stop · **CHORD** · **POSITION** (Bar : Beat) · **TIME** (đã phát / tổng) · TEMPO · TRANSPOSE · LOOP · METRONOME · COUNT-IN · RECORDING · EXPORT. Ba ô CHORD/POSITION/TIME có khung riêng. Không còn dấu gạch ngang: lúc dừng hiện giá trị thật (hợp âm đầu bài, `Bar 1 : Beat 1`, `0:00 / tổng`), chưa có dự án hiện `No project`. Desktop một hàng gọn; điện thoại: Play + ba ô thông tin một hàng, các nhóm còn lại cuộn ngang; điện thoại nằm ngang một thanh mỏng. |
| **Recording UX** | `● REC MIDI` (biểu tượng đàn phím) và `● REC AUDIO` (biểu tượng micro). Bốn trạng thái: *Chưa kết nối* → *Sẵn sàng thu* → *Đang thu* (huy hiệu REC đỏ + thời gian thu thật) → *Đã có bản thu* (bấm để mở khung chứa bản thu: nghe lại, dời nhịp, xóa, thu lại). Nút kia nói lý do khi bị tắt. Không đụng Recording Engine. |
| **Chord Mode UX** | `Global Chords` / `Section Chords` kèm giải thích tiếng Việt, dòng trạng thái "Đang dùng: … / đang chỉnh vòng riêng của <Section>". Mặc định Global cho dự án mới (đã là mặc định sẵn); dự án đã lưu giữ nguyên chế độ. Bỏ bản lặp: chỉ còn một nhóm Transpose (ở Transport) và một bộ chọn chế độ hòa âm (ở khung hợp âm). Thuật toán hòa âm không đổi. |
| **Tooltip System** | Một component dùng chung `ui/Tooltip.tsx` (+ `ui/tips.ts`, `ui/tooltip.css`), gắn một lần ở Studio, Style Manager và Style Import Lab. Tiêu đề tiếng Anh, giải thích tiếng Việt. Hiện sau ~0,4 s (liền kề nhau thì nhanh hơn); bàn phím (`:focus-visible`) cũng hiện; Esc ẩn; tự lật lên trên/dịch ngang để không tràn màn hình; `role="tooltip"` + `aria-describedby`; nút bị tắt giải thích lý do; cảm ứng: nhấn giữ ~0,55 s, không kích hoạt nút, tự tắt, vuốt thì hủy; Light/Dark. Phím tắt chỉ hiện khi thật sự có (Style Editor: Ctrl+Z/Y/C/X/V/D/A, Delete). Nguồn nội dung: `data-tip*`, bảng đăng ký theo `data-testid`, hoặc `title`/tên truy cập cũ (nên mọi nút có chữ, nút icon, ô thông số đều có tooltip tối thiểu là tên). |
| **Admin / Import Lab** | Cùng tooltip, cùng thuật ngữ DAW (Play / Stop / Restart / Loop / Tempo / Position), thanh Transport của Admin có ô Position đóng khung và nhãn cố định, màu thương hiệu #FF583B cho nút chính. Style Editor (Pattern, Piano Roll, Arrangement) vốn dùng chung component với Studio nên đã cùng ngôn ngữ. |
| **Ngôn ngữ** | Thuật ngữ DAW tiếng Anh; hướng dẫn, giải thích, lỗi tiếng Việt. |

## 2. Giới hạn trung thực
- Edit menu không có Undo/Redo cho dự án vì Studio chưa có lịch sử hoàn tác; không tạo mục giả.
- "Style cá nhân" vẫn chưa có (dữ liệu chưa có khái niệm này).
- Tooltip cảm ứng đã thử bằng sự kiện chạm giả lập của Chromium, chưa thử trên điện thoại thật. Không có biểu tượng trợ giúp "?" riêng: nhấn giữ là cách duy nhất trên cảm ứng.
- Ghi MIDI thật chỉ được kiểm tra trạng thái "chưa kết nối" và điểm vào cài đặt ở bài kiểm tra mới; việc ghi MIDI thật vẫn do `check-r09-midi` (đàn MIDI giả qua Web MIDI) kiểm tra. Ghi âm micro được kiểm tra đủ vòng (micro giả của Chromium).
- Không nghe được âm thanh; kiểm tra chỉ trên giao diện và dữ liệu.

## 3. Test cũ phải sửa vì mã hóa thiết kế cũ (không phải lỗi sản phẩm)
Các kỳ vọng sau gắn với giao diện cũ; đã cập nhật có chủ đích:
- Nút dự án (`new-project`, `open-project`, `save-copy`, `export-menu`) nay nằm trong menu File: các test gọi `menuItem()` (`tools/studio-menu.mjs`) mở menu rồi bấm, thay cho bấm nút rời. Áp dụng ở r07, r08, r09, r10, r11, r12, r16, r17.
- Ô vị trí đổi từ `Ô 3 · phách 2` sang `Bar 3 : Beat 2` (và lúc dừng giờ cũng hiện giá trị thật): các test chờ "đang phát" nay chờ `data-phase="playing"` của thanh Transport rồi mới đọc vị trí.
- Trạng thái lưu đổi từ `● Chưa lưu` / `Đã lưu trên thiết bị này` sang `● Unsaved` / `✓ Saved` (r07, r08, r17).
- Nhãn Admin `Lặp` → `Loop` (r `check-style-manager`).
- `check-r07-studio`: lúc dừng, vị trí kỳ vọng `Bar 1 : Beat 1` (cũ "Dừng"); chữ hòa âm khi đếm nhịp `Count-in` (cũ "Đếm…").
- `check-r17-ui`: bỏ chọn Global/Section ở Transport (đã bỏ bản lặp), Transpose chỉ còn một nơi.
Không sửa test nào chỉ để PASS; không sửa test thu âm (r09/r10/r11/r12) ngoài các điểm trên.

## 4. Kiểm thử
- `tools/check-r17b-ux.mjs` (Chromium, dev tích hợp + Worker + D1, hai trình duyệt): 13 kiểm tra — tooltip trên nút bị tắt, Global Chords mặc định + giải thích + một Transpose, thanh menu (nội dung, bàn phím, mục tắt + lý do), hành động menu thật (View, Edit, Tools, Help, File), Transport (nhóm, khung, giá trị lúc dừng/phát/tạm dừng, một hàng), Recording (offline → ready → recording có REC đỏ + thời gian → có bản thu → xóa từ Edit), hành vi tooltip (độ trễ, Esc, bàn phím, `aria-describedby`, không tràn, lật lên, Light/Dark), tooltip ở Pattern/Piano Roll và Admin, cảm ứng (giữ, không kích hoạt nút, vuốt hủy), responsive (điện thoại dọc/ngang, máy tính bảng).
- `ui/tips.test.ts` (Vitest): bảng tooltip có tiêu đề tiếng Anh, giải thích tiếng Việt, không phím tắt bịa.
- Chromium báo 0 lỗi console.

## 5. Hồi quy
Lần chạy đầu (31 bước): 29 đạt, 2 lỗi.
1. `vitest-full`: 1 test lỗi trong `piano-academy/piano-reading-lesson.test.tsx` (Module ngoài Module 5, không chạm). Chạy riêng 3/3 đạt, chạy lại toàn bộ: 2135 đạt (+3 bỏ qua). Nguyên nhân chưa chứng minh; nghi do máy tải nặng.
2. `check-r07-studio`: kỳ vọng cũ "Dừng" (lúc dừng) và "Đếm…" (chữ hòa âm khi đếm nhịp) gắn với thiết kế cũ. Nay là `Bar 1 : Beat 1` và `Count-in`. Đã cập nhật test; chạy lại 30/30 đạt, 0 lỗi console.
Các lần chạy lại: `check-r17b-ux` 13/13, Arranger Vitest 538 (+3 bỏ qua), full Vitest 2135 (+3 bỏ qua). Chưa chạy lại cả 31 bước sau hai sửa test; không có mã sản phẩm nào đổi sau lần chạy đầu.

## 6. File chạm
Mới: `ui/Tooltip.tsx`, `ui/tips.ts`, `ui/tooltip.css`, `ui/tips.test.ts`, `studio/MenuBar.tsx`, `tools/check-r17b-ux.mjs`, `tools/studio-menu.mjs`.
Sửa (Module 5): `studio/ArrangerStudio.tsx`, `TransportBar.tsx`, `ChordEditor.tsx`, `studio.css`, `style-manager/StyleManager.tsx`, `style-manager/TransportDock.tsx`, `style-manager/workbench.css`, `style-import-lab/StyleImportLab.tsx`, các test cũ nêu ở mục 3.
Không chạm file dùng chung ngoài Module 5, không đổi hạ tầng.

## 7. Sửa bố cục ô CHORD trên điện thoại

- Khi thử checkpoint `77644a3` trên Chromium ở 390×844, dòng “No project” cần 57 px nhưng ô CHORD chỉ có 55 px. `check-r17b-ux` dừng ở 12/13. Bản sửa giảm đệm ngang của ô CHORD trong bố cục hẹp và cho phép hợp âm dài xuống dòng. CSS desktop và logic Transport giữ nguyên.
- Hồi quy toàn hệ thống của checkpoint `77644a3` ghi nhận 2.134 bài đạt, 3 bỏ qua, 1 lỗi ở `client/src/app/ChordRouter.test.tsx` khi mở Nhận diện hợp âm từ trang chủ. Cùng ca này cũng lỗi khi chạy riêng trên baseline R17 (`4b02654`). Không sửa Module 3.
- Sau bản sửa, chạy lại nguyên bộ `check-r17b-ux`: **13/13 đạt**, 0 lỗi console. Quét ô CHORD với “No project”, “Count-in” và hợp âm slash dài trên 7 viewport dọc (320–430 px), 3 viewport ngang (740×360, 844×390, 932×430) và desktop 1440×900. Nội dung ô CHORD hiển thị đủ trên mobile, không tràn ngang toàn trang. TypeScript và build Sites đạt, smoke 5/5, Arranger Vitest 538 đạt và 3 bỏ qua. Bộ hồi quy toàn hệ thống không chạy lại sau thay đổi CSS.
