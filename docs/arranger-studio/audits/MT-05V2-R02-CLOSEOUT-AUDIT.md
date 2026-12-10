# MT-05V2.R02 — Closeout Audit

Nền: `712834de6900a115ac048e913048b1192c80d73d` (R02 được chấp thuận có điều kiện). Branch `mt-05v2-arranger-studio`. Không rewrite history, không đổi Sound Library, không merge `main`, không deploy, chưa bắt đầu R03.

## 1. Bundle nằm trong repository
- **Phát hiện:** `r02-full-branch.bundle` (20.625.894 byte) bị commit nhầm trong `712834d`. Nguyên nhân: lệnh `git bundle create` chạy từ thư mục repo thay vì thư mục gói, rồi `git add -A` gom vào. Tệp **không có** trong `MT-05V2-R02-DELIVERY.zip` đã gửi trước đó (gói chỉ có `r02-e63d0c2.bundle`).
- **Sao lưu trước khi gỡ:** trích đúng blob từ Git (`git show 712834d:r02-full-branch.bundle`). SHA-256 bản trích = SHA-256 tệp trong working tree = `0c293e4b8a0185c02aad11e0598f0c16c67c4e485ba48ae2277764c199386853`. `git bundle verify` báo "complete history", head `a478b83`. Bản này nằm trong gói `MT-05V2-R02-CLOSEOUT-DELIVERY.zip`, kèm bundle mới tạo ngoài working tree.
- **Gỡ:** `git rm` ở commit closeout (tệp biến mất khỏi working tree). Blob vẫn nằm trong lịch sử `712834d` (không rewrite, repo giữ thêm ~20 MB lịch sử). `CLAUDE.md` bổ sung quy tắc: gói/bundle tạo ngoài working tree, không `git add -A` bừa.

## 2. ZIP Core Sound Library
`MT-05V2.03D-Core-Sound-Library.zip` (21 MB: 401 sample, `sample-pack.json`, `SHA256SUMS.txt`, `CREDITS.md`, fixtures) được gửi thành tệp tải về riêng cùng `SHA256-ZIP.txt`. SHA-256 ZIP `88e8b78799c6f6289697a5e9166a668718d27e2c9650ee97067bbb87500bc5d6`. Đã kiểm lại 410/410 dòng `SHA256SUMS.txt` OK ở R01 và R02 (không đổi). Không đưa vào Git. Kho lưu dài hạn do chủ dự án chọn.

## 3. Khôi phục cấu hình v1: lỗi và sửa
- **Lỗi thật (tìm thấy khi rà R02):** `restoreStyle` gọi `resetPlay`, `setMapping`, `setTrackEdits`, `setKitEdits`, `setMasterGainDb`… **rồi mới** chuyển đổi/kiểm tra hợp âm. Cấu hình bị từ chối giữa chừng để lại trạng thái đã đổi một phần. Cũng chưa kiểm marker section tồn tại, meter thống nhất, track hợp lệ, ký hiệu hợp âm.
- **Sửa (`style-import-lab/configuration-restore.ts`, hàm thuần `planStyleRestore`):** kiểm toàn bộ trước, chỉ trả kế hoạch: SHA khớp nguồn; mọi marker section tồn tại trong nguồn; mọi section map cùng meter; mọi track ID thuộc Style; với v1 có `@` thì cần meter, chuyển đổi nếu mẫu số ≠ 4; mọi văn bản hợp âm (v1 sau chuyển đổi, v2) đọc được theo `barTicks`/`unitTicks` của meter và mọi ký hiệu qua `parseChord`. `restoreStyle` chỉ áp state sau khi hàm trả về. Lỗi → thông báo `role=alert`, state giữ nguyên.
- **Quyết định thiết kế:** (a) chặt hơn trước: marker/track/ký hiệu hợp âm sai bị từ chối ngay khi nạp thay vì lỗi lúc phát; (b) v2 không có section map thì không thể kiểm vị trí `@n` theo meter nên chỉ áp dụng nguyên văn (giới hạn).

## 4. Fixture 6/8 và kiểm chứng Chromium
- Fixture nguyên bản `style-lab/fixtures/lab-original-harbor-swing-6-8.sty` (1.108 byte, SFF2, 6/8, 96 BPM, 1920 PPQ, 3 track, 4 section), sinh bởi `tools/make-compound-meter-fixture.py`, test `test_compound_meter_fixture.py` (tái tạo từng byte, meter 6/8, 2/2/1/1 ô). Tải bằng nút tải file + ô xác nhận quyền (không thêm nút fixture, không đổi vite/package).
- Script `tools/check-config-restore.mjs` (Chromium 158, dev Lab) chạy **12 ca, tất cả đạt**:
  - 8 ca bị từ chối và state giữ nguyên (assert hợp âm + mọi `select` section trước = sau): v1 `G@4` không khớp 6/8; marker không tồn tại; v1 `@n` không có section map; SHA sai; v2 `@7`; v2 `@0`; track lạ; `schemaVersion` 3.
  - 3 ca hợp lệ: v1 `C, G@3 | Am, F@2` → `C, G@5 | Am, F@3` (mapping cũ bị thay bằng mapping trong tệp), v2 `C, G@4 | Am, F@6` giữ nguyên, v1 không có `@` giữ nguyên.
  - 1 ca phát: phát Main A với văn bản đã chuyển đổi; hợp âm G hiển thị lần đầu tại "Vị trí 5" (tick 1920 của 480 tick/vị trí), không hiển thị G ở vị trí 1–4.
- **Chứng minh test bắt được lỗi:** chạy cùng script trên `StyleImportLab.tsx` bản HEAD (trước sửa) thất bại ở ca đầu: `v1 legacy @4 does not fit 6/8: state changed after a rejected configuration` (`restore-baseline-fail.log`). Sau sửa đạt 12/12.
- Bằng chứng: `evidence/config-restore-report.json`, `evidence/config-restore.png`.

## 5. Kết quả kiểm thử (lượt đầu, không retry nào được dùng)
| Hạng mục | R02 | Closeout |
|---|---|---|
| TypeScript | PASS | PASS |
| Build app, Sites, Lab | PASS | PASS |
| Arranger Studio (Vitest) | 129 | **139/139** (+10 `configuration-restore.test.ts`) |
| Python | 11 | **12/12** (+1 fixture 6/8) |
| Full regression | 1721 | **1731/1731**, 156 file |
| Sites smoke | 5/5 | **5/5** |
| Chromium restore 6/8 | — | **12/12** |
| Chromium 24 preset live | 24/24 | **24/24** |
| Chromium check-core-sound | 24/24, 0 miss | 24/24 render |

Một lượt vitest giữa chừng có 1 fail do kỳ vọng sai trong test mới của tôi (`v2 unknown chord`: `readProgressionText` không kiểm ký hiệu). Đã sửa bằng cách thêm kiểm `parseChord` vào `planStyleRestore`, không nới test. Số liệu trên là lượt sau sửa.

## 6. File thay đổi
Mới: `style-import-lab/configuration-restore.ts`, `configuration-restore.test.ts`, `tools/make-compound-meter-fixture.py`, `tools/test_compound_meter_fixture.py`, `tools/check-config-restore.mjs`, `style-lab/fixtures/lab-original-harbor-swing-6-8.sty`, `audits/evidence/*`, tệp audit này. Sửa: `style-import-lab/StyleImportLab.tsx` (`restoreStyle`), `style-lab/fixtures/README.md`, `CLAUDE.md`, `PROJECT_STATUS.md`. Gỡ: `r02-full-branch.bundle`. Không đổi engine, CASM, parser, sampler, scheduler, mixer, Sound Library, Module 1–4.

## 7. Ảnh hưởng regression và giới hạn
- Hành vi nạp cấu hình hợp lệ không đổi. Cấu hình có marker/track/ký hiệu sai nay bị từ chối sớm.
- Chưa kiểm: thiết bị thật, Safari. Fixture 6/8 chỉ có một meter; ca "meter khác nhau" được kiểm bằng unit test, không bằng Chromium.
- Lịch sử Git vẫn chứa blob bundle 20,6 MB (không rewrite theo yêu cầu).
- Chưa thẩm âm bằng tai (không thuộc closeout).
