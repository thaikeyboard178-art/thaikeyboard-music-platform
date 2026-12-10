# Style Library — Persistence Architecture Specification (MT-05V2.R03)

**Trạng thái: R04 đã triển khai bản kiểm thử trên Worker + D1 (xem §14).** Các §1–§13 bên dưới là đề xuất gốc của R03, được giữ để đối chiếu; §14 ghi **điều đã làm và chỗ khác đề xuất**.
Khi §14 và các mục trước mâu thuẫn, §14 đúng. R03 chỉ đọc hạ tầng; R04 được duyệt chạm đúng bốn hạng mục dùng chung (xem §14.1).
Mô hình dữ liệu: [style-data-model.md](style-data-model.md).

## 1. Hai khu vực, một Engine

| | A. Admin Style Manager | B. User Arranger Studio |
|---|---|---|
| Ai | Quản trị viên (`member_profiles.role = 'admin'`) | Người dùng đã đăng nhập |
| Làm gì | Nhập file Style, phân tích, ánh xạ section/voice, mixer, nghe thử, sửa, phân loại, lưu nháp, xuất bản, cập nhật revision, gỡ xuất bản | Chọn Style **đã xuất bản** theo thể loại, gõ hợp âm, chọn section, tempo, phát, chỉnh mixer của phiên |
| Thấy file Yamaha / CASM / mapping? | Có (trong Nâng cao) | **Không bao giờ** |
| Ghi dữ liệu Style Library | Có, qua API quản trị | Không. Chỉ đọc bản đã xuất bản |

Cả hai dùng chung **một** Arranger Engine, **một** Style Data Format (`StudioStyle` schema 2) và **một** Sound Library. Không có Engine thứ hai.
Tương lai AI Style Generator ghi **bản nháp** qua cùng hợp đồng quản trị (`AdminCatalogStore`), đi qua cùng cổng xuất bản.

## 2. Điều đã kiểm chứng trên nền tảng (chỉ đọc)

| Phát hiện | Bằng chứng | Hệ quả cho thiết kế |
|---|---|---|
| Triển khai là **ChatGPT Sites**: Worker + tài sản client nhúng sẵn | `worker/index.js` (`import assets from "sites:client-assets"`), `scripts/build-sites.mjs` | Backend Style Library là **route mới trong Worker**, không phải server Node riêng |
| CSDL là **D1 (SQLite)**, binding `DB`; migration Drizzle `drizzle/0000…0005` | `.openai/hosting.json`, `db/schema.ts` | Bảng Style Library = migration `0006` + định nghĩa Drizzle |
| **Không có object storage**: `"r2": null` | `.openai/hosting.json` | Tài liệu Style lưu trong D1 (xem §4). Dùng R2 cần chủ dự án duyệt thay đổi binding |
| Xác thực = header danh tính của nền tảng (`oai-authenticated-user-id/email/full-name`) | `worker/member.js` `identity()` | Dùng lại `identity()`; không tự làm đăng nhập |
| Phân quyền admin = `member_profiles.role`, kiểm mỗi request bằng `requireAdmin` | `worker/admin.js` | Mọi route ghi Style Library gọi cùng kiểu kiểm tra phía server |
| Chống CSRF/đổi tài khoản cho thao tác ghi: `assertWriteContext` (sec-fetch-site, origin, `X-Member-Account`, JSON) và `readBody(limit)` | `worker/member.js` | Dùng nguyên cơ chế; đặt `limit` theo kích thước tài liệu Style |
| Bảng `admin_audit` (id, actor, action, target, occurred_at, outcome, before/after_role) | `db/schema.ts` | Có chỗ ghi nhật ký; xem §6 về dùng lại hay bảng riêng |
| `db.batch([...])` có sẵn (giao dịch nguyên tử của D1) | `worker/scored.js` | Xuất bản = một batch |
| Trang `/admin` phục vụ `Cache-Control: private, no-store`; `/assets/` bất biến 1 năm | `worker/index.js` | Mẫu caching có sẵn để theo |
| `server/` (Express/MySQL, `pnpm build`/`pnpm db:push`) là mã khởi tạo cũ, README nêu “không bắt buộc” và không được module hiện tại gọi; bản chạy trên Sites là Worker + D1 | `README.md` dòng 28, 49 | **Không** dựa vào |
| Hàng D1 giới hạn khoảng 2 MB | tài liệu D1; kiểm tra `validateDraft` cảnh báo > 1,5 MB | Style lớn phải chia khối (§4) |

Kích thước đo được: Style chủ `acousticPopMaster` ≈ **25 KB** canonical JSON; Style kiểm thử một ô nhịp ≈ 4 KB. Style Yamaha thật nhiều ô nhịp chưa được đo trong R03 (ước tính vài trăm KB, **chưa kiểm chứng**);
vì chưa biết chắc có dưới giới hạn hàng hay không, kiến trúc phải có đường chia khối hoặc R2.

## 3. Sơ đồ luồng dữ liệu

```mermaid
flowchart LR
  subgraph Admin["A. Khu vực quản trị (role = admin)"]
    SM["Style Manager<br/>(Import Lab + Editor + Save Style)"]
  end
  subgraph Worker["Worker (route mới /api/admin/styles, /api/styles)"]
    AAPI["Admin API<br/>requireAdmin + assertWriteContext<br/>validatePublish (cùng mã với client)"]
    PAPI["Public read API<br/>chỉ revision đã xuất bản"]
  end
  subgraph D1["D1 (binding DB)"]
    CAT[("style_categories")]
    STY[("styles")]
    REV[("style_revisions<br/>+ style_revision_chunks")]
    AUD[("style_audit")]
    CV[("style_catalog_meta.version")]
  end
  SL["Sound Library 03D<br/>24 preset / 401 mẫu<br/>(không nằm trong D1)"]
  subgraph User["B. Arranger Studio (người dùng)"]
    LIB["Style Library UI<br/>danh mục · tìm · nghe thử · chọn"]
    ENG["Arranger Engine<br/>(duy nhất)"]
    PRJ["Project<br/>ghim styleId@revision"]
  end
  SM -- "Lưu nháp / Xuất bản / Gỡ / Lưu thành mới" --> AAPI
  AAPI -- "db.batch (nguyên tử)" --> D1
  AAPI -. "tham chiếu instrumentId + revision" .-> SL
  D1 --> PAPI
  PAPI -- "danh mục, danh sách (ETag theo catalog version)" --> LIB
  PAPI -- "revision bất biến (ETag = contentHash)" --> ENG
  LIB --> PRJ
  PRJ -- "resolvePinned(styleId, revision)" --> PAPI
  ENG -. "nạp mẫu theo soundRefs" .-> SL
```

Luồng xuất bản (tuần tự):

```mermaid
sequenceDiagram
  participant A as Admin (Style Manager)
  participant W as Worker /api/admin/styles
  participant D as D1
  participant U as Người dùng
  A->>W: POST /:id/revisions/:n/publish (JSON, X-Member-Account)
  W->>W: identity() + requireAdmin + assertWriteContext + readBody(limit)
  W->>D: đọc revision n, bảng Sound Library hiện hành
  W->>W: validatePublish (quyền, Main, nhạc cụ, biên dịch từng section)
  W->>D: batch: revision n → published (+contentHash); revision cũ → superseded;<br/>styles.published_revision = n; catalog.version += 1; style_audit
  W-->>A: 200 {revision, contentHash} hoặc 409/422 kèm danh sách lỗi
  U->>W: GET /api/styles (If-None-Match: version cũ)
  W-->>U: 200 danh sách mới (ETag mới)
```

## 4. Dữ liệu nào ở đâu

| Dữ liệu | Nơi lưu | Lý do |
|---|---|---|
| Danh mục, danh tính Style, con trỏ `published_revision`, trạng thái, tên/tempo/số chỉ nhịp/tag (chiếu để liệt kê) | **D1**, bảng quan hệ | Truy vấn, lọc, sắp xếp, giao dịch |
| `StyleDocument` (canonical JSON) của từng revision | **D1** `style_revision_chunks` (khối ≤ ~900 KB, nối theo `seq`); `style_revisions` giữ `byte_length`, `chunk_count`, `content_hash` | Không có R2. Chia khối bảo đảm không vượt giới hạn hàng |
| Tham chiếu Sound Library (`packId/Revision`, `instrumentId/Revision`) | D1 `style_sound_refs` (chiếu) + bên trong tài liệu | Truy vấn “Style nào dùng nhạc cụ X” khi Sound Library đổi |
| Nhật ký thao tác | D1 `style_audit` | Truy vết ai xuất bản/gỡ |
| Mẫu âm của Sound Library (401 mẫu) | **Ngoài D1**, **ngoài Git** (đã chốt từ R01–R02) | Dung lượng lớn; cách phục vụ trong production là hạng mục riêng, **R03 không quyết định** |
| File Yamaha gốc (.sty) | **Không lưu** trong thư viện; chỉ `source.sha256` và `fileName` | Người dùng không bao giờ thấy; tránh lưu nội dung có thể có bản quyền |
| Cache trình duyệt / IndexedDB | **Không** phải kho chính thức | Chỉ là cache đọc (§7) |

**Phương án R2 (tùy chọn, cần duyệt):** nếu Style thực tế thường vượt ~1,5 MB, đề nghị thêm binding R2 (hiện `r2: null`) và lưu tài liệu ở
`styles/<styleId>/<revision>-<contentHash>.json`; D1 chỉ giữ siêu dữ liệu. Đây là thay đổi cấu hình hosting nên **không** làm trong R03.
Hợp đồng `StyleCatalogStore` không đổi giữa hai phương án.

## 5. Lược đồ D1 đề xuất (migration `0006_style_library.sql`, **chưa tạo trong repo**)

```sql
CREATE TABLE style_categories (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
  sort_order INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE styles (
  id TEXT PRIMARY KEY,                         -- sty_<12 hex>, sinh ở server
  category_id TEXT NOT NULL REFERENCES style_categories(id),
  latest_revision INTEGER NOT NULL,
  published_revision INTEGER,                  -- NULL = nháp hoặc đã gỡ
  ever_published INTEGER NOT NULL DEFAULT 0,
  derived_style_id TEXT, derived_revision INTEGER,
  created_at INTEGER NOT NULL, created_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL
);
CREATE TABLE style_revisions (
  style_id TEXT NOT NULL REFERENCES styles(id),
  revision INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('draft','published','superseded','withdrawn')),
  schema_version INTEGER NOT NULL,
  name TEXT NOT NULL, description TEXT NOT NULL, tags_json TEXT NOT NULL,
  tempo_bpm INTEGER NOT NULL, meter_numerator INTEGER NOT NULL, meter_denominator INTEGER NOT NULL,
  rights_basis TEXT, rights_confirmed INTEGER NOT NULL DEFAULT 0,
  source_kind TEXT NOT NULL, source_sha256 TEXT,
  byte_length INTEGER NOT NULL, chunk_count INTEGER NOT NULL, content_hash TEXT,
  created_at INTEGER NOT NULL, created_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL,
  published_at INTEGER, published_by TEXT, withdrawn_at INTEGER, withdrawn_by TEXT,
  PRIMARY KEY (style_id, revision)
);
CREATE TABLE style_revision_chunks (
  style_id TEXT NOT NULL, revision INTEGER NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL,
  PRIMARY KEY (style_id, revision, seq)
);
CREATE TABLE style_sound_refs (
  style_id TEXT NOT NULL, revision INTEGER NOT NULL,
  pack_id TEXT NOT NULL, pack_revision TEXT NOT NULL, instrument_id TEXT NOT NULL, instrument_revision TEXT NOT NULL,
  PRIMARY KEY (style_id, revision, instrument_id)
);
CREATE TABLE style_audit (
  id TEXT PRIMARY KEY, occurred_at INTEGER NOT NULL, actor TEXT NOT NULL,
  action TEXT NOT NULL, target TEXT NOT NULL, outcome TEXT NOT NULL
);
CREATE TABLE style_catalog_meta (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), version INTEGER NOT NULL);
CREATE INDEX style_published ON styles (published_revision, category_id);
CREATE INDEX style_revisions_state ON style_revisions (state, style_id);
CREATE INDEX style_audit_chronology ON style_audit (occurred_at, id);
```

Bất biến phải được ép **ở server**, không tin giao diện: trigger hoặc kiểm tra trong batch khiến `UPDATE`/`DELETE` lên `style_revisions`/`style_revision_chunks`
bị từ chối khi `state != 'draft'` (chỉ cho phép chuyển trạng thái `published→superseded|withdrawn`, `withdrawn→published` khi khớp hash).
Đồng thời: `saveDraft` dùng `UPDATE … WHERE latest_revision = ?expected` và kiểm `meta.changes`; lệch ⇒ HTTP 409 (tương ứng `CatalogError("conflict")`).

## 6. API đề xuất (route mới trong Worker; **cần duyệt chạm `worker/index.js`**)

| Phương thức & đường dẫn | Quyền | Tương ứng hợp đồng |
|---|---|---|
| `GET /api/admin/styles/categories` · `POST` · `PUT /:id` · `POST /reorder` · `POST /:id/archive` | admin | `listCategories/saveCategory/reorderCategories/archiveCategory` |
| `GET /api/admin/styles?categoryId&status&q` | admin | `listStyles` |
| `GET /api/admin/styles/:id` · `GET /:id/revisions/:n` | admin | `getStyle/getRevision` |
| `POST /api/admin/styles/preflight` · `GET /:id/revisions/:n/check` | admin | `preflight/checkPublish` |
| `POST /api/admin/styles` (tạo) · `PUT /:id/draft` (`expectedRevision`) | admin | `saveDraft` |
| `POST /api/admin/styles/:id/revisions/:n/publish` | admin | `publish` |
| `POST /api/admin/styles/:id/unpublish` | admin | `unpublish` |
| `POST /api/admin/styles/save-as` | admin | `saveAsNew` |
| `GET /api/admin/styles/:id/revisions/:n/export` | admin | `exportRevision` |
| `GET /api/styles/categories` · `GET /api/styles?categoryId&q` | đã đăng nhập | `listPublishedCategories/listPublished` |
| `GET /api/styles/:id` | đã đăng nhập | `getPublished` |
| `GET /api/styles/:id/revisions/:n` | đã đăng nhập | `resolvePinned` |

- Mọi route ghi: `identity()` → `requireAdmin` → `assertWriteContext` → `readBody(limit)` → xác thực lại bằng **cùng** `validateDraft/validatePublish` (mã dùng chung với client, nhưng server là bên quyết định).
- Mã lỗi: 401 chưa đăng nhập, 403 không phải admin, 409 xung đột revision/tài khoản, 413 quá lớn, 415 không phải JSON, 422 không qua cổng (kèm `issues[]`), 404 không tìm thấy.
- Nhật ký: ghi vào `style_audit` (đề xuất bảng riêng để Module 5 không đổi giao diện xem `admin_audit` dùng chung); có thể phản chiếu sang `admin_audit` nếu chủ dự án muốn một dòng thời gian duy nhất.
- Người dùng chỉ đọc được `published_revision` hiện hành, hoặc revision cụ thể đã `published|superseded` (và `withdrawn` theo quyết định §10). **Không bao giờ** phục vụ `draft`.

## 7. Cache và vô hiệu hóa

| Tài nguyên | Header | Cơ chế |
|---|---|---|
| `GET /api/admin/styles…` | `private, no-store` | Giống `/admin`; dữ liệu nháp không được cache |
| `GET /api/styles`, `/categories` | `private, no-cache` + `ETag: "cat-<version>"` | `style_catalog_meta.version` tăng trong **cùng batch** với mọi xuất bản/gỡ/đổi danh mục ⇒ client gửi `If-None-Match`, nhận 304 nếu chưa đổi |
| `GET /api/styles/:id/revisions/:n` (published, superseded) | `public, max-age=31536000, immutable` + `ETag: "<contentHash>"` | Nội dung revision bất biến nên không cần vô hiệu hóa |
| Revision `withdrawn` | `no-cache` + ETag | Phải kiểm tra lại để thu hồi có hiệu lực nhanh |
| Phía client | Cache bộ nhớ theo `styleId@revision`; danh sách làm mới theo ETag | IndexedDB/LocalStorage **không** là kho chính thức |

Vô hiệu hóa = tăng `catalog.version` + URL theo revision. Không dùng URL “mới nhất” có thời hạn dài.

## 8. Sao lưu và khôi phục

1. **Xuất định kỳ** (thao tác quản trị; tác vụ định kỳ chỉ khi nền tảng Sites hỗ trợ, chưa kiểm chứng): `StyleExport` JSON của mọi revision đã xuất bản, kèm `contentHash`, lưu ngoài D1 (tải về / kho của chủ dự án). `exportRevision` đã tồn tại và chỉ đọc.
2. **Khôi phục** = nhập lại `StyleExport` qua `validateDraft/validatePublish` (chưa làm ở R03; đã ghi giới hạn) và đối chiếu `contentHash`; revision khôi phục giữ nguyên Style ID và số revision để dự án đã ghim vẫn phát.
3. Dùng tính năng khôi phục theo thời điểm / xuất của D1 do nền tảng cung cấp cho sự cố mức CSDL (cần chủ dự án xác nhận gói dịch vụ hỗ trợ gì).
4. Thao tác phá hủy (xóa cứng revision đã xuất bản) **không có** trong hợp đồng: chỉ `unpublish` (mềm). Xóa vĩnh viễn nếu cần phải là quy trình admin riêng, có nhật ký.

## 9. Dự án ghim revision (pin)

Dự án lưu `{ styleId, revision, contentHash }`, không lưu “Style mới nhất”. Mở dự án gọi `resolvePinned`:

| `availability` | Ý nghĩa | UI người dùng |
|---|---|---|
| `current` | Revision đang xuất bản | Phát bình thường |
| `superseded` | Có bản mới hơn | Phát bản đã ghim; gợi ý “Có phiên bản mới” (người dùng tự chọn nâng cấp) |
| `withdrawn` | Đã gỡ khỏi thư viện | Phát bản đã ghim theo mặc định (gỡ mềm); báo “Style đã gỡ khỏi thư viện” |

Một revision đã xuất bản **không bao giờ bị sửa**, nên dự án không đổi âm thanh âm thầm khi quản trị viên cập nhật Style.

## 10. Quyết định chủ dự án cần đưa ra trước R04

1. **Phê duyệt kiến trúc**: Worker + D1 (không R2) như §2–§6, hay thêm R2 (§4)?
2. **Duyệt thay đổi hạ tầng dùng chung**: route mới trong `worker/index.js`/module Worker mới, migration `0006`, cập nhật `db/schema.ts`. R03 không làm.
3. **Gỡ mềm hay thu hồi cứng** khi có sự cố bản quyền (xem style-data-model.md §6).
4. **Một dòng thời gian audit** (`admin_audit` dùng chung) hay `style_audit` riêng (§6).
5. **Phục vụ mẫu âm Sound Library trong production** (401 mẫu, ngoài Git): ai lưu, ở đâu, cache ra sao. Hạng mục độc lập với Style Library.
6. Người dùng chưa đăng nhập có xem thư viện Style không (đề xuất: yêu cầu đăng nhập, như phần còn lại của nền tảng).

## 11. Ánh xạ từ bản kiểm thử R03 sang production

| Thành phần | R03 (kiểm thử, **không phải kho chính thức**) | Production (đề xuất) |
|---|---|---|
| Hợp đồng | `StyleCatalogStore` (`store.ts`) | Giữ nguyên; client gọi API qua `HttpCatalogStore` |
| Lưu | `StyleCatalog` + `IndexedDbBackend` (một snapshot, so sánh-rồi-ghi) | Worker + D1, từng dòng, `db.batch` |
| Danh tính admin | `testAdmin` cố định | `identity()` + `requireAdmin` |
| Nhãn giao diện | “Kho thử nghiệm trong trình duyệt — CHƯA lưu lên server” (`savesToServer: false`) | “Đã lưu lên thư viện” chỉ khi API trả 2xx |
| Cổng xuất bản | `validatePublish` ở client | Cùng mã chạy lại ở server |
| Dữ liệu | Mất khi xóa dữ liệu trình duyệt | Sao lưu §8 |

## 12. Chạy và xem thử bản kiểm thử R03

```bash
# Trong thư mục worktree của nhánh mt-05v2-arranger-studio
ARRANGER_CORE_SOUND_ASSETS=/đường/dẫn/tới/sound-assets pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
# mở http://127.0.0.1:4186/ — ba tab: "Style Editor", "Quản lý kho", "Thư viện người dùng"
```

`sound-assets` là thư mục mẫu âm của Core Sound Library 03D (gói ZIP đã bàn giao ở R02; không nằm trong Git).
Trên tab Style Editor chọn một file Style mẫu (ví dụ `lab-original-lantern-waltz.sty` trong `style-lab/fixtures/`), chọn nhạc cụ, nghe thử, bấm “Lưu Style…”.

Kiểm thử tự động:

```bash
pnpm exec vitest run client/src/modules/arranger-studio/style-library
ARRANGER_PLAYWRIGHT_MODULE=<đường dẫn module playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
  node client/src/modules/arranger-studio/tools/check-style-manager.mjs <thư mục ảnh/kết quả>
```

## 13. Rủi ro và giới hạn

- Kho thử nghiệm chỉ tồn tại trong một trình duyệt: xóa dữ liệu trang là mất. Giao diện luôn nói rõ điều này.
- Chia khối D1 làm tăng số truy vấn khi nạp Style lớn; đo lại với Style thật trước khi chọn giữa chia khối và R2.
- `validatePublish` biên dịch từng section: tốn CPU ở Worker với Style rất lớn; có thể chạy ở client rồi server chỉ kiểm lại các cổng rẻ + băm, nhưng khi đó phải có lý do bảo mật được duyệt (mặc định: server chạy đủ).
- Chưa có nhập lại `StyleExport`, thu hồi cứng, giao diện nối lại file nguồn (xem Audit R03).

## 14. R04 — Điều đã triển khai và khác với đề xuất

Trạng thái: **bản kiểm thử trên Worker + D1, đã chạy trên workerd thật với D1 lưu bền**; chưa deploy, chưa migrate production, chưa merge `main`. Đặc tả HTTP: [style-library-api.md](style-library-api.md). Mẫu âm: [sound-library-delivery.md](sound-library-delivery.md).

### 14.1 Hạ tầng dùng chung đã chạm (đúng phạm vi được duyệt)

| Tệp | Thay đổi |
|---|---|
| `worker/index.js` | +3 dòng: import và `if (isStylePath(pathname)) return handleStyles(request, env);` đặt **trước** handler `/api/admin` chung và trước migration dữ liệu không liên quan |
| `worker/styles.js` (mới) | Chỉ là keo mỏng: truyền `identity`, `assertWriteContext`, `readBody` của nền tảng vào router Style Library; kiểm admin bằng cùng truy vấn với `admin.js` |
| `drizzle/0006_style_library.sql` + `drizzle/meta/_journal.json` + `drizzle/meta/0006_snapshot.json` | Bảng `style_*` và 8 trigger; **không** sửa bảng có sẵn |
| `db/schema.ts` | Khai báo Drizzle cho các bảng `style_*` |

Không đổi: `worker/admin.js`, `worker/member.js`, xác thực/phân quyền, Admin Dashboard, chấm điểm, DB của module khác, `hosting.json`, binding và bí mật production.
`drizzle-kit generate` còn đề xuất `ALTER TABLE scored_sessions DROP COLUMN configuration` vì `db/schema.ts` đã lệch migration `0004` từ trước (module khác). Việc đó **không** nằm trong `0006` (sẽ làm mất dữ liệu) và được báo cáo riêng.

### 14.2 Khác với đề xuất §5

| Đề xuất R03 | R04 | Lý do |
|---|---|---|
| `styles.category_id`, `style_revision_chunks` (chia khúc) | `style_revisions.category_id`; **một** cột `document_gzip_b64` mỗi revision (JSON chuẩn → gzip → base64), CHECK ≤ 1.500.000 ký tự, trần tài liệu 4 MiB | Đo: sff1 237 KB → 5,8 KB nén (40–50 lần). Hàng ≤ 2.000.000 byte của D1 đủ, không cần chia khúc tùy ý. Danh mục thuộc **revision**: sửa lỗi cách ly Category/Revision (§14.4) |
| `state` ∈ draft/published/superseded/withdrawn | thêm `revoked` (cuối cùng, không đi tiếp) | Thu hồi cứng (quyết định mở §10.3) |
| `styles.updated_at/by` + so sánh `latest_revision` | `styles.version` tăng ở mọi thay đổi, `style_categories.version`, `style_catalog_meta.categories_version` | Token lạc quan dùng cho `If-Match` |
| `style_catalog_meta.version` | `catalog_version` (ETag người dùng) tăng khi xuất bản/gỡ/thu hồi/đổi danh mục, **không** tăng khi lưu nháp | Thư viện người dùng không phải tải lại vì admin lưu nháp |
| Bất biến “trigger hoặc kiểm tra trong batch” | **Cả hai**: 8 trigger + câu lệnh bảo vệ `style_guard` đầu batch | Batch của D1 là giao dịch; `CHECK` luôn sai làm rollback toàn bộ |
| `style_audit(id, occurred_at, actor, action, target, outcome)` | thêm `style_id`, `revision`, `detail_json`; `outcome` ∈ success/conflict/rejected; chỉ thêm | §10.4 quyết định: `style_audit` riêng, không đụng `admin_audit` |
| `sections_json` | thêm vào `style_revisions` | Danh sách section (rỗng/không) cho người dùng không cần giải nén tài liệu |

### 14.3 Quyết định mở §10 đã chốt trong R04

1. Worker + D1, **không R2** cho Style Library. R2 chỉ được đề xuất riêng cho mẫu âm (sound-library-delivery.md §4).
2. Gỡ **mềm** (`unpublish`) và thu hồi **cứng** (`revoke`, 410) đều có; xem api.md §6.
3. `style_audit` riêng.
4. Yêu cầu đăng nhập cho mọi route (`401` khi chưa đăng nhập).

### 14.4 Lỗi cách ly Category/Revision (tái hiện bằng test trước khi sửa)

Trên checkpoint R03, `categoryId` nằm trên bản ghi Style chứ không trên revision: lưu bản nháp 2 sang danh mục khác **làm đổi danh mục của bản đang xuất bản 1** ngay lúc đó (`isolation-scenario.ts`;
nhật ký lỗi trước khi sửa: `categoryId: "cat_rock"` rò vào revision đã xuất bản). Đã sửa bằng cách đưa `categoryId` vào revision; kiểm trên cả ba backend (bộ nhớ, IndexedDB, D1) bằng cùng bộ hợp đồng `describeStoreContract`.

### 14.5 Không có “im lặng chuyển sang IndexedDB”

`?library=server` chọn `HttpCatalogStore`, mặc định vẫn là kho thử nghiệm cục bộ (`IndexedDbBackend`, banner cũ). Không có đường tự động chuyển. Khi máy chủ lỗi, giao diện hiện “Lỗi kết nối — dữ liệu CHƯA được lưu”, không bao giờ “Đã lưu”. Thành công chỉ được hiện sau khi API trả 2xx.

### 14.6 Lược đồ nhanh

`style_categories` ← `style_revisions.category_id`; `styles (id, version, latest_revision, published_revision, ever_published, derived_*)` ← `style_revisions (style_id, revision, state, document_gzip_b64, content_hash, …)` ← `style_sound_refs`;
`style_catalog_meta (catalog_version, categories_version)`; `style_audit` (chỉ thêm); `style_guard` (bảng bảo vệ, luôn rỗng). Chi tiết cột: `drizzle/0006_style_library.sql`.

