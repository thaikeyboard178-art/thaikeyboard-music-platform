# MT-05V2-R20J · Staging V23

Ngày 18/12/2026, chủ dự án xác nhận đã mở được mọi Personal Style trên V22, payload style_versions nguyên vẹn theo kiểm tra sử dụng và vạch chạy trên điện thoại khớp tiếng. Đây là nghiệm thu V22 của chủ dự án.

## Kiểm chứng trên 6a68f4d28772f452357774800ba0ddd81fa87159

Đọc brief và Audit R20J, đối chiếu quy trình V22 và CLAUDE.md. Kiểm riêng checkout cố định. Không sửa ứng dụng, test hoặc tiêu chí. Node 24.22.3, pnpm 10.18.0, Miniflare 3.20250718.3, Chromium 156, Playwright Core 1.66.0, old-space 1.024 MiB. Chạy build:sites trước. Bốn manifest khớp SHA-256 từng tệp (330 + 73 + 1.872 + 167 = 2.442).

| Hạng mục | Kết quả |
|---|---|
| Build Sites, TypeScript --noEmit, test:sites | Đạt, smoke 5/5 |
| Vitest 1 worker, 30 giây | Module 5 đạt 687, bỏ qua 3. Full đạt 2.284, bỏ qua 3. Không có lỗi Piano Academy |
| Python, static, Lab | 12 ca đạt, hai build đạt |
| R18 multitrack thường / Personal | 38/38 lượt đầu, 39/39 lượt 3 |
| R17B UX ba lượt liên tiếp | 14/14, 14/14, 14/14 |
| R17C, R17D, R18B | 9, 25, 22 đạt |
| R07, R08, R13, R17 UI | 30, 10, 17, 14 đạt |
| R20B Studio, Storage | 7, 5 đạt |
| R16 AI, D, E, F | 10, 12, 11, 29 đạt |
| Style Manager, Config Restore, R06 Workflow | 32, 12, 26 đạt |
| Style Server, Recovery, Isolation, Audition Lab | 23, 14, 1, 7 đạt |
| Core Sound | 130 preset render thành công. Không có live24 trong repo. Dùng phép đo bổ sung như V22 trên giao diện Nâng cao, 130/130 nút Nghe tạo nguồn có buffer trong AudioContext đang chạy |

Các lượt dở không tính đạt. Hai lần đầu Personal gặp Target crashed khi bấm Mute ở check-r18-multitrack.mjs dòng 417 và 415, bộ đếm oom_kill tăng (d). Sau khi giải phóng cache và dừng tiến trình QA cục bộ R18 không còn kết nối, chạy trọn bài trên cổng mới, không tăng timeout.

## Kiểm tra tương tác EN và VI

Ảnh và log ngoài Git. MIDI và micro giả lập. Không xác nhận phần cứng hoặc chất lượng nghe bằng tai. Lượt chụp đầu dừng do biến chưa định nghĩa ở script chụp ngoài Git (d). Sửa script ngoài và chạy lại trọn cả hai ngôn ngữ.

- Mọi nút Recording Editor có chữ. Đã rê từng điều khiển, gồm 6 công cụ, Grid, Quantize, Strength, Undo, Redo. Tooltip giải thích công dụng trong cả hai ngôn ngữ. Play, Pause, Stop hiện Space, Shift+Space, Shift+Home. Record hiện R, Export giải thích định dạng.
- 37 mục mỗi ngôn ngữ trong File, Edit, View, Tools, Help và menu track, kể cả mục khóa. Không tooltip kể cả rê ra Play khi menu còn mở.
- Transport trái Tempo/Transpose/Chord/Position/Time, giữa Play/Pause/Stop/Record, phải Loop/Metronome/Count-in/Export. Metronome đủ chữ. Một hàng ở 1.440 px, ba khung xếp dọc ở 390 px, không tràn ngang trong khung hoặc toàn trang. Đã chuyển điện thoại từ Simple sang Studio để kiểm cả Record. Vạch chạy lệch 0 px so với mép ô 1 ở 390 px.
- Bấm Solo rồi Space, phát nhạc và giữ Solo. Tên “Demo Test” nhận dấu cách, không phát. Chọn tùy chọn tạm dừng bằng Space, cả EN và VI dừng và tiếp tục tại ô 3 phách 1. Shift+Space tạm dừng, Shift+Home về ô 1 phách 1.
| R05A | 6 lần khôi phục và 3 kiểm tra trang nghe, Chromium Headless Shell 160 của Playwright cho trang file cục bộ |
| R06B Admin | 27/27 ở lượt hai |

R06B dòng 551 (c) lượt đầu so sánh CSS khi Piano Academy chưa có h1, h2, p và các điều khiển. Đo riêng thấy h1 xuất hiện sau 3.946 ms trong khi dòng 214 chờ 1.500 ms. Tải trước các route trên Vite rồi chạy đủ so sánh cold/warm bằng nguyên script, không còn khác biệt.

## Kiểm tra trước phát hành

Diff b10d2b4..6a68f4d rỗng trên worker, db, drizzle, client/src/modules/arranger-studio/style-library/server và style-library/api.ts. Không migration. Giữ DB, ARRANGER_ASSETS, quyền truy cập custom, auth và role.

- JSON Factory mới từ Admin V22, thaikeyboard-style-library-backup v1. SHA-256 `5771ab4f6506098f583f6bbdfaa8b0fb074d4b3f877ab9efbecc67312c87984c`. Digest khớp `25f80bcf77f65173b56f2c0526cfdefd370889d956e49ecac6eab7276c3f73d6`. restoreBackup trên SQLite mới đã migrate, kiểm hash revision đã publish và toàn vẹn, 0 lỗi.
- So SQL trên dữ liệu Sites. style_audit có 20 ID khác nhau. INTERSECT khớp 19/19 ID JSON. Chỉ một dòng thừa do http.ts dòng 248–249 ghi sau khi xuất. Đúng backup.export, success, occurred_at trùng exportedAt đến mili giây (1797585449221), actor khớp ID chủ dự án và role admin.
- Snapshot riêng 12 bảng cùng dòng thừa có SHA-256 `b4a070ce6186929f6691b3d5f16881bf7263feb4c674ba93e347d0e396f513b8`. Tệp 0600 trong thư mục tạm 0700 ngoài Git và thư mục chia sẻ. Không bảo đảm giữ sau khi hủy máy.

### Rủi ro đã chấp nhận

Dùng ngoại lệ V22. Sites cắt 6 giá trị style_revisions (đã có bản Factory đầy đủ) và 8 payload style_versions. Snapshot chỉ đủ để khôi phục 11 trong 12 bảng ngoài Factory. Không xác nhận nội dung payload V23 từ việc so sánh các cột khác. Chủ dự án mở trực tiếp để nghiệm thu. R22/production vẫn bắt buộc backup toàn bộ D1 và thử restore thành công.

## Phát hành và kiểm tra live — PASS trong phạm vi đã duyệt

- [Arranger Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio) · [Admin Style Manager](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/admin/styles).
- Repo Sites riêng cập nhật fast-forward V22 `387cd10e24f59ae813b9b6a0593478c4b45f47de` → V23 `15e7d69b66924ac063249bddb72d21a3fe96dc0a`. 16 tệp client thay đổi. Toàn bộ Git tree client khớp 6a68f4d, giữ cấu hình Sites. Dùng quy trình Git và đóng gói V22. Tại checkout staging, build:sites và tsc đạt, test:sites 5/5.
- SHA-256 gói `2a1d20a112c2767fd3a7f079aaf2424d8a581a5dd1e44be4f2965ced4259aae1`. Sites content_hash `sha256:0ef171db92c1fc6e2f94d2aeee9920a0b5ab7526ecaf732de2e5584b9665f969`. Deployment `appgdep_6b25138b8594819191b6ca37423498ca` succeeded.
- GET ẩn danh /arranger-studio, /api/styles/personal và /api/styles/submissions đều trả 401. GET qua quyền kiểm chứng Sites cho ArrangerStudioPage-BRhfkWQY.js trả 200, có Metronome và Shift+Space.
- Số dòng các bảng D1 trước và sau như nhau. Đối chiếu toàn bộ các cột ở style_personal, style_limits, style_stars và style_submissions. Đối chiếu id, rev, origin_id, origin_rev, category, summary, created trên 8/8 dòng style_versions. Không có khác biệt. SHA-256 bản so sánh chuẩn hóa gồm số dòng 18 bảng và các trường R20 nêu trên cùng là `9be6d830e014c37147142eb19026efeb55768361c74cc733077db0ec56cc5760`.

| Bảng | Trước | Sau |
|---|---:|---:|
| admin_audit | 1 | 1 |
| data_updates | 1 | 1 |
| leaderboard_cache | 1 | 1 |
| member_profiles | 2 | 2 |
| practice_sessions | 0 | 0 |
| scored_sessions | 0 | 0 |
| style_audit | 20 | 20 |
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

Đã kiểm lại GitHub main và production V42 ở `8d960db691aee07c9efff226f468ee6bff9ceb9b`. Không merge, không force push, không rollback. Không ghi R2 hay kiểm kê lại từng object. Chưa kiểm đăng nhập tài khoản thật trên V23.
