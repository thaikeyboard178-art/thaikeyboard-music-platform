# MT-05V2-R20C — Bảo trì công cụ kiểm thử Chromium

Nguồn: nhánh `mt-05v2-arranger-studio` từ `d75d267`. Chỉ sửa `client/src/modules/arranger-studio/tools/`, `CLAUDE.md`, `PROJECT_STATUS.md` và tài liệu này. **Không sửa mã ứng dụng.** Không deploy, không merge main. Không nới assertion, không tăng timeout. Không phát hiện lỗi ứng dụng thật trong đợt này.

## 1. Tệp đã sửa

| Tệp | Thay đổi |
|---|---|
| `tools/check-r17c-defaults.mjs` | Bước 6 viết lại theo luật bản luyện tập; đoạn cuối bước 7 (New Project → Simple) theo cùng luật. |
| `tools/check-r17d-ux.mjs` | Khối "Six-section Style" cuối file: Simple không có + Intro/+ Outro; kéo Intro/Outro và mở lại sáu Section kiểm ở Studio. |
| `tools/check-r09-midi.mjs`, `check-r10-audio.mjs`, `check-r11-mp3.mjs`, `check-r12-journey.mjs` | Thêm khối chú thích đầu file "HISTORICAL — superseded by check-r18-multitrack.mjs (R18); not part of the baseline; kept for reference" và cổng chặn: không có `ARRANGER_RUN_HISTORICAL=1` thì in thông báo bỏ qua và thoát mã 0 trước khi khởi động bất cứ thứ gì. Không viết lại thân script. |
| `CLAUDE.md` | Mục "Kiểm thử baseline" viết lại thành danh sách hiện hành. |
| `PROJECT_STATUS.md` | Một dòng R20C. |

## 2. Từng thay đổi kỳ vọng và luật dẫn tới

**A1. r17c bước 6 (trước là dòng ~469–475, nay thay bằng khối "6.").** Cũ: Studio 14 ô, Loop song, Count-in 2, chuyển Simple → đòi Count-in vẫn 2 và cấu trúc Studio được giữ trong Simple. Luật hiện hành: Audit R18C ("Simple does not offer Intro or Outro … Entering Simple from that project offers an explicitly confirmed eight-bar practice copy. The original remains saved and its tracks and clips remain available on return"; Simple mặc định 8 ô, Loop, Count-in 1) và `studio/ArrangerStudio.tsx` `changeMode`. Mới: chuyển Simple tạo bản luyện tập riêng (hộp xác nhận do `watch()` trả lời "yes"); kiểm bản đó có tiêu đề `(practice)`, 8 ô, `main-a:3, fill-a, main-b:3, fill-b`, không Intro/Outro, Loop song, Count-in 1; quay lại Studio kiểm bản gốc còn nguyên: 14 ô đúng `studioShape`, Loop song, Count-in 2, tempo 300, "Total: 14 bars", và là dự án khác với bản luyện tập. Mọi bước sau đó chạy hết.

**A2. r17c bước 7, đoạn cuối.** Cũ: New Project ở Studio, lưu, chuyển Simple → đòi giữ Loop off / Count-in 0 / cấu trúc Studio. Cùng luật R18C: dự án Studio đã lưu có Intro/Outro, 14 ô nên Simple mở bản luyện tập (Loop song, Count-in 1, 8 ô, không Intro/Outro). Luật R17C "sau Save dự án giữ bố cục khi đổi chế độ" vẫn đúng cho **bản gốc**: kiểm bản gốc trong kho không đổi (so sánh sâu với `savedDefault`) và Studio trả lại Loop off / Count-in 0 / 14 ô. Phần "dự án đã lưu mở đúng như đã lưu ở cả hai chế độ" (bước 7 trước đó) giữ nguyên và vẫn PASS.

**B. r17d (khối sáu Section).** Cũ: ở Simple kéo Intro/Outro từ palette (`add-intro` không còn → timeout tại `dragPalette`, dòng 471). Luật: Audit R18C "Simple does not offer Intro or Outro" và `ArrangerStudio.tsx` (Simple chỉ cho Main và Fill). Mới: ở Simple kiểm `add-intro` và `add-outro` **vắng** (và `add-main-a`, `add-fill-b` còn); sang Studio kiểm cả hai **có**; xóa các Section sẵn có bằng popup Section, thêm Main A, Fill A, Main B, Fill B, kéo Intro vào đầu và Outro vào cuối, kiểm đúng sáu Section, lưu, tải lại, mở lại và kiểm cùng thứ tự. Bước kiểm "kéo Intro/Outro" giữ nguyên ý nghĩa, chỉ chuyển chỗ chạy.

**C. r09–r12.** Không viết lại. Lý do ở `MT-05V2-R20B-VERIFY.md` mục "Các script lịch sử R09–R12" (điều khiển REC MIDI/AUDIO và mô hình một take đã bị R18 thay). Độ phủ thay thế: `check-r18-multitrack` (28/29). Khoảng hở độ phủ đã biết từ Audit R18 (UI latency nudge, đặt lại tempo audio, chi tiết credit MP3 cũ) không đổi.

## 3. Kết quả chạy (lượt đầu và retry tách riêng)

Môi trường: Chromium 156 của máy, Playwright, Miniflare 3 riêng, dữ liệu giả lập; không phần cứng thật. Mỗi lượt do script tự dựng dev server + test bed + D1 trống.

### check-r17c-defaults
| Lượt | Kết quả | Ghi chú |
|---|---|---|
| 1 | FAIL tại bước xuất bản Style của Admin (nút "Xác nhận xuất bản" bị khóa: "Âm sắc dance đã đổi phiên bản (r18c-1 → core-sampled-1)") | **Lỗi môi trường chạy, không phải test hay ứng dụng**: bản build cục bộ (`pnpm build:sites`) và thư mục mẫu âm của máy này cũ hơn mã nguồn `d75d267`. |
| 2 | Giống lượt 1 | Chỉ dựng thêm thư mục mẫu âm có phần R18C (ngoài Git, lấy từ nhánh `arranger-sound-assets` chỉ để đọc) — chưa đủ. |
| 3 | Sau `pnpm build:sites` mới: PASS 7 bước, FAIL ở cuối bước 7 ("saving an untouched project keeps its settings when switching modes") | Đây là kỳ vọng cũ A2; đã sửa như trên. |
| 4 (retry sau sửa) | **PASS 9/9**, 0 lỗi console | |

### check-r17d-ux
| Lượt | Kết quả | Ghi chú |
|---|---|---|
| 1 | PASS 24 bước, FAIL ở `dragPalette("intro")` (`add-intro` không có ở Simple) | Kỳ vọng cũ B. |
| 2 (sau sửa) | FAIL ở bước 3 "the dialog lists the published Styles" (`libraryItems.count() >= 3`) | **Race của test, không liên quan thay đổi**: assertion đếm ngay sau khi hộp thoại hiện, trước khi danh sách tải xong. Lượt 1 qua bước này. Không sửa (không nới assertion/timeout); chỉ chạy lại. Chưa điều tra sâu gốc rễ của race, chỉ ghi nhận. |
| 3 (retry, không đổi gì) | **PASS 25/25**, 0 lỗi console | |

### Script lịch sử
Chạy `node check-r09-midi.mjs` (và r10, r11, r12) không có biến môi trường: mỗi script in `SKIPPED …` và thoát **mã 0**. `node --check` cả bốn tệp: OK (cú pháp còn nguyên khi bật `ARRANGER_RUN_HISTORICAL=1`; **không** chạy với biến này, vì chúng không kỳ vọng PASS trên giao diện hiện tại).

### Khác
- `pnpm exec tsc --noEmit -p tsconfig.json`: **0 lỗi**.
- Không chạy lại Vitest hoặc toàn bộ hồi quy: không đổi mã ứng dụng hay test Vitest; số đếm trong `CLAUDE.md` lấy theo `MT-05V2-R20B-VERIFY.md` (Module 5: 645 + 3 bỏ qua; full: 2.242 + 3 bỏ qua; r18-multitrack 28 / 29 với Personal; r18b-workflow 22; r16f 29; r16-ai 10; r20b-storage 5; r20b-studio 7). Các số này **tôi không tự chạy lại** trong đợt R20C.

## 4. Ghi chú vận hành rút ra
- `pnpm build:sites` phải được chạy lại sau khi mã nguồn đổi trước khi chạy các check dùng test bed Worker + D1; thư mục mẫu âm cục bộ phải khớp manifest hiện hành (có phần R18C). Nếu không, lỗi đầu tiên là chặn xuất bản vì "đã đổi phiên bản" — dễ nhầm với lỗi ứng dụng.
- Test bed cần Miniflare 3. Máy 8 GB nên giới hạn old-space V8 của Chromium 1024 MiB (xem `MT-05V2-R20B-VERIFY.md`).

## 5. Giới hạn
Thiết bị MIDI/micro vẫn giả lập. Race ở bước "the dialog lists the published Styles" của r17d vẫn tồn tại trong test (đã thấy 1/3 lượt). Không đánh giá chất lượng âm thanh.
