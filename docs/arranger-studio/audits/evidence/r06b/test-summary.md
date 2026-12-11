# MT-05V2.R06B — tóm tắt kiểm thử (bản mã cuối, lượt `run3` + kiểm tra R06B lượt `run5`)

| Hạng mục | Kết quả |
| --- | --- |
| `tsc --noEmit -p tsconfig.json` | PASS |
| `build:static`, `build:sites`, build Lab | PASS (cả ba) |
| Arranger Studio Vitest | 345/345 (32 file) — baseline 334, +11 |
| Full regression Vitest | 1942/1942 (174 file) — baseline 1926, +16 |
| Python | 12/12 |
| Sites smoke | 5/5 |
| Chromium config-restore | 12/12 |
| Chromium Style Manager | 32/32 |
| Chromium Core Sound | exit 0 |
| Chromium 24 preset | 24/24 |
| Chromium Audition Lab | 7/7 |
| Chromium cô lập IndexedDB | PASS |
| Chromium R05A | PASS (6 lần nạp hồ sơ, 3 kiểm tra trang) |
| Worker + D1 hai trình duyệt | 23/23 |
| Sao lưu/khôi phục | 14/14 |
| Workflow R06 | 26/26 |
| **Mới:** Admin Dashboard tích hợp (`check-r06b-admin.mjs`) | 27/27, 0 lỗi console |
