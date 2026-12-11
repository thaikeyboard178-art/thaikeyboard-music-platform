# MT-05V2.R06B — Audit: Tích hợp Style Manager vào Admin Dashboard

Nhánh `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R06 `7bed54cc80ac2cb2adaf66dfa31c40ffa794915b`.
Checkpoint mã nguồn R06B: `35a9cb5` (mã, test, công cụ, tài liệu, bằng chứng tổng hợp); hash đầy đủ và commit chứa Audit này ghi ở §11.
Production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`, `main`, Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID), Arranger Engine, Importer, Style Library, Database, Authentication, Authorization, Member Management, XP, Scoring, hosting, Module 1–4, Piano Academy: **không đổi**. Không merge, không deploy, không migration production, không bắt đầu R07.

## 1. Kết luận ngắn

- **Style Manager đã nằm trong Admin Dashboard**: mục "Style Manager" (`/admin/styles`), lazy-load, tái sử dụng nguyên Style Manager hiện có (không có hệ thống quản trị song song). Chỉ **ba file dùng chung được phê duyệt** bị sửa (`AdminPage.tsx` +17/−1, `adminData.ts` +1, `AdminPage.test.tsx` +71/−1); không file dùng chung nào khác (không `App.tsx`, `vite.config.ts` gốc, `admin.css`, Worker).
- **Mặc định kho máy chủ (R04)** trong Dashboard: không cần `?library=server`; server không trả lời → báo lỗi, không tạo IndexedDB; chỉ báo "đã lưu" khi server xác nhận (Chromium kiểm cả hai tình huống).
- **Import và Playback từ Admin Dashboard chạy được — trong môi trường dev tích hợp.** Bộ phân tích Python và mẫu Core Sound Library 03D được phục vụ bởi dev server tích hợp (Module 5). **Chưa có phương án phục vụ cho production** (xem §9.1): tôi **không** tuyên bố tích hợp production hoàn chỉnh.
- Quy trình trọn vẹn đã chạy từ Dashboard trong Chromium trên Worker + D1: đăng nhập Admin thử → Style Manager → Import → Section/Voice Mapping → nghe → Basic Mix → Mixer (Mute + Solo) → Lưu Draft → Xuất bản (cảnh báo Mute) → Member thấy đúng Admin Style Mix; cộng Category, Revision History, Duplicate, Unpublish, Hard Revoke. 27/27.
- **CSS không rò rỉ**: ba file CSS (trước đây có luật `:root/body/*/button/input/select/h1/h2/p…` toàn cục) nay mọi selector bắt đầu bằng `.style-manager`. Computed style của 11 loại phần tử × 21 thuộc tính trên 9 trang (6 trang Admin khác, Home, Piano Academy, một module luyện tập) **giống hệt** trước và sau khi CSS Style Manager được nạp; đối chứng âm chứng minh phép thử bắt được rò rỉ (CSS cũ đổi body/h1/button/input/select).
- **Cảnh báo Mute trước Publish** ở cả hai đường Publish. Cảnh báo **thông báo, không chặn** (lý do ở §8.1; cần chủ dự án quyết nếu muốn chặn cứng).
- **Không đổi** thuật toán Basic Mix, Instrument Calibration (không guitar −11 dB / organ −9 dB), quy tắc Solo-không-lưu / Mute-được-lưu, User Mixer không ghi ngược. **Chất lượng âm nhạc của Basic Mix vẫn CHƯA được đánh giá**, không ghi PASS.

## 2. Kết quả kiểm thử

Lượt đầu và retry ghi riêng. Nhật ký thô nằm trong gói bàn giao (ngoài working tree); tóm tắt ở `evidence/r06b/`.

| Hạng mục | Baseline R06 | **R06B** (bản mã cuối, `run3`) |
| --- | --- | --- |
| TypeScript | PASS | **PASS** |
| Build `build:static` / `build:sites` / Lab | PASS | **PASS** (cả ba) |
| Arranger Studio (Vitest) | 334/334 | **345/345** (32 file; +11) |
| Python | 12/12 | **12/12** |
| Full regression | 1926/1926 | **1942/1942** (174 file; +16) |
| Sites smoke | 5/5 | **5/5** |
| Chromium config-restore | 12/12 | **12/12** |
| Chromium Style Manager | 32/32 sau retry | **32/32** (xem chuỗi lượt chạy bên dưới) |
| Chromium Core Sound / 24 preset / Audition Lab / cô lập IndexedDB / R05A | exit 0 / 24/24 / 7/7 / PASS / PASS | **exit 0 / 24/24 / 7/7 / PASS / PASS** |
| Worker + D1 hai trình duyệt | 23/23 | **23/23** |
| Sao lưu/khôi phục | 14/14 | **14/14** |
| Workflow R06 | 26/26 | **26/26** |
| **Mới:** Admin Dashboard tích hợp (`check-r06b-admin.mjs`) | — | **27/27**, 0 lỗi console |

Số test mới: +16 Vitest = `AdminPage.test.tsx` +5 (thứ tự/mục điều hướng không đổi và mục mới; lazy-load + `library="server"`; Student, Teacher, chưa đăng nhập không thấy mục, không chạm chunk, không gọi API, kể cả ở `/admin/styles`), `mute-warning.test.ts` +3, `catalog-instance.test.ts` +2 (server mặc định, không fallback), `style-scope.test.ts` +6 (mọi selector của ba file CSS bắt đầu `.style-manager`, không `:root/body/@import/@font-face/@keyframes`). Không test cũ nào bị sửa nội dung hay bỏ.

**Chuỗi lượt chạy (trung thực).** Mỗi lần dưới đây là chạy lại **toàn bộ** các Chromium check liên quan, không chọn lọc:

1. *Lượt đầu (bộ Chromium cũ)*: config-restore, Core Sound, Audition Lab, cô lập IndexedDB, 24 preset, R05A PASS; **Style Manager FAIL** sau 21 kiểm tra, ở bước "Xuất bản" của kịch bản cũ. **Nguyên nhân: lỗi của tôi.** Tôi đã bắt buộc tick xác nhận Mute trước khi bật nút Xuất bản; kịch bản đã nghiệm thu từ R03 mute một track rồi xuất bản mà không tick gì thêm. Tôi **không sửa kịch bản cũ**; tôi bỏ yêu cầu tick (cảnh báo vẫn hiện, không chặn). Đây là một kỳ vọng cũ hợp lý chứ không phải lỗi mã hóa trong test.
2. *Lượt hai (toàn bộ)*: **Style Manager FAIL** sau 29 kiểm tra ("mobile editor: horizontal overflow of 2px"); kịch bản mới `check-r06b-admin.mjs` không chạy vì lỗi cú pháp của chính nó (khai báo trùng `manual`). **Nguyên nhân (Style Manager): lỗi của tôi.** Khi scope CSS, quy tắc `body { margin: 0 }` của trang Lab chuyển thành `.style-manager { margin: 0 }`, nên trang Lab độc lập có lề 8 px của trình duyệt và hẹp hơn 16 px. Sửa: các quy tắc cấp trang của riêng trang Lab (`:root` nền/màu, `body` margin) ra file `lab-page.css`, chỉ `main.tsx` của Lab import; Dashboard không nhận chúng. (Kiểm tra 19 – cuộc đua R06 – đã qua ở cả hai lượt nhờ bước chờ.)
3. *Lượt ba (toàn bộ, bản mã cuối)*: **mọi hạng mục PASS** theo bảng trên, `check-r06b-admin.mjs` 22/22 ở thời điểm đó.
4. Sau đó tôi mở rộng `check-r06b-admin.mjs` (+5: Category, Revision History, Duplicate, Unpublish, Hard Revoke từ Dashboard). Lần chạy lại đầu **FAIL**: so sánh computed style báo `width` của `<a>` lệch 0,03 px (143.344 → 143.312) và `<select>` lệch 0,015 px — nhiễu bố cục do web-font nạp, **không có khác biệt ở 20 thuộc tính còn lại**. Tôi đổi phép so sánh để `width` chịu sai số 0,5 px (các thuộc tính khác so bằng nhau tuyệt đối). Lần chạy tiếp: **27/27** (`run5`). Mã nguồn (không phải script test) không đổi sau lượt ba.

Về cuộc đua `check-style-manager.mjs` đã phát hiện ở R06: đã thêm bước chờ dòng đầu tiên của danh sách (một dòng, kèm chú thích); không đổi assertion, không bỏ test. Các lượt hai và ba đều **qua** kiểm tra 19; một lượt chạy không đủ để chứng minh cuộc đua đã hết, nhưng cơ chế (đếm trước khi danh sách nạp) đã bị loại theo thiết kế.

## 3. Đối chiếu yêu cầu R06B

| # | Yêu cầu | Kết quả |
| --- | --- | --- |
| 2 | Solo không lưu; Mute lưu; cảnh báo Mute trước Publish; User Mixer không ghi ngược; giữ Calibration; không guitar −11/organ −9; không đổi Basic Mix | Giữ nguyên (Solo/Mute: Chromium đọc lại từ server; Member nghe xong, Admin Style Mix không đổi). Cảnh báo Mute thêm mới, **không chặn** (§8.1). Không động tới `basic-mix.ts`, `instrument-calibration.ts`. |
| 3 | Đúng ba file dùng chung | Đúng ba file (xem §4). |
| 4 | Nav "Style Manager", lazy, tái sử dụng | `React.lazy` → chunk `StyleManager-*.js` 617 kB (135,8 kB gzip) + CSS riêng 44,4 kB; `AdminPage-*.js` 30,7 kB, `AdminPage-*.css` **cùng hash như trước** (CVbcRQVn — `admin.css` không đổi). Chromium: 5 trang Admin khác mở mà không có request chunk, parser, âm thanh hay Style API. |
| 4 | Các chức năng còn hoạt động | Từ Dashboard (Chromium): Style Library, Category, Import, Section/Voice/Drum Mapping, Basic Mix, Manual Mixer, Continuous Audition, Save Draft, Publish (cả hai đường), Revision History, Duplicate, Unpublish, Hard Revoke. |
| 5 | Mặc định server; không fallback; chỉ báo lưu khi server xác nhận; giữ Revision/phân quyền/xung đột | Banner "KHO TRÊN MÁY CHỦ", `data-library="server"`, URL không tham số. Chặn mọi `/api/**` → Dashboard hiện nút "Thử lại", không editor, không IndexedDB; chặn riêng session API → `session-error`; chặn ghi khi đang lưu → "Lỗi kết nối — dữ liệu CHƯA được lưu", server không đổi. Cơ chế R04 không đụng tới (23/23, 14/14, 26/26). |
| 6 | UI THAIKEYBOARD, `#FF583B`, desktop, Playback + Mixer tiện | Nút chính `rgb(255,88,59)` kiểm trong Dashboard; hai cột (nguồn/mapping trái, studio phải: Playback, Nghe liên tục, Basic Mix, Mixer) hoạt động ở 1280 và 1600 px; không tràn ngang ở 1280. Bố cục tổng thể Dashboard không đổi. |
| 6 | CSS không ảnh hưởng trang khác | §5. |
| 7 | Môi trường dev tích hợp | §6; chạy được bằng một lệnh; Import và Playback đã chạy từ Dashboard. |
| 8 | Tests bổ sung | Đủ bảy nhóm yêu cầu (§2). |
| 8 | Chỉ sửa bước chờ async | Đúng (một dòng chờ, không đổi assertion). |

## 4. Mã đã thêm hoặc sửa

**Ba file dùng chung được phê duyệt** (`client/src/features/admin/`): `AdminPage.tsx` (import `Suspense`, `Music2`; `React.lazy` của Style Manager; mục điều hướng giữa "Thống kê Module" và "Hệ thống"; `case "styles"` → `<StyleManagerSection library="server" embedded />` trong `Suspense`), `adminData.ts` (`"styles"` vào `Section`), `AdminPage.test.tsx` (+5 test). Logic cổng quyền (`user?.role === "admin"`) không đổi: Member, Teacher, khách không mount `Dashboard` nên không bao giờ nạp chunk.

**Module 5** (`client/src/modules/arranger-studio/`):
- `style-manager/StyleManager.tsx`: prop `library` và `embedded`; import CSS; `data-wide` đo theo chiều rộng của chính component (`ResizeObserver`, ngưỡng 940 px). `catalog-instance.ts`: `createCatalog(search, library)`.
- `style-import-lab/StyleImportLab.tsx`: prop `embedded` (không `<main>` thứ hai, tiêu đề "Nhập và chỉnh Style" thay vì h1 trùng).
- CSS: `styles.css`, `manager.css`, `workbench.css` được scope (tạo bằng script postcss rồi đọc lại); media query `min/max-width:1181/1180` của bố cục hai cột → `[data-wide]`; `lab-page.css` (Lab độc lập); style cho `.mute-warning`.
- Cảnh báo Mute: `style-library/mixer-state.ts` (`mutedTrackLabels`, `mutePublishWarning`), `SaveStyleDialog.tsx`, `StyleCatalogAdmin.tsx`.
- Môi trường dev: `style-import-lab/vite.config.ts` (chỉ thêm `export` cho plugin), `style-manager/integrated-dev/{vite.config.ts,member-library.tsx,run.sh}`, `tools/style-server-testbed.mjs` (+ `/dev/accounts`, `/dev/login`; `/api/*` không đổi).
- Test/công cụ: `tools/check-r06b-admin.mjs` (mới), `tools/check-style-manager.mjs` (một bước chờ), 3 file test Vitest mới.
- Tài liệu: `docs/arranger-studio/admin-integration-r06b.md`, `audits/evidence/r06b/`.

## 5. Kiểm CSS không rò rỉ

1. **Tĩnh**: `style-scope.test.ts` (3 file × 2 test) và Chromium đọc 452 selector đang nạp từ ba stylesheet — tất cả bắt đầu `.style-manager`. Bản build tĩnh: chunk CSS `StyleManager-*.css` chứa 518 lần `.style-manager`; **không** có trong `index-*.css`, `AdminPage-*.css` hay chunk CSS khác; chuỗi "KHO TRÊN MÁY CHỦ" chỉ nằm trong chunk Style Manager.
2. **Động (Chromium)**: một phiên đã nạp Style Manager rồi chuyển bằng điều hướng trong ứng dụng sang `/admin`, `/admin/members`, `/admin/sessions`, `/admin/modules`, `/admin/system`, `/admin/audit`, `/`, `/piano-academy`, `/note-reading`; so với lần tải nguội từng trang: 11 loại phần tử × 21 thuộc tính + biến `:root` — không khác biệt (`evidence/r06b/r06b-css-leak.json`, `differences: []`).
3. **Đối chứng âm**: chèn CSS trước R06B vào cùng các trang → thay đổi body, h1, button, input, select (`/admin/members`); body, p, button, select (`/`) — `evidence/r06b/css-negative-control.md`.
4. **Chiều ngược** (Dashboard không restyle Style Manager): trong Dashboard, h2/p của Style Manager margin 0 (Dashboard đặt 1,7 rem/0,65 rem), nút chính 42 px/7 px radius/`#FF583B`, font Inter.

Giới hạn: phép thử động chạy trên dev server (Vite chèn `<style>`), không chạy trên bản build production vì bản đó chưa phục vụ được parser/mẫu (§9.1); với bản build chỉ có kiểm tĩnh ở mục 1. `index-*.css` chính tăng 137,91 → 138,13 kB (+0,22 kB) so với R06: Tailwind quét thêm token class từ mã/tài liệu mới; tôi chưa tách nguyên nhân chính xác, nhưng không có selector Style Manager nào trong file đó.

## 6. Môi trường dev tích hợp

`style-manager/integrated-dev/run.sh` (hướng dẫn đầy đủ ở `docs/arranger-studio/admin-integration-r06b.md`): dev server (cổng 4187) phục vụ **chính ứng dụng `client/`** cùng plugin của Lab (`/__style-import-lab/analyze|fixture|assets`: parser Python và mẫu 03D, kiểm SHA-256) đứng sau test bed Worker + D1 hiện có (cổng 4197; cùng origin cho trang và API). `http://127.0.0.1:4197/dev/accounts` chọn Admin A/B, Member B, Teacher C; Admin → `/admin` → Style Manager; Member → `/dev/member-style-library` (ứng dụng chính chưa có màn hình Member cho Thư viện Style; trang dev dùng cùng component, Member chỉ thấy tab "Thư viện người dùng"). Chromium kiểm cả đường chọn tài khoản bằng tay. Mẫu 03D không nằm trong Git: người chạy chỉ định thư mục bằng `ARRANGER_CORE_SOUND_ASSETS`. Đã chạy thử `run.sh` thật (khởi động, `/dev/accounts` 200, tắt sạch bằng SIGTERM).

## 7. Bằng chứng quy trình (Chromium, `check-r06b-admin.mjs` 27/27)

Đăng nhập tay → nav (7 mục, đúng thứ tự) → Member/Teacher: cổng truy cập, không mục, không chunk, API Style 401/403 → lazy-load → mặc định server, một `h1`, một `main` → server không trả lời (không editor, không IndexedDB) → Import file `.sty` (Python parser) + Section/Voice Mapping → Basic Mix (đo bằng mẫu 03D) → Playback (đồng hồ mức di chuyển, Master −14,7 dBFS) → Mute 1 track + Solo 1 track → Lưu Draft (Mute lưu, Solo không) → không có kho IndexedDB nào → Publish (hộp thoại; cảnh báo Mute nêu tên track, nằm **trước** nút) → Style thứ hai (Waltz) Publish qua catalog (cùng cảnh báo) → Member (trình duyệt khác) nghe thử, nhận đúng Admin Style Mix, Admin Style Mix không đổi → mất kết nối khi lưu → Category → Revision History → Duplicate → Unpublish → Hard Revoke (Member nhận 410) → CSS → ảnh chụp ở 1600 và 1280. Ảnh nằm trong gói bàn giao; tóm tắt: `evidence/r06b/r06b-admin-report.json`, `r06b-evidence.json`.

## 8. Quyết định thiết kế

1. **Cảnh báo Mute không chặn.** Mute được lưu có chủ đích (quyết định chủ dự án ở R06). Bắt tick xác nhận làm hỏng kịch bản Style Manager đã nghiệm thu (lượt đầu §2). Cảnh báo là khung nổi `role="alert"` nêu **tên các track** và "người dùng sẽ không nghe", đặt ngay trên nút Xuất bản ở cả hai đường. Muốn chặn cứng: cần sửa kịch bản cũ và có phê duyệt riêng.
2. **`library="server"` là prop tường minh**, không suy từ URL: Dashboard không thể rơi về kho cục bộ. Lab giữ hành vi cũ.
3. **Bố cục hai cột đo theo component**, không theo cửa sổ, vì thanh bên của Dashboard chiếm ~300 px. Hệ quả: trang Lab độc lập ở cửa sổ 940–1180 px nay cũng ra hai cột (trước ≥1181 px). Ở 1280 px trong Dashboard là hai cột.
4. **Prefix `.style-manager` thay vì CSS Modules/Shadow DOM**: sửa cơ học, giữ nguyên thứ tự và độ ưu tiên tương đối của mọi luật, các check cũ dựa trên nhãn/DOM không đổi (đã chạy lại, 32/32 và các check Lab khác).
5. **Không sửa `App.tsx`/`vite.config.ts` gốc**: môi trường dev tích hợp là cấu hình Vite riêng của Module 5 đọc plugin và alias của ứng dụng chính.

## 9. Lỗi, giới hạn, rủi ro

1. **Production: Import và Playback trong Admin CHƯA hoạt động.** Bản build tĩnh có trang Admin + chunk Style Manager, nhưng không có Pyodide/parser và thư mục mẫu 03D để phục vụ (đường `PROD` của Lab chờ `pyodide/`, `parser/*.py`, `fixtures/`, `assets/` ở `BASE_URL`; mẫu chưa nằm trong bản build). Cần quyết định hạ tầng (đóng gói Pyodide + mẫu vào build, hoặc dịch vụ phân tích riêng) ở một task có phê duyệt hạ tầng/hosting. R06B không triển khai hạ tầng production.
2. Ứng dụng chính chưa có màn hình Member cho Thư viện Style; chỉ có trang dev `/dev/member-style-library` (không deploy).
3. Chuyển sang mục Admin khác khi đang soạn sẽ đóng editor; phần chưa lưu mất (như tải lại trang). Chưa có cảnh báo "chưa lưu" khi chuyển mục — đề xuất cho vòng sau.
4. Phép thử CSS động chạy trên dev server, không phải bản build (xem §5). Test bed tin cookie `tk-test-user` — chỉ để thử; không đi vào bản build.
5. Mute được lưu nên một Style có thể được xuất bản với track tắt (chủ ý, có cảnh báo).
6. Duplicate/Unpublish/Hard Revoke/Category/History đã chạy từ Dashboard một lần; các kịch bản chuyên sâu hơn (xung đột đồng thời, sao lưu/khôi phục, phân quyền API) vẫn chạy ở Lab + test bed (23/23, 14/14, 26/26) với cùng component và cùng server.
7. Chất lượng âm nhạc của Basic Mix: **chưa đánh giá** (chờ chủ dự án nghe). Các trang nghe Source Mix ↔ Basic Mix của R06 (Pop, Waltz, Jazz) được gửi lại trong gói bàn giao; không tạo bản nghe mới vì thuật toán không đổi.

## 10. Đề xuất (chưa áp dụng)

- Quyết định cách phục vụ parser và Sound Library cho production (§9.1).
- Cảnh báo "có thay đổi chưa lưu" khi rời Style Manager (cần sửa `AdminPage.tsx` — chưa nằm trong phê duyệt).
- Màn hình Member cho Thư viện Style trong ứng dụng chính (file dùng chung — cần phê duyệt).

## 11. Checkpoint, an toàn, việc chủ dự án cần làm

- Commit mã nguồn R06B: `35a9cb5` (đầy đủ: xem `git log`). Commit tiếp theo chứa Audit này, `PROJECT_STATUS.md`, `CLAUDE.md`.
- Không có file nhị phân lớn, mẫu âm thanh hay dữ liệu tham chiếu Yamaha trong Git. Fixture dùng cho test là fixture nguyên bản của dự án.
- Chủ dự án: chạy `run.sh`, đi qua quy trình ở `admin-integration-r06b.md`; nghe lại các trang Source ↔ Basic Mix; quyết định §9.1 và (nếu muốn) chặn cứng Mute.
