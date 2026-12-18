# MT-05V2-R20I · Kiểm chứng phát hành staging

Nguồn cố định `f03525638da30361d4820776a56b98d33be56724`, nhánh `mt-05v2-arranger-studio`. Chạy lại từ đầu cho R20D–I. Không chỉnh mã ứng dụng hay bài kiểm thử trong repository.

**Sites V22 đã phát hành thành công ngày 18/12/2026.** Chờ chủ dự án mở các Style bằng tài khoản thật. Xem kết quả đối chiếu sau triển khai ở cuối báo cáo.

## Kiểm chứng cục bộ

Node 24.22.3, pnpm 10.18.0, Miniflare 3.20250718.3, Playwright Core 1.66.0, Chromium 156, old-space 1.024 MiB. SHA-256 khớp 2.442/2.442 tệp của bốn manifest. Build Sites trước Chromium, tách cổng và chạy tuần tự. MIDI và microphone giả lập.

| Mục | Kết quả |
|---|---|
| build:sites, tsc --noEmit, test:sites | Đạt, smoke 5/5 |
| Vitest 1 worker, timeout 30 s | Module 5 đạt 679, bỏ qua 3. Toàn bộ đạt 2.276, bỏ qua 3, không lỗi Piano Academy |
| Python, build static, build Lab | 12 ca Python đạt, hai build đạt |
| R07 / R08 / R13 / R17 UI | 30 / 10 / 17 / 14 đạt |
| R17B UX ba lần liền | 14/14, 14/14, 14/14 |
| R17C / R17D / R18B | 9 / 25 / 22 đạt |
| R18 Personal | 38/38 đạt lượt đầu |
| R20B Studio / Storage | 7 / 5 đạt |
| R16 AI / D / E / F | 10 / 12 / 11 / 29 đạt |
| Style Manager / Server / Recovery / Isolation | 32 / 23 / 14 / 1 đạt |
| R06 / R06B / Config Restore / Audition Lab | 26 / 27 / 12 / 7 đạt sau các lượt dưới đây |
| Core Sound | Render 130 preset. Không thấy script live24 trong repo. Dùng phép đo bổ sung ngoài Git ghi nhận AudioBufferSourceNode.start có buffer và context đang chạy cho 130/130 preset qua nút Nghe. Lượt đầu chưa mở Nâng cao nên nút bị ẩn |
| R05A | Chromium hệ thống chặn file:// tại check-r05a-mix.mjs dòng 67 (d). Chromium Headless Shell 160 của Playwright chạy lại nguyên bài đạt 6 lần khôi phục và 3 kiểm tra trang nghe |

### Kiểm tra tương tác và ảnh ngoài Git

- Hover 37 mục thuộc File, Edit, View, Tools, Help và menu track, gồm Reset Transpose khi khóa. Không tooltip, không bị che. Rê ra Play khi mỗi menu còn mở cũng không tooltip.
- Save, Play, Record, Export, Tempo đang bật không tooltip. Play chưa có Style giải thích cần chọn Style. Count-in và Snap có giải thích.
- Tâm vạch chạy lệch 0 px so với đầu ô 1 ở 390 và 900 px. Không tràn ngang ở 390, 900, 1.024 và 1.440 px. Transport một hàng ở 1.440 px, TEMPO đủ chữ. Tên Style trong Arranger Track, AI Style… trong Tools. Record và Export chỉ biểu tượng, Arm/Mute/Solo và Select/Range/Glue/Erase có chữ.
- R06B dòng 551 (c) hai lượt khác DOM giữa tải mới và chuyển nội bộ. H1 xuất hiện sau 2.573 ms và 2.187 ms, vượt thời gian chờ cố định 1.500 ms ở dòng 214. Lượt ba tải trước route trên Vite, kiểm lại toàn bộ đạt, không thấy CSS rò rỉ.
- Config Restore dòng 92 (c) hai lượt timeout ở Stop đã disabled sau cửa sổ đo 3,5 s. Lượt ba không bật optimize-for-size đạt cả 12 ca, gồm G ở vị trí 5.
- R18 thường đạt **37/37 ở lượt 8**, không tính lượt dở. Theo thứ tự, lượt 1 Chromium crash tại check-r18-multitrack.mjs dòng 410, lượt 2–3 timeout tại check-edits.mjs dòng 50 và 52, lượt 4–5 crash tại dòng 41 và 54, lượt 6 timeout dòng 50, lượt 7 crash dòng 60. Timeout tạm xếp (c), crash (d) trong môi trường 8 GiB có bộ đếm oom_kill tăng. Lượt 8 giữ old-space 1.024 MiB, giới hạn tăng heap 12%, semi-space 8 MiB, giảm cache và tránh hạ ưu tiên renderer nền. Không tăng timeout, không đổi assertion. Chưa khẳng định đa track ổn định trong môi trường thiếu RAM.

## Lần kiểm tra đầu ngày 18/12/2026 — đã dừng ở V21 trước khi reviewer duyệt ngoại lệ

Diff `git diff --stat 5a3bb23 f035256 -- drizzle db worker` rỗng. Sites trả staging V21 tại `232d1ec12e437028a44383f7175e1d493c885afa`. Không push repo Sites, không phát hành, không rollback. Production V42 và GitHub main cùng `8d960db691aee07c9efff226f468ee6bff9ceb9b`. Không thay auth, vai trò, R2, D1 hay thư viện âm thanh.

### Backup mới và đối chiếu trước deploy

- Bản Admin 18/12 thaikeyboard-style-library-backup v1. SHA-256 `81dc43482194ba383a791903c41210026bfc8a44d7ee82e8517e84967b53d67b`. Digest `007439eb71282aeeab94e59e67e70e9a5ab3a6710dcd086f72782929dc82639a` khớp. restoreBackup vào SQLite mới đã migrate, kiểm hash revision đã publish, 0 lỗi.
- SQL trên dữ liệu D1 đọc qua Sites, 19 dòng style_audit có 19 ID khác nhau. INTERSECT khớp 18/18 ID JSON. Một dòng duy nhất còn lại là backup.export, success, occurred_at bằng exportedAt đến mili giây (1797570103873), actor khớp ID chủ dự án và role admin. Đã lưu riêng dòng đó.
- Backup Factory không bao gồm dòng audit backup.export của chính lần tải đó (http.ts:248–249 ghi audit sau khi tạo file). Đây là hành vi thiết kế, không phải mất dữ liệu; đối chiếu backup với D1 luôn trừ đúng dòng này.
- Snapshot 12 bảng và dòng bổ sung có SHA-256 `a28429c63b1b6e569d873eaa46b30fb514ba3854531dfbef585c2ac623848d11`. Lưu tạm ngoài Git, ngoài thư mục chia sẻ, thư mục 0700, tệp 0600. Không đảm bảo tồn tại khi hủy môi trường.

| Bảng D1 | Trước | Phạm vi sao lưu |
|---|---:|---|
| style_catalog_meta | 1 | Factory |
| style_categories | 9 | Factory |
| styles | 4 | Factory |
| style_revisions | 6 | Factory đủ, Sites cắt 6 giá trị |
| style_sound_refs | 33 | Factory |
| style_audit | 19 | Factory 18 + snapshot 1 |
| style_personal | 6 | Đầy đủ |
| style_versions | 8 | **Một phần**, cắt 8 payload |
| style_submissions | 1 | Đầy đủ |
| style_limits | 0 | Đầy đủ |
| style_stars | 0 | Đầy đủ |
| style_guard | 0 | Đầy đủ |
| admin_audit | 1 | Đầy đủ |
| data_updates | 1 | Đầy đủ |
| leaderboard_cache | 1 | Đầy đủ |
| member_profiles | 2 | Đầy đủ |
| practice_sessions | 0 | Đầy đủ |
| scored_sessions | 0 | Đầy đủ |

### Rủi ro đã chấp nhận và phần còn thiếu

Reviewer cho phép lưu dấu vân tay dữ liệu thử R20 vì bản phát hành không đổi D1, với điều kiện đối chiếu được độ dài gốc theo khóa. Khác V21 khi style_versions trống, hiện 8/8 payload bị Sites cắt ngay cả khi chỉ lấy một dòng. Đã lưu id, rev, owner, ticket nếu có và contentHash từ summary riêng tư. Hash có sẵn không xác nhận được toàn bộ payload đã lưu. SQLite chỉ đo được phần chiếu bị cắt. API playback trả tài liệu đã chuyển đổi. Công cụ Sites hiện không cấp SQL trực tiếp hoặc export D1. Chưa đủ điều kiện đối chiếu trước/sau nên dừng ở bước 6.

Theo yêu cầu ban đầu cần kết quả đọc length(v.payload) từ D1 staging theo id, rev, owner và ticket trước và sau phát hành, hoặc backup D1 đầy đủ có thể kiểm chứng. Làm mới đối chiếu nếu dữ liệu thay đổi. **R22/production bắt buộc có backup toàn bộ D1 và thử restore thành công** bằng export D1, Time Travel hoặc quyền tương đương.

Tại thời điểm dừng lần đầu chưa có V22 để kiểm HTTP 401, ba chuỗi bundle, số dòng và độ dài sau phát hành. Chưa kiểm tài khoản thật, thiết bị vật lý hay từng object R2.

## Tiếp tục phát hành V22 — kiểm tra bổ sung theo phê duyệt

Trước khi phát hành, chạy lại `git diff --exit-code 5a3bb23 f035256 -- worker db drizzle client/src/modules/arranger-studio/style-library/server client/src/modules/arranger-studio/style-library/api.ts`. Không có diff, exit 0. R20I không đưa thêm đường ghi máy chủ hay migration trong các phần này.

### Rủi ro đã chấp nhận

Reviewer cho phép thay phép đo độ dài bằng so sánh 7 cột theo từng phiên bản dữ liệu thử. Sites không trả trọn payload. Chủ dự án kiểm trực tiếp bằng cách mở các Style sau triển khai. Không thể dùng kết quả so sánh này để kết luận payload khớp hoặc khôi phục đủ 8 bản ghi. R22/production vẫn bắt buộc backup và thử restore thành công toàn bộ D1 thật.

## Kết quả phát hành V22 ngày 18/12/2026

- Trước khi push, đối chiếu lại snapshot V21 với dữ liệu Sites theo phạm vi mới, không có khác biệt. So sánh Git tree cho thấy toàn bộ client khớp f035256. Repo Sites thay đổi 41 tệp client. Giữ nguyên hosting, Worker, D1 DB, R2 ARRANGER_ASSETS và quyền truy cập custom. Không chạy migration.
- Build lại ở checkout staging bằng pnpm build:sites, TypeScript --noEmit và pnpm test:sites đều đạt, smoke 5/5. Dùng quy trình Git và đóng gói V21 vì môi trường không có site-workflow.mjs.
- Fast-forward riêng repo Sites từ `232d1ec12e437028a44383f7175e1d493c885afa` lên `387cd10e24f59ae813b9b6a0593478c4b45f47de`. Xác nhận SHA trên remote và phiên bản Sites. Không force push.
- SHA-256 gói `b38a2fc991469cad27e2b8ccaf848d9f99419fceb1523c3e30629048a8282eac`. Sites content_hash `sha256:083a5e561333eef9e33f643daae567a8b53b065751031d95729291123c6a7f43`.
- Deployment `appgdep_6b24db7019548191a713ef7f33189f38` succeeded. [Arranger Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio) · [Admin](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/admin/styles).
- GET ẩn danh /arranger-studio, /api/styles/personal và /api/styles/submissions đều trả 401. GET tài nguyên với quyền kiểm chứng Sites trả 200. Sau giải mã escape, Tooltip-BgEDFKtJ.js chứa “Chưa thấy đàn MIDI”, ArrangerStudioPage-DpAaHPmH.js có “AI Style…”, ArrangerStudioPage-CkBkgnl8.css có --as-head-w.
- Cả 18 bảng có số dòng sau phát hành đúng bằng từng giá trị cột Trước ở trên. So sánh từng giá trị không phụ thuộc thứ tự dòng. style_versions 8/8 khớp id, rev, origin_id, origin_rev, category, summary, created. Bốn bảng còn lại khớp mọi cột và mọi dòng, gồm style_personal 6, style_limits 0, style_stars 0, style_submissions 1. Hai bản đối chiếu chuẩn hóa gồm số dòng 18 bảng và các trường R20 đã duyệt khớp từng byte, SHA-256 `6df303fd0a422dbc7323b08a0521ecf5c7b73f42c58469d1c18666db567be82b`. Không bao gồm payload.
- Xác minh lại production V42 và GitHub main đều ở `8d960db691aee07c9efff226f468ee6bff9ceb9b`. Không đổi R2 và không kiểm kê từng object. Không rollback. Chưa nghiệm thu tài khoản thật, nội dung payload hoặc thiết bị vật lý.
