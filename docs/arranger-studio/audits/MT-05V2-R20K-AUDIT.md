# MT-05V2-R20K · Phím điều khiển phát nhạc

Nguồn `mt-05v2-arranger-studio` tại `0fa4ed471ddbc28c8e8d64fb3aba037290b4066c`, mã ứng dụng R20J tại `6a68f4d`. Quyết định chủ dự án ngày 18/12 thay phần 3 của R20J.

## Thay đổi

- Space phát, tạm dừng và tiếp tục tại vị trí hiện tại. Shift+Space dừng và về đầu bài. Bỏ Shift+Home mặc định, bỏ lệnh Pause độc lập và tùy chọn Space trong Preferences. Ngừng đọc và ghi cấu hình Space cũ. Không xóa các thiết lập phím khác trên thiết bị.
- Xử lý Space ở pha capture của window, ngăn kích hoạt nút đang có tiêu điểm cả khi thả phím. Ô nhập chữ giữ dấu cách. Không chiếm phím đang ghép chữ IME hay tổ hợp đang gán trong Key Commands.
- Popup âm sắc đặt tiêu điểm ban đầu ở nút đóng. Người dùng có thể điều khiển phát ngay khi mở, sau đó chọn ô tìm kiếm để gõ chữ.
- Đồng bộ tooltip theo phím đã gán, hướng dẫn EN/VI và đặc tả R20J. Không đổi engine, Worker, DB hoặc xác thực.

## Môi trường và kiểm thử

Node 24, Miniflare 3, old-space 1024 MiB. Đối chiếu SHA-256 theo provenance của bốn manifest, khớp 330 + 73 + 1.872 + 167 = 2.442 tệp. Chromium dùng D1 cục bộ, MIDI và micro giả lập. Chưa kiểm thiết bị vật lý.

| Lệnh | Trích log | Exit |
|---|---|---|
| pnpm build:sites | Build thành công | 0 |
| pnpm exec tsc --noEmit | Không có chẩn đoán | 0 |
| pnpm exec vitest run client/src/modules/arranger-studio/studio/keys.test.ts | 12 passed | 0 |
| pnpm test:sites | 5 pass, 0 fail | 0 |
| pnpm exec vitest run client/src/modules/arranger-studio | 688 passed, 3 skipped | 0 |

Các lệnh Vitest dùng `--maxWorkers=1 --minWorkers=1 --testTimeout=30000`. Mỗi dòng Chromium bên dưới chạy `node client/src/modules/arranger-studio/tools/check-<tên>.mjs <thư mục log riêng>` với cổng riêng. Lưu log chi tiết ngoài Git.

### Đối chứng

Trên checkout riêng 6a68f4d, build:sites exit 0. Chép riêng bài test mới vào checkout này. Lượt multitrack đầu dừng ở check-edits.mjs dòng 64 với `keyboard.press: Target crashed`, exit 1 trước ca phím. Không tính lượt này là bằng chứng lỗi phím.

Chạy riêng phần thiết lập fixture và nguyên ca r20j-space-tips trích từ check-r18-multitrack trên cổng 5312. Bản cũ báo `Space should pause at bar 3`, actual stopped, expected paused, exit 1. Cùng ca trên R20K cổng 5314 đạt 4/4, exit 0. Ca riêng bổ sung cho lượt đầy đủ.

Kiểm cả EN và VI với 11 điều khiển Recording Editor, phím trong tooltip, dừng tạm và tiếp tục ở ô 3, trở về ô 1, giữ nguyên Solo và Mute, ô Tempo, fader, Recording Editor, popup âm sắc, menu Edit, Preferences, nhập “Bai tap 1”, nhập dấu cách trong ô tìm kiếm, phát hiện trùng phím, gán lại và khôi phục mặc định.

### Hồi quy Chromium

| Bài | Cổng Vite | Trích log | Exit |
|---|---|---|---|
| r18-multitrack | 5320 | ALL 38 CHECKS PASSED | 0 |
| r18-multitrack với ARRANGER_TEST_PERSONAL=1 | 5322 | ALL 39 CHECKS PASSED | 0 |
| r17b-ux lượt đầu | 5324 | Dòng 373, actual Play / Pause, expected Play | 1 |
| r17b-ux sau cập nhật, lần 1 | 5342 | ALL 14 CHECKS PASSED | 0 |
| r17b-ux lần 2 | 5344 | ALL 14 CHECKS PASSED | 0 |
| r17b-ux lần 3 | 5346 | ALL 14 CHECKS PASSED | 0 |
| r18b-workflow | 5330 | ALL 22 CHECKS PASSED | 0 |
| r20b-studio | 5332 | 7 checks passed | 0 |

Lỗi r17b-ux loại (b). Cập nhật duy nhất chuỗi kỳ vọng của tiêu đề tooltip Play theo R20K, giữ assert.equal và hai kiểm tra lý do khóa. Không thay timeout. Ba lượt sau chạy liên tiếp không sửa giữa các lượt. Bộ test R20B ghi nhận riêng 6 thông báo bị bỏ qua theo quy tắc có sẵn của test. Không dùng ca này để kết luận về âm thanh trên thiết bị thật.

### Hồi quy toàn dự án

`pnpm exec vitest run --maxWorkers=1 --minWorkers=1 --testTimeout=30000` đạt 2.285 ca, bỏ qua 3, exit 0. Không có ca Piano Academy thất bại.

## Phát hành V24 — chờ bản sao lưu Factory mới

Kiểm tra chỉ đọc trên Sites xác nhận staging V23 tại `15e7d69` và production V42 tại `8d960db`, cùng SHA với GitHub main cho production. Diff so với 6a68f4d trên worker, db, drizzle, client/src/modules/arranger-studio/style-library/server và style-library/api.ts rỗng.

Chưa có JSON Factory tải mới cho V24. Chưa xác minh digest, số dòng, ngoại lệ backup.export, hash revision hoặc restore thử, chưa snapshot 12 bảng. Chưa cập nhật repo staging, triển khai V24 hoặc kiểm live và so sánh D1 sau phát hành. Không sử dụng lại backup cũ.

### Đối chiếu V24 khi tiếp quản R20L

Chủ dự án báo đã triển khai V24. Khi kiểm tra lại đúng Site thaikeyboard-module5-staging, get_site trả latest_version_number 23, list_site_versions trả V23 rồi V22. V23 tại 15e7d69b66924ac063249bddb72d21a3fe96dc0a có trạng thái succeeded. GitHub 0649741 là commit mã R20K. Chưa có bằng chứng commit staging V24, kết quả kiểm live hoặc đối chiếu 18 bảng D1 cho V24.

### Xác nhận phát hành gộp

Sau đối chiếu, chủ dự án duyệt gộp R20K và R20L thành V24. Sites staging đã fast-forward từ V23 15e7d69 lên 1c109cb13ac5992d38d451f8d998fcb1b390d43c, triển khai thành công. Bundle có Shift+Space, cả ba kiểm tra khách trả 401. Số dòng 18 bảng D1 và đối chiếu R20 theo phạm vi duyệt khớp trước/sau. Chi tiết trong MT-05V2-R20L-AUDIT.md.
