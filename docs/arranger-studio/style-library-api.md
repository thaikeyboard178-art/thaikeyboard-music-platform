# Style Library — API Specification (MT-05V2.R04)

Hợp đồng HTTP giữa `HttpCatalogStore` (client) và Worker. Mã nguồn: `client/src/modules/arranger-studio/style-library/api.ts` (hợp đồng dùng chung),
`server/http.ts` (router), `server/d1-store.ts` (lưu trữ), `worker/styles.js` (nối vào Worker). Kiến trúc: [style-library-architecture.md](style-library-architecture.md).
Mô hình dữ liệu: [style-data-model.md](style-data-model.md).

## 1. Nguyên tắc

- **Danh tính** do nền tảng cấp (`identity(request)` trong `worker/member.js`). Client **không** gửi và server **không** tin `actor`, `role`, `createdBy`, `confirmedBy` trong body: người thực hiện luôn là tài khoản đang đăng nhập.
- **Quyền admin** = `member_profiles.role = 'admin'` (cùng truy vấn với `worker/admin.js`). Người dùng thường chỉ đọc bản đã xuất bản.
- **Ghi** đi qua `assertWriteContext` (403 khác nguồn / `Sec-Fetch-Site: cross-site`; 409 `X-Member-Account` không khớp tài khoản đang đăng nhập; 415 không phải `application/json`) rồi `readBody` (413 quá lớn, 400 JSON sai).
- **Mọi lần ghi vào một Style hiện có** phải mang `If-Match: "<version>"` (số `version` của Style hoặc danh mục mà client dựa vào). Thiếu ⇒ 428; lệch ⇒ 409. Một lần ghi là **một** `db.batch` nguyên tử (kiểm điều kiện, ghi dữ liệu, tăng `version`, ghi `style_audit`).
- Không có `DELETE`. Xóa cứng không tồn tại trong hợp đồng; gỡ mềm là `unpublish`, thu hồi cứng là `revoke`.
- Bản nháp không bao giờ đi qua API người dùng.

## 2. Quy ước chung

| Header | Hướng | Ý nghĩa |
|---|---|---|
| `X-Member-Account: <account>` | yêu cầu ghi | Phải bằng `account` của phiên (`GET /api/styles/session`). `HttpCatalogStore` tự lấy và gửi. |
| `If-Match: "<n>"` | yêu cầu ghi lên bản ghi có sẵn | Token phiên bản lạc quan. |
| `If-None-Match` | `GET` của người dùng | Xác thực lại bằng ETag; trả `304` không có thân. |
| `ETag` | phản hồi | Admin: `"<version>"` của Style. Người dùng: `W/"cat-<catalogVersion>"` cho danh mục; `W/"<24 ký tự đầu của SHA-256(contentHash, danh mục, availability)>"` cho một revision. |
| `Cache-Control` | phản hồi | Admin: `private, no-store`. Người dùng: `private, no-cache` (luôn xác thực lại, không cache công khai dài hạn). |

Lỗi luôn là `{ "error": "<thông điệp tiếng Việt>", "code": "<mã>", "issues"?: string[] }`.

| HTTP | `code` | Khi nào |
|---|---|---|
| 400 | `invalid` | JSON sai, trường sai kiểu |
| 401 | `unauthenticated` | Chưa đăng nhập (kèm `WWW-Authenticate: Platform`) |
| 403 | `forbidden` | Không phải admin; ngữ cảnh ghi không hợp lệ |
| 404 | `not-found` | Style, revision hoặc danh mục không có / chưa từng xuất bản (nháp không lộ ra cho người dùng) |
| 405 | `method` | Sai phương thức (kèm `Allow`) |
| 409 | `conflict` · `immutable` | Token lệch; tên danh mục trùng; sửa revision đã đóng băng; `X-Member-Account` sai |
| 410 | `revoked` | Revision đã bị thu hồi cứng |
| 413 | `too-large` | Tài liệu quá giới hạn (§7) |
| 415 | — | Không phải JSON |
| 422 | `invalid` · `blocked` | Không qua cổng kiểm tra (`issues[]`); xuất bản bị chặn |
| 428 | `precondition` | Thiếu `If-Match` |
| 503 | `unavailable` | D1/Worker không dùng được. Dữ liệu **chưa** được lưu. |

## 3. Người dùng đã đăng nhập (chỉ đọc)

| Route | Trả về |
|---|---|
| `GET /api/styles/session` | `{ account, name, role: "admin" \| "member" }`. Giao diện chỉ dùng để ẩn những gì server sẽ từ chối. |
| `GET /api/styles/catalog` | `{ version, categories: [{id, name, order, styles}], styles: PublishedSummary[] }` — chỉ danh mục có Style đang xuất bản. `ETag: W/"cat-<version>"`; so khớp `If-None-Match` chỉ tốn một truy vấn nhỏ và trả `304`. |
| `GET /api/styles/:id` | Revision đang xuất bản (`PinnedDto`, `availability: "current"`). 404 nếu Style là nháp / đã gỡ / không có. |
| `GET /api/styles/:id/revisions/:n` | Revision dự án đã ghim: `availability` = `current` · `superseded` · `withdrawn`. **410 `revoked`** nếu đã thu hồi cứng. 404 nếu là nháp. |

DTO người dùng chỉ có tên, mô tả, thẻ, danh mục, tempo, số chỉ nhịp, băm nội dung và tài liệu phát (`PlaybackDocument`). **Không** có quyền sử dụng,
người tạo/xuất bản, nhật ký, cảnh báo nhập, file nguồn, mapping Yamaha hay CASM thô. Có kiểm thử allow-list (`style-api.test.ts`, `check-style-server.mjs`).

## 4. Quản trị viên (`/api/admin/styles`, luôn `private, no-store`)

| Route | Body | Kết quả |
|---|---|---|
| `GET /` `?status&categoryId&query` | — | `StyleSummary[]` |
| `POST /` | `{categoryId, document}` | `201` `StyleRevision` (Style mới, bản nháp 1) |
| `GET /:id` | — | `StyleDetail` (`record` + `revisions[]` không kèm tài liệu); `ETag` = `version` |
| `PUT /:id/draft` | `{categoryId, document, expectedRevision?}` + `If-Match` | `StyleRevision`. Nếu bản mới nhất là nháp thì ghi đè nháp đó; nếu đã xuất bản/gỡ thì mở bản nháp kế tiếp. |
| `GET /:id/revisions/:n` | — | `StyleRevision` (có tài liệu và `styleVersion`) |
| `GET /:id/revisions/:n/publish-check` | — | `Issue[]` chặn xuất bản |
| `GET /:id/revisions/:n/export` | — | `StyleExport` (tải về; không đổi dữ liệu) |
| `POST /:id/revisions/:n/publish` | `{acknowledgedWarnings}` + `If-Match` | `StyleRevision` đã xuất bản. Chạy lại `validatePublish` ở server. |
| `POST /:id/unpublish` | `{}` + `If-Match` | `StyleRecord`. Gỡ mềm: dự án đã ghim vẫn phát. |
| `POST /:id/revisions/:n/revoke` | `{reason}` (5–400 ký tự) + `If-Match` | `StyleRecord`. **Thu hồi cứng**, không hoàn tác, ghi lý do vào nhật ký. |
| `POST /preflight` | `{categoryId, document}` | `{draft: Issue[], publish: Issue[]}` — chỉ đọc |
| `POST /save-as` | `{categoryId, document, derivedFrom?}` | `201` Style mới (quyền sử dụng phải xác nhận lại) |
| `GET /categories` `?includeArchived=1` | — | `StyleCategory[]` |
| `POST /categories` | `{name, description?}` (tạo) hoặc `{id, name, description?}` + `If-Match` (đổi tên) | `StyleCategory` |
| `POST /categories/reorder` | `{ids[]}` (≤ 30) | `StyleCategory[]` (token là `categories_version`) |
| `POST /categories/:id/archive` | `{archived}` | `StyleCategory` |
| `GET /audit` `?styleId&limit` | — | `style_audit` (mới nhất trước) |
| `GET /backup` | — | Tệp sao lưu JSON (§8) kèm `Content-Disposition`; ghi nhật ký `backup.export` |

Server **đóng dấu** `rights.confirmedBy/At` từ tài khoản admin đang đăng nhập (client chỉ gửi `confirmed: true`).

## 5. Đồng thời

- `styles.version` tăng ở mọi thay đổi của Style. `style_categories.version` tăng khi đổi tên/lưu trữ. `style_catalog_meta.categories_version` bảo vệ thứ tự danh mục.
- `style_catalog_meta.catalog_version` (ETag của danh mục người dùng) tăng khi **xuất bản, gỡ, thu hồi hoặc đổi danh mục**, **không** tăng khi chỉ lưu nháp.
- Ghi có điều kiện: câu lệnh đầu của batch là `INSERT INTO style_guard … SELECT … WHERE NOT (<điều kiện>)` (`CHECK` luôn sai) nên **cả batch rollback** khi điều kiện không còn đúng ⇒ 409. Hai admin ghi cùng lúc: một bên thành công, bên kia nhận 409 và không có gì bị ghi đè.
- Trigger SQLite (`style_revision_frozen`, `…_state_machine`, `…_revoked_final`, `…_no_delete`, `style_no_delete`, `style_pointer_valid`, `style_audit_no_update/delete`) ép bất biến ngay cả khi mã ứng dụng có lỗi.
- Giao diện: sau khi đồng bộ trạng thái xuất bản, trình soạn thảo chỉ nhận token mới khi **nội dung và số revision mới nhất không đổi**; nếu người khác đã lưu nội dung, lần lưu kế tiếp bị từ chối là xung đột thật.

## 6. Thu hồi cứng so với gỡ mềm

| | `unpublish` | `revoke` |
|---|---|---|
| Thư viện người dùng | Biến mất ngay (catalog tăng version) | Biến mất ngay |
| Dự án đã ghim revision | **Vẫn phát** (`withdrawn`/`superseded`) | **410** — server không phát nữa |
| Dữ liệu, lịch sử, nhật ký | Giữ | Giữ (revision ở trạng thái `revoked`, cuối cùng) |
| Lý do | Không bắt buộc | Bắt buộc, 5–400 ký tự |
| Giới hạn | — | Không thu hồi được bản đã tải về máy người dùng hoặc đã nằm trong cache trình duyệt cho tới lần xác thực lại kế tiếp (`no-cache` bắt buộc xác thực lại) |

## 7. Giới hạn và kích thước đã đo

| Giới hạn | Giá trị | Ghi chú |
|---|---|---|
| Tài liệu Style (canonical JSON) | ≤ 4 MiB; cảnh báo `size` từ 1,5 MB | Fixture sff1 thực tế 237 KB |
| Lưu trữ | JSON chuẩn → gzip → base64 trong **một** cột `document_gzip_b64` mỗi revision | Nén ≈ 40–50 lần với tài liệu thật; CHECK ≤ 1.500.000 ký tự |
| D1 (nguồn: tài liệu công khai qua tìm kiếm, chưa đọc trực tiếp được trang gốc) | 2.000.000 byte mỗi hàng/chuỗi, 100 KB mỗi câu SQL, 100 tham số, 1000 truy vấn/invocation (Paid), 50 (Free) | Không chia khúc tùy ý; `TestD1` mô phỏng các giới hạn này |
| Truy vấn mỗi yêu cầu | Tối đa 14 (đo: tạo nháp 10, lưu nháp 14, xuất bản 12, danh mục 3, đọc bản đã xuất bản 1–2, thu hồi 8) | Dưới mức 50 của gói Free |
| Thân yêu cầu | Tài liệu 6 MiB; còn lại 8 KiB | Hằng số `maxDocumentRequestBytes`, `maxSmallRequestBytes` |
| CPU | `validatePublish` ≈ 20 ms với sff1; 52 ms với 1,2 MB; 224 ms với 4,8 MB | Gói Free giới hạn 10 ms CPU: rủi ro nếu chạy trên gói Free (chưa xác định gói của Sites) |

## 8. Sao lưu và khôi phục

- `GET /api/admin/styles/backup` xuất toàn bộ thư viện (danh mục, Style, revision kèm tài liệu nén, tham chiếu âm thanh, nhật ký, phiên bản) thành một JSON `thaikeyboard-style-library-backup` v1, có `counts` và `digest` SHA-256 trên `tables`.
- Khôi phục là **hàm** `restoreBackup(db, file, actor)` (`server/backup.ts`), **không** phải endpoint HTTP, và **chỉ vào kho trống** vừa migrate: từ chối khi file sai digest/số lượng/hình dạng, khi có cột lạ, khi một revision đã đóng băng không còn khớp `content_hash`, hoặc khi kho đã có Style. Sau khi khôi phục `catalog_version` tăng một để mọi thư viện đang mở xác thực lại.
- Nếu khôi phục dừng giữa chừng: hủy CSDL đó và khôi phục lại từ migrate mới (không cố sửa tiếp).
- Kiểm chứng: `tools/check-style-recovery.mjs` (workerd thật): bản sao lưu do admin tải → D1 mới → khôi phục → so Style ID, Revision, Category, content hash, trạng thái xuất bản, tham chiếu âm thanh và dấu vân tay thư viện.

## 9. Nhật ký `style_audit`

Bảng riêng, chỉ thêm (trigger chặn `UPDATE`/`DELETE`), không đụng `admin_audit` dùng chung. Hành động: `category.create|update|reorder|archive`, `style.draft|publish|unpublish|revoke|save-as|export`,
`backup.export|restore`. Mỗi dòng có `outcome` = `success` · `conflict` · `rejected`. Thành công được ghi **trong cùng batch** với thay đổi; xung đột/từ chối được ghi riêng theo nỗ lực tốt nhất.
401/403 không được ghi (tránh khuếch đại ghi do kẻ lạ gây ra).

## 10. Chạy kiểm thử

```bash
# đơn vị + hợp đồng (memory, D1 giả lập bằng node:sqlite, HttpCatalogStore → Worker → D1)
pnpm exec vitest run client/src/modules/arranger-studio/style-library

# trên workerd thật: Worker đã build + D1 lưu bền + hai trình duyệt Chromium (Admin A, Member B)
pnpm build:sites
ARRANGER_CORE_SOUND_ASSETS=/đường/dẫn/sound-assets pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts &
ARRANGER_MINIFLARE_DIR=/thư-mục-có-miniflare ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
  node client/src/modules/arranger-studio/tools/check-style-server.mjs /thư-mục-ngoài-repo/r04
ARRANGER_MINIFLARE_DIR=/thư-mục-có-miniflare pnpm exec tsx client/src/modules/arranger-studio/tools/check-style-recovery.mjs \
  /thư-mục-ngoài-repo/r04/persist /thư-mục-ngoài-repo/r04-recovery /thư-mục-ngoài-repo/r04/style-library-backup.json
```

Kịch bản cô lập Draft/Revision (R04 §6) cũng chạy trên kho IndexedDB trong Chromium thật, không cần server:

```bash
ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node client/src/modules/arranger-studio/tools/check-style-isolation.mjs /thư-mục-ngoài-repo/r04-isolation
```

`style-server-testbed.mjs` chỉ dùng cho kiểm thử: nó đóng vai nền tảng đăng nhập bằng cookie `tk-test-user` và **xóa** mọi header `oai-*` do trình duyệt gửi. Miniflare không phải phụ thuộc của repo.
Cổng 4190 bị Fetch/Chromium chặn; dùng 4196.
