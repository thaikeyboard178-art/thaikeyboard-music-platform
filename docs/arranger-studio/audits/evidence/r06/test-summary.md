# R06 — tóm tắt kiểm thử

Nhật ký thô nằm trong gói bàn giao (ngoài working tree). Lượt đầu và retry ghi riêng.

| Hạng mục | Lượt đầu | Retry |
| --- | --- | --- |
| `tsc --noEmit -p tsconfig.json` | PASS | — |
| `build:static`, `build:sites`, build Lab | PASS | — |
| Arranger Studio (Vitest) | 334/334 (29 file) | — |
| Python (4 file) | 12/12 | — |
| Full regression (`vitest run`) | 1926/1926 (171 file) | — |
| Sites smoke | 5/5 | — |
| Chromium config-restore | 12/12 | — |
| Chromium Style Manager | **FAIL**: 18 kiểm tra PASS rồi dừng ở kiểm tra 19 (đếm "unpublished" ngay sau khi đổi tab; xem Audit §2) | 32/32 (hai lần chạy lại độc lập) |
| Chromium Core Sound | exit 0 | — |
| Chromium Audition Lab | 7/7 | — |
| Chromium 24 preset | 24/24 | — |
| Chromium cô lập IndexedDB | PASS | — |
| Chromium R05A | PASS (6 nạp hồ sơ, 3 kiểm tra trang) | — |
| Hai trình duyệt Worker + D1 | 23/23 | — |
| Khôi phục D1 | 14/14 | — |
| **Mới:** Chromium workflow R06 (`check-r06-workflow.mjs`) | 26/26 trên bản build cuối (các lần chạy trước đó dừng vì lỗi của chính kịch bản; xem Audit §2) | — |
