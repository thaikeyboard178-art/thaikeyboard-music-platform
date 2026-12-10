# MT-05V2.R03 — Audit: Style Manager Workflow & Style Library Architecture

Nhánh `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R02 Closeout `175b210e8f4fe4010fc1848d4ddca470ad69814f`.
Checkpoint mã nguồn R03: `b2365ba` (commit chứa toàn bộ mã, tài liệu thiết kế và bằng chứng). Commit chứa Audit này nằm ngay sau nó; hash cuối được báo trong tin bàn giao.
Production V42 `8d960db…`, `main`, Core Sound Library 03D, Arranger Engine: **không đổi**. Không merge, không deploy, không tạo PR.

## 1. Kết luận ngắn

- **Đã làm và kiểm chứng trong Chromium:** quy trình Admin Style Manager (mở file → chọn âm sắc → nghe thử → Lưu Style → bản nháp → xuất bản → cập nhật revision → gỡ xuất bản → Lưu thành Style mới → Xuất file), Style Library theo danh mục dữ liệu, giao diện thư viện người dùng (danh mục, tìm kiếm, nghe thử, chọn bản đã xuất bản), mở lại Style đã lưu sau khi tải lại trang **không cần chọn lại file nguồn**.
- **Đã thiết kế, chưa triển khai production:** kiến trúc lưu trữ Worker + D1 (không R2) — là **đề xuất chờ chủ dự án duyệt**, vì cần chạm hạ tầng dùng chung (`worker/index.js`, migration `0006`, `db/schema.ts`). R03 không sửa các thành phần đó.
- **Điều R03 KHÔNG đạt/không tuyên bố:** không có lưu trữ trên server. Kho trong R03 là **kho thử nghiệm cục bộ (IndexedDB)** và giao diện luôn ghi “CHƯA lưu lên server”. Bản thư viện người dùng là thành phần trong Style Manager (trang Lab), chưa gắn vào giao diện Arranger Studio của người dùng cuối.
- **Lượt kiểm chứng cuối có 1 lỗi ở lượt đầu** (Chromium Style Manager, 1 ca): do tập lệnh kiểm thử của tôi không chờ nạp bất đồng bộ. Đã sửa tập lệnh và chạy lại; xem §2.

## 2. Kết quả kiểm thử

Lượt đầu và retry ghi riêng. Nhật ký: `/tmp/claude-0/s/060944055288/scratchpad/r03-final/*.log` (đi kèm gói bàn giao).

| Hạng mục | Baseline R02 Closeout | **R03 lượt đầu** | Retry |
|---|---|---|---|
| TypeScript `tsc --noEmit` | PASS | **PASS** (exit 0) | — |
| Build ứng dụng `pnpm build:static` | PASS | **PASS** | — |
| Build Sites `pnpm build:sites` | PASS | **PASS** | — |
| Build Lab (Style Manager) | PASS | **PASS** | — |
| Arranger Studio (Vitest, 16 file) | 139/139 | **166/166** (+27) | — |
| Python (4 file `test_*.py`) | 12/12 | **12/12** (1+2+4+5) | — |
| Full regression (`vitest run`) | 1731/1731, 156 file | **1758/1758, 158 file** (+27 test, +2 file) | — |
| Sites smoke (`pnpm test:sites`) | 5/5 | **5/5** | — |
| Chromium config-restore | 12/12 | **12/12** | — |
| Chromium 24 preset live | 24/24 | **24/24** | — |
| Chromium check-core-sound | 24 render | **24 instrument render, exit 0** | — |
| **Chromium check-style-manager (mới)** | — | **FAIL 1 ca** (18 PASS rồi dừng) | **32/32**; thêm 2 lượt ổn định **32/32, 32/32** |

Chi tiết lượt đầu thất bại của `check-style-manager`: sau “Gỡ xuất bản”, tập lệnh gọi `isVisible()` (không chờ) lên thông báo “thư viện trống” ngay khi chuyển tab, trước khi danh sách người dùng nạp xong (bất đồng bộ). Các lượt phát triển trước đó đạt do trùng thời điểm. Đây là **lỗi cuộc đua trong tập lệnh kiểm thử**, không phải lỗi dữ liệu: sau khi đổi ba chỗ tương tự (hai nơi `user-library-empty`, một nơi chip danh mục Waltz) sang `waitFor({timeout: 5000})` — vốn **sẽ thất bại** nếu thư viện không bao giờ cập nhật — cả ba lượt chạy lại đều đạt 32/32. Nhật ký lượt thất bại giữ nguyên: `chromium-style-manager-first-run-FAIL.log`.

Các lượt chạy trong quá trình phát triển (trước lượt kiểm chứng cuối) đã có thất bại và được sửa; liệt kê ở §6.

Ghi chú về phạm vi test: 23 ca `catalog.test.ts` chạy trên `MemoryBackend`; **`IndexedDbBackend` chỉ được kiểm chứng bằng Chromium** (reload thật), không có unit test riêng.

## 3. Bằng chứng nghiệm thu so với yêu cầu

| Yêu cầu R03 | Bằng chứng |
|---|---|
| Hai khu vực, một Engine (không Engine thứ hai) | Style Manager dùng cùng `compileSffStyle`/`ArrangerPlayer`; thư viện người dùng chỉ chọn Style đã xuất bản. `git diff` không chạm Engine, Sound Library, `style.ts`. |
| Danh mục là dữ liệu | Chín danh mục khởi tạo; Chromium: thêm “Bossa Nova”, đổi tên, sắp xếp, lưu trữ, tồn tại sau reload; danh mục đã lưu trữ không chọn được; danh mục còn Style đã xuất bản không lưu trữ được. Vitest 3 ca. |
| Style ID / Revision / Schema Version tách bạch | `style-data-model.md` §1; Vitest: nháp sửa tại chỗ, revision n+1 chỉ mở khi bản trước đã đóng băng; bản đã xuất bản có `contentHash` và không đổi. |
| Editor: Mở, tên, tempo, số chỉ nhịp, Lưu, Nâng cao | Chromium `editor-toolbar`; ảnh `01-editor-desktop-lantern-waltz.png`. |
| Sáu section kèm cờ trống | Chromium: Intro/Outro “trống”; Style đã lưu cũng gắn cờ và phát Main A/B. |
| Mixer theo track: nhạc cụ, nghe thử, Solo, Mute, Volume, đổi nhạc cụ | Chromium (R01-scenario 21 bước dùng chung); kit trống/âm có cao độ chỉ đổi giữa nhạc cụ tương thích (Vitest `instrument-options`). |
| Chuỗi hợp âm có vị trí, hợp âm đang phát; giữ luật R02 | `ChordTimeline`: 6/8 `G@7` báo “hợp lệ từ @1 đến @6”; `G@4` phát tại “Vị trí 4” cả trong editor và từ Style đã lưu. |
| Thanh phát dùng được desktop + mobile | `TransportDock` cố định đáy; Chromium: desktop 1280×900, tablet 820×1180, mobile 390×844 không tràn ngang; cảm ứng thật 390×844: đáy dock = 844 px; ảnh `10-mobile-touch-bottom-transport.png`. |
| Advanced chứa CASM/Bank/Program/kênh/map trống/cảnh báo | Mục Nâng cao chứa panel mapping & kiểm âm đã có; không xóa chức năng cũ. |
| Hộp thoại Lưu Style: tên, danh mục, tempo, meter, mô tả, tag, quyền; đường dẫn logic | Chromium: “Style Library / Waltz / Lantern Waltz · fixture 3/4”; ảnh `02-save-dialog-desktop.png`, `08-save-dialog-mobile.png`. |
| Lưu nháp / Xuất bản / Cập nhật / Lưu thành mới / Gỡ / Xuất file độc lập; “Lưu mapping mặc định” tách riêng | Chromium: từng hành động; nút cũ đổi thành “Lưu mapping mặc định cho file này” kèm ghi chú nó không lưu vào thư viện. |
| Không tự phát khi tải file; không bỏ lặng lẽ track/luật không hỗ trợ | `warnings[]` lưu cùng Style; xuất bản yêu cầu xác nhận đã đọc cảnh báo nhập (Vitest + Chromium). |
| Kiểm tra quyền không bị bỏ qua | Xuất bản bị chặn tới khi chọn căn cứ + ghi chú + xác nhận; Lưu thành Style mới đặt lại xác nhận. |
| Giao diện thư viện người dùng | Chromium: danh mục, tìm kiếm (không dấu, `đ`→`d`), nghe thử, chọn → ghim `styleId@revision`; chỉ thấy bản đã xuất bản; ảnh `05-user-library-desktop.png`, `09-library-mobile.png`. |
| Reload → mở lại không chọn lại file | Chromium: tên, 3/4, 112 BPM, Warm Pad, Rock Kit, −12 dB, hợp âm khôi phục; phát được không cần file nguồn. |
| Revision / Save As New / Unpublish | Chromium: lịch sử `[2 draft, 1 published]` → `[2 published, 1 superseded]` → `[2 withdrawn, 1 superseded]` (bền sau reload); bản sao có ID mới, độc lập. Ảnh `06-admin-revisions.png`. |
| 4/4 và 6/8 | Fixture 4/4 (đổi âm sắc, volume, mute, xuất bản); Harbor Swing 6/8 (đặt tay Main A/B). |
| Không dùng LocalStorage/IndexedDB làm kho chính thức | IndexedDB chỉ là **kho thử nghiệm**, nhãn “KHO THỬ NGHIỆM CỤC BỘ — … chưa lưu lên server”; kiến trúc production ở `style-library-architecture.md`. |
| Persistence Architecture Spec + sơ đồ + đề xuất production | `style-library-architecture.md`: Mermaid luồng dữ liệu + tuần tự xuất bản, lược đồ D1, API, phân quyền, cache, sao lưu, pin dự án, quyết định cần duyệt. |

## 4. Số thao tác (đếm theo cách R01: mỗi lần đổi điều khiển, chọn file, Phát, Dừng là một thao tác)

| Quy trình | R01 baseline | R03 | Giải thích |
|---|---|---|---|
| Chỉnh Lantern Waltz → nghe → lưu | 23 (tới xuất file) | **28** (tới Lưu bản nháp vào thư viện) | 21 thao tác đầu (mở file, mapping, âm sắc, kit, mixer, hợp âm, phát/dừng) **giống R01**. R01 kết thúc bằng xuất file; R03 kết thúc bằng 7 thao tác lưu: mở hộp thoại, đặt tên, chọn danh mục, chọn căn cứ quyền, ghi chú quyền, xác nhận quyền, Lưu bản nháp. **R03 tăng 5 thao tác**, vì danh mục, tên, quyền là bắt buộc; **không bỏ kiểm tra quyền để giảm bước.** |
| Reload → mở lại → nghe | 8 | **5** | Reload, mở tab Quản lý kho, Mở Style, Phát, Dừng. Không chọn file nguồn, không xác nhận quyền phát, không nạp JSON. Đã tiết kiệm 3. |
| Fixture 4/4: sửa → lưu → xuất bản | — | 10 | Cho thấy đường ngắn nhất tới xuất bản (gồm xác nhận quyền và xác nhận đã xem cảnh báo nhập; xem `style-manager-report.json`). |
| Mobile 390×844: phát/dừng ở cuối trang dài | — | 4 | Dock cố định: Phát/Dừng không cần cuộn lên. |

Ghi chú trung thực: mốc R01 23 ở bảng này chỉ đo quy trình *đến xuất file*; hai quy trình không tương đương hoàn toàn. Số liệu nằm trong `evidence/r03/style-manager-report.json`.

## 5. File thay đổi

**Mới** — `style-library/` (lớp thuần TS, 27 Vitest): `model.ts`, `validate.ts`, `document.ts`, `store.ts` (hợp đồng persistence), `catalog.ts` (`StyleCatalog`), `backends.ts` (`MemoryBackend`, `IndexedDbBackend`), `sound-view.ts`, `instrument-options.ts`, `test-support.ts`, `catalog.test.ts` (23), `instrument-options.test.ts` (4).
`style-manager/` (giao diện): `StyleManager.tsx`, `EditorToolbar.tsx`, `SaveStyleDialog.tsx`, `SavedStyleEditor.tsx`, `StyleCatalogAdmin.tsx`, `UserStyleLibrary.tsx`, `ChordTimeline.tsx`, `TransportDock.tsx`, `use-player.ts`, `catalog-instance.ts`, `manager.css`.
`tools/check-style-manager.mjs` (Chromium, 32 ca). Tài liệu: `docs/arranger-studio/style-data-model.md`, `style-library-architecture.md`, `audits/MT-05V2-R03-AUDIT.md`, `audits/evidence/r03/*` (8 ảnh + báo cáo JSON, tổng 0,8 MB).

**Sửa** — `style-import-lab/StyleImportLab.tsx` (sáu section, thanh công cụ, dock, hộp thoại lưu, ChordTimeline, panel mapping/kiểm âm vào Nâng cao), `TrackMixer.tsx` (+ nút “Nghe thử” theo track), `MappingControls.tsx` (đổi tên nút + ghi chú), `style-import-lab/main.tsx`, `index.html` (tiêu đề), `tools/check-config-restore.mjs` (+2 dòng, xem §8), `PROJECT_STATUS.md`, `CLAUDE.md` (baseline mới).

**Không đổi:** Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, instrument ID — `git diff` rỗng trên `style-authoring/`, `core-sound-library.ts`, `audio-assets/`; thư mục mẫu có đúng 401 tệp; ZIP `88e8b787…bc5d6` đã bàn giao ở R02), Arranger Engine, Module 1–4, Piano Academy, auth, DB, shared, router, build/deploy.

## 6. Lỗi tìm thấy và đã sửa trong R03

1. **Tìm kiếm “dem trang” không thấy “Đêm Trăng”.** `NFD` không tách `đ`. Sửa `fold()` ánh xạ `đ→d`; có Vitest. (Panel `SoundAuditionPanel.searchText` của Lab có cùng lỗ hổng từ trước R03; **không sửa** vì ngoài phạm vi.)
2. Vitest đầu tiên của thư viện 21/23: ngoài lỗi 1, một test của tôi dùng sai trường (`chord.symbol` thay vì `span.chord.symbol`).
3. **Lưu thành Style mới:** hộp thoại bị gỡ khi editor đổi sang bản sao (kết quả biến mất) → hoãn chuyển sang sau khi đóng hộp thoại.
4. **Lưu thành Style mới:** hộp thoại vẫn giữ “đã xác nhận quyền” của Style gốc → nay đặt lại, buộc xác nhận lại cho bản sao.
5. **Trạng thái cũ ở editor đã lưu** sau khi xuất bản ở tab khác → thêm `refreshKey`.
6. Tập lệnh Chromium của tôi (không phải sản phẩm): kỳ vọng sai tên mặc định, đọc bảng lịch sử trước khi nạp xong, Style 6/8 cần đặt tay Main A/B, và **cuộc đua `isVisible()`** ở lượt cuối (§2).
7. Lỗi kiểu TS khi gán vào `SectionMapping` chỉ-đọc → dùng `Partial<Record<…>>`.

## 7. Quyết định thiết kế

- **Một hợp đồng persistence (`StyleCatalogStore`)**, hai vai: `AdminCatalogStore` và `UserCatalogStore`. Bản thử nghiệm và bản production phải cùng hành vi; UI không biết backend.
- **Bản đã xuất bản bất biến**; sửa = mở revision n+1; dự án ghim `styleId@revision` nên không đổi âm thanh ngầm. Gỡ xuất bản là *mềm* (dự án đã ghim vẫn phát); thu hồi cứng là quyết định của chủ dự án (spec §10, mục 3).
- **Tài liệu tự chứa:** `StyleDocument` mang `StudioStyle` đã chuẩn hóa; không lưu file Yamaha, chỉ băm và tên file nguồn. `authoring` là tùy chọn để mở lại cùng nguồn trong Lab.
- **Lưu nháp** không cần quyền; **xuất bản** cần mọi cổng. Mọi lỗi chặn được liệt kê cùng lúc.
- **Engine đặt giới hạn:** các section ngoài Main (Intro, Fill A/B, Outro) phải đúng 1 ô nhịp và Intro chỉ chứa `hit` — nên Lab trước đây chỉ phơi bày bốn section. R03 phơi bày đủ sáu section và gắn cờ “trống” cho phần chưa gán, thay vì nới Engine (ngoài phạm vi, sẽ cần nghiệm thu riêng).
- **Dock cố định đáy** thay cho nút phát nằm giữa trang dài (đo trên 390×844).

## 8. Điều chỉnh công cụ cũ (công khai)

- `tools/check-config-restore.mjs`: thêm 2 dòng bấm “Nâng cao” trước khi dùng panel cấu hình, vì panel được **di chuyển** vào mục Nâng cao theo yêu cầu R03. **Các khẳng định (assert) và 12 ca không đổi.** Tập lệnh `live24.cjs` trong scratchpad (không nằm trong repo) cũng được chỉnh tương tự.
- **Không sửa test cũ** (`*.test.ts`) nào; không có kỳ vọng cũ nào đang mã hóa lỗi trong R03.

## 9. Giới hạn và việc chưa làm (cần chủ dự án biết)

1. **Chưa có lưu trữ server.** Kho IndexedDB xóa được bằng “Xóa dữ liệu trang”, một trình duyệt một kho, không có xác thực thật (`testAdmin` cố định).
2. Giao diện người dùng cuối của Arranger Studio **chưa** dùng Style Library; `UserStyleLibrary` là thành phần trong trang Style Manager (Lab). Việc ghép vào ứng dụng thuộc R04 sau khi duyệt kiến trúc.
3. Style đã lưu **không đổi được** ánh xạ section hoặc phím trống kit (cần file nguồn); chưa có giao diện “nối lại file nguồn” từ `authoring`.
4. Chưa nhập lại `StyleExport` JSON; chưa thu hồi cứng; chưa bộ sao lưu thực.
5. Kích thước Style thật nhiều ô nhịp **chưa đo**; chỉ có 25 KB (`acousticPopMaster`) và 4 KB (fixture). Ngưỡng D1 ~2 MB/hàng là giả định cần kiểm lại khi có Style thật.
6. Chưa kiểm: Safari/iOS thật, thiết bị cảm ứng thật (chỉ giả lập cảm ứng trong Chromium), nghe thẩm âm (R03 không đổi Engine/âm thanh; chủ dự án chưa thẩm âm R02).
7. Chromium là trình duyệt duy nhất đã kiểm; `IndexedDbBackend` không có unit test.
8. Mỹ thuật còn lại: favicon 404 (đã bỏ qua trong kiểm console), tiêu đề `h1` của Lab vẫn là “Style Import Lab”.
9. **Quyền admin thật, route, migration, cache, sao lưu** chỉ là thiết kế; chưa có dòng mã Worker/D1 nào.

## 10. Ảnh hưởng regression

Không test cũ nào đổi kết quả (1731 → 1758 = +27 test mới, tất cả đạt). Thay đổi hành vi hiển thị duy nhất cho người dùng Lab: panel mapping/kiểm âm nằm trong “Nâng cao”, nút “Lưu mapping Style” đổi tên. Engine, Sound Library và định dạng Style không đổi.

## 11. Cần chủ dự án quyết định trước R04

Chi tiết ở `style-library-architecture.md` §10: (1) phê duyệt Worker + D1, hay thêm R2; (2) duyệt thay đổi hạ tầng dùng chung (route Worker, migration `0006`, `db/schema.ts`); (3) gỡ mềm hay thu hồi cứng; (4) audit dùng chung hay riêng; (5) cách phục vụ 401 mẫu trong production; (6) có yêu cầu đăng nhập để xem thư viện.

## 12. Chạy lại

```bash
ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts   # http://127.0.0.1:4186/
pnpm exec vitest run client/src/modules/arranger-studio/style-library
ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node client/src/modules/arranger-studio/tools/check-style-manager.mjs <thư mục kết quả>
```
