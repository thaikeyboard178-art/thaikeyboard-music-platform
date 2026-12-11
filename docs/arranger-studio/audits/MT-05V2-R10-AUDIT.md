# MT-05V2.R10 — Audit: thu âm micro / audio interface

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R09 `e7749191feaabebae9276e7a2625467dbe354e71`.
- **Không đổi:**
  - production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b` và `main`;
  - Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID);
  - Importer, Style Library / D1, hợp đồng API R04, Database;
  - Authentication, Authorization, Member Management, XP, Scoring;
  - mọi file dùng chung (kể cả `App.tsx`, `Home.tsx` của R08), `package.json`, hosting, build/deploy;
  - Module 1–4, Piano Academy;
  - Basic Mix, Instrument Calibration, phần biểu diễn MIDI của R09.
- **Không làm:** merge, deploy, migration production, PR.

## 1. Kết luận ngắn

- Học viên bấm **"Cho phép micro"**, chọn micro hoặc audio interface, bấm **● Thu** và hát / chơi cùng nhạc đệm. Bản thu thành **một track âm thanh riêng "Bản thu"** của dự án, có dải mixer riêng. Chi tiết người dùng ở `audio-recording-r10.md`.
- **Không đụng hòa âm:** bản thu chỉ được thêm vào bản nhạc đã biên dịch, như phần biểu diễn R09. Hợp âm, Style, cấu trúc không đổi.
- **Cùng một engine:** bản thu phát bằng cùng `ArrangerPlayer` / `Sampler`, cùng scheduler (kể cả vòng lặp), qua bus, mixer và master như các track khác. Không có engine hay sampler thứ hai.
- **Đúng vị trí:**
  - micro được thu trong chính `AudioContext` của player (AudioWorklet), nên vị trí bản thu tính trên cùng đồng hồ với nhạc đệm;
  - Studio trừ trễ đầu ra, trễ đầu vào (nếu trình duyệt báo) và bù trễ thủ công;
  - sau khi thu chỉnh được ±10 ms.
- **Lưu âm thanh trên thiết bị (IndexedDB)**, không lên máy chủ, không trong tệp dự án. Studio ghi rõ điều đó. Âm thanh không còn dự án nào dùng được dọn sau mỗi lần Lưu / xóa dự án.
- **Xuất tách bạch:**
  - WAV / MIDI nhạc đệm như R07 và các lựa chọn R09 giữ nguyên;
  - thêm WAV nhạc đệm + bản thu (toàn bộ) và WAV chỉ bản thu;
  - MIDI không chứa bản thu.
- **Không có nút giả:**
  - trình duyệt không thu được hoặc bị từ chối quyền: báo rõ, không có nút Thu;
  - âm thanh không có trên thiết bị hoặc tempo đã đổi: báo rõ, không có nút xuất bản thu.

## 2. Kết quả kiểm thử

| Hạng mục | Baseline R09 | **R10** |
| --- | --- | --- |
| TypeScript | PASS | **PASS** |
| Build `build:static` / `build:sites` / Lab | PASS | **PASS** |
| Arranger Studio (Vitest) | 378/378 | **389/389** (37 file; +11) |
| Python | 12/12 | **12/12** |
| Full regression | 1975/1975 | **1986/1986** (179 file; +11) |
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
| **Mới:** thu âm micro (`check-r10-audio.mjs`) | — | **12/12**, 0 lỗi console |

**Lượt hồi quy đầu trên mã cuối (`regress-r10a`): tất cả hạng mục đạt, không cần chạy lại.** Bộ chạy là `$SP/r10/run-all.sh`: mọi hạng mục của R09 cộng `check-r10-audio.mjs`. Sau lượt chạy, mã nguồn của R10 không đổi; chỉ tài liệu được sửa.

### Test mới

- **Vitest** (+11), `studio/audio-take.test.ts`:
  - chặn khi đổi tempo; căn vị trí theo bù trễ;
  - chia đoạn phát (`clipPieces`) ở lượt đầu và từng vòng lặp;
  - mixer và gain (Tắt tiếng, Solo, pan, master);
  - trộn bản thu vào WAV, có đổi tần số mẫu;
  - đọc dữ liệu lưu, từ chối dữ liệu hỏng;
  - PCM 16-bit và kho bộ nhớ;
  - nối khối mẫu (lấp chỗ trống bằng im lặng); cắt theo vị trí bài;
  - dọn âm thanh không còn dự án dùng;
  - dự án có `audioTake` đọc lại không đổi; dự án R07 / R09 đọc như cũ.
- **Chromium** (`tools/check-r10-audio.mjs`, 12 kiểm tra), trên môi trường dev tích hợp với client chính thật và Worker + D1, D1 mới.
  - Chromium không có micro thật. Kịch bản dùng micro giả có sẵn của Chromium (`--use-fake-device-for-media-stream`), phát một sóng 440 Hz từ tệp WAV kịch bản tự tạo. Mọi phần sau `getUserMedia` là mã thật.
  - Các kiểm tra:
    1. môi trường tích hợp; Admin đăng Style mẫu;
    2. trình duyệt không thu được; quyền bị từ chối — cả hai không có nút Thu;
    3. thu từ ô 2 tới hết ô 3 ở 90 BPM: bản thu bắt đầu đúng ô 2 (tick 3840,02; trễ đo được 45 ms) sau khi trừ trễ, dài đúng hai ô, âm thanh nằm trong IndexedDB;
    4. dải mixer "Bản thu": im ở ô 1, có tín hiệu từ ô 2;
    5. +10 ms = 14,4 tick ở 90 BPM; ở 100 BPM bản thu không phát, không xuất, một nút đặt lại 90 BPM;
    6. tải lại trang, mở dự án: bản thu và dải mixer còn;
    7. xuất: WAV nhạc đệm không đổi; WAV toàn bộ; WAV chỉ bản thu bắt đầu đúng vị trí trong bài (2,6767 s, sai lệch dưới 1 ms); MIDI không có bản thu;
    8. tệp dự án mở ở trình duyệt khác: giữ mô tả, báo âm thanh không có trên thiết bị, không có nút xuất bản thu;
    9. "Lưu bản sao" dùng chung âm thanh an toàn: xóa bản thu ở bản sao không mất âm thanh của bản gốc; xóa bản gốc thì âm thanh được dọn;
    10. rời Studio thì AudioContext đóng và micro được nhả;
    11. 0 lỗi console.

**Không test cũ nào bị sửa.** Các nút xuất R07 và R09 giữ nguyên mã và nội dung.

### Ghi chú trong quá trình phát triển (trước lượt hồi quy cuối)

- **Kiểu TypeScript:** `copyToChannel` không nhận `Float32Array<ArrayBufferLike>`; đổi sang `getChannelData(0).set()`.
- **Kịch bản Chromium (của R10):**
  - kiểm tra nút `play` bị tắt khi đang thu là sai (lúc phát, nút đó đổi thành `pause`); đã bỏ dòng kiểm tra đó;
  - kiểm tra "rời Studio nhả micro" chạy sau khi tải lại trang, lúc micro chưa mở lại; kịch bản nay mở lại micro trước khi rời.
- Hai lượt chạy đầu của kịch bản chỉ hỏng vì hai lỗi kịch bản trên; mã Studio không phải sửa.

## 3. Thiết kế và quyết định

| Câu hỏi | Quyết định |
|---|---|
| Bản thu có ảnh hưởng hòa âm? | **Không.** `compileProject` không thấy bản thu. `withTakeTrack` chỉ thêm track "Bản thu" vào bản đã biên dịch |
| Thu thế nào? | AudioWorklet trong `AudioContext` của player, mono. Micro mở không có khử vang / khử nhiễu / tự chỉnh âm lượng. Quyền micro chỉ hỏi khi bấm |
| Căn vị trí | Khung hình đầu tiên được thu đổi ra vị trí bài đang nghe: trừ trễ đầu ra + trễ đầu vào + bù trễ thủ công. Vị trí lưu theo tick |
| Tempo | Âm thanh không co giãn. Bản thu chỉ phát và xuất ở tempo đã thu; Studio báo rõ và có nút đặt lại |
| Mấy bản thu? | Một bản mỗi dự án; thu lại thay bản cũ (đơn giản, đúng phạm vi) |
| Lưu ở đâu? | Âm thanh: IndexedDB `thaikeyboard-arranger-takes`, PCM 16-bit. Dự án (localStorage, tệp `.tkarranger.json`): chỉ mô tả. Không tải lên máy chủ: không đổi D1 / Worker / hợp đồng API |
| Dọn dẹp | Sau Lưu và xóa dự án: xóa âm thanh không dự án đã lưu nào (và không phải dự án đang mở) dùng |
| Nghe micro khi thu | Không (tránh hú và trễ). Hướng dẫn dùng tai nghe |
| Đang thu | Nút Phát và Ghi MIDI tắt; Lặp tạm tắt; bản thu cũ không phát; tua, dừng, đổi tempo hay hết bài kết thúc bản thu |
| Xuất | `export-wav`, `export-midi` và nút R09 giữ nguyên. Thêm `export-wav-all` và `export-wav-take`, chỉ hiện khi âm thanh có trên thiết bị và tempo đúng |

## 4. File

Xem bảng ở `audio-recording-r10.md` §3. Tất cả nằm trong `client/src/modules/arranger-studio/` và `docs/arranger-studio/`. Không có file dùng chung, không thêm dependency.

Có thay đổi nhỏ ở engine, đều là bổ sung và không đổi hành vi cũ:

- `schedule.ts`: thêm `clipPieces`.
- `sampler.ts`: thêm `playClip`.
- `player.ts`:
  - thêm `setClip`, `runTiming`, `audioContext`, `contextTime`, `outputLatencySeconds`;
  - `pump` phát đoạn bản thu khi bản nhạc có track của nó;
  - `ensureContext` mở lại context nếu đã đóng.

Toàn bộ test engine cũ vẫn đạt.

## 5. Bằng chứng

- `evidence/r10/r10-audio-report.json`: danh sách kiểm tra, vị trí và độ dài bản thu, số đo xuất của lượt hồi quy cuối.
- `evidence/r10/test-summary.md`.
- Ảnh chụp (Studio sau khi thu) nằm trong gói bàn giao, ngoài working tree.

## 6. Còn lại

- **R11:** xuất MP3 (thư viện `@breezystack/lamejs`, chủ dự án đã đồng ý).
  - Câu nhắc trong bảng Thu âm "Xuất WAV hoặc MP3 để giữ bản thu" chỉ đúng hoàn toàn từ R11. Ở checkpoint R10 chỉ có WAV; hộp Xuất ghi rõ "MP3 chưa có trong phiên bản này".
- **R12:** tích hợp tổng thể và bàn giao.
- **Giới hạn** (chi tiết ở `audio-recording-r10.md` §4):
  - không nghe micro qua loa khi thu;
  - độ trễ thực tế phụ thuộc thiết bị;
  - một bản thu mono mỗi dự án; không thu chồng, không sửa sóng âm;
  - nhiều thẻ cùng mở: bản thu chưa Lưu ở thẻ khác có thể bị dọn;
  - xóa dữ liệu trang cũng xóa âm thanh bản thu.
