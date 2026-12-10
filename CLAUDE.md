# CLAUDE.md — THAIKEYBOARD Music Platform (Module 5 — Arranger Studio)

## Phạm vi
Chỉ làm Module 5 (`client/src/modules/arranger-studio/`, `docs/arranger-studio/`). Không sửa Module 1–4, Piano Academy, auth, DB, shared, router, build/deploy khi chưa được chủ dự án phê duyệt. Không đưa 401 sample của Core Sound Library vào Git.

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

## Kiểm thử baseline (checkpoint R03)
Arranger Studio 166, Python 12, full regression 1758, Sites smoke 5, Chromium config-restore 12, Chromium Style Manager 32. Không sửa test cũ chỉ để PASS; nếu một kỳ vọng cũ đang mã hóa lỗi thì nêu rõ trong Audit.
