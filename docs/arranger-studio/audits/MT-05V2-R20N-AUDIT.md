# MT-05V2-R20N · Audit

Nhánh `mt-05v2-arranger-studio`, nền 454a84b. Không deploy, không đụng ngoài Module 5. `SP` = thư mục làm việc ngoài Git; mọi log nằm ngoài Git, ghi đường dẫn tương đối `SP/…`.

## 1. Kết quả theo từng bài (mã đóng băng, đợt cuối `nfinal5`)

Sau lần sửa CSS cuối cùng (khung Transport ở ≤720 px) không còn thay đổi mã nào; các bài dưới đây chạy trên đúng mã được commit. Các lần chạy sớm hơn (đợt `nfinal`, `nfinal2`…`nfinal4`) có mã khác nên **không tính**, xem mục 6.

| Bài | Lệnh | Log | Exit |
|---|---|---|---|
| tsc | `pnpm exec tsc --noEmit -p tsconfig.json` | `SP/r17b/regress-nfinal5/tsc.log` | 0 |
| Vitest Module 5 (66 file, 732 test, 3 bỏ qua) | `pnpm exec vitest run client/src/modules/arranger-studio` | `…/vitest-arranger.log` | 0 |
| Vitest toàn bộ (208 file, 2329 test, 3 bỏ qua) | `pnpm exec vitest run` | `…/vitest-full.log` | 0 |
| Python (4 bài) | `python3 -B test_*.py` | `…/python.log` | 0 |
| build:sites | `pnpm build:sites` | `…/build-sites.log` | 0 |
| test:sites (5 test) | `pnpm test:sites` | `…/test-sites.log` | 0 |
| check-r07-studio | `node tools/check-r07-studio.mjs` | `…/check-r07-studio.log` | 0 |
| check-r08-integration | idem | `…/check-r08-integration.log` | 0 |
| check-r13-simple | idem | `…/check-r13-simple.log` | 0 |
| check-r16-ai | idem | `…/check-r16-ai.log` | 0 |
| check-r17-ui | idem | `…/check-r17-ui.log` | 0 |
| check-r17c-defaults | idem | `…/check-r17c-defaults.log` | 0 |
| check-r17d-ux | idem | `…/check-r17d-ux.log` | 0 |
| check-r18b-workflow | idem | `…/check-r18b-workflow.log` | 0 |
| check-r18-multitrack (thường, 38) | idem | `…/check-r18-multitrack.log` | 0 |
| check-r18-multitrack Personal (39) | `ARRANGER_TEST_PERSONAL=1 node …` | `…/check-r18-multitrack-personal.log` | 0 |
| check-r17b-ux ×5 liên tiếp | `bash SP/r17b/run-ux.sh ux-last-<i> check-r17b-ux.mjs` | `SP/r17b/ux-last-1.log` … `ux-last-5.log` | 0,0,0,0,0 |
| check-r20m-harmony (11) | `bash SP/r17b/run-r20m.sh nfinal5-r20m after SP/r02` | `SP/r17b/nfinal5-r20m.log` | 0 |
| check-r20m1-long (5) | `bash SP/r17b/run-r20m1.sh nfinal5-r20m1 after SP/r02` | `SP/r17b/nfinal5-r20m1.log` | 0 |
| **check-r20n-ui (11)** | `bash SP/r17b/run-r20n.sh nfinal5-r20n after` | `SP/r17b/nfinal5-r20n.log` | 0 |
| check-config-restore, style-manager, core-sound, audition-lab, style-isolation | `node tools/<tên>.mjs` (Lab server cổng 4186 chạy kèm) | `…/<tên>.log` | 0 |
| check-style-server, style-recovery, r06-workflow, r06b-admin | idem | `…/<tên>.log` | 0 |
| check-r16d-editor, r16e-lab-editor, r16f-midi-editor | idem | `…/<tên>.log` | 0 |
| live24, check-r05a-mix | idem | `…/live24.log`, `…/check-r05a-mix.log` | 0 |

Ghi chú: lần đầu chạy nhóm Lab (config-restore, style-manager, core-sound, audition-lab) trong `nfinal5` bốn bài báo lỗi vì tôi khởi động Lab server thiếu biến `ARRANGER_CORE_SOUND_ASSETS` (không phát được âm thanh); đó là lỗi cách chạy, không phải mã. Tôi dừng server, khởi động lại đúng biến, chạy lại cả bốn (đều exit 0). Log của lần chạy sai đã bị xóa khi chạy lại cùng tên.

## 2. Bài Chromium mới

`tools/check-r20n-ui.mjs` (chế độ `before` trên 454a84b, chế độ `after` trên mã mới), 11 kiểm tra: hàng 1 (thứ tự nhóm, EN+VI, một hàng ở ≥1440 px, nhãn), hàng 1 co dòng tối đa 2 dòng ở 1024 và 667 (nhóm giữ nguyên, không cuộn ngang), menu View (hai mục radio, dấu ở mục đang dùng, không còn hàng thẻ), cột tên Arranger Track (tên 40 ký tự đọc đủ trên ≤2 dòng, không tooltip), Transport (đủ ô, cùng định dạng, Meter chỉ để xem, khoảng cách, một hàng, căn giữa, **không ô nào bị cắt, tràn khung hay chồng nhau** ở 1920/1440/1024/667×375), Quantize (khóa/mở theo chọn, lưới riêng 1/16 độc lập với lưới clip 1/4, nhớ trên thiết bị sau tải lại, không tooltip), Count-in khi tiếp tục, màn hình Admin không còn `title`, không lỗi console.

Ảnh trước/sau ngoài Git: `SP/deliver/r20n/` (`before-*` từ `SP/r17b/r20n-before-7`, `after-*` từ `SP/r17b/nfinal5-r20n`): hai hàng công cụ (1920, 1440; 1024 và 667 ở `after-row1-*`), Arranger Track (1920; `after-arranger-track-40chars`), Transport (1920, 1440, 1024, 667×375; `after-transport-1440-long` cho giá trị dài).

## 3. Số đo bố cục (lần chạy `nfinal5-r20n`)

| Độ rộng | Cụm Transport | Lệch tâm | Giữa các khung | Trong khung (trái/giữa/phải) |
|---|---|---|---|---|
| 1920 | 1236 px | 0 | 14 px | 14 / 14 / 14 |
| 1440 | 1236 px | 0 | 14 px | 14 / 14 / 14 |
| 1024 | 871 px | 0 (mép phải 947,5 ≤ 952, chừa nút chat) | 12 px | 12 / 12 / 12 |
| 667×375 | 646 px | 0 | 12 px | **3** / 3 / 3 (một hàng) |

Hàng 1 công cụ: ở ≥1440 px nằm một hàng (ở 1440 các biểu tượng nhỏ trong nút được ẩn dưới 1600 px, chỉ còn chữ); ở 1024 và 667 co thành 2 dòng, nhóm giữ nguyên, `scrollX` trang và thanh đều 0 (số đo trong dòng 4 của `nfinal5-r20n.log`, 73 px cao).

**Điểm lệch cần chủ dự án xác nhận:** ở 667×375 khoảng cách TRONG khung là 3 px thay vì 12–16 px. Lý do: 14 chức năng, nút biểu tượng ≥32 px (R20H); thử 12 px thì cụm cần khoảng 720 px. Khoảng cách giữa các khung vẫn 12 px. Ở 1024 Tempo và Transpose chuyển thành ô giá trị (bấm mở bộ tăng giảm) vì cụm 1236 px không chừa được nút chat.

Lỗi của chính tôi được bắt trong lúc làm: lần đo đầu ở 667 báo "một hàng, 655 px" nhưng ảnh cho thấy ô Time bị nút Play che và Export bị cắt (bài đo thiếu kiểm tra chồng/cắt). Đã thêm kiểm tra tràn/chồng vào `check-r20n-ui` và chỉnh lại bố cục; bài `check-r18-multitrack` (R20J, R20H) bắt thêm ràng buộc nút ≥32 px.

## 4. Test đổi kỳ vọng (mỗi dòng nêu quyết định chủ dự án 19–21/12)

- `worktab-song/editor` → `menu-view-song/editor` (check-r07-studio, r17-ui, r17b-ux, r18b-workflow): hàng thẻ bỏ, chuyển vào menu View (mục 2).
- Đọc "Total: N bars" (`song-length`) → đọc số ô nhịp từ thước (`tools/studio-bars.mjs`) (r18b-workflow, r17c-defaults, r07-studio, r17d-ux): dòng Total bỏ (mục 3).
- check-r07-studio: kiểm tra banner/Rev/thể loại/nhịp → chỉ tên Style, nhịp đọc ở ô Meter (4/4, 3/4, 6/8) (mục 3, 4).
- check-r16-ai: dấu "AI variant" không còn trong dòng Rev/thể loại đã bỏ; nay kiểm tra `data-ai-variant="active"` trên banner và `aria-label` có "AI variant" của nút tên (mục 3). Đã thêm thuộc tính này vào `ArrangerStudio.tsx` để không mất thông tin trạng thái.
- check-r17-ui: khẳng định không còn `work-tabs`; thông tin nốt đọc từ `data-note-info` thay `title` (mục 2, 6). Cùng việc đọc `title` → `data-note-info` ở check-r16d/e/f (mục 6).
- check-r17b-ux: ô `.as-lcd-*` kiểm tra khung ở `.as-vbox` bên trong (mục 4, cùng định dạng).
- check-r18-multitrack: Quantize/% bỏ khỏi danh sách tooltip, thêm khẳng định "rê chuột không có tooltip" cho nút Quantize, lưới và % (mục 1, thay R20J); ô lưới dùng `re-grid`; `check-edits.mjs` bấm `re-quantize` ở hàng 1 thay vì chữ "Quantize" trong Piano Roll (mục 1).
- check-r20m-harmony: không sửa; cụm vẫn cách nút chat ở 1920/1440/1024 và khoảng cách giữa khung 12–16 px ở 667 (đã đạt sau khi đặt 12 px giữa các khung).
- Vitest: `ui/tips.test.ts` (số `data-tip-always` ≥5 và `data-tip-none` cho Quantize thay R20J) — mục 1.
- Không nới ngưỡng, không tăng timeout ở bất kỳ test nào. Ở check-r20n-ui có thêm Escape đóng popup hợp âm trước khi bấm clip (bài mới).

## 5. R17B chập chờn "Fixture Pop R07 Draft hidden from the Member" (mục 7 yêu cầu)

- Lỗi đã ghi từ trước: `SP/r17b/r20f-attempts/ux-attempt1-FAIL.log`: `1 !== 0` ở `check-r17b-ux.mjs` dòng 340 (D1 mới, thư viện Member trống ở bước trước).
- Điều tra: tôi chèn chẩn đoán (in HTML mục hiển thị và `GET /api/styles` của Member khi số mục ≠ 0) rồi chạy lặp 5 lần: `SP/r17b/ux-r20n-flaky-1..5.log`, cả 5 exit 0, 0 dòng DIAGNOSTIC. **Không tái hiện được**, nên nguyên nhân gốc không được chứng minh bằng lần lỗi nào mới.
- Phân tích tĩnh: `refreshStudioLibrary` bấm "refresh" rồi `waitForTimeout(500)`. Thư viện (`StudioLibrary.tsx`) nạp danh mục bất đồng bộ qua `catalog.listPublished`; trong lúc chờ, danh sách hiển thị là dữ liệu cũ. Điều kiện đua là chờ cố định thay vì chờ trạng thái. Server ép Draft ẩn với Member (`GET /api/styles/<id>` trả 404, assertion kế tiếp), nên không có dấu hiệu lỗi ứng dụng.
- Sửa test (không nới assertion, không tăng timeout): `refreshStudioLibrary` chờ phản hồi của chính yêu cầu `GET /api/styles/catalog` do cú bấm khởi động, rồi chờ khung thư viện hiển thị. Một lần sửa đầu dùng sai đường dẫn (`/api/styles`) nên hết giờ chờ; log `ux-r20n-fix-1/2.log` (exit 1) — sửa đường dẫn rồi chạy lại từ đầu.
- Chứng minh: 5 lần liên tiếp đúng mã cuối `SP/r17b/ux-last-1..5.log` đều exit 0 (và `ux-r20n-fix2-1..5.log` với bản test này, cũng 5/5). Cảnh báo trung thực: vì không tái hiện được lỗi gốc, 5/5 pass chứng minh bản sửa không làm hỏng và đã bỏ cửa sổ đua, chưa chứng minh lỗi cũ đã hết. Dòng DIAGNOSTIC chẩn đoán vẫn còn trong test để lần lỗi sau (nếu còn) cho thông tin ngay.

## 6. Các lần chạy không tính (mã hoặc test đổi giữa các lần)

`SP/r20n/final/` và `SP/r20n/final2/` (tsc, Vitest, Python, build:sites, test:sites), `SP/r17b/regress-nfinal{,2,3,4}/`, `ux-final-*`, `nfinal4-r20m` (exit 1 vì khung cách nhau 4 px ở 667: sửa thành 12 px) và `check-r20n-ui` after-1…15 trong lúc làm bố cục. Các lỗi gặp và sửa: check-r16-ai (dấu AI variant), check-edits (Quantize chuyển lên hàng 1), check-r18-multitrack ở 667 (ô Transport tràn; rồi nút <32 px), check-r20m-harmony (khung 4 px).

## 7. Việc khác ngoài danh sách

- Lưới hàng của vùng track: khi có hai hàng công cụ, hàng 2 bị kéo cao (CSS `grid-template-rows` chỉ có hai hàng); đã sửa trong `studio.css` (`:has(> .re-bar)`).
- Ô % của Quantize bị cắt "100" bởi mũi tên tăng giảm; đã ẩn mũi tên, canh giữa.
- Ảnh Hướng dẫn (28 ảnh, EN+VI) chụp lại từ giao diện thật bằng `tools/capture-guide-images.mjs` (log `SP/r17b/r20n-guide-img3.log`, exit 0); nhiều ảnh trước đó đã cũ từ ngày 15/12.
- Tài liệu: `docs/arranger-studio/MT-05V2-R20N.md`; Hướng dẫn EN/VI cập nhật (`studio/i18n-guide.ts`).
