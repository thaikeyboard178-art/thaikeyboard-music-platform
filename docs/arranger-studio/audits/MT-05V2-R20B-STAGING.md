# MT-05V2-R20B · Staging V21 · 17/12/2026

Reviewer duyệt phát hành staging theo Audit và Verify R20B. Đang chờ nghiệm thu với tài khoản thật.

## Phát hành

- GitHub mt-05v2-arranger-studio tại `d75d267079e1ae8ab4feb5b06067506b0b088463`. Mã R20B ở `2bd9e5b`, các thay đổi sau đó chỉ là tài liệu. Diff từ 2d8a833 trên drizzle, db, worker rỗng.
- Repo riêng Sites Module 5 cập nhật fast-forward từ V20 `9e1061529ed23171307b233ed2c241dc2b56ee64` tới `232d1ec12e437028a44383f7175e1d493c885afa`, 27 tệp client khớp mã nguồn. Không đổi manifest, Worker hoặc migration. Không ghi R2, không đổi Sound Library, auth, role hay đối tượng truy cập.
- pnpm 10.18.0. `pnpm exec tsc --noEmit` PASS, `pnpm build:sites` PASS (cảnh báo script config và kích thước chunk), `pnpm test:sites` 5/5 PASS.
- SHA-256 tar.gz gửi đi `a9278d7e378a4a83b23e27f44d27c972cd8eac9e9efdfe1d8db9e55cb816818e`. Sites trả content_hash `sha256:c2c1cc1e1a0625271b7375e524df29d59771c03eac23e2bca83df7a0e3cba70f`.
- Sites xác nhận V21 đúng SHA staging, deployment `appgdep_6b238c00667881919bb1ce49efb49433` succeeded. [Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio) · [Admin](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/admin/styles).

## Backup và đối chiếu SQL

Bản JSON Admin V20 và snapshot lưu riêng trong thư mục tạm giới hạn quyền trên máy vận hành (0700, tệp 0600), ngoài Git và thư mục chia sẻ. Không cam kết lưu lâu dài khi môi trường bị hủy. Không có SQLite xuất từ D1 thật.

- Factory thaikeyboard-style-library-backup v1, SHA-256 `02fab8d7324a550d583847949c0ced59c7df399bce02662171056c5454a07eb6`. Digest khớp `c5ee220c3c87b0fd79140327f657886b3459141b0e84b5f7cc038198c275bd01`. restoreBackup vào SQLite trống đã migrate cục bộ, hash revision gồm hai bản published đạt, checkIntegrity trả 0 lỗi.
- SQL SQLite trên các hàng D1 đọc qua Sites. COUNT và COUNT(DISTINCT id) cùng là 14. INTERSECT theo id khớp đủ 13/13 ID trong JSON. NOT IN trả đúng một dòng. JOIN member_profiles với actor và lọc theo ID chủ dự án đã cung cấp, role admin, action backup.export, outcome success, occurred_at = exportedAt = 1797490989168 ms UTC trả đúng 1 dòng.
- Backup Factory không bao gồm dòng audit backup.export của chính lần tải đó (http.ts:248–249 ghi audit sau khi tạo file). Đây là hành vi thiết kế, không phải mất dữ liệu; đối chiếu backup với D1 luôn trừ đúng dòng này.
- Snapshot JSON 12 bảng còn lại và dòng audit bổ sung, SHA-256 `a7f1535309be3920414ebec950e8e4c96ec8df835a2ba761c9502bdc85c27c6e`. Đối chiếu trước/sau bằng cmp trên cả dữ liệu Sites trả về và bản snapshot tách riêng đều trùng từng byte.

| Bảng D1 | Trước | Sau | Nguồn sao lưu |
|---|---:|---:|---|
| style_catalog_meta | 1 | 1 | Factory |
| style_categories | 9 | 9 | Factory |
| styles | 3 | 3 | Factory |
| style_revisions | 5 | 5 | Factory đầy đủ |
| style_sound_refs | 27 | 27 | Factory |
| style_audit | 14 | 14 | Factory 13 + snapshot 1 |
| style_limits | 0 | 0 | Đầy đủ |
| style_personal | 0 | 0 | Đầy đủ |
| style_versions | 0 | 0 | Đầy đủ |
| style_stars | 0 | 0 | Đầy đủ |
| style_submissions | 0 | 0 | Đầy đủ |
| admin_audit | 1 | 1 | Đầy đủ |
| data_updates | 1 | 1 | Đầy đủ |
| leaderboard_cache | 1 | 1 | Đầy đủ |
| member_profiles | 2 | 2 | Đầy đủ |
| practice_sessions | 0 | 0 | Đầy đủ |
| scored_sessions | 0 | 0 | Đầy đủ |
| style_guard | 0 | 0 | Đầy đủ |

Không có giá trị bị cắt trong 12 bảng. SQL lấy id, rev, length(payload) từ style_versions trả tập rỗng cả hai lần. Không có owner, ticket hoặc cột bị cắt cần đối chiếu trong nhóm này.

## Kiểm tra live và giới hạn

- GET không đăng nhập trả 401 cho cả /arranger-studio, /api/styles/personal và /api/styles/submissions.
- Bundle cũng được bảo vệ. Đọc bằng quyền Sites hiện có, không tạo hay xoay token. ArrangerStudioPage-CFQQqTP3.js HTTP 200 chứa “Older projects on this device”. StyleManager-Dn5fJ15W.js HTTP 200 chứa “Tải bản sao lưu kho Factory”.
- Production V42 và GitHub main cùng ở 8d960db691aee07c9efff226f468ee6bff9ceb9b. Không merge hoặc deploy production. Không kiểm kê từng object R2. Chưa kiểm đăng nhập thật, MIDI và microphone vật lý.

## Rủi ro đã chấp nhận

- Sites cắt giá trị ở cả 5 dòng style_revisions. Không thể dựa riêng vào dữ liệu Sites trả về để khôi phục bảng đó hoặc đo trực tiếp độ dài đầy đủ qua SQL trên D1. Đã khôi phục thử từ JSON Factory. Không có bảng nào chỉ còn dấu vân tay theo phương án kết hợp. Chưa thử khôi phục toàn bộ D1.
- Reviewer chấp nhận vì R20B không ghi D1 khi triển khai và dữ liệu R20 trên staging là dữ liệu thử.
- **Điều kiện cứng cho R22/production** là có cơ chế backup và restore thử thành công toàn bộ D1 (export D1, Time Travel hoặc quyền tương đương). Thiếu điều kiện này thì không phát hành production.
- Không tự rollback về V20 vì IndexedDB bản thu đã lên v2 có thể gây VersionError khi mã cũ mở v1. Nếu có lỗi nặng, dừng và chờ reviewer quyết định sửa tiến.
