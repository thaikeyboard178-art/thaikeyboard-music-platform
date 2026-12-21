# MT-05V2-R20N1 — Audit: Transport với nội dung dài nhất (sửa lỗi chặn V26)

Nhánh `mt-05v2-arranger-studio`, nền 43d51f2 (báo cáo verify R20N của Codex). Chưa deploy. Chỉ sửa Module 5.

## 1. Nguyên nhân
Lỗi Codex tái hiện: 667×375, VI, bài QA-tail, ô nhịp 1035 phách 4 → ô Time đè khung Play 9 px, nút Export vượt mép màn hình 3 px. Nguyên nhân: các khung Transport co lại bằng flex còn ô con có bề rộng theo nội dung. Lỗi quy trình của R20N: test bố cục chỉ dùng nội dung ngắn (EN, đầu bài). R20N1 đo với nội dung dài nhất.

## 2. Cách sửa
- Mỗi ô có **bề rộng cố định theo cỡ màn hình** (Position, Time, Chord, Meter, Tempo/Transpose, các select), nên bố cục không đổi từ ô 1 đến ô 262.144.
- Position: từ 1024 px là "Ô nhịp 1035 : Phách 4" / "Bar 1035 : Beat 4" đầy đủ; dưới 1024 px nhãn thành "Ô nhịp · Phách" / "Bar · Beat" và giá trị "1035 · 4". Văn bản đầy đủ vẫn là nội dung thật của phần tử (đọc màn hình, test); dạng gọn vẽ bằng CSS từ `data-compact`.
- Time: hiện h:mm:ss khi ≥ 1 giờ; số dùng `tabular-nums`. Phần " / tổng" chỉ hiện từ 1600 px (xem mục 6).
- Chord: cỡ chữ tự nhỏ theo độ dài (`data-size`), không cắt ký tự ("C13(#11)/Bb").
- Pause/Stop/Record 32 px ở ≤1279 px; khoảng cách trong khung 12 px (1024–1599), 14 px (≥1600), 2–3 px (≤1023).
- Guide (Transport) EN/VI mô tả Position đầy đủ/gọn; 14 ảnh Guide chụp lại.

## 3. Test mới và kết quả
`tools/check-r20n1-transport.mjs`: 6 cỡ {1920×1080, 1440×900, 1024×768, 900×420, 812×375, 667×375} × {EN, VI} × {ngắn, dài nhất, ca của Codex} = 36 tổ hợp. Mỗi tổ hợp: ô nằm trong khung và màn hình, 0 px chồng lấn, không cắt chữ, một hàng, cụm căn giữa (≤3 px), khung không chồng nhau, không cuộn ngang, bề rộng ô bằng nhau giữa ngắn và dài nhất. Vitest `r20n.test.tsx` thêm 3 test (Position đầy đủ + gọn ô 262144 phách 12, `1:23:45`, cỡ chữ Chord).

Nội dung dài nhất: Position ô 262144 phách 12; Time `999:59:59 / 999:59:59`; Chord `C13(#11)/Bb`; Meter `12/8` (bốn ô này chèn thẳng vào DOM); Tempo 200 và Transpose −11/−12 qua điều khiển thật.

Kết quả (log ngoài Git): `n1b-matrix.log` exit 0, 36 tổ hợp, 0 lỗi. Cụm / mép phải: 1920 ≈1409/1664 · 1440 ≈1277/1358 · 1024 ≈916/970 · 900 ≈850/875 · 812 ≈770/791 · 667 655/661.

**Đối chứng âm** (`n1z-neg.log`, exit 0): chạy test mới trên 3e8ed7b → FAIL 22 tổ hợp, gồm đúng ca `vi 667x375 codex` (ô chồng, Time lệch ra ngoài khung) ⇒ đối chứng đạt.

Ảnh 667×375 (VI, EN; ngắn, dài nhất, ca Codex) và 1024/1920: `$SP/deliver/r20n1/*.png`, ngoài Git (nguồn `r17b/n1b-matrix/shots`).

## 4. Hồi quy (bản mã cuối; thư mục `scratchpad/r17b`)
| Lệnh | Log | Exit |
|---|---|---|
| tsc --noEmit | regress-n1z/tsc.log | 0 |
| Vitest Module 5 | vitest-arranger.log | 0 |
| Vitest toàn bộ | vitest-full.log | 0 (208 file, 2332 đạt, 3 skip) |
| python fixtures | python.log | 0 |
| build:sites / test:sites | build-sites.log / test-sites.log | 0 / 0 |
| check-r20n1-transport | n1b-matrix.log | 0 |
| check-r20n-ui | n1z-r20n.log | 0 (11) |
| check-r20m-harmony | n1z-r20m.log | 0 (11) |
| check-r20m1-long | n1z-r20m1.log | 0 (5) |
| check-r17b-ux ×3 | n1z-uxa1/2/3.log | 0 / 0 / 0 |
| check-r18-multitrack | check-r18-multitrack.log | 0 |
| check-r18-multitrack Personal | check-r18-multitrack-personal.log | 0 |
| check-r18b-workflow | check-r18b-workflow.log | 0 |
| check-r07-studio, r08, r13, r16-ai, r17-ui, r17c, r17d | regress-n1z/*.log | 0 mỗi cái |

Check nhóm Lab (không có trong danh sách yêu cầu) không chạy lại ở R20N1.

## 5. Lần chạy hỏng (ghi riêng, không tính)
- Ma trận m1–m8: nhiều lỗi thật (Time đè khung ở 1440, chữ nhãn/hộp bị cắt, select ở 667, khung co ở 667) → sửa CSS rồi chạy lại.
- Bản DOM đầu của Position (hai `<span>` full/compact) làm `check-r07-studio` fail (`'1 · 1Bar 1 : Beat 1'`); đổi sang chữ đầy đủ là nội dung thật + `data-compact` vẽ bằng CSS, nên không phải sửa kỳ vọng ở đó; chạy lại toàn bộ từ đầu (tag n1z).
- `vitest-full` lần 1 fail 1 test Piano Academy (`treble-notes-lesson`, spy 0 lần) — ngoài Module 5, lần chạy lại đạt (`vitest-full-attempt1-fail.log`).
- `check-r17b-ux` lần chạy với sai biến môi trường âm thanh (`n1z-ux1b-fail-wrong-sound-env.log`) → chạy lại đúng môi trường.

## 6. Kỳ vọng đã đổi (cần Reviewer xác nhận)
1. `check-r20m-harmony`: khoảng trống cạnh nút Chat — giữ ở 1920 và 1440 (cụm kết thúc trước x = rộng−72); ở **1024** chỉ còn giới hạn mép màn hình. Lý do: Position đầy đủ từ 1024 (yêu cầu R20N1) + bề rộng ổn định cho ô 262.144 làm cụm ≈916 px, mép phải ≈970 > vùng nút Chat 952 (≈18 px), vẫn trong màn hình. Ba điều kiện (Position đầy đủ từ 1024, bề rộng ổn định, tránh nút Chat) không thể cùng đạt; chọn hai đầu. Reviewer quyết định nếu muốn đổi.
2. `check-r17b-ux` dòng 532: Time lúc dừng là `0:00 / tổng` chỉ từ 1600 px; dưới đó là `0:00`. Reviewer cho phép Time bỏ tổng ở dạng gọn (<1024); Executor bỏ cả ở 1024–1599 để giữ cụm ≤ nút Chat ở 1440 — **mở rộng ngoài lời Reviewer, đề nghị xác nhận**.
3. `check-r20n1-transport` là test mới, không có kỳ vọng cũ bị nới.

## 7. Giới hạn trung thực
- Ô dài nhất được chèn vào DOM (Position/Time/Chord/Meter), chưa phải bài thật dài 262.144 ô trên 667×375; ca Codex (ô 1035, phách 4) cũng chèn DOM. Ca bài thật đã được R20M1 kiểm riêng.
- Không nghe âm thanh; chưa deploy; staging V26 chờ Codex.
