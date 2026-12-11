# R05A — tóm tắt kiểm thử

Lượt đầu (một lần chạy mỗi hạng mục, trừ ghi chú):

- `tsc --noEmit -p tsconfig.json`: exit 0
- Arranger Studio: 306/306 (27 file)
- Python 4 file: 1 + 2 + 4 + 5 = 12, OK
- Full regression: **1897/1898, 169 file**; lỗi: `client/src/modules/piano-academy/piano-reading-lesson.test.tsx > saves page 11 after its activities and page 12 only after three separate self-confirmations` (không tìm thấy “Đã học xong trang này.”)
- Retry: file đó chạy riêng 16/16; full regression **1898/1898, 169 file**
- `pnpm build:static`, `pnpm build:sites`, build Lab: exit 0
- `pnpm test:sites`: 5/5
- Chromium: config-restore 12/12, Style Manager 32/32, 24 preset 24/24, Core Sound exit 0, Audition Lab 7/7, cô lập IndexedDB PASS, hai trình duyệt Worker + D1 23/23, khôi phục D1 14/14, R05A 6 lần nạp hồ sơ + 3 kiểm tra trang (xem `chromium-r05a-check.json`)

Nhiễu mạng ngoài phạm vi: `redirector.gvt1.com:443` bị proxy từ chối (do Chromium, không liên quan).
