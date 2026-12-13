# Audit MT-05V2.R17 — Arranger Studio UI Redesign

Nhánh `mt-05v2-arranger-studio`, xuất phát từ checkpoint `795c715` (R16F, đã nghiệm thu trên staging V8). Production giữ V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`. Không merge `main`, không deploy, không PR. Không AI, không API trả phí, không đổi Sound Library, không đổi hạ tầng.

## 1. Phạm vi

Thiết kế lại giao diện Arranger Studio của người dùng (`/arranger-studio`) thành một Music Workstation, trực tiếp trên mã sản phẩm. **Không sửa logic âm nhạc, Engine, mô hình dự án, định dạng file dự án hay Admin Style Manager.** Chỉ chạm các file trong `client/src/modules/arranger-studio/studio/` và công cụ kiểm thử/tài liệu của Module 5. Không có file dùng chung nào ngoài Module 5 bị sửa (không cần xin phê duyệt).

## 2. Hai chế độ, một trạng thái

| | Studio Mode (mặc định trên desktop và điện thoại nằm ngang) | Simple Mode (mặc định trên điện thoại dọc) |
| --- | --- | --- |
| Cột trái | Tab **Style** (thư viện, tìm kiếm, thể loại, nghe thử) và tab **Dự án** (các dự án đã lưu trên thiết bị, mở nhanh); thu gọn được | giống Studio |
| Cột giữa | Tên Style đang dùng; hai tab: **Hòa âm & Cấu trúc** (Chord Progression, Song Structure/Timeline, cùng các panel thu MIDI và Audio), **Pattern · Piano Roll · Arrangement** (Style Editor R16D, dữ liệu thật, chỉ xem) | Vòng hợp âm; **sáu pad Section** (Intro, Main A, Fill A, Main B, Fill B, Outro); Thu MIDI/Audio; Mixer gập sẵn |
| Cột phải | Mixer gọn (một dòng-strip mỗi track, thu gọn được) | không có (Mixer nằm trong mục gập) |
| Transport cố định | Play/Pause/Stop, vị trí, **Tempo**, **Transpose**, **Global/Section**, **REC MIDI**, **REC Audio**, **Xuất** (WAV/MP3/MIDI), Lặp, Metronome, Đếm vào | giống Studio |

- Cả hai chế độ dựng trên **cùng một state** của `ArrangerStudio`: cùng Engine, cùng player, cùng project. Đổi chế độ chỉ đổi cách hiển thị. Chromium kiểm: chuyển Studio ⇄ Simple **khi đang phát** thì thời gian tiếp tục chạy (0:01 → 0:02 → 0:03), chỉ có một `AudioContext`, không dừng/khởi động lại.
- Lựa chọn chế độ và giao diện được nhớ **theo thiết bị** (localStorage `thaikeyboard.arranger-studio.ui.v1`), không nằm trong file dự án nên không đổi định dạng project.
- Pad Section chỉ nhảy tới đoạn đã có trong bài hoặc thêm đoạn nếu Style thật sự có Section đó (cùng `addSection` cũ); Section Style không có thì pad bị khóa và ghi "không có". Không tạo dữ liệu giả.
- Style Editor trong Studio **không truyền `edit`**, nên không có nút chỉnh sửa: người dùng thường không có quyền sửa Style trong kho. Nốt thực tế đổi theo hợp âm và Transpose của dự án (Chromium kiểm).
- Style Editor được tải lười (`React.lazy`) và chỉ dựng khi mở tab của nó.

## 3. Design system

- Màu nhận diện `#FF583B` cho trạng thái đang chọn, nút chính, pad đang phát, tab đang chọn, cursor.
- **Light/Dark**: nút ☾/☀ trên thanh công cụ; mặc định theo hệ điều hành, nhớ theo thiết bị. Toàn bộ màu cứng của `studio.css` được chuyển thành biến (`--as-surface`, `--as-line-strong`, `--as-err-*`, `--as-ok-*`, `--as-warn-*`, …) rồi ghi đè trong `[data-theme="dark"]`. Chromium đo độ tương phản chữ ≥ 4.5:1 (tiêu đề, panel, chữ phụ, transport) ở cả hai chế độ (sáng 17.1/17.1/5.7/15.2, tối 13.3/14.5/6.8/15.2). Panel Style Editor vốn tối ở cả hai chế độ (như một cửa sổ Piano Roll).
- **Màu track nhất quán**: strip trong Mixer dùng đúng `trackColor(index)` của Style Editor; Chromium so sánh màu từng track ở Mixer và ở editor.
- Mật độ: trên desktop trang không cuộn (`height = 100dvh − phần phía trên của host`), ba vùng cuộn độc lập; strip Mixer cao 94 px; nút/biểu tượng có `title` làm tooltip.
- Mixer gọn: Volume/Pan nằm cạnh nhau, meter mỏng; Mute/Solo, Master, level meter, "Về mix của Style" giữ nguyên.

## 4. Responsive

| Khung | Hành vi (đã kiểm bằng Chromium) |
| --- | --- |
| Desktop ≥ 1180 | ba cột 290 / ~792 / 310 px, trang không cuộn, transport trong viewport |
| Tablet 1024×768 | một cột, ngăn kéo Thư viện/Mixer, không tràn ngang |
| Điện thoại ngang 844×390 | Studio, transport rút gọn còn khoảng 92 px, thanh công cụ một hàng cuộn ngang, không tràn |
| Điện thoại dọc 390×844 | Simple Mode; tab Style / Hòa âm / Mixer; chọn Studio thêm tab Cấu trúc và Pattern; Play, hợp âm, vị trí luôn trong transport cố định |

## 5. Bảo toàn chức năng

Không đổi: hợp âm Global/Section, Timeline, Mixer (Volume, Pan, Mute, Solo, meter, Master), MIDI Recording, Audio Recording, hiệu chỉnh độ trễ, xuất WAV/MP3/MIDI, lưu/mở/lưu bản sao/xuất-nhập tệp dự án, AI Style (R16), Style ghim theo revision. Mọi `data-testid` và nhãn cũ được giữ; điều khiển Transpose/Global-Section/REC ở transport là **thêm** (nhãn riêng, ví dụ "Tăng giọng 1 bán âm") và gọi cùng một hàm với panel cũ.

## 6. Giới hạn đã biết (trung thực)

- Tab "Style cá nhân" chưa có: hệ thống chưa có khái niệm Style riêng của người dùng, nên cột trái hiện thư viện đã xuất bản và các **dự án** thật của người dùng, không dựng dữ liệu giả.
- Studio Mode trên điện thoại ngang dùng được nhưng chật (vùng nội dung còn khoảng 200 px chiều cao).
- REC MIDI / REC Audio ở transport: khi chưa có đàn MIDI hoặc chưa cấp quyền micro, nút đưa panel Biểu diễn/Thu âm vào tầm nhìn để thiết lập, thay vì tự ghi. Kiểm tra Chromium không có thiết bị thật nên không ghi thử trong bài kiểm tra này (ghi MIDI/Audio đã được kiểm ở R09/R10 và vẫn nằm trong hồi quy).
- Chưa kiểm trên thiết bị cảm ứng thật; không nghe được âm thanh nên kiểm bằng dữ liệu (thời gian, vị trí, ngữ cảnh âm thanh, nốt).

## 7. Kiểm thử

| Bộ | Kết quả |
| --- | --- |
| `tsc --noEmit` | sạch |
| Chromium `tools/check-r17-ui.mjs` (Admin xuất bản một Style, Member dùng Studio) | 14 mục đạt, 0 lỗi console: Studio ba cột không cuộn trang; chuyển chế độ khi đang phát; Simple (6 pad, chỉ mục cần thiết); transport Tempo/Transpose/Global-Section/REC/Xuất; Pattern-Piano Roll-Arrangement dữ liệu thật chỉ xem, đổi theo hợp âm và Transpose; cursor theo phát thật; Mixer gọn, Mute/Solo, màu track; thu gọn hai cột; lưu project, xuất MIDI và WAV thật; Light/Dark + tương phản + nhớ cấu hình; điện thoại dọc/ngang và tablet |

Lỗi tìm được khi kiểm và đã sửa: (1) trang desktop dư 23 px do banner môi trường dev phía trên (chiều cao nay trừ phần host chiếm); (2) transport quá cao, các điều khiển bị cắt ở điện thoại ngang (thêm bố cục rút gọn khi chiều cao ≤ 520 px); (3) lớp CSS `.as-dot` trùng một lớp có sẵn (đổi thành `.as-trk`).

## 8. Hồi quy

**Lần chạy đầy đủ đầu tiên (cây R17 đầu): 5 bước lỗi**, các bước còn lại đạt (tsc, Vitest Arranger 534 (+3 bỏ qua), Vitest đầy đủ 2131 (+3 bỏ qua), build, Python, các Chromium khác).
- `check-r09-midi`, `check-r10-audio`, `check-r11-mp3`, `check-r12-journey`: lỗi thật do thiết kế mới của tôi — panel Biểu diễn/Thu âm bị tách sang một tab riêng nên các bài kiểm tra cũ không thấy `midi-connect`, `audio-connect`… Đã **sửa sản phẩm** (đưa panel về cùng tab Hòa âm & Cấu trúc như trước R17), không sửa các bài kiểm tra này.
- `check-r07-studio`: phần điện thoại 390 px đòi tab "Cấu trúc"; từ R17 điện thoại mở ở Simple Mode (không có Timeline, theo đúng yêu cầu), nên **đã sửa bài kiểm tra cũ đúng một dòng**: bấm chuyển sang Studio Mode trước khi dùng tab đó. Đây là kỳ vọng của thiết kế cũ, không phải lỗi sản phẩm.
- Sau sửa, chạy lại riêng 6 bài (r09 12/12, r10 12/12, r11 8/8, r12 10/10, r17-ui 14/14, r07 30/30): đạt.
- Lần chạy đầy đủ thứ hai trên cây cuối: xem dòng kết quả bên dưới.

Lần chạy thứ hai: 31/31 bước đạt (exit 0) — tsc sạch, Arranger Vitest 534 (+3 bỏ qua), full Vitest 2131 (+3 bỏ qua), Python, build, Sites smoke và toàn bộ kiểm tra Chromium gồm `check-r17-ui` 14/14. Không phải chạy lại bước nào.

## 9. File chạm tới

`studio/ArrangerStudio.tsx`, `studio/TransportBar.tsx`, `studio/StudioMixer.tsx`, `studio/studio.css`, `studio/workstation.tsx` (mới), `tools/check-r17-ui.mjs` (mới); `docs/arranger-studio/`, `PROJECT_STATUS.md`, `CLAUDE.md`. Không chạm Module 1–4, Piano Academy, Auth, XP, DB dùng chung, Shared Components, App Router, Admin Style Manager, hạ tầng.
