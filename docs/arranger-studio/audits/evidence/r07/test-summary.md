# MT-05V2.R07 — tóm tắt kiểm thử (bản mã cuối, lượt đầu `regress-first`, không cần chạy lại)

| Hạng mục | Kết quả |
| --- | --- |
| `tsc --noEmit -p tsconfig.json` | PASS |
| `build:static`, `build:sites`, build Lab | PASS (cả ba) |
| Arranger Studio Vitest | 360/360 (33 file) — baseline 345, +15 |
| Full regression Vitest | 1957/1957 (175 file) — baseline 1942, +15 |
| Python | 12/12 |
| Sites smoke | 5/5 |
| Chromium config-restore | 12/12 |
| Chromium Style Manager | 32/32 |
| Chromium Core Sound | exit 0 (24 nhạc cụ) |
| Chromium 24 preset | 24/24 |
| Chromium Audition Lab | 7/7 |
| Chromium cô lập IndexedDB | PASS |
| Chromium R05A | PASS (6 lần nạp hồ sơ, 3 kiểm tra trang) |
| Worker + D1 hai trình duyệt | 23/23 |
| Sao lưu/khôi phục | 14/14 |
| Workflow R06 | 26/26 |
| Admin Dashboard tích hợp R06B | 27/27 |
| **Mới:** User Arranger Studio (`check-r07-studio.mjs`) | 30/30, 0 lỗi console (3 lỗi mạng được chờ đợi: 404 Style đã gỡ, 410 bản đã thu hồi) |

`r07-studio-report.json`: danh sách kiểm tra và quan sát của lượt này. `r07-evidence.json`: Style, track và Admin Style Mix mà Admin đã xuất bản trong lượt chạy.
