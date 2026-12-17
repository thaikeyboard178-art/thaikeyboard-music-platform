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

## Kiểm thử baseline (checkpoint R16B; R16C thêm DNA; R16D thêm Style Editor; R16F thêm sửa MIDI, R17 thêm giao diện Workstation, R17B thêm menu/Tooltip/UX (`tools/check-r17b-ux.mjs` 13), R17C thêm cấu hình mặc định (`tools/check-r17c-defaults.mjs` 9), R17D thêm Timeline kéo thả / Load Style / header (`tools/check-r17d-ux.mjs` 24), R18 thu âm nhiều track (`tools/check-r18-multitrack.mjs` 24), Arranger 613 (+3 bỏ qua), full 2210 (+3 bỏ qua)) R18B thêm `tools/check-r18b-workflow.mjs` (19).
Arranger Studio 534 (+3 bỏ qua), Chromium UI Workstation (`tools/check-r17-ui.mjs`) 14, Chromium MIDI Style Editor (`tools/check-r16f-midi-editor.mjs`), Chromium Style Editor (`tools/check-r16d-editor.mjs`) 12, Chromium Style Editor trong Import Lab (`tools/check-r16e-lab-editor.mjs`), Python 12, full regression 2131 (+3 bỏ qua), Chromium AI Style Generator (`tools/check-r16-ai.mjs`, dev tích hợp + Worker + D1) 10, Chromium Audition Lab (`tools/check-audition-lab.mjs`) 7, Sites smoke 5, Chromium config-restore 12, Chromium Style Manager 32, Chromium workflow R06 (`tools/check-r06-workflow.mjs`, Worker + D1, hai trình duyệt) 26, Chromium Admin Dashboard tích hợp (`tools/check-r06b-admin.mjs`, dev tích hợp + Worker + D1) 27, Chromium User Arranger Studio (`tools/check-r07-studio.mjs`, dev tích hợp + Worker + D1, hai trình duyệt) 30, Chromium tích hợp ứng dụng chính (`tools/check-r08-integration.mjs`, route `/arranger-studio`, banner Trang chủ, bản dựng) 10, Chromium ghi MIDI biểu diễn (`tools/check-r09-midi.mjs`, đàn MIDI thử qua Web MIDI, dev tích hợp + Worker + D1) 12, Chromium thu âm micro (`tools/check-r10-audio.mjs`, micro giả của Chromium, IndexedDB, dev tích hợp + Worker + D1) 12, Chromium xuất MP3 (`tools/check-r11-mp3.mjs`, giải mã và so với WAV, dev tích hợp + Worker + D1) 8, Chromium hành trình trọn vẹn Module 5 (`tools/check-r12-journey.mjs`, Trang chủ → Studio → MIDI + thu âm + mixer + lưu + xuất, điện thoại, bản dựng) 10, Chromium 126 preset 126 (Core Sound + live24), nghiệm thu hai trình duyệt trên Worker + D1 (`tools/check-style-server.mjs`) 23, kiểm tra sao lưu/khôi phục (`tools/check-style-recovery.mjs`) 14, cô lập Draft/Revision trên IndexedDB (`tools/check-style-isolation.mjs`) 1. Không sửa test cũ chỉ để PASS; nếu một kỳ vọng cũ đang mã hóa lỗi thì nêu rõ trong Audit.
