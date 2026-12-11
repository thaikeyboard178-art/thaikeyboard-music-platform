# MT-05V2.R09 — Audit: ghi phần biểu diễn MIDI

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R08 `60b200371acce8d44c6f7f183e2a3356a2a299f5`.
- **Không đổi:**
  - production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b` và `main`;
  - Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID);
  - Importer, Style Library / D1, hợp đồng API R04, Database;
  - Authentication, Authorization, Member Management, XP, Scoring;
  - mọi file dùng chung (kể cả `App.tsx`, `Home.tsx` của R08), `package.json`, hosting, build/deploy;
  - Module 1–4, Piano Academy;
  - Basic Mix, Instrument Calibration, cảnh báo Mute.
- **Không làm:** merge, deploy, migration production, PR.

## 1. Kết luận ngắn

- Học viên kết nối đàn MIDI bằng Web MIDI, bấm **● Ghi**, chơi cùng nhạc đệm. Phần chơi được ghi thành **một track riêng "Biểu diễn"** trong dự án. Chi tiết người dùng ở `midi-performance-r09.md`.
- **Phần biểu diễn không điều khiển hợp âm:**
  - nhạc đệm được biên dịch trước, chỉ từ hợp âm đã viết;
  - phần biểu diễn được thêm vào bản nhạc đã biên dịch;
  - không có nhận dạng hợp âm, không có Live Arranger.
  
  Kiểm thử Chromium chơi hợp âm Mi thứ trên ô có hợp âm viết là F: nhạc đệm vẫn là F, dự án vẫn lưu `C | Am | F | G`.
- **Cùng một engine:** phần biểu diễn là một track nữa của `ArrangerPlayer` / `Sampler`, dùng âm sắc có cao độ của Core Sound Library 03D. Không có engine hay sampler thứ hai.
- **Đúng phách:** thời điểm phím đàn được đổi ra vị trí bài mà học viên *đang nghe*, có trừ độ trễ đầu ra (`getOutputTimestamp`). Còn có bù trễ thủ công (theo thiết bị) và nút ±10 ms.
- **Ghi đè từng đoạn (punch-in):**
  - chỉ thay các nốt từ chỗ bắt đầu ghi tới chỗ dừng;
  - pedal giữ được ghi;
  - ghi không có nốt nào thì giữ nguyên.
- **Xuất tách bạch:**
  - WAV và MIDI nhạc đệm như R07, không có phần biểu diễn;
  - nhạc đệm + biểu diễn;
  - chỉ phần biểu diễn.
- **Không có đàn hoặc trình duyệt không hỗ trợ:**
  - trình duyệt không có Web MIDI được báo rõ, không có nút Ghi giả;
  - phần biểu diễn đã ghi vẫn phát, chỉnh, xóa và xuất được khi chưa kết nối đàn.

## 2. Kết quả kiểm thử

| Hạng mục | Baseline R08 | **R09** |
| --- | --- | --- |
| TypeScript | PASS | **PASS** |
| Build `build:static` / `build:sites` / Lab | PASS | **PASS** |
| Arranger Studio (Vitest) | 364/364 | **378/378** (36 file; +14) |
| Python | 12/12 | **12/12** |
| Full regression | 1961/1961 | **1975/1975** (178 file; +14) |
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
| **Mới:** ghi MIDI biểu diễn (`check-r09-midi.mjs`) | — | **12/12**, 0 lỗi console |

**Lượt hồi quy đầu trên mã cuối (`regress-r09a`): tất cả hạng mục đạt, không cần chạy lại.** Bộ chạy là `$SP/r09/run-all.sh`: mọi hạng mục của R08 cộng `check-r09-midi.mjs`. Sau lượt chạy, mã nguồn của R09 không đổi; chỉ tài liệu được sửa.

### Test mới

- **Vitest** (+14):
  - `studio/performance.test.ts` (10):
    - bộ ghi: note on/off, velocity 0, pedal giữ, gộp kênh, bỏ nốt trong lúc đếm vào;
    - punch-in; dời nốt; đổi ms ra tick;
    - `withPerformance` không đụng sự kiện nhạc đệm;
    - mixer từng phần, mô tả, đọc dữ liệu lưu.
  - `studio/performance-project.test.ts` (4):
    - chỉ âm sắc có cao độ;
    - dự án R07 không có phần biểu diễn đọc như cũ;
    - lưu rồi đọc lại không đổi, hợp âm không đổi;
    - từ chối bộ trống, âm sắc lạ, nốt hỏng, mix sai.
- **Chromium** (`tools/check-r09-midi.mjs`, 12 kiểm tra), trên môi trường dev tích hợp với client chính thật và Worker + D1, D1 mới.
  - Chromium không có đàn thật, nên kịch bản thay `navigator.requestMIDIAccess` bằng một đàn thử "Đàn thử R09". Đàn thử gửi message note on/off và pedal với `timeStamp` của chính trình duyệt, đúng dạng đàn thật gửi. Mọi phần sau API đó là mã thật.
  - Các kiểm tra:
    1. trình duyệt không có Web MIDI; quyền bị từ chối;
    2. quyền chỉ được hỏi khi học viên bấm;
    3. ghi 4 nốt ở ô 2–3 với tempo 90; hợp âm Mi thứ chơi trên ô F không đổi nhạc đệm;
    4. vị trí nốt lưu đúng ô và phách; pedal giữ nốt;
    5. dải mixer "Biểu diễn" có tín hiệu khi phát lại;
    6. punch-in từ ô 3; +10 ms = 14 tick ở 90 BPM; đổi âm sắc Rhodes;
    7. tải lại trang, mở dự án;
    8. không có đàn vẫn sửa, xóa và xuất được;
    9. sáu nút xuất: MIDI 9 / 10 / 1 track, WAV khác nhau, WAV chỉ biểu diễn không câm;
    10. xóa phần biểu diễn;
    11. rời Studio thì AudioContext đóng, phím bấm sau đó không tới đâu;
    12. 0 lỗi console.

**Không test cũ nào bị sửa.** Hai nút xuất cũ `export-wav` và `export-midi` vẫn chỉ xuất nhạc đệm, đúng như R07 kiểm tra.

### Ghi chú trong quá trình phát triển (trước lượt hồi quy cuối)

- **Kịch bản Chromium ban đầu dùng PPQ 480.** Engine dùng 960 (`model.ts`). Mã ghi đúng; kịch bản được sửa hằng số: 1 ô = 3840 tick, +10 ms ở 90 BPM = 14 tick.
- **Lỗi thiết kế thật, đã sửa:** bản đầu chỉ hiện "Xóa", "±10 ms" và "Âm sắc" khi đàn đã kết nối. Sau khi tải lại trang, học viên không xóa hay chỉnh được phần đã ghi nếu không cắm đàn. Nay các nút này luôn có khi dự án có phần biểu diễn.
- **Kịch bản đọc đồng hồ mức một lần**, đúng lúc nốt C5 chưa vang. Nốt bắt đầu khoảng 150 ms sau phách 1. Kịch bản nay lấy mức cao nhất trong phách đó.
- **Chọn nút "Mở" trong hộp thoại:** kịch bản chọn nhầm nút "Mở dự án đã lưu…" phía sau hộp thoại. Đã giới hạn vào hộp thoại.
- **Kiểm tra thêm:** nút "● Ghi" bật lại ngay sau một lần ghi.

## 3. Thiết kế và quyết định

| Câu hỏi | Quyết định |
|---|---|
| Phần biểu diễn có ảnh hưởng hòa âm? | **Không.** `compileProject` không thấy phần biểu diễn. `withPerformance` chỉ nối track và sự kiện vào bản đã biên dịch. Hiển thị hợp âm đang phát vẫn đọc từ bản biên dịch nhạc đệm |
| Lưu ở đâu? | Trong dự án (`performance`), cùng chỗ với dự án (localStorage trên thiết bị và tệp `.tkarranger.json`). Nốt theo tick, nên đổi tempo thì nốt đi theo |
| Engine | Track "Biểu diễn" (`role: "live"`) thêm vào Style của bản nhạc đang phát. Đối tượng Style được giữ cố định cho từng (Style, âm sắc), nên sampler không bị dựng lại giữa chừng |
| Âm sắc | Chỉ nhạc cụ có cao độ của Core Sound Library 03D. Không thêm mẫu, không đổi manifest |
| Bù trễ | Trễ đầu ra đo tự động. Phần còn lại chỉnh bằng tay, lưu theo thiết bị (localStorage), không theo dự án |
| Nghe khi chơi | Phím đang chơi phát ngay qua bus "Biểu diễn". Phần nghe này không được ghi riêng: bản ghi lấy từ message MIDI |
| Đang ghi | Nút Phát tắt; Lặp tạm tắt; tua hay dừng sẽ kết thúc bản ghi trước |
| Xuất | `export-wav` và `export-midi` giữ nguyên là nhạc đệm. Thêm `export-*-both` và `export-*-performance`, chỉ hiện khi có nốt biểu diễn |

## 4. File

Xem bảng ở `midi-performance-r09.md` §3. Tất cả nằm trong `client/src/modules/arranger-studio/` và `docs/arranger-studio/`. Không có file dùng chung, không thêm dependency.

Có thay đổi nhỏ ở engine, đều là bổ sung và không đổi hành vi cũ:

- `sampler.ts`: `schedule` trả về voice; thêm `releaseVoice`.
- `player.ts`: thêm `tickAtPerformanceTime`, `monitor`, `monitorRelease`.
- `sound-bank.ts`: nạp âm sắc của track `live` khi chưa có nốt.

Toàn bộ test engine cũ vẫn đạt.

## 5. Bằng chứng

- `evidence/r09/r09-midi-report.json`: danh sách kiểm tra và vị trí nốt đã ghi của lượt hồi quy cuối.
- `evidence/r09/test-summary.md`.
- Ảnh chụp (Studio sau khi ghi) nằm trong gói bàn giao, ngoài working tree.

## 6. Còn lại

- **R10:** thu micro / audio interface.
- **R11:** xuất MP3 (thư viện `@breezystack/lamejs`, chủ dự án đã đồng ý).
- **R12:** tích hợp tổng thể và bàn giao.
- **Giới hạn:**
  - Web MIDI chỉ có trên Chrome và Edge (máy tính);
  - không có piano roll, quantize hay nhiều lớp ghi chồng (ngoài phạm vi);
  - "nghe khi chơi" cần âm sắc đã nạp (trong lúc phát hoặc ghi).
