# R20L · Bố cục Arranger Studio và phát hành gộp R20K + R20L

## Căn cứ

Nguồn GitHub `mt-05v2-arranger-studio` tại `0649741bb3d3626c611c64a57259e3b3f975327b`. Sites trả V23 `15e7d69` đang chạy và V22 trước đó. Không tìm thấy lần phát hành V24 riêng cho R20K. Chủ dự án đã chọn phương án 1, gộp R20K và R20L vào V24 trên cùng staging. Không cấp số V25 cho lần phát hành này.

## Thay đổi

- Quyết định của chủ dự án 18/12 trong MT-05V2-R20L.md. Dùng chung Timeline và Pattern, bỏ bộ tab riêng cho điện thoại. Màn che xoay ngang dựa trên pointer coarse và tỷ lệ màn hình, giữ nguyên cây React.
- Mixer có tab dọc 30 px ở mép phải, phím X và cài đặt riêng cho Simple và Studio trên thiết bị. Từ 1280 px, cột Mixer rộng 310 px. Dưới 1280 px, ngăn kéo có nút đóng.
- Ba khung Transport dùng Grid với hai cột biên bằng nhau. Nút Record có chấm và viền đỏ. Hai bộ tăng giảm dùng popover dưới 900 px. Cập nhật hướng dẫn EN/VI.
- Chuyển các ca 390 px dọc sang kiểm màn che và chạy tương tác ở chiều ngang. Giữ nguyên kiểm tra vị trí phát, kéo thả, tooltip, kích thước nút, không tăng timeout.

## Kiểm chứng

Chromium với Playwright Core, Miniflare 3, D1 cục bộ, MIDI và microphone mô phỏng. Chưa thử phần cứng. SHA-256 khớp 2.442 tệp âm thanh. Node dùng max-old-space-size 1024 MiB.

Lệnh Vitest có `--maxWorkers=1 --minWorkers=1 --testTimeout=30000`. Các bài Chromium chạy lần lượt bằng `node client/src/modules/arranger-studio/tools/check-<tên>.mjs <thư mục log riêng>`. Log chi tiết và ảnh nằm ngoài Git. Bảng ghi trích log và exit.

| Lệnh / bài | Lượt đầu | Sau sửa |
|---|---|---|
| pnpm build:sites | 0 | 0 |
| pnpm exec tsc --noEmit | 0 | 0 |
| pnpm test:sites | 5/5, 0 | 5/5, 0 |
| pnpm exec vitest run client/src/modules/arranger-studio/studio/keys.test.ts | 12, 0 | 12, 0 |
| pnpm exec vitest run client/src/modules/arranger-studio | 688 passed, 3 skipped, 0 | 688 passed, 3 skipped, 0 |
| r17d-ux | 1, File vượt đáy 9 px ở 667×375 | 25/25, 0 |
| r17b-ux | Assertion dòng 537, ô Chord rộng ≤60 px. Dừng trình điều phối sau lỗi, exit 143 của trình điều phối, không lấy được exit riêng của tiến trình con | 14/14 ×3 liên tiếp, exit 0/0/0 |

Hai lỗi giao diện được sửa bằng cách giới hạn chiều cao menu theo tọa độ nút mở và đặt chiều rộng tối thiểu 64 px cho từng ô đọc trên desktop. Lượt kiểm tra hình học ban đầu cũng phát hiện điều kiện màn che sai và cột Mixer còn dư 12 px ở mép phải. Đã sửa điều kiện tỷ lệ và bỏ CSS cột cũ.

### Lượt kiểm tra bổ sung

Multitrack thường phát hiện nút đổi giao diện rộng 24 px tại 667 px (dòng 788, exit 1). Sửa CSS đảm bảo vùng nút 32 px cho chuột, 40 px cho cảm ứng và giảm đệm thanh công cụ sửa bản thu. Personal đạt 39/39 trong lúc CSS thay đổi, không dùng lượt đó để nghiệm thu. Lượt thường tiếp theo bị Chromium đóng tab tại check-edits.mjs:60, exit 1, bộ đếm oom_kill tăng từ 23 lên 24. Đã dọn cache Vite của các lượt trước. R17D phát sinh một lần kiểm số Style quá sớm ở dòng 409 (exit 1). Ảnh failure-B_member.png cho thấy đủ 3 Style ngay sau assertion. Chạy lại nguyên bài.

| Lệnh / bài trên CSS cuối | Log | Exit |
|---|---|---|
| pnpm exec vitest run | 2.285 passed, 3 skipped, không có lỗi Piano Academy | 0 |
| pnpm build:sites và pnpm test:sites | Thành công, 5/5 | 0, 0 |
| r18b-workflow | 22/22 | 0 |
| r20b-studio | 7/7 | 0 |
| ARRANGER_TEST_PERSONAL=1 r18-multitrack | 39/39 | 0 |

### Đo trong Chromium

Hai lượt Playwright độc lập chạy `node manual.cjs` với máy ảo cảm ứng (TOUCH=1, hasTouch, isMobile) và chuột, STRICT=1, exit 0/0. Fixture Pop R18, chế độ Studio, một track MIDI, Mixer đóng. Trừ phần bị cắt tại đáy Workspace khi đo Timeline. Đơn vị px, cặp số theo thứ tự chuột / cảm ứng.

| Kích thước | Cao mỗi khung Transport | Độ lệch tâm sau làm tròn | Timeline nhìn thấy |
|---|---:|---:|---:|
| 1920×1080 | 57 / 65 | 0 | 796 / 788 |
| 1440×900 | 57 / 65 | 0 | 616 / 608 |
| 1280×800 | 57 / 65 | 0 | 516 / 508 |
| 1024×600 | 53 / 61 | 0 | 304 / 312 |
| 900×420 | 53 / 61 | 0 | 199 / 191 |
| 812×375 | 53 / 61 | 0 | 154 / 146 |
| 667×375 | 53 / 61 | 0,5 | 154 / 146 |

Cả 14 phép đo có ba khung bằng chiều cao, cùng tọa độ y, không tràn ngang trang hoặc khung. Kiểm nút Transport và đổi giao diện ≥32 / ≥40 px. Kiểm X, tab sát phải và đóng ngăn kéo. Ở 1280 px vùng chính co lại khi mở Mixer, mép phải nằm trước mép trái Mixer. Ở 1024 px, ngăn kéo phủ vùng chính. Đã bấm mở hai bộ chỉnh giá trị tại 667 px. Xoay 390×844 → 844×390 giữ tên dự án và vị trí tạm dừng ô 2 phách 2. Desktop dọc không có màn che.

**Giới hạn 667×375.** Hai hàng Chord và Arranger hiển thị đủ. Hàng MIDI đầu tiên lộ 28 px với cảm ứng, 36 px với chuột. Muốn thấy cả hàng phải cuộn phần làm việc. Đề xuất reviewer xem xét cho phép gộp hàng tab và thanh công cụ sửa bản thu hoặc thu gọn phần chi tiết track. Chưa đổi lớn bố cục. Chưa kiểm máy thật hoặc trình duyệt ngoài Chromium.

### Kết quả chạy lại sau sửa CSS cuối

| Chromium | Cổng Vite | Trích log | Exit |
|---|---|---|---|
| r17b-ux | 5466, 5468, 5470 | ALL 14 CHECKS PASSED ×3 liên tiếp | 0, 0, 0 |
| r18-multitrack | 5472 | ALL 38 CHECKS PASSED | 0 |
| r17d-ux | 5476 | ALL 25 CHECKS PASSED | 0 |

Không có lỗi console trong các lượt này. Bản sao lưu Factory mới nhất do chủ dự án gửi có thời điểm xuất 2026-12-18T13:50:31.344Z. Thử restoreBackup vào SQLite trống đã áp dụng migration thành công, Problems 0. Đối chiếu D1 staging trước phát hành là bước riêng.

## Biên bản phát hành V24 ngày 18/12/2026

- GitHub R20L `20d624437d7a77d10c023fe22c30b282e04f56ee`. Diff từ 0649741 rỗng trên worker, db, drizzle, style-library/server và style-library/api.ts. Đối chiếu Git tree client giữa hai repo bằng cmp, exit 0.
- Staging riêng fast-forward từ 15e7d69 lên `1c109cb13ac5992d38d451f8d998fcb1b390d43c`. Không force push. Build lại trong repo staging bằng pnpm build:sites, pnpm exec tsc --noEmit và pnpm test:sites (5/5), exit 0 cho cả ba. Giữ cấu hình DB, ARRANGER_ASSETS và quyền truy cập.
- Sites V24, deployment `appgdep_6b256bc98b608191abd109fa4697a50c`, succeeded. [Arranger Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio).
- GET ẩn danh /arranger-studio, /api/styles/personal và /api/styles/submissions đều trả 401. Đọc bundle ArrangerStudioPage-B24ZM4lk.js bằng quyền kiểm tra Sites, HTTP 200, có Shift+Space và rotate-device. Chưa kiểm tài khoản thật trên V24.
- Production V42 vẫn ở `8d960db691aee07c9efff226f468ee6bff9ceb9b`, trùng GitHub main. Không ghi R2, không đổi Sound Library, không merge hay rollback.

### Backup và D1

JSON Factory v1 mới nhất SHA-256 `bbea2b183ff29e123907449f7d5e52f726df49d1bb5b95a16bd6e5bd96714814`. Digest `05f7cf69cb08de42ff70eeee8753c0f387060129d4de1cbf7e1899b61c191a74`. Khôi phục SQLite thử và kiểm hash revision qua restoreBackup, exit 0. Đối chiếu SQL trên dữ liệu đọc từ Sites có 22 ID audit duy nhất, gồm đủ 21 ID từ JSON và đúng 1 dòng backup.export success của Admin chủ dự án tại 1797601831344 ms, trùng exportedAt. Dòng này phát sinh sau khi tạo file, được lưu cùng snapshot 12 bảng. SHA-256 snapshot `b3d15ec760b27f01f13d0f4fa5f2696a069b9e1ad83d522b10176d1dd1134f05`. Lưu riêng trong workspace tạm ngoài Git và thư mục chia sẻ.

Số dòng trước và sau giống nhau ở cả 18 bảng.

| Bảng | Trước | Sau |
|---|---:|---:|
| admin_audit | 1 | 1 |
| data_updates | 1 | 1 |
| leaderboard_cache | 1 | 1 |
| member_profiles | 2 | 2 |
| practice_sessions | 0 | 0 |
| scored_sessions | 0 | 0 |
| style_audit | 22 | 22 |
| style_catalog_meta | 1 | 1 |
| style_categories | 9 | 9 |
| style_guard | 0 | 0 |
| style_limits | 0 | 0 |
| style_personal | 6 | 6 |
| style_revisions | 6 | 6 |
| style_sound_refs | 33 | 33 |
| style_stars | 0 | 0 |
| style_submissions | 1 | 1 |
| style_versions | 8 | 8 |
| styles | 4 | 4 |

So sánh mọi dòng và cột của style_limits, style_personal, style_stars và style_submissions. Với style_versions, so id, rev, origin_id, origin_rev, category, summary, created. Kết quả Mismatches [], cmp exit 0. SHA-256 dữ liệu đối chiếu hai lần cùng là `6cdbc9cef3e5fae5c77489f8201c921cd956c45fc7dfefd869019023c22c14d8`.

**Rủi ro đã chấp nhận.** Sites cắt trường dài ở style_revisions và style_versions. Factory có JSON đã khôi phục thử. Riêng payload của 8 dòng style_versions không được đối chiếu toàn văn, snapshot không thể khôi phục đầy đủ bảng này. Chủ dự án kiểm thêm bằng cách mở Personal Styles. Điều kiện R22/production vẫn yêu cầu backup và restore thử thành công toàn bộ D1.
