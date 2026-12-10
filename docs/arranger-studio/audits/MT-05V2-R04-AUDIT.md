# MT-05V2.R04 — Audit: Server-side Style Library & Persistence

Nhánh `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R03 `0f5f552f68d6f01ea632840f43b708cabfec8106`.
Checkpoint mã nguồn R04: `e91514f3e27c5c1d13017ad558f6da43ffe65b60` (mã, migration, tài liệu thiết kế và bằng chứng). Commit chứa Audit này và `PROJECT_STATUS.md` nằm ngay sau nó; hash cuối được báo trong tin bàn giao.
Production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`, `main`, Core Sound Library 03D, Arranger Engine: **không đổi**. Không merge, không deploy, không tạo PR, **không áp migration lên D1 production**.

## 1. Kết luận ngắn

- **Đạt, đã kiểm chứng trên Worker build thật + D1 lưu bền:** Admin lưu Style qua Worker vào D1 → xuất bản → Member ở **trình duyệt khác, tài khoản khác** thấy và phát được, không cần file nguồn, không build lại. Dữ liệu còn nguyên sau dừng sạch (SIGTERM) và sau tắt đột ngột (SIGKILL). Cả fixture 4/4 và 6/8 đều đi hết quy trình. Chi tiết §3.
- **Giao diện không nói dối:** “Đã lưu lên server” chỉ hiện sau khi Worker xác nhận. Khi server tắt, giao diện báo “Lỗi kết nối — dữ liệu CHƯA được lưu” và **không** rơi về IndexedDB.
- **Lỗi thật đã sửa:** tên/danh mục của bản nháp lộ sang revision đã xuất bản (reproduce bằng test thất bại trước khi sửa, §6). Ba lỗi giao diện được lượt Chromium phát hiện cũng đã sửa.
- **Hạ tầng dùng chung chỉ chạm bốn hạng mục đã duyệt** (§4). Xác thực, phân quyền, `admin.js`, `member.js`, Admin Dashboard, hosting, binding, bí mật: không đổi.
- **Chưa làm, cần chủ dự án quyết định (§9, §11):** (1) **401 mẫu âm thanh chưa có nơi phục vụ ở production** — báo cáo và đề xuất R2 nằm ở `sound-library-delivery.md`, chưa triển khai vì cần duyệt riêng; (2) giao diện Style Manager vẫn là trang Lab, **chưa** ghép vào Admin Dashboard chính thức; (3) rủi ro CPU của `validatePublish` nếu Sites chạy gói Worker Free; (4) migration `0006` mới chạy trên workerd/Miniflare và `node:sqlite`, chưa chạy trên bộ chạy migration thật của nền tảng.
- **Chủ dự án chưa thẩm âm chất lượng nhạc** (R02, R03, R04). R04 không đổi Engine hay âm thanh.
- **Mọi lượt kiểm chứng cuối đạt ở lượt đầu**, nhưng quá trình phát triển của lượt nghiệm thu hai trình duyệt có nhiều lượt thất bại; xem §2 và §6.

## 2. Kết quả kiểm thử

Lượt đầu và retry ghi riêng. Nhật ký thô: `/tmp/claude-0/s/060944055288/scratchpad/r04-final/` (đi kèm gói bàn giao); bản rút gọn nằm trong repo: `docs/arranger-studio/audits/evidence/r04/regression-summary.txt`.

| Hạng mục | Baseline R03 | **R04 lượt đầu** | Retry |
|---|---|---|---|
| TypeScript `tsc --noEmit -p tsconfig.json` | PASS | **PASS** (exit 0) | — |
| Build ứng dụng `pnpm build:static` | PASS | **PASS** | — |
| Build Sites `pnpm build:sites` | PASS | **PASS** (`dist/server/index.js` 8.371.486 byte) | — |
| Build Lab (Style Manager) | PASS | **PASS** | — |
| Arranger Studio (Vitest, 23 file) | 166/166 | **283/283** (+117) | — |
| Python (4 file `test_*.py`) | 12/12 | **12/12** (1+2+4+5) | — |
| Full regression (`vitest run`) | 1758/1758 | **1875/1875, 165 file** (+117 test, +7 file) | — |
| Sites smoke (`pnpm test:sites`) | 5/5 | **5/5** | — |
| Chromium config-restore | 12/12 | **12/12** | — |
| Chromium Style Manager (`check-style-manager.mjs`) | 32/32 sau retry | **32/32 ở lượt đầu** | không cần |
| Chromium 24 preset live | 24/24 | **24/24** (có 2 dòng 404 favicon, giống R03) | — |
| Chromium check-core-sound | 24 render | **24 instrument render, exit 0** | — |
| **Chromium nghiệm thu hai trình duyệt trên Worker + D1** (`check-style-server.mjs`, mới) | — | **23/23, 0 lỗi console**, lần chạy cuối trên mã cuối | xem dưới |
| **Sao lưu → D1 mới → khôi phục → so sánh** (`check-style-recovery.mjs`, mới) | — | **14/14** | — |
| **Cô lập Draft/Revision trên IndexedDB trong Chromium** (`check-style-isolation.mjs`, mới) | — | **PASS** | — |

Phân rã 117 test mới: `d1-store.test.ts` 26 · `style-api.test.ts` 23 · `http-store.test.ts` 25 · `worker-glue.test.ts` 6 · `catalog.contract.test.ts` 18 · `d1-store.contract.test.ts` 18 · `revision-isolation.test.ts` 1.
Cùng một bộ hợp đồng 18 ca (`conformance.ts`) chạy trên **MemoryBackend, D1 (node:sqlite giả lập D1), và HttpCatalogStore → Worker → D1**, nên ba backend không thể lệch nhau mà không bị bắt. `IndexedDbBackend` chỉ là lớp lưu khóa–giá trị dưới cùng `StyleCatalog`; kịch bản cô lập được chạy riêng trên nó trong Chromium thật.

**Nghiệm thu hai trình duyệt — ghi trung thực các lượt:**

- Các lượt trong quá trình phát triển **thất bại nhiều lần** (tôi không đếm chính xác; nhật ký của các lượt đầu chỉ giữ một phần). Nguyên nhân: (a) lỗi tập lệnh kiểm thử của tôi — giả định sai về hình dạng phản hồi (danh sách admin trả mảng trần; tạo danh mục trả 200), thiếu bước chờ bất đồng bộ, thiếu ô xác nhận quyền, ánh xạ section/âm sắc cho Waltz, hợp âm mặc định đẩy bass ra ngoài âm vực khiến cổng xuất bản server **chặn đúng**, cổng 4190 bị Fetch/Chromium chặn, proxy kiểm thử viết lại header `Host` làm Lab từ chối upload; (b) **ba lỗi thật của giao diện** (§6.2); (c) tiến trình `workerd` mồ côi do tập lệnh (đã diệt theo PID, sau đó tập lệnh khởi chạy test bed ở nhóm tiến trình riêng để không còn mồ côi).
- Sau khi sửa, ba lượt chạy độc lập đều **23/23, 0 lỗi console**: lượt 1 (DB mới), lượt 2 (DB mới) và **lượt cuối trên đúng mã được commit** (nhật ký `evidence/r04/chromium-server-final.log`). Không lượt nào cần “retry” theo nghĩa chạy lại cho đạt.
- “11 lỗi mạng dự kiến” là các yêu cầu bị chặn có chủ đích (server dừng, header giả mạo…) mà Chromium ghi vào console; WebSocket HMR của Vite không đi qua proxy kiểm thử, và Chromium nền gọi `redirector.gvt1.com:443` bị proxy phiên từ chối. Các dòng này được **báo cáo và phân loại**, không bị giấu; 0 lỗi console còn lại ngoài danh sách đó.

## 3. Bằng chứng nghiệm thu so với yêu cầu

| Yêu cầu R04 | Bằng chứng |
|---|---|
| §4 Worker + D1 sẵn có, không R2, không backend/DB riêng, IndexedDB không phải nguồn chính thức, giữ `StyleCatalogStore`, có `HttpCatalogStore` | `worker/styles.js`, `server/*`, `http-store.ts`; IndexedDB chỉ còn là môi trường thử cục bộ (mặc định); `?library=server` chọn `HttpCatalogStore`. **Không tự rơi về IndexedDB** khi lỗi (check 20/23 của nghiệm thu) |
| §5 Bảng lưu trữ | `drizzle/0006_style_library.sql` (25 câu lệnh): `styles, style_revisions, style_categories, style_sound_refs, style_catalog_meta, style_audit, style_guard` + 8 trigger bất biến. Tài liệu: JSON chuẩn → gzip → base64, một cột mỗi revision |
| §6 Lỗi Category/Revision | Test thất bại trước (`evidence/r04/vitest-isolation-BEFORE-fix.log`: bản 1 hiện `cat_rock/Rock` thay vì `cat_pop/Pop`), sửa, rồi đạt trên memory, D1, HTTP (Vitest) và IndexedDB (Chromium) |
| §7 Đồng thời | `If-Match` + token phiên bản; 428 khi thiếu, 409 khi lệch; mỗi lần ghi là **một** `db.batch` (guard `INSERT … WHERE NOT (…)` với `CHECK(0)` làm cả batch rollback); check 19/23: hai admin sửa cùng Style, bên chậm nhận “Xung đột dữ liệu”, tempo 91 không bị ghi đè, xung đột có nhật ký, mở lại thấy 91, thử lại thành công (77) |
| §8 Xác thực/phân quyền | Tái dùng `identity()`, `assertWriteContext`, `readBody`; admin = `member_profiles.role='admin'`. Check 18/23: ẩn danh 401 (3 route); member và teacher 403 trên 8 route admin; header `oai-*` / `X-Member-Account` giả bị từ chối; cross-site 403; sai tài khoản 409; không phải JSON 415; `actor` do client khai bị bỏ qua (nhật ký ghi tài khoản thật). Member chỉ đọc bản đã xuất bản; **không có Draft qua API người dùng** (check 7/23: 404 cho `/:id` và `/revisions/1`). DTO người dùng chỉ có allow-list (check 11/23) |
| §9 Xuất bản/Revision/Hard Revoke | Checks 12–15/23: xuất bản; bản nháp 2 không đổi bản đã xuất bản 1; xuất bản 2 → bản 1 `superseded` mà dự án ghim vẫn phát; gỡ mềm → thư viện trống nhưng dự án ghim bản 2 vẫn phát (`withdrawn`); thu hồi cứng bản 2 → **HTTP 410 `revoked`** + giao diện báo, bản 1 vẫn phát, bản 3 hiện hành; lịch sử `[3 published, 2 revoked, 1 superseded]` |
| §10 `style_audit` riêng | Bảng riêng, chỉ thêm (trigger chặn UPDATE/DELETE), `outcome` = success/conflict/rejected; thành công ghi **trong cùng batch**; không đụng `admin_audit` dùng chung |
| §11 Cache | Admin `private, no-store`; Member `private, no-cache` + ETag `W/"cat-<n>"`, 304 khi `If-None-Match`; không cache công khai dài hạn; thu hồi hiệu lực ngay (410) — check 11/23 |
| §12 Sound Library | `sound-library-delivery.md` (xem §9.1 dưới) |
| §13 Giao diện | Dùng lại Style Manager + `UserStyleLibrary`; trạng thái: đang lưu / đã lưu lên server / lỗi kết nối / xung đột dữ liệu / Draft / Published; thành công chỉ sau khi API xác nhận; **không** ghép vào Admin Dashboard chính thức. Ảnh `evidence/r04/r04-01…10` |
| §14 Kiểm chứng bắt buộc | Worker build thật trên workerd + D1 lưu bền; hai Chromium độc lập (A Admin, B Member); đủ các bước kể cả dừng/khởi động lại; 4/4 (sff1, Rock, 95 BPM) và 6/8 (Harbor Swing, Jazz, 96 BPM) — 23/23 |
| §15 Sao lưu/khôi phục | Bản sao lưu **do Admin tải về** (member 403) → D1 mới chỉ migrate từ `drizzle/` → khôi phục → so Style ID, Revision, Category, content hash, trạng thái xuất bản, tham chiếu âm thanh, dấu vân tay `dc7435504d773824…` — **14/14**; khôi phục lần hai vào kho đã có dữ liệu bị từ chối đúng lý do; Worker phục vụ cùng danh mục Member từ D1 mới |
| §16 Baseline | Bảng §2 |
| §17 Giao nộp | Xem §12 và gói bàn giao |

Ảnh nghiệm thu: `evidence/r04/` — `r04-01` Admin lưu nháp và được server xác nhận; `r04-02` Member thấy Style đã xuất bản; `r04-03` lịch sử revision; `r04-04` dự án ghim bản cũ vẫn phát; `r04-05` biểu mẫu thu hồi cứng; `r04-06` Member bị từ chối bản đã thu hồi; `r04-07` Member thấy 4/4 và 6/8; `r04-08` Admin thấy xung đột; `r04-09` Admin khi server tắt (không báo đã lưu); `r04-10` Member khi server tắt (giữ danh sách cũ).

**Số câu lệnh D1 mỗi yêu cầu** (đo bằng `TestD1` mô phỏng giới hạn): tạo nháp 10, lưu nháp 14, xuất bản 12, gỡ 7, thu hồi 8, sắp xếp 30 danh mục 8, đọc danh mục 3 (hoặc 1 với `304`), đọc revision 1–2. Tất cả dưới 50 (hạn mức gói Free). Đây là **số đo trên mô phỏng**, không phải D1 thật.

## 4. Hạ tầng dùng chung đã chạm (danh sách đầy đủ)

Chỉ bốn hạng mục được duyệt:

| Tệp | Thay đổi |
|---|---|
| `worker/index.js` | **+3 dòng**: import và `if (isStylePath(pathname)) return handleStyles(request, env);` đặt **trước** tiền xử lý rhythm-level và trước nhánh `/api/admin` chung (test `worker-glue.test.ts` khóa thứ tự này) |
| `worker/styles.js` | **Mới** (48 dòng): `isStylePath`, `handleStyles`; 503 `{code:"unavailable"}` khi không có `env.DB` |
| `drizzle/0006_style_library.sql`, `drizzle/meta/_journal.json`, `drizzle/meta/0006_snapshot.json` | Migration mới (+ mục nhật ký, snapshot) |
| `db/schema.ts` | Thêm các bảng `style_*` |

Ngoài ra `CLAUDE.md` (tài liệu quản trị dự án của tôi): thêm đoạn nêu ngoại lệ R04 và cập nhật baseline. **Không** chạm: `worker/admin.js`, `worker/member.js`, xác thực/phân quyền, Admin Dashboard, chấm điểm, DB của module khác, `hosting.json`, binding, bí mật, Module 1–4, Piano Academy, App Router, build/deploy. Kiểm bằng `git diff 0f5f552` trên các đường dẫn đó: rỗng.

Hai ghi chú công khai về hạ tầng:
1. **`requireAdmin` không được export từ `admin.js`** và tôi không sửa `admin.js`. Vì vậy `worker/styles.js` lặp lại đúng truy vấn `SELECT role FROM member_profiles WHERE id=?` / `profile?.role !== "admin"`. Test `worker-glue.test.ts` ghim hai truy vấn **giống hệt nhau** để nếu `admin.js` đổi thì test thất bại. Nếu chủ dự án muốn dùng chung một hàm, cần duyệt thêm một thay đổi nhỏ ở `admin.js`.
2. **`drizzle-kit generate` vẫn đề xuất `ALTER TABLE scored_sessions DROP COLUMN configuration`** vì `db/schema.ts` đã lệch migration `0004` từ trước R04 (module khác). Tôi **cố ý không đưa** câu lệnh đó vào `0006` (sẽ làm mất dữ liệu). Đã xác nhận lại bằng `drizzle-kit generate` ra ngoài cây mã: chỉ có đúng một câu lệnh đó, không còn khác biệt nào của `style_*`. Cần module sở hữu bảng này quyết định.

## 5. File thay đổi

Từ `git diff --stat 0f5f552..e91514f`: 66 tệp, +6.835 / −183 dòng (gồm snapshot Drizzle 1.286 dòng và 10 ảnh PNG bằng chứng, tổng thư mục bằng chứng 1,4 MB).

**Mới — lớp Style Library** (`style-library/`): `api.ts` (hợp đồng HTTP), `http-store.ts` (`HttpCatalogStore`), `rules.ts` (quy tắc catalog dùng chung mọi backend), `conformance.ts` (bộ hợp đồng), `isolation-scenario.ts`, `catalog.contract.test.ts`, `revision-isolation.test.ts`; `server/`: `d1.ts, codec.ts, d1-store.ts, backup.ts, shape.ts, http.ts, test-d1.ts, test-harness.ts` và 4 tệp test.
**Sửa — lớp Style Library:** `model.ts`, `store.ts` (hợp đồng v2: token phiên bản, thu hồi cứng, DTO người dùng), `catalog.ts`, `document.ts`, `validate.ts`, `catalog.test.ts` (một khẳng định, §8).
**Giao diện (`style-manager/`):** `catalog-instance.ts`, `StyleManager.tsx`, `StyleCatalogAdmin.tsx`, `UserStyleLibrary.tsx`, `SaveStyleDialog.tsx`, `SavedStyleEditor.tsx`, `manager.css`, `labels.ts` (mới); `style-import-lab/StyleImportLab.tsx` (bắt `onReopen`, truyền token).
**Công cụ (`tools/`, mới):** `style-server-testbed.mjs`, `check-style-server.mjs`, `check-style-recovery.mjs`, `check-style-isolation.mjs`. Miniflare **không** phải phụ thuộc của repo (trỏ bằng `ARRANGER_MINIFLARE_DIR`).
**Tài liệu:** `style-library-api.md`, `sound-library-delivery.md` (mới); `style-library-architecture.md` (§14 mới), `style-data-model.md` (§8 mới), `README.md`; `CLAUDE.md`, `PROJECT_STATUS.md`.
**Không đổi:** Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, instrument ID — `git diff` rỗng trên `core-sound-library.ts`, `style-authoring/`, `audio-assets/`), Arranger Engine, Module 1–4, Piano Academy, auth, shared, router, build/deploy.

## 6. Lỗi tìm thấy và đã sửa

### 6.1 Lỗi sản phẩm yêu cầu sửa (R04 §6)
**Tên và danh mục của bản nháp lộ sang revision đã xuất bản.** Sau khi xuất bản bản 1 (Funk Pop, Pop), sửa bản nháp 2 sang Rock thì thư viện người dùng hiện bản 1 với danh mục Rock; lọc theo Rock/Pop và `listPublishedCategories` cũng sai. Nguyên nhân: danh mục nằm ở bản ghi Style (chung) thay vì ở từng revision. Sửa: `categoryId` thuộc về **revision**; bản ghi Style chỉ trỏ tới revision đang xuất bản. Test thất bại trước khi sửa (`vitest-isolation-BEFORE-fix.log`), đạt sau; chạy trên mọi backend. Danh mục của bản đã xuất bản được bảo vệ khỏi lưu trữ, danh mục của bản nháp thì không.

### 6.2 Ba lỗi thật của giao diện, do lượt Chromium hai trình duyệt phát hiện
1. **“Xung đột dữ liệu” giả sau chính thao tác xuất bản/gỡ của admin:** trình soạn thảo giữ token phiên bản cũ. Sửa: chỉ nhận token mới khi số revision mới nhất và nội dung đã lưu **không đổi**; nếu người khác đã đổi nội dung thì lần lưu kế tiếp vẫn bị từ chối (xung đột thật, check 19/23).
2. **“Mở lại dữ liệu mới nhất” tải lại đúng revision cũ** thay vì revision mới nhất. Sửa: chuyển sang revision mới nhất của Style.
3. **Promise bị từ chối không ai bắt khi server tắt** (`SaveStyleDialog` `listCategories`/`preflight`, `StyleCatalogAdmin` `refresh/showDetail/startPublish`): ngoại lệ không bắt, người dùng không thấy gì. Sửa: bắt lỗi và hiện thông báo (`dialog-problem`, `library-error`).

### 6.3 Lỗi trong chính công việc của tôi (đã sửa trước lượt cuối)
- Bộ hợp đồng `conformance.ts` ban đầu đăng ký lặp một kho; `useRef()` thiếu đối số (React 19 types); đánh dấu sai trong `worker-glue.test.ts` (lấy phải chữ `/api/admin` trong chú thích của tôi → đổi sang `pathname === "/api/admin"`).
- `check-style-recovery.mjs` bản đầu “đạt” sai vì Miniflare nguồn đã bị dispose nên lỗi của stub bị nhầm là từ chối đúng lý do; bản cuối kiểm chuỗi lý do thật (“Chỉ khôi phục vào kho Style trống”) và chạy khôi phục lần hai vào kho có dữ liệu thật.
- Các tiến trình `workerd` mồ côi (PID 22644, 23174, 23615) và tiến trình bed do tôi khởi chạy (PID 15641, 20346) đã diệt **theo PID**; hiện không còn `workerd` nào.

## 7. Quyết định thiết kế

- **Một cột tài liệu nén mỗi revision** (`document_gzip_b64`, JSON chuẩn → gzip → base64), kiểm bằng CHECK ≤ 1.500.000 ký tự. Đo: sff1 237 KB → ~5,8 KB nén. Giới hạn thô chuyển từ **8 MiB xuống 4 MiB** (≈ 7.000 nốt/Style) vì chi phí tăng theo kích thước là **CPU** xác thực/băm chứ không phải lưu trữ; ngưỡng cảnh báo 1,5 MB đổi lời văn (không còn nói “vượt mức D1”).
- **Catalog version tách khỏi bản nháp:** `catalog_version` (ETag danh mục Member) chỉ tăng khi xuất bản/gỡ/thu hồi/đổi danh mục; lưu nháp không làm Member phải tải lại.
- **Thu hồi cứng là trạng thái cuối** (`revoked`), HTTP 410, lý do 5–400 ký tự; **gỡ mềm** giữ cho dự án đã ghim vẫn phát. `availability` của revision ghim = trạng thái của chính revision đó (`current` / `superseded` / `withdrawn`).
- **Member nhận `PlaybackDocument`**, không nhận tài liệu admin: không quyền sử dụng, người tạo, nhật ký, cảnh báo nhập, file nguồn, mapping Yamaha, CASM thô. Cờ “ngoài âm vực” được mang sang qua `outOfRangeTracks`.
- **Không `DELETE`** trong hợp đồng; trigger SQL ép bất biến kể cả khi mã ứng dụng có lỗi.
- **Server đóng dấu** `rights.confirmedBy/At`; client chỉ gửi `confirmed: true`. `HttpCatalogStore` bỏ qua tham số `actor` (hợp đồng R03 có, server không tin).
- **401/403 không ghi nhật ký** (tránh khuếch đại ghi do người lạ); xung đột/từ chối được ghi riêng theo nỗ lực tốt nhất.
- **Khôi phục là hàm, không phải endpoint HTTP**, và chỉ vào kho trống vừa migrate (từ chối khi digest/số lượng/hình dạng sai, có cột lạ, hoặc revision đóng băng không khớp `content_hash`).

## 8. Điều chỉnh test/công cụ cũ (công khai)

- **`catalog.test.ts` (R03) — một khẳng định đổi:** trước đây `pinned.revision.document` được so với **toàn bộ** tài liệu admin; nay so với `toPlaybackDocument(v1.document)`. Kỳ vọng cũ mã hóa hợp đồng trước R04 (Member nhận cả quyền sử dụng, file nguồn, v.v.), chính là điều R04 §8 cấm. Đây là thay đổi hợp đồng có chủ đích, không phải sửa cho đạt; các khẳng định và ca còn lại giữ nguyên.
- **`validate.ts`:** chính sách âm vực nay đọc từ `rangePolicy(toPlaybackDocument(document))` thay vì `document.authoring.tracks`, để server (chỉ có tài liệu phát) và admin cho cùng kết quả. Bao phủ bởi `style-api.test.ts` (tài liệu phát có khóa `outOfRangeTracks`) và bước xuất bản fixture sff1 trong nghiệm thu Chromium (check 16/23): bản đó chỉ xuất bản được khi admin đánh dấu “Ngoài âm vực”, và Member phát được sau đó.
- **`check-style-manager.mjs`, `check-config-restore.mjs`, `live24.cjs`: không sửa.** Mặc định (không có `?library=server`) giao diện vẫn là kho cục bộ và chuỗi/ID mà tập lệnh cũ kiểm không đổi; cả hai lượt đạt ở lượt đầu.

## 9. Giới hạn và việc chưa làm (cần chủ dự án biết)

1. **Phân phối âm thanh production chưa giải quyết.** 401 mẫu = 269 MP3 + 73 FLAC + 59 WAV, 24.458.247 byte; ZIP 21.749.349 byte SHA-256 `88e8b787…bc5d6` khớp bản đã bàn giao ở R02; 410/410 SHA đạt, khôi phục từ ZIP cũng 410/410. Không thể nhúng mẫu vào Worker (bundle nén đã 3,9 MB; xem mục 5 dưới đây). Bundle Worker tăng từ 7.853.729 → 8.371.486 byte thô (+517.757) và 3.913.507 → 3.999.196 byte nén gzip (+85.689). **Trình nạp mẫu không kiểm SHA-256 từng mẫu lúc nạp** (manifest có `sha256`, nhưng chỉ công cụ kiểm tra dùng). 14 file WAV nguyên mẫu **đã nằm trong Git từ commit `aa01ed0`** (50 WAV, 18,7 MB trong `audio-assets/`), giống hệt bản trong bộ Core; R04 không thêm tệp mẫu nào vào Git. Giới hạn tài nguyên tĩnh của Sites **chưa xác minh**. Bốn phương án (R2 — đề xuất; lưu ngoài; chia gói; tài nguyên tĩnh Sites) trong `sound-library-delivery.md`; **chưa làm gì** vì R2 đổi hạ tầng và cần duyệt riêng. Trong kiểm thử, mẫu được phục vụ bởi **máy chủ Lab dev**, không phải bởi Worker.
2. **Giao diện chưa nằm trong Admin Dashboard hay ứng dụng chính thức.** Quản lý Style và thư viện Member vẫn là trang Style Manager (Lab); chưa có route trong App Router.
3. **Danh tính trong kiểm thử là mô phỏng.** Test bed ánh xạ cookie `tk-test-user` sang header `oai-authenticated-user-*` và xóa mọi `oai-*` do trình duyệt gửi. Trên production nền tảng cấp các header này; tôi **chưa** kiểm trên nền tảng thật, và không thể.
4. **Migration `0006` chưa chạy trên bộ chạy migration của Sites.** Đã áp trên workerd (Miniflare 4.173.0, ngoài repo) và `node:sqlite`; 25 câu lệnh gồm 8 trigger. Việc nền tảng thật chấp nhận trigger/`CHECK` như vậy chưa xác minh.
5. **Giới hạn D1 lấy từ đoạn trích kết quả tìm kiếm**, không đọc trực tiếp trang gốc (`developers.cloudflare.com` bị danh sách cho phép của phiên chặn): hàng/chuỗi/BLOB 2.000.000 byte; câu SQL 100 KB; 100 tham số; 1000 truy vấn/invocation (Paid), 50 (Free); CPU 10 ms (Free), 30 s (Paid); script 3 MB (Free), 10 MB (Paid) nén. **Gói của Sites chưa biết.** Nếu là gói Free: `validatePublish` đo ≈ 20 ms (sff1), 52 ms (1,2 MB), 224 ms (4,8 MB) — vượt 10 ms CPU; bundle nén 3,9 MB cũng đã vượt 3 MB (đã vượt ngay từ baseline 3,91 MB, không phải do R04 gây ra). Các số CPU đo trên Node, không phải trên workerd production.
6. Số câu lệnh/yêu cầu đo trên `TestD1`; không phải D1 thật.
7. **Sao lưu là một JSON nằm trong bộ nhớ** (≈ 46 KB với 3 Style): đủ cho quy mô hiện tại, sẽ chạm giới hạn kích thước phản hồi/bộ nhớ khi thư viện lớn.
8. Chỉ Chromium được kiểm; chưa Safari/iOS thật, chưa thiết bị cảm ứng thật. Chưa kiểm tải (nhiều người dùng đồng thời); chỉ kiểm hai admin ghi đồng thời.
9. **Chất lượng âm nhạc chưa được chủ dự án thẩm âm**; R04 không đổi Engine hay âm thanh.
10. Hợp đồng chạy qua `HttpCatalogStore` dùng một bộ điều hợp tự cấp token phiên bản (vì hợp đồng R03 không có token); kiểm thử giao diện thật dùng token thật.

## 10. Ảnh hưởng regression

Không test cũ nào đổi kết quả: 1758 → 1875 = +117 test mới, tất cả đạt; chỉ một khẳng định R03 đổi (§8). Hành vi mặc định của Style Manager không đổi (kho cục bộ, banner “CHƯA lưu lên server”); chế độ server chỉ bật khi có `?library=server`. Engine, Sound Library và định dạng Style không đổi. Bundle Worker tăng ≈ 0,5 MB thô.

## 11. Cần chủ dự án quyết định

1. **Phân phối 401 mẫu âm thanh cho production** (đề xuất R2; cần duyệt hạ tầng riêng) — không có nó, thư viện Member trên production không phát được tiếng.
2. Kế hoạch áp `0006` lên D1 production (thời điểm, người thực hiện, sao lưu trước; xác minh trigger trên nền tảng thật).
3. Gói Worker của Sites (Free/Paid) để quyết định có cần chuyển việc `validatePublish` đi nơi khác hay giảm trần kích thước.
4. Có cho phép sửa `worker/admin.js` để export `requireAdmin` (bỏ truy vấn lặp) hay giữ nguyên.
5. Module sở hữu `scored_sessions`: xử lý lệch `schema.ts` ↔ migration `0004`.
6. Khi nào ghép Style Manager vào Admin Dashboard/ứng dụng chính thức và cách đưa thư viện Member vào luồng người dùng.

## 12. Chạy lại

```bash
pnpm exec tsc --noEmit -p tsconfig.json
pnpm exec vitest run client/src/modules/arranger-studio
pnpm exec vitest run
pnpm build:static && pnpm build:sites && pnpm test:sites
pnpm exec vite build --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
# Chromium (cần máy chủ Lab):
ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts   # http://127.0.0.1:4186/
ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node client/src/modules/arranger-studio/tools/check-config-restore.mjs <thư mục kết quả>
ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node client/src/modules/arranger-studio/tools/check-style-manager.mjs <thư mục kết quả>
ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node client/src/modules/arranger-studio/tools/check-style-isolation.mjs <thư mục kết quả>
# Worker build thật + D1 bền + hai trình duyệt (cần Miniflare ngoài repo):
ARRANGER_MINIFLARE_DIR=<thư mục có node_modules/miniflare> ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
  node client/src/modules/arranger-studio/tools/check-style-server.mjs <thư mục ngoài repo>
ARRANGER_MINIFLARE_DIR=<thư mục có node_modules/miniflare> pnpm exec tsx client/src/modules/arranger-studio/tools/check-style-recovery.mjs \
  <thư mục ngoài repo>/persist <thư mục kết quả> <thư mục ngoài repo>/style-library-backup.json
```
Đặc tả API, quy ước lỗi, giới hạn đã đo và cách chạy kiểm thử: `docs/arranger-studio/style-library-api.md`.
