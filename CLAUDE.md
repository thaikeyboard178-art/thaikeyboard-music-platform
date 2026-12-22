# CLAUDE.md — THAIKEYBOARD Music Platform (Module 5 — Arranger Studio)

## Phạm vi
Chỉ làm Module 5 (`client/src/modules/arranger-studio/`, `docs/arranger-studio/`). Không sửa Module 1–4, Piano Academy, auth, DB, shared, router, build/deploy khi chưa được chủ dự án phê duyệt. Không đưa 401 sample của Core Sound Library vào Git.

**Ngoại lệ đã duyệt cho R04 (chỉ bốn hạng mục, không mở rộng):** route Style Library trong `worker/index.js` (3 dòng), module Worker riêng `worker/styles.js`, migration `drizzle/0006_style_library.sql` (+ journal, snapshot) và các bảng `style_*` trong `db/schema.ts`. Không đổi xác thực/phân quyền, Admin Dashboard, chấm điểm, DB của module khác, hosting, binding hay bí mật production. Mọi thay đổi hạ tầng dùng chung khác cần duyệt riêng. Không áp migration lên D1 production.

**Các ngoại lệ đã duyệt sau đó (mỗi mục chỉ đúng phạm vi ghi ở đây, không cấp quyền mở rộng):**
- R06B: `AdminPage.tsx`, `adminData.ts`, `AdminPage.test.tsx`.
- R08: `App.tsx` thêm route `/arranger-studio`, `Home.tsx` banner.
- R11: `package.json`/lock thêm `@breezystack/lamejs`.
- R20: API Module 5 (Personal Styles), `db/schema.ts`, migration add-only `drizzle/0007_personal_styles.sql` + metadata. Không đổi auth/role/Worker entry point chung.
- R20B: không có ngoại lệ mới (chỉ mã Module 5, công cụ và tài liệu).

## Quyết định dữ liệu của chủ dự án (R20B, 17/12/2026)
- Máy ở lớp dùng chung → Project và bản thu cục bộ tách theo tài khoản; dữ liệu cũ chưa gắn tài khoản chỉ được người dùng tự chép, không tự gán chủ, không xóa.
- Nội dung của học viên để học viên dùng: Admin không tải được Personal Style của học viên. Backup trên web Admin chỉ là kho Factory; bản sao lưu toàn hệ thống chỉ qua công cụ vận hành `tools/style-full-backup.mjs`.
- Yêu cầu "bản thu audio phải được Admin xem xét" đã ghi nhận, chưa có đặc tả, chưa làm.
- Xem `docs/arranger-studio/MT-05V2-R20B.md`.

## Nhánh
Phát triển trên `mt-05v2-arranger-studio` (hoặc worktree của nó). Không sửa trực tiếp `main`, không merge `main`, không deploy production khi chưa được yêu cầu.

## Post-Implementation Audit (bắt buộc sau mỗi nhiệm vụ có thay đổi mã nguồn)
1. Kiểm thử và kiểm toán toàn bộ phạm vi thay đổi (TypeScript, build, test Arranger, Python, full regression, Sites smoke, Chromium khi liên quan). Ghi riêng lượt đầu và retry.
2. Tạo file độc lập `[TASK-ID]-AUDIT.md`.
3. Audit gồm: kết quả kiểm thử, file thay đổi, bằng chứng nghiệm thu, lỗi, giới hạn, quyết định thiết kế, ảnh hưởng regression.
4. Lưu Audit tại `docs/arranger-studio/audits/` (không chỉ ở `/tmp/` hay scratchpad).
5. Commit và push mã nguồn, Audit và `PROJECT_STATUS.md` lên development branch; xác minh commit có trên remote.
6. Bàn giao link GitHub, file Audit tải xuống được, bản nghe/ảnh kiểm chứng nếu có.
7. Dừng chờ chủ dự án nghiệm thu. Không tự bắt đầu nhiệm vụ kế tiếp.

## Tệp đóng gói
Bundle, ZIP, log và bản nghe phải được tạo ngoài working tree (ví dụ scratchpad). Trước `git add` luôn xem `git status`; không dùng `git add -A` khi có tệp lạ. Không đưa tệp nhị phân lớn vào Git khi chưa được duyệt.

## Kiểm thử baseline (hiện hành, sau R20O)
- **Vitest:** Module 5 = **747 pass + 3 bỏ qua**; toàn bộ = **2.344 pass + 3 bỏ qua**. Python 12. Sites smoke (`pnpm test:sites`) 5. `tsc --noEmit` sạch.
- **Chromium, thuộc baseline** (số bước PASS; mỗi script là một lượt chạy trọn vẹn):
  - Studio / workspace: `check-r07-studio` 30 · `check-r08-integration` 10 · `check-r13-simple` 17 · `check-r17-ui` 14 · `check-r17b-ux` 14 · `check-r17c-defaults` 9 · `check-r17d-ux` 25 · `check-r18b-workflow` 22.
  - R20M–O: `check-r20m-harmony`, `check-r20m1-long`, `check-r20n-ui`, `check-r20n1-transport`, `check-r20o-toolbar` (8 cặp ngôn ngữ và kích thước).
  - Thu âm nhiều track (thiết bị MIDI/micro **giả lập**, chưa thử phần cứng): `check-r18-multitrack` **38**, và bản `ARRANGER_TEST_PERSONAL=1` **39**.
  - Lưu trữ R20B: `check-r20b-storage` 5 · `check-r20b-studio` 7.
  - AI / Style Editor: `check-r16-ai` 10 · `check-r16d-editor` 12 · `check-r16e-lab-editor` 11 · `check-r16f-midi-editor` 29.
  - Style Manager / kho / Admin: `check-style-manager` 32 · `check-config-restore` 12 · `check-r06-workflow` 26 · `check-r06b-admin` 27 · `check-style-server` 23 · `check-style-recovery` 14 · `check-style-isolation` 1 · `check-audition-lab` 7 · `check-core-sound` / live24 (130 preset) · `check-r05a-mix`.
- **Lịch sử, KHÔNG thuộc baseline:** `check-r09-midi`, `check-r10-audio`, `check-r11-mp3`, `check-r12-journey` điều khiển thiết kế cũ (REC MIDI / REC AUDIO, một take) đã bị R18 thay bằng `check-r18-multitrack`. Chạy không có `ARRANGER_RUN_HISTORICAL=1` thì in thông báo bỏ qua và thoát mã 0.
- **Môi trường chạy Chromium:** test bed Worker + D1 cần **Miniflare 3** (v4 không tương thích; `ARRANGER_MINIFLARE_DIR`). Phải chạy `pnpm build:sites` lại khi mã nguồn đổi, và dùng thư mục mẫu âm cục bộ khớp bản hiện hành (kể cả phần R18C), nếu không bước xuất bản Style báo "Âm sắc … đã đổi phiên bản". Máy 8 GB nên chạy Chromium với giới hạn old-space V8 1024 MiB (`--js-flags=--max-old-space-size=1024`), nếu không có thể gặp `Target crashed` do hết RAM.
- Không sửa test cũ chỉ để PASS; nếu một kỳ vọng cũ đang mã hóa lỗi hoặc thiết kế cũ thì nêu rõ trong Audit.
