# MT-05V2-R20B — Data Safety · Audit

**Nền:** `mt-05v2-arranger-studio` @ `2d8a833` (R20, staging Sites V20). **Đặc tả:** [MT-05V2-R20B.md](../MT-05V2-R20B.md). **Người thực hiện:** Claude, 17/12/2026.
**Không deploy, không migration, không đổi auth/role, không đụng Module 1–4/Piano Academy, production V42 và `main` giữ nguyên.**

## Nguồn phát hiện

Audit User & Admin R20 (độc lập, 17/12) nêu 01–06. Claude đối chiếu từng mục với mã nguồn tại `2d8a833` (đều đúng) và tìm thêm 03b: danh sách project hỏng bị đọc thành rỗng, Save ghi đè danh sách còn một project, rồi bước dọn bản thu coi bản thu của các project "biến mất" là rác.

## Thay đổi

| ID | Thay đổi | File |
|---|---|---|
| 03 / 03b | Danh sách project là cache, luôn đối chiếu với nội dung thật (bỏ mục không có nội dung, thêm lại nội dung bị mất khỏi danh sách: danh sách hỏng, tab khác ghi đè). Save ghi nội dung rồi danh sách; lỗi ở danh sách thì khôi phục nội dung cũ để thông báo "CHƯA được lưu" là đúng; không khôi phục được thì báo đúng là nội dung đã ghi. `referencedAssets()` báo `complete=false` khi có project không đọc được. | `studio/project-storage.ts` |
| 01 | Dọn bản thu: (a) không dọn gì khi có project đã lưu không đọc được; (b) mỗi tab đăng ký bản thu đang giữ (project trên màn hình, Undo/Redo, clipboard) vào localStorage, làm mới mỗi 60 s, hết hiệu lực sau 10 phút, xóa khi đóng tab; (c) bản thu mới hơn 24 giờ hoặc chưa rõ tuổi không bị xóa (bản thu cũ chưa có mốc được gắn mốc lần đầu thấy). IndexedDB lên version 2, thêm store `meta` (thời điểm ghi), không di chuyển hay xóa dữ liệu version 1. | `studio/take-storage.ts`, `studio/take-registry.ts` (mới), `studio/ArrangerStudio.tsx` |
| 04 | Project và bản thu cục bộ tách theo tài khoản: khóa `thaikeyboard.arranger-studio.a.<ns>.…`, IndexedDB `thaikeyboard-arranger-takes.a.<ns>`; `ns` = FNV-1a 64-bit của `SessionDto.account` (không lộ email trong khóa, không phải hàm băm bảo mật). Dữ liệu trước R20B giữ nguyên khóa cũ, hiện ở mục **Older projects on this device / Dự án cũ trên máy này** trong Open Project; **Copy to my projects** chép kèm bản thu, bản gốc giữ nguyên, không tự gán chủ, không xóa. Không có `account` (test, dev) → dùng kho cũ như trước. | `studio/project-storage.ts`, `studio/ArrangerStudio.tsx`, `studio/ArrangerStudioPage.tsx`, `studio/studio.css`, `studio/i18n-dictionary.ts`, `studio/i18n-guide.ts` |
| 02 | Backup v1 (Factory) giữ nguyên định dạng; nút Admin đổi nhãn "Tải bản sao lưu kho Factory (JSON, không gồm Personal Style)", tooltip và thông báo nói rõ phạm vi. Thêm `exportFullBackup` / `restoreFullBackup` (11 bảng, digest, kiểm tra hash tài liệu Factory, chỉ khôi phục vào DB rỗng gồm cả 5 bảng R20), `checkPersonalIntegrity`, `fullFingerprint`. **Không có route HTTP** cho backup đầy đủ (quyết định của chủ dự án); dùng công cụ vận hành `tools/style-full-backup.mjs export/restore/verify` trên bản SQLite của D1. | `style-library/server/backup.ts`, `style-manager/StyleCatalogAdmin.tsx`, `ui/tips.ts`, `tools/style-full-backup.mjs` (mới) |
| 05 | `check-r16f-midi-editor.mjs` không khóa "126 preset" nữa: kiểm `giai điệu + trống = tổng` và tổng ≥ 126. Danh mục chính xác (130, ID không trùng) vẫn do `sound-library-r15.test.ts` khóa theo manifest. | `tools/check-r16f-midi-editor.mjs` |
| Công cụ Chromium | Cập nhật bộ đọc khóa lưu trữ cho thiết kế mới (yêu cầu thay đổi, không phải ép PASS): regex nhận cả khóa theo tài khoản; đọc IndexedDB theo tên theo tài khoản, không ép version 1; R18 multitrack: project R17 cũ giờ đi qua luồng "Copy to my projects" trước khi mở. | `tools/check-r09…r12, r16-ai, r17c, r17d, r18-multitrack, r18b-workflow, capture-guide-images` |
| Tài liệu | Đặc tả R20B, Audit này, `PROJECT_STATUS.md`, `CLAUDE.md` (bổ sung ngoại lệ R06B/R08/R11/R20 còn thiếu, quyết định dữ liệu R20B), User Guide (EN/VI) mục Save and Open. | `docs/…`, `CLAUDE.md` |

Test mới: `studio/r20b-storage.test.ts` (10), `style-library/server/r20b-backup.test.ts` (4), Chromium `tools/check-r20b-storage.mjs` (5), Chromium `tools/check-r20b-studio.mjs` (7).

## Kết quả kiểm thử

| Kiểm thử | Kết quả |
|---|---|
| TypeScript `tsc --noEmit` | PASS |
| Vitest Module 5 (1 worker, timeout 30 s) | Baseline 631 + 3 skip → R20B **641 + 3 skip**, 0 fail |
| Full regression (1 worker, timeout 30 s) | Lượt 1 và retry: **2.240 pass, 2 fail, 3 skip**. Hai ca fail là Piano Academy (`progress-integrity.test.tsx`, `treble-notes-lesson.test.tsx`), ngoài Module 5, không bị sửa; chạy riêng 14/14 PASS hai lần. **Baseline `2d8a833` trong cùng môi trường và cấu hình cũng fail đúng hai ca này (2.226 pass, 2 fail, 3 skip)** → có sẵn, không do R20B. Lưu ý: Audit R20 ghi 2.227 pass, 0 fail ở môi trường trước; ở máy này chưa có lượt full sạch. |
| Sites build `pnpm build:sites` | PASS (cảnh báo chunk size có sẵn) |
| Sites smoke `pnpm test:sites` | 5/5 PASS |
| Chromium `check-r20b-storage.mjs` (IndexedDB/localStorage thật, 2 tab) | 5/5 PASS: nâng DB v1→v2 giữ nguyên sample; hai tài khoản tách project và bản thu; tab B dọn khi tab A giữ bản thu chưa lưu → bản thu còn (tái hiện phát hiện 01 trên hai tab thật); đóng tab A → chỉ bản thu cũ không ai dùng bị dọn; danh sách hỏng được dựng lại, lỗi quota ở danh sách khôi phục nội dung và báo "CHƯA được lưu". |
| Chromium `check-r20b-studio.mjs` (dev tích hợp + Worker + D1 Miniflare, một hồ sơ trình duyệt dùng chung) | 7/7 PASS, 0 console error: Member lưu dưới namespace riêng; Open Project tách "Dự án cũ"; Copy giữ bản gốc; tài khoản thứ hai không thấy project của Member; quay lại Member thấy đủ 2 project của mình. Ảnh: `r20b-open-dialog-member.png`, `r20b-open-dialog-after-copy.png`, `r20b-teacher.png` (ngoài Git). |
| Công cụ backup đầy đủ (SQLite có dữ liệu R20 tạo qua API thật) | export → restore vào file mới (tự migrate) → verify: **fingerprint MATCH, integrity Factory OK · Personal OK**; restore vào file đã có bị từ chối. Đếm: 2 Style, 4 Personal, 8 phiên bản riêng, 4 favorites, 2 submission. |
| `check-r18-multitrack.mjs` | **Chưa chạy trọn.** Bước 1–4 PASS (Studio, Style, Chord Track, Section với kho theo tài khoản); dừng ở bước phát nhạc vì máy này thiếu 401 sample Core 03D (nhánh `arranger-sound-assets` chỉ có R15/R18C; 03D phải dựng lại từ nguồn ngoài mạng cho phép). Không tính là PASS. |
| 06 · Workflow MP3 | **Chưa chạy lại được** (cùng lý do thiếu sample: phát/xuất cần nạp sample). `mp3.test.ts` PASS trong bộ Module 5; chunk lamejs được build. Ghi nhận: lỗi 504 trong audit nguồn vẫn chưa được kiểm chứng lại. |
| Python importer | Không chạy (không đổi importer). |
| Chromium cũ khác (r09–r12, r16-ai, r16f, r17c, r17d, r18b, capture-guide) | Đã sửa bộ đọc khóa và kiểm cú pháp; **chưa chạy** ở môi trường này (cần đủ sample). |

## Giới hạn và rủi ro

- Namespace cục bộ **tách dữ liệu trong ứng dụng, không phải ranh giới bảo mật**: người dùng cùng máy, cùng trình duyệt có DevTools vẫn đọc được localStorage/IndexedDB. User Guide nói rõ và khuyên xuất project, đăng xuất khi rời máy.
- Dữ liệu trước R20B vẫn hiện cho mọi tài khoản trên máy đó (mục "Dự án cũ") cho đến khi được xóa thủ công; đây là hành vi đã duyệt (không tự gán chủ, không xóa). Module 5 chưa từng lên production nên dữ liệu cũ chỉ có trên trình duyệt đã dùng staging.
- Dọn bản thu giờ thận trọng hơn: bản thu không ai dùng sẽ ở lại tối thiểu 24 giờ; bản thu cũ chưa có mốc được giữ thêm 24 giờ từ lần đầu thấy. Đổi lại dung lượng được giải phóng chậm hơn.
- Bảng đăng ký liên tab dùng localStorage; nếu localStorage đầy, tab không đăng ký được và chỉ còn thời gian ân hạn bảo vệ.
- Backup đầy đủ chứa nội dung riêng của học viên: chỉ lưu cùng bản sao lưu DB của người vận hành, không đưa vào Git/thư mục chia sẻ. Công cụ làm việc trên bản SQLite của D1; cách lấy bản SQLite từ Sites/D1 thật tùy nền tảng và **chưa được thử trên staging**.
- Chưa có phiên đăng nhập thật trên staging; chưa thử phần cứng MIDI/micro; chưa deploy R20B lên staging.

## Rollback

Revert các commit R20B trên nhánh. IndexedDB đã lên version 2 trên trình duyệt nào từng mở R20B: mã R20 cũ mở DB version 1 sẽ gặp `VersionError` → nếu rollback sau khi đã deploy, cần giữ logic mở DB không ép version hoặc hướng dẫn người dùng. Hiện R20B **chưa deploy** nên chưa có rủi ro này.

## Yêu cầu mới ghi nhận, chưa làm

Chủ dự án: "bản thu audio phải được Admin xem xét". Bản thu hiện chỉ ở trên máy học viên; cần đặc tả riêng (upload có đồng ý, lưu trữ, quyền, dung lượng, retention).
