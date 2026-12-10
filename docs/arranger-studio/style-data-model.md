# Style Data Model — MT-05V2.R03

Tài liệu thiết kế mô hình dữ liệu của **Style Library**. Mã nguồn tương ứng: `client/src/modules/arranger-studio/style-library/model.ts`.
Đây là thiết kế đã có bản cài đặt kiểm thử cục bộ (27 ca Vitest). Bản production chờ chủ dự án phê duyệt kiến trúc lưu trữ
(xem [style-library-architecture.md](style-library-architecture.md)).

## 1. Ba loại “phiên bản” không được lẫn lộn

| Khái niệm | Ý nghĩa | Ví dụ | Khi nào đổi |
|---|---|---|---|
| **Style ID** | Danh tính ổn định của một Style qua mọi bản sửa. | `sty_3f9a0c12b7d4` | Không bao giờ đổi. *Lưu thành Style mới* tạo ID mới. |
| **Revision** | Số nguyên đếm theo từng Style (1, 2, 3…). Một revision **đã xuất bản là bất biến**. | `sty_3f9a0c12b7d4@2` | Mỗi lần *Cập nhật* một Style đã xuất bản mở revision `n+1` ở trạng thái nháp. |
| **Schema Version** | Định dạng của tài liệu lưu trữ. Có hai lớp: `StyleDocument.schemaVersion` (hiện là 1) bao ngoài `StudioStyle.schemaVersion` (hiện là 2, định dạng Engine). | `1` / `2` | Chỉ khi định dạng thay đổi, không bao giờ vì nội dung thay đổi. |

Quy tắc: Engine chỉ đọc `StudioStyle`; Style Library chỉ quản `StyleRecord`, `StyleRevision`, `StyleDocument`. Không có Engine thứ hai.

## 2. Các thực thể

```
StyleCategory 1 ──< StyleRecord 1 ──< StyleRevision 1 ── 1 StyleDocument ── 1 StudioStyle (Engine)
                                                              │
                                                              ├── soundRefs[]  → Sound Library (instrumentId + revision)
                                                              ├── source, rights, warnings
                                                              └── authoring? (cấu hình mở lại từ file nguồn)
```

### 2.1 `StyleCategory` — dữ liệu, không phải enum

`id`, `name`, `description?`, `order`, `archived`. Chín danh mục khởi tạo (Pop, Ballad, Rock, Latin, Jazz, Dance, Country, Waltz, Traditional,
id `cat_pop`…`cat_traditional`) được gieo **một lần** (cờ `seeded`). Quản trị viên thêm, đổi tên, sắp xếp lại, lưu trữ.
Danh mục đã lưu trữ không nhận Style mới và ẩn khỏi thư viện người dùng. Không thể lưu trữ danh mục đang chứa Style đã xuất bản.
Mỗi Style có **đúng một danh mục chính** (`StyleRecord.categoryId`) và tùy chọn nhiều tag (`meta.tags`, tối đa 12 tag × 24 ký tự).

### 2.2 `StyleRecord` — danh tính

`id`, `categoryId`, `createdAt/By`, `updatedAt/By`, `derivedFrom?` (khi tạo bằng *Lưu thành Style mới*), `latestRevision`,
`publishedRevision?` (revision người dùng đang thấy; vắng khi là nháp hoặc đã gỡ), `everPublished`.

Trạng thái xuất bản của cả Style (`PublicationStatus`) suy ra từ record, không lưu riêng:

| Điều kiện | Trạng thái |
|---|---|
| có `publishedRevision` | `published` |
| không có, nhưng `everPublished` | `unpublished` |
| còn lại | `draft` |

### 2.3 `StyleRevision` — một bản lưu

`styleId`, `revision`, `state`, `document`, `createdAt/By`, `updatedAt/By`, và khi đã xuất bản: `contentHash`, `publishedAt/By`;
khi đã gỡ: `withdrawnAt/By`.

| `state` | Sửa được | Người dùng thấy | Dự án đã ghim vẫn phát |
|---|---|---|---|
| `draft` | Có (sửa tại chỗ) | Không | Không bao giờ phục vụ |
| `published` | **Không** (bất biến) | Có (revision hiện hành) | Có |
| `superseded` | Không | Không (đã có bản mới hơn) | Có |
| `withdrawn` | Không | Không | Có (xem quyết định mở §6) |

Chuyển trạng thái:

```
 (lưu lần đầu) ──► draft ──publish──► published ──publish revision mới──► superseded
                     ▲                    │
                     │                    └──unpublish──► withdrawn ──publish lại (kiểm hash)──► published
         Cập nhật Style đã xuất bản → mở revision n+1 ở trạng thái draft; revision đã xuất bản giữ nguyên
```

- **Lưu nháp** khi revision mới nhất là `draft`: ghi đè tại chỗ. Khi revision mới nhất đã xuất bản/gỡ: mở `n+1`. Revision đã xuất bản **không bao giờ bị sửa**.
- **Xuất bản** revision n: kiểm tra cổng (§4), băm SHA-256 tài liệu chuẩn hóa (`canonicalJson`), revision đang xuất bản trước đó chuyển `superseded`.
  Xuất bản lại revision đã gỡ phải khớp `contentHash` cũ.
- **Gỡ xuất bản** không xóa dữ liệu: revision chuyển `withdrawn`, `publishedRevision` bị bỏ.
- **Lưu thành Style mới** tạo `StyleRecord` mới (ID mới, revision 1, nháp, `derivedFrom`), **xác nhận quyền được đặt lại** (`confirmed=false`) để quản trị viên xác nhận lại cho bản mới.
- **Xuất file** chỉ đọc: tải về `StyleExport` (`format: "thaikeyboard-style-export"`), không đổi catalog và không phải thao tác lưu.

## 3. `StyleDocument` — tài liệu tự chứa của một revision

| Trường | Nội dung | Ghi chú |
|---|---|---|
| `schemaVersion` | `1` | |
| `meta.name` | Tên hiển thị (≤ 80 ký tự) | Đường dẫn logic: `Style Library / <Danh mục> / <Tên>` |
| `meta.description` | ≤ 600 ký tự | |
| `meta.tags` | ≤ 12 tag | |
| `meta.defaultTempoBpm` | 30–300 | Tempo mở đầu; người dùng đổi trong phiên |
| `meta.meter` | `{numerator, denominator}` | Phải khớp `style.meter` |
| `style` | `StudioStyle` (schema 2) | Sáu section, track, pattern, luật hòa âm, ánh xạ nhạc cụ. **Engine chạy trực tiếp**, không cần file Yamaha, CASM, bank/program hay registry ánh xạ. |
| `mixer` | `masterGainDb`, `tracks[trackId] → TrackMix` | Mixer mặc định (volume, pan, mute, solo, nhạc cụ). Người dùng chỉnh trong phiên, không ghi ngược. |
| `defaultChords` | Chuỗi hợp âm | Viết theo đơn vị của số chỉ nhịp của Style (quy tắc `@n` của R02). |
| `soundRefs[]` | `packId`, `packRevision`, `instrumentId`, `instrumentRevision`, `trackIds` | Tham chiếu Sound Library; **không nhúng mẫu âm**. |
| `source` | `kind` (`yamaha-sff` \| `native`), `format`, `fileName`, `sha256`, `importedAt` | Nguồn gốc. Nội dung file nguồn **không** được lưu. |
| `rights` | `basis` (`original`/`licensed`/`public-domain`/`permission`/`null`), `statement`, `confirmed`, `confirmedBy/At` | Cổng xuất bản. |
| `warnings[]` | Thông báo của importer/compiler | Track hoặc luật không hỗ trợ **vẫn được liệt kê**, không bị bỏ lặng lẽ. |
| `authoring?` | `sourceSha256`, `sections`, `tracks` | Cấu hình để mở lại cùng file nguồn trong Style Import Lab. Không cần cho việc phát. |

“Style lưu xong phải chạy được bởi Engine mà không cần file gốc” được kiểm bằng: chỉnh sửa/phát Style đã lưu sau khi tải lại trang, **không chọn lại file nguồn**
(Chromium 32/32, mục “reload → reopen without re-selecting source”), và bằng thăm dò biên dịch từng section khi xuất bản (§4).

## 4. Cổng kiểm tra

`validateDraft` (mọi revision, kể cả nháp): schema tài liệu = 1; tên không rỗng ≤ 80; danh mục tồn tại và chưa lưu trữ; tempo 30–300; tag/mô tả trong giới hạn;
`style.schemaVersion = 2`; số chỉ nhịp khớp `style.meter`; `validateStyle` của Engine; kích thước canonical JSON ≤ 8 MiB (lỗi) và cảnh báo khi > 1,5 MB (giới hạn dòng D1).

`validatePublish` (thêm khi xuất bản): có căn cứ quyền + mô tả ≥ 5 ký tự + đã xác nhận; có ít nhất một section Main có dữ liệu (section trống chỉ là cảnh báo);
tham chiếu gói âm khớp; **mọi nhạc cụ tồn tại trong Sound Library đúng revision**; thăm dò biên dịch từng section có dữ liệu với hợp âm mặc định,
track bị chặn bởi `describePlaybackRegister` là lỗi; cảnh báo của importer cần quản trị viên xác nhận đã đọc (`acknowledgedWarnings`).
Mọi lỗi chặn được báo cùng lúc, không chỉ lỗi đầu tiên. Kiểm tra quyền **không bị bỏ qua** để giảm số bước.

## 5. Đồng thời, kiểm toán, băm

- `CatalogState.version` là bộ đếm tối ưu cho cả snapshot; backend kiểm so sánh-rồi-ghi. `saveDraft` còn có `expectedRevision`; lệch ⇒ `CatalogError("conflict")`.
- `audit[]`: `at`, `actor`, `action` (`category.*`, `style.draft|publish|unpublish|save-as|export`), `target`. Production ánh xạ vào bảng kiểm toán (§ architecture).
- `contentHash` = SHA-256 của `canonicalJson(document)` (khóa sắp xếp, bỏ `undefined`), dùng làm ETag bất biến cho revision đã xuất bản.

## 6. Quyết định mở dành cho chủ dự án

**Gỡ xuất bản mềm hay cứng?** Thiết kế hiện tại là *mềm*: Style bị gỡ khỏi thư viện (người dùng mới không thấy) nhưng dự án đã ghim `styleId@revision`
vẫn phát được (`resolvePinned` trả `availability: "withdrawn"`). Với sự cố bản quyền, cần thêm chế độ *thu hồi cứng* (revision bị chặn phục vụ cả với dự án đã ghim).
Chế độ cứng chưa được cài đặt trong R03; đề xuất trường `takedown: { reason, at, by }` trên `StyleRevision` khi chủ dự án chọn.

## 7. Giới hạn đã biết của R03

- Lưu trữ test dùng IndexedDB **chỉ cho thử nghiệm**, mỗi lần ghi là một snapshot; giao diện luôn ghi “CHƯA lưu lên server”.
- Chưa có nhập lại file `StyleExport` JSON; chưa có thu hồi cứng; chưa có giao diện “nối lại file nguồn” cho `authoring`.
- Style đã lưu không đổi được ánh xạ section hoặc phím trống kit vì dữ liệu đó chỉ có ở file nguồn.

## 8. Cập nhật R04 (lưu trên máy chủ)

- **`categoryId` thuộc về revision**, không thuộc `StyleRecord`: mỗi revision giữ danh mục của riêng nó; người dùng thấy Style trong danh mục của **bản đang xuất bản**. (Sửa lỗi cách ly R03.)
- **Trạng thái revision** thêm `revoked` (thu hồi cứng, cuối cùng, kèm `revokedAt/By/reason`). `unpublish` vẫn là gỡ mềm. Bảng chuyển trạng thái: `draft→published`; `published→superseded|withdrawn|revoked`; `superseded→revoked`; `withdrawn→published (cùng contentHash)|revoked`; `revoked→∅` (`rules.ts: stateTransitions`, được trigger SQL lặp lại).
- **Token phiên bản**: `StyleRecord.version`, `StyleCategory.version`, `StyleRevision.styleVersion`. Mọi thay đổi lên bản ghi đã có mang `expectedVersion`; lệch ⇒ `CatalogError("conflict")` (HTTP 409).
- **DTO người dùng** là `PublishedStyle` với `PlaybackDocument` (`toPlaybackDocument`): không có quyền sử dụng, người tạo, cảnh báo nhập, nguồn, nhật ký.
- Quyết định mở §6 đã chốt: có **cả** gỡ mềm và thu hồi cứng. `audit[]` thêm `style.revoke`, `backup.export`, `backup.restore`.
- Giới hạn R03 đã xử lý: có sao lưu/khôi phục thư viện (chưa có nhập lại `StyleExport` từng Style); có thu hồi cứng. Còn lại: không đổi được ánh xạ section/phím trống của Style đã lưu; chưa có giao diện “nối lại file nguồn”.

