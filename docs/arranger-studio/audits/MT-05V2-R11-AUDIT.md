# MT-05V2.R11 — Audit: xuất MP3

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R10 `35f4f9b7a198b976e2f9265754603e18df42bef8`.
- **Không đổi:**
  - production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b` và `main`;
  - Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID);
  - Importer, Style Library / D1, hợp đồng API R04, Database;
  - Authentication, Authorization, Member Management, XP, Scoring;
  - mọi file dùng chung của mã nguồn (kể cả `App.tsx`, `Home.tsx` của R08), hosting, build/deploy;
  - Module 1–4, Piano Academy;
  - Basic Mix, Instrument Calibration, phần biểu diễn MIDI (R09), bản thu âm (R10).
- **Thay đổi file dùng chung đã được duyệt:** `package.json` và `pnpm-lock.yaml`, thêm đúng một dependency `@breezystack/lamejs` `^1.2.7`. Chủ dự án duyệt: "Đồng ý dùng lamejs, tiếp tục".
- **Không làm:** merge, deploy, migration production, PR.

## 1. Kết luận ngắn

- Hộp "Xuất…" có phần **"Định dạng âm thanh": WAV (mặc định, như R07) hoặc MP3 192 kbps**. Lựa chọn áp dụng cho mọi nút âm thanh: nhạc đệm, nhạc đệm + biểu diễn, chỉ biểu diễn, toàn bộ / nhạc đệm + bản thu, chỉ bản thu. Chi tiết ở `export-mp3-r11.md`.
- **Cùng một bản dựng:** MP3 là đúng bản render của WAV, chỉ khác bước mã hóa cuối.
  - Giải mã bằng trình duyệt, MP3 nhạc đệm khớp với WAV: hệ số tương quan 0,9996, cùng độ dài, cùng mức đỉnh.
  - Bản thu trong MP3 bắt đầu đúng vị trí dự án, cộng độ trễ cố định 1105 mẫu của bộ mã hóa.
- **Chỉ tải khi cần:** bộ mã hóa là một chunk riêng (`lamejs-*.js`, 169 KB, gzip 58 KB). Chunk này chỉ được tải khi xuất MP3 lần đầu; Studio và ứng dụng chính không lớn thêm.
- **Không có nút giả, không đổi gì cũ:**
  - WAV vẫn là mặc định;
  - các nút và mã kiểm thử R07/R09/R10 giữ nguyên;
  - chuyển lại WAV cho cùng một tệp WAV như trước;
  - MIDI và tệp dự án không đổi;
  - hộp Xuất không còn ghi "MP3 chưa có trong phiên bản này".

## 2. Kết quả kiểm thử

| Hạng mục | Baseline R10 | **R11** |
| --- | --- | --- |
| TypeScript | PASS | **PASS** |
| Build `build:static` / `build:sites` / Lab | PASS | **PASS** |
| Arranger Studio (Vitest) | 389/389 | **394/394** (38 file; +5) |
| Python | 12/12 | **12/12** |
| Full regression | 1986/1986 | **1991/1991** (180 file; +5) |
| Sites smoke | 5/5 | **5/5** |
| Chromium config-restore | 12/12 | **12/12** |
| Chromium Style Manager | 32/32 | **32/32** |
| Chromium Core Sound / 24 preset / Audition Lab / cô lập IndexedDB / R05A | exit 0 / 24/24 / 7/7 / PASS / PASS | **exit 0 / 24/24 / 7/7 / PASS / PASS** |
| Worker + D1, hai trình duyệt | 23/23 | **23/23** |
| Sao lưu / khôi phục | 14/14 | **14/14** |
| Workflow R06 | 26/26 | **26/26** |
| Admin Dashboard tích hợp R06B | 27/27 | **27/27** |
| User Arranger Studio R07 | 30/30 | **30/30** |
| Tích hợp ứng dụng chính R08 | 10/10 | **10/10** |
| Ghi MIDI biểu diễn R09 | 12/12 | **12/12** |
| Thu âm micro R10 | 12/12 | **12/12** |
| **Mới:** xuất MP3 (`check-r11-mp3.mjs`) | — | **8/8**, 0 lỗi console |

**Lượt hồi quy đầu trên mã cuối (`regress-r11a`): tất cả hạng mục đạt, không cần chạy lại.** Bộ chạy là `$SP/r11/run-all.sh`: mọi hạng mục của R10 cộng `check-r11-mp3.mjs`. Sau lượt chạy, mã nguồn của R11 không đổi; chỉ tài liệu được sửa.

### Test mới

- **Vitest** (+5), `studio/mp3.test.ts`:
  - mã hóa stereo 44,1 kHz ra MPEG-1 Layer III 192 kbps, đúng dung lượng, báo tiến độ tăng dần tới 100 %;
  - mono, im lặng và tín hiệu quá mức không lỗi;
  - bộ mã hóa nhận từng khung 1152 mẫu (khung cuối ngắn hơn), giữ mọi byte, đúng thứ tự;
  - từ chối số kênh và tần số mẫu MP3 không chứa được;
  - đọc khung đầu sau thẻ ID3v2, bỏ qua byte chỉ giống từ đồng bộ.
- **Chromium** (`tools/check-r11-mp3.mjs`, 8 kiểm tra), trên môi trường dev tích hợp với client chính thật và Worker + D1, D1 mới.
  - Một bản thu được thu trước bằng micro giả của Chromium, như R10.
  - Các kiểm tra:
    1. môi trường tích hợp; Admin đăng Style mẫu;
    2. dự án có bản thu ở ô 2, 90 BPM;
    3. hộp Xuất: WAV mặc định, chọn MP3 đổi tên mọi nút âm thanh, có ghi công LAME kèm liên kết; bộ mã hóa chưa được tải;
    4. MP3 nhạc đệm:
       - khung MPEG-1 Layer III, 192 kbps, 44,1 kHz stereo;
       - dung lượng đúng với 192 kbps (0,91 MB so với WAV 6,67 MB);
       - giải mã bằng trình duyệt khớp WAV (tương quan 0,9996, độ trễ 1105 mẫu);
       - có hiện tiến độ mã hóa; bộ mã hóa được tải đúng một lần;
    5. MP3 toàn bộ và MP3 chỉ bản thu:
       - bản thu bắt đầu ở 2,6918 s = vị trí dự án 2,6667 s + độ trễ 0,0251 s;
       - cùng độ dài; MIDI không đổi;
    6. chuyển lại WAV cho cùng tệp WAV như trước (cùng header và độ dài; 66 mẫu lệch 1 bậc, như hai lần xuất WAV liên tiếp lệch 64 mẫu); mở lại Studio bắt đầu ở WAV;
    7. 0 lỗi console.

**Không test cũ nào bị sửa.**

### Ghi chú trong quá trình phát triển (trước lượt hồi quy cuối)

- **Kịch bản R11 ban đầu đòi WAV giống từng byte** trước và sau khi chọn MP3, và hỏng ở điểm đó.
  - Đo thêm: hai lần xuất WAV liên tiếp, không đụng MP3, cũng khác nhau ở vài chục mẫu, mỗi mẫu đúng 1 bậc 16-bit (64 mẫu trên khoảng 3,5 triệu ở lượt hồi quy cuối).
  - Đây là đặc điểm có sẵn của bộ render offline của trình duyệt, không do R11.
  - Kịch bản (của R11) nay so: cùng header, cùng độ dài, mọi mẫu lệch nhiều nhất 1 bậc. Kịch bản cũng đo và ghi lại độ lệch của hai lần xuất WAV liên tiếp.
- Ngoài điểm trên, mã Studio không phải sửa sau lượt kiểm thử đầu.

## 3. Thiết kế và quyết định

| Câu hỏi | Quyết định |
|---|---|
| Thư viện | `@breezystack/lamejs` 1.2.7, theo đồng ý của chủ dự án. Đã kiểm tra trước khi thêm: không phụ thuộc gói khác, không gọi mạng, không `eval`. Integrity sha512 trong lockfile trùng gói đã kiểm tra |
| Nạp | `import()` động trong `mp3.ts`: Vite tách thành chunk riêng, chỉ tải khi xuất MP3 |
| Chất lượng | 192 kbps CBR, 44,1 kHz stereo (mono nếu render mono). Một mức, đủ tốt cho nhạc đệm |
| Giao diện | Một lựa chọn định dạng cho cả hộp Xuất, thay vì nhân đôi số nút. Mã kiểm thử `export-wav*` giữ nguyên tên vì cũng là các nút cũ |
| Mặc định | WAV, như R07. Không lưu lựa chọn sang lần mở sau |
| Giấy phép | LGPL-3.0: thư viện nguyên bản, tệp riêng, ghi công và liên kết lame.sourceforge.net trong hộp Xuất |

## 4. File

Xem bảng ở `export-mp3-r11.md` §3.

- Mã nguồn đều nằm trong `client/src/modules/arranger-studio/`, tài liệu trong `docs/arranger-studio/`.
- Ngoài thư mục module chỉ có `package.json` và `pnpm-lock.yaml`: +1 dependency, đã được duyệt.
- Engine không đổi.
- `exporters.ts` tách bước render dùng chung; kết quả WAV không đổi (kiểm thử R07, R09, R10 vẫn đạt).

## 5. Bằng chứng

- `evidence/r11/r11-mp3-report.json`: danh sách kiểm tra, khung MP3, dung lượng, số đo giải mã và so sánh với WAV của lượt hồi quy cuối.
- `evidence/r11/test-summary.md`.
- Ảnh chụp hộp Xuất với lựa chọn MP3 nằm trong gói bàn giao, ngoài working tree.

## 6. Còn lại

- **R12:** tích hợp tổng thể và bàn giao để chủ dự án nghiệm thu Module 5 một lần.
- **Giới hạn** (chi tiết ở `export-mp3-r11.md` §5):
  - MP3 bắt đầu bằng khoảng 25 ms im lặng của bộ mã hóa;
  - một mức chất lượng;
  - không có thẻ ID3.
