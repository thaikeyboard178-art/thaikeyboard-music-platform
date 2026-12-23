# MT-05V2-R24 · Học viên sửa nốt trong Personal Style (Mức 1) — Audit

Nhánh `mt-05v2-arranger-studio`, xuất phát từ `595cd51` (V29). **Không deploy**, không merge main. Quyết định chủ dự án 23/12/2026 (Mức 1).

## 1. Luồng
1. Studio, Style Factory/chia sẻ: chỉ xem. Nút **Sửa thành Style của tôi** mở form Personal; lưu xong dự án chuyển sang Personal mới và mở chế độ sửa. Hết 5 chỗ hoặc quá 20 MiB: thông báo như trước.
2. Personal Style: công tắc **Sửa nốt**. Bật lên thì hiện thanh sửa của Admin (bỏ Track & Section và Khôi phục bản gốc) với nhãn "Đang chỉnh sửa pattern nguồn". Được: thêm, xóa, nhân đôi, dời (giờ/cao độ), đổi dài, velocity, quantize, chép/dán ô. Không có nút thêm/bớt track, đổi vai, đổi số ô, thêm/bớt Section, đổi nhịp.
3. Bản nháp nghe được ngay (Studio phát bản nháp). Bản nháp chỉ nằm trong bộ nhớ.
4. **Lưu phiên bản mới** gửi `POST /api/styles/personal/edit` (`action: update`) → revision mới; dự án trỏ revision mới. **Hủy thay đổi** về revision đã lưu.
5. Chỉ báo "Chưa lưu"; đổi Style, sang Simple, đóng/mở dự án, rời trang (beforeunload) đều hỏi xác nhận.
6. Simple: không có tính năng sửa.
7. Đang có bản chờ duyệt: vẫn sửa được; lưu tạo revision mới, ticket giữ revision cũ (chính sách C2). Hiện dòng "Bản đang chờ duyệt là phiên bản rN; thay đổi mới không tự gửi."
8. Bản AI variant đang bật thì tắt mới sửa được (lý do hiện ở tooltip loại A).

## 2. Server kiểm Mức 1 thế nào (`style-library/level-one.ts`, `server/personal.ts`)
- Học viên gửi **toàn bộ `style` đã sửa** (không gửi "danh sách thao tác") để server tự so với revision cha và chứng minh cấu trúc không đổi. Lý do: mọi quy tắc nằm ở một chỗ, không tin client.
- `applyLevelOne(base, edited)` từ chối (422, thông báo VI / EN): schema khác, đổi nhịp, đổi trường cấp trên khác, thêm/bớt/đổi thứ tự track, đổi vai, đổi bất kỳ trường track nào (kể cả nhạc cụ), đổi tập Section, đổi `patternBars`, đổi phần còn lại của Section, quá giới hạn sự kiện, nhạc cụ ngoài Core Sound Library, và mọi lỗi `validateStyle` (cao độ 0–127, velocity 1–127, duration > 0, trong độ dài pattern, kind, CASM). Kết quả = revision cha với phần nốt đã thay.
- Nhạc cụ/gain/pan/mute vẫn đi qua `tracks` của PersonalForm như cũ (không gửi = giữ bản cha); gửi cùng lúc `edited` và `variant` bị 422.
- Chỉ chủ sở hữu: học viên khác và Admin nhận 404 (Admin chỉ nghe được bản gửi duyệt đang chờ, như R22B).
- Giới hạn kích thước: chỉ route `personal/edit` nâng giới hạn thân yêu cầu lên **6 MiB** (document tối đa 4 MiB); các route khác giữ **256 KiB** (test: cùng thân 256 KiB+ vào `/personal` → 413). Tối đa **2000 sự kiện mỗi Section**. Giữ nguyên 50 revision, 20 MiB mỗi học viên, 60 lần ghi / 10 phút.
- Không migration, không bảng mới, không đụng `worker/*`, `db/schema`, `package.json`, auth/role.

## 3. Undo/Redo
Bật "Sửa nốt": nút Undo/Redo trên thanh Studio và Ctrl+Z / Ctrl+Y điều khiển lịch sử của bản nháp Style (`useStyleHistory`). Tắt sửa nốt: trở lại lịch sử Project như cũ. Hai lịch sử **tách rời**: khi đang sửa nốt thì không hoàn tác được thao tác Project. Lưu hoặc Hủy xóa lịch sử bản nháp.

## 4. Kết quả kiểm thử (lượt cuối trên mã cuối cùng; log ngoài Git trong `/tmp/claude-0/s/060944055288/scratchpad/`)
Lệnh Chromium: `ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=/opt/pw-browsers/chromium ARRANGER_MINIFLARE_DIR=… ARRANGER_CORE_SOUND_ASSETS=… node …/tools/<check>.mjs <outdir>` qua `r24/batch.sh` (log `r24/b-<lượt>-<check>.log`, tóm tắt `r24/batch-<lượt>.txt`).

| Hạng mục | Kết quả | Log |
|---|---|---|
| `tsc --noEmit` | exit 0 | `r17b/regress-r24c/tsc.log` |
| Vitest Module 5 | **777 pass + 3 bỏ qua** (73 tệp) | `regress-r24c/vitest-arranger.log` |
| Vitest toàn bộ | **2.374 pass + 3 bỏ qua** (215 tệp) | `regress-r24c/vitest-full.log` |
| Python (4 tệp) | exit 0 | `regress-r24c/python.log` |
| `build:sites`, `test:sites` | exit 0; Sites 5/5 | `regress-r24c/` |
| Server R24 (`r24-personal-edit.test.ts`) | 10/10 | trong Vitest |
| Client R24 (`r24.test.tsx`) | 8/8 | trong Vitest |
| **`check-r24-personal-edit` (Chromium)** | **22 PASS, exit 0** | `r24/final2.log` |
| r07-studio 30 · r08 10 · r13 17 · r17-ui 14 · r17b 14 | khớp baseline | `batch-g1.txt` |
| r17c 9 · r17d 25 · r18b 22 · r20n-ui 12 · r20n1 2 · r20o 9 | khớp baseline | `batch-g2.txt` |
| r22b 5 · r22c-layout (Chromium) · r20b-storage 5 · r20b-studio 7 · r16-ai 10 | exit 0 | `batch-g3.txt` |
| r20m 11 · r20m1 5 | exit 0 | `r17b/r24-r20m-g.log`, `r24-r20m1-g.log` |
| r18-multitrack **38**; bản `ARRANGER_TEST_PERSONAL=1` **39** | exit 0 | `batch-g4.txt`, `batch-g5p.txt` |
| r16d-editor 12 · r16e-lab-editor 11 · r16f-midi-editor 29 (cần Lab dev server cổng 4186) | exit 0 | `batch-f7.txt` |
| style-manager, config-restore, r06-workflow, r06b-admin, style-server, style-recovery, style-isolation | exit 0 | `regress-r24d/`, `regress-r24e/` |

### Lượt thất bại và thử lại (trung thực)
- **Lượt đầu `ARRANGER_TEST_PERSONAL=1` (`b-r6p`) lỗi:** `check-personal.mjs` không thấy dòng Style trong thư viện sau "Save as My Style…". Nguyên nhân thật là lỗi của tôi: mọi lần lưu từ menu đều nhảy vào chế độ sửa. Sửa: chỉ nút "Sửa thành Style của tôi" mới mở chế độ sửa (`editAfterCreate`), menu giữ hành vi cũ. Chạy lại `b-r7p` = 39 PASS, rồi chạy lại toàn bộ.
- **Lượt `f6` (r16d/r16e/r16f) lỗi:** nút "Phát Main A trong Style Editor" mất hậu tố "trong Style Editor" do tôi bọc `tr(...)`. Đây là lỗi của tôi trong Style Editor dùng chung, không đổi test. Sửa mã + thêm cặp từ điển; chạy lại `f7` = 12/11/29. Trước đó `f4/f5` lỗi vì **không bật Lab dev server (cổng 4186)** — lỗi cách chạy, không phải lỗi mã.
- `b-r6` (multitrack thường) in "ALL 38 CHECKS PASSED" nhưng trả mã 124 do tiến trình không thoát trong 330 s; các lượt cuối `g4` thoát mã 0.
- Các lượt trước hai sửa lỗi trên không được tính; lượt cuối (nhóm `g*`, `f7`, `final2`, `regress-r24c/d/e`) chạy trên mã cuối.
- Các lượt lặp lại c1–c19 của script R24 là gỡ lỗi script mới trong lúc viết, đã ghi nhận ở lịch sử, không tính.

## 5. WebKit — **chưa chạy được**
Container này không có WebKit (`/opt/pw-browsers/webkit-*` không tồn tại) và `playwright install webkit` bị chặn mạng (403 tới `cdn.playwright.dev`, log `r24/webkit-install.log`). Script `check-r24-personal-edit.mjs` hỗ trợ `R22C_WEBKIT=1` nhưng **chưa có kết quả WebKit**. Codex cần chạy: `R22C_WEBKIT=1 node …/check-r24-personal-edit.mjs <outdir>`.

## 6. Giới hạn còn lại / điểm để Codex kiểm
- Nốt vẽ mới bằng chuột trên hàng trống có thể nằm ngoài những gì quy tắc CASM tạo ra nên không nghe được; **Nhân đôi** nốt có sẵn luôn nghe được. Client chỉ chặn track hoàn toàn không phát; server chặn phạm vi sai.
- Bản AI variant và sửa nốt loại trừ nhau.
- Bản nháp mất khi tải lại trang (đã có hỏi xác nhận); không lưu nháp ở máy.
- Màn hình EN của Style Editor đã dịch phần khung, thanh trạng thái, gợi ý và aria; tên nhạc cụ trống (Hi-hat đóng…) và một số câu chi tiết trong Inspector có thể còn tiếng Việt (script chỉ ghi nhận, bỏ qua tên âm).
- Cần kiểm: (a) WebKit; (b) thử học viên A sửa → học viên B (404); (c) Admin không đọc được Personal ngoài bản chờ duyệt; (d) lưu ở bản có ticket chờ; (e) bố cục 667×375 và 1920×1080 trên thiết bị thật.

## 7. Tệp thay đổi
Mới: `style-library/level-one.ts`, `style-library/server/r24-personal-edit.test.ts`, `studio/personal-edit.tsx`, `studio/r24.test.tsx`, `style-editor/words.ts`, `tools/check-r24-personal-edit.mjs`, tài liệu này.
Sửa: `style-library/server/personal.ts`; `style-editor/{StyleEditor,EditPanels,edit-context,PatternView,PianoRollView,ArrangementView,parts}`; `studio/{ArrangerStudio,workstation,StudioLibrary,PersonalForm,i18n-dictionary,i18n-guide,studio.css}`; `CLAUDE.md`; `PROJECT_STATUS.md`.
