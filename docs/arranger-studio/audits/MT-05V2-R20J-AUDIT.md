# MT-05V2-R20J — Audit

Nguồn `b10d2b4`. Mọi lần chạy ở foreground. Log nằm ngoài Git tại `$SP/r17b/` (`SP=/tmp/claude-0/s/060944055288/scratchpad`). Chỉ tính lần chạy sạch trên mã cuối.

## Kết quả (mã cuối)
| Lệnh | Log | Exit | Kết quả |
|---|---|---|---|
| tsc | regress-r20j/tsc.log | 0 | sạch |
| Vitest Module 5 | regress-r20j/vitest-arranger.log | 0 | pass |
| Vitest toàn bộ (lần 2) | regress-r20j/vitest-full.log | 0 | pass |
| build:sites | regress-r20j/build-sites.log | 0 | ok |
| test:sites | regress-r20j/test-sites.log | 0 | ok |
| check-r17b-ux lần 1/2/3 | r20j-ux1.log, r20j-ux2.log, r20j-ux3.log | 0/0/0 | 14/14 mỗi lần |
| check-r18-multitrack (thường) | r20j-r18.log | 0 | 38/38 |
| check-r18-multitrack (Personal) | r20j-personal.log | 0 | 39/39 |
| check-r18b-workflow | r20j-r18b.log | 0 | 22/22 |
| check-r17d-ux | r20j-r17d.log | 0 | 25/25 |
| check-r20b-studio | r20j-r20b-studio.log | 0 | 7/7 |

Mục (a)–(g) của brief (tooltip Recording Editor, Play/Pause/Stop, Solo/Mute rồi Space, gõ tên project, tùy chọn Space (a)/(b), phím Pause/Stop đổi được) chạy trong `check-r18-multitrack` mục "r20j-space-tips", mỗi ca ở EN rồi VI. Mục (h): khung Transport ở 1440/1024/390 px, không cuộn ngang trang, không cuộn ngang trong hàng cài đặt ở 390 — cùng file đó và check-r17b-ux. Ảnh (ngoài Git): `$SP/deliver/r20j/{before,after}-{studio,recording-tools}-{1440,1024,390}.png`.

Đối chứng âm: khôi phục bộ xử lý phím cũ → `r20j-negative-space.log` FAIL (Solo + Space không phát, TimeoutError, exit 1); đã trả lại mã sửa.

## Lần chạy KHÔNG tính (mã/test đổi giữa các lần)
- `r20j-try1-FAIL.log`: assertion của tôi đòi aria-label cho mọi nút; Quantize chỉ có chữ → sửa assertion thành "có chữ".
- `r20j-ux-try1-FAIL.log` … try5: transport điện thoại cao 336 px (>34% màn) và thanh landscape >101 px; nguyên nhân gốc `--as-transport-h` ratchet; sửa CSS (min-height:0, nén phone/landscape). try6 14/14.
- `r20j-try3-FAIL.log`, `r20j-try4-FAIL.log`: `waitForBar` chỉ khớp tiếng Anh nên bản VI timeout; thay bằng `bar()`/`waitBarAtLeast` đọc số đầu tiên. try5 38/38.
- `r20j-r18-attempt-timeout300.log`: `timeout 300` của tôi cắt (bài chạy ~6 phút); chạy lại timeout 570 và pass.
- `regress-r20j/vitest-full-attempt1-FAIL.log`: lỗi flaky ở `piano-academy/treble-notes-lesson.test.tsx` (NGOÀI Module 5, không đụng tới); chạy riêng pass, chạy lại toàn bộ exit 0.

## Kỳ vọng cũ đã đổi (nguồn: chủ dự án 18/12)
- `check-r17b-ux`: Play/Export bắt buộc có tooltip công dụng, Play hiện "Space" — thay R20F "Play/Stop không tooltip"; chỉ còn save-project/tempo im lặng. Danh sách nhãn: `metronome`, không còn nhãn Record/Export — thay R20G "Metro" và R20H.
- `check-r18b-workflow`: nhãn "Metronome" — thay R20G "Metro".
- `check-r18-multitrack` (r20e-layout): mọi nút Recording Editor phải có chữ; bỏ chọn theo `[data-icon]` — thay R20H "không chữ"; kiểm khung Transport thay kiểm hàng cuộn ngang (R20H).
- `ui/tips.test.ts`, `keys.test.ts`: thêm ca mới; không nới assertion, không tăng timeout.

## Xử lý hộp thoại (modal)
Khi `dialogOpen` hoặc focus nằm trong `role=menu|menubar|dialog|listbox|option`, Studio không chạy lệnh Space nhưng vẫn chặn hành vi mặc định "bấm nút đang focus" của trình duyệt cho Space ngoài hộp thoại; nhạc phía sau không bị điều khiển. Ô nhập chữ giữ nguyên dấu cách.

## Nguyên nhân lỗi EN/VI
Luật tooltip cũ khớp thuật ngữ trên chữ hiển thị (tiếng Anh) nên VI mất tooltip. Nay `data-tip-always` + `toEnglish()` (tra ngược từ điển); test kiểm mọi cặp từ điển cho cùng kết quả EN/VI.

## Giới hạn
Chưa deploy; chưa nghe âm thanh; Codex xác minh/deploy riêng.
