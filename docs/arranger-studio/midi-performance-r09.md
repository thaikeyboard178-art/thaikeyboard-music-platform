# MT-05V2.R09 — Ghi phần biểu diễn MIDI trong Arranger Studio

Học viên cắm đàn MIDI vào máy, chơi cùng nhạc đệm, và Studio ghi phần chơi đó thành **một track riêng tên "Biểu diễn"** trong dự án.

Phần biểu diễn **không điều khiển hợp âm**:
- Nhạc đệm chỉ theo các hợp âm viết ở phần Hòa âm.
- Studio không nhận dạng hợp âm từ phím đàn và không có chế độ Live Arranger.

## 1. Người dùng thấy gì

Bảng **"Biểu diễn (MIDI)"** nằm ở cột giữa, dưới Hòa âm và Cấu trúc. Trên điện thoại, bảng này nằm trong thẻ "Hòa âm".

| Trạng thái | Hiển thị |
|---|---|
| Trình duyệt không có Web MIDI (Safari, Firefox, phần lớn điện thoại) | "Trình duyệt này không hỗ trợ Web MIDI. Hãy dùng Chrome hoặc Edge trên máy tính…". Không có nút Ghi |
| Chưa kết nối | Nút "Kết nối đàn MIDI". Trình duyệt chỉ hỏi quyền MIDI khi học viên bấm nút này |
| Từ chối quyền | Báo lỗi và cách cho phép lại trong cài đặt trình duyệt. Không có nút Ghi |
| Đã kết nối, không có đàn | "Chưa thấy đàn MIDI nào…". Danh sách tự cập nhật khi cắm đàn |
| Đã kết nối | Chọn đàn, Âm sắc, Bù trễ khi ghi (ms), các nút "● Ghi", "−10 ms", "+10 ms", "Xóa phần biểu diễn" |

### Ghi

1. Bấm **● Ghi**. Nhạc đệm phát từ vị trí hiện tại.
   - Nếu bật Đếm vào, Studio đếm trước; nốt chơi trong lúc đếm không được ghi.
   - Lặp tạm tắt khi ghi.
2. Học viên chơi và nghe ngay phần mình chơi qua âm sắc đã chọn, cùng engine với nhạc đệm.
3. Bấm **■ Dừng ghi**, Tạm dừng hoặc Dừng. Bản ghi cũng kết thúc khi hết bài.
   - Tua (thanh vị trí, bấm vào đoạn) cũng kết thúc bản ghi trước khi tua.
4. **Punch-in:**
   - Nốt mới thay các nốt cũ *bắt đầu* trong khoảng từ chỗ bắt đầu ghi đến chỗ dừng.
   - Phần trước và sau khoảng đó giữ nguyên.
   - Nốt cũ còn ngân qua điểm bắt đầu được cắt tại điểm đó.
5. Không chơi nốt nào: phần biểu diễn giữ nguyên. Studio không xóa gì vì một lần bấm Ghi nhầm.

Pedal giữ (CC 64) được ghi: phím thả ra khi đang đạp pedal vẫn kêu tới lúc nhả pedal. Các kênh MIDI được gộp. Các message khác (pitch bend, CC khác, sysex) không ghi.

### Sau khi ghi

- **Mixer:** có thêm dải "Biểu diễn" với Âm lượng, Pan, Tắt tiếng, Solo và đồng hồ mức.
  - Mix của dải này lưu trong phần biểu diễn của dự án.
  - "Về mix của Style" không đụng tới dải này.
- **Âm sắc:** chọn một trong các nhạc cụ có cao độ của Core Sound Library. Không chọn được bộ trống.
- **−10 ms / +10 ms:** dời toàn bộ nốt sớm hoặc muộn hơn. Nốt không bao giờ bị dời trước đầu bài.
- **Bù trễ khi ghi (ms):**
  - Chỉnh cho lần ghi sau, trong khoảng −250 đến 250.
  - Giá trị dương nghĩa là nốt ghi được đang muộn, nên Studio dời sớm lại.
  - Giá trị lưu theo thiết bị (trình duyệt), không theo dự án.
- **Xóa phần biểu diễn:** hỏi xác nhận, rồi xóa hết nốt. Âm sắc và mix của dải được giữ.
- Bấm **Lưu** để giữ phần biểu diễn trong dự án.
  - Phần biểu diễn có trong tệp dự án `.tkarranger.json`.
  - Dự án R07 không có phần biểu diễn vẫn mở như cũ.

### Xuất (hộp "Xuất…")

| Nút | Nội dung |
|---|---|
| Âm thanh WAV (nhạc đệm) / MIDI (nhạc đệm, .mid) | **Như R07**: chỉ nhạc đệm, không có phần biểu diễn |
| WAV nhạc đệm + biểu diễn / MIDI nhạc đệm + biểu diễn | Cả hai. MIDI có thêm track "Biểu diễn" |
| WAV chỉ phần biểu diễn / MIDI chỉ phần biểu diễn | Chỉ phần biểu diễn, cùng độ dài bài |

Các nút có phần biểu diễn chỉ hiện khi dự án đã có nốt biểu diễn. Tên tệp có hậu tố `-kem-bieu-dien` hoặc `-bieu-dien`.

## 2. Thời gian và độ trễ

- Nốt được lưu theo **tick** (PPQ 960), tức theo thời gian âm nhạc. Đổi tempo sau khi ghi thì nốt đi theo nhạc.
- Studio lấy thời điểm phím đàn gửi message (`timeStamp` của Web MIDI) và đổi ra **vị trí bài mà học viên đang nghe** lúc đó.
  - Dùng `AudioContext.getOutputTimestamp()`; nếu trình duyệt không có thì dùng `outputLatency` + `baseLatency`.
  - Như vậy, nốt chơi đúng phách đang nghe thì rơi đúng phách đó.
- Độ trễ còn lại (đàn, bộ chuyển USB, loa Bluetooth) chỉnh bằng "Bù trễ khi ghi" hoặc ±10 ms sau khi ghi.
- Nốt chơi sớm hơn phách đầu tiên dưới 150 ms được đặt vào phách đầu tiên.

## 3. File

| File | Thay đổi |
|---|---|
| `$M/studio/performance.ts` (mới) | Logic thuần: kiểu dữ liệu, bộ ghi `PerformanceRecorder` (note on/off, pedal, kênh), punch-in `mergeTake`, `shiftNotes`, `withPerformance` (thêm track vào bản nhạc đã biên dịch, không đụng sự kiện nhạc đệm), mixer, đọc dữ liệu lưu |
| `$M/studio/use-midi.ts` (mới) | Hook Web MIDI: hỏi quyền khi bấm, danh sách đàn, chọn đàn, một listener |
| `$M/studio/PerformancePanel.tsx` (mới) | Bảng "Biểu diễn (MIDI)" |
| `$M/studio/ArrangerStudio.tsx` | Ghi, nghe ngay khi chơi, dải mixer, xuất ba lựa chọn, tắt nút Phát khi đang ghi |
| `$M/studio/project.ts` | `StudioProject.performance?`, đọc và kiểm tra khi mở dự án; danh sách âm sắc có cao độ |
| `$M/player.ts` | `tickAtPerformanceTime` (đổi thời điểm MIDI ra vị trí đang nghe), `monitor` / `monitorRelease` (nghe phím đang chơi) |
| `$M/sampler.ts` | `schedule` trả về voice; thêm `releaseVoice`; export kiểu `Voice` |
| `$M/sound-bank.ts` | `requiredInstruments` nạp cả âm sắc của track vai trò `live` khi chưa có nốt |
| `$M/studio/studio.css` | Kiểu của bảng Biểu diễn, dưới `.arranger-studio` |
| `$M/studio/performance.test.ts`, `performance-project.test.ts` (mới) | Vitest |
| `$M/tools/check-r09-midi.mjs` (mới) | Kiểm thử Chromium |

`$M` = `client/src/modules/arranger-studio`.

Không có engine hay sampler thứ hai: phần biểu diễn là thêm một track cho cùng `ArrangerPlayer` / `Sampler`.

Không sửa file dùng chung, không thêm dependency. Mọi file R08 dùng chung (`App.tsx`, `Home.tsx`) giữ nguyên.

## 4. Giới hạn

- Web MIDI chỉ có trên Chrome, Edge và Opera trên máy tính (và Chrome Android có đàn USB-OTG). Safari và Firefox không có: Studio báo rõ, không giả lập.
- Một lần ghi một track biểu diễn. Không có nhiều lớp (overdub chồng), không sửa từng nốt (piano roll), không quantize. Những phần này nằm ngoài phạm vi Module 5 đã thống nhất.
- Nghe ngay khi chơi (monitor) cần âm sắc đã được nạp: trong lúc phát hoặc ghi, hoặc sau khi đã phát dự án có phần biểu diễn. Lúc Studio đứng yên lần đầu, phím chưa kêu.
- Kiểm thử tự động dùng một đàn MIDI giả lập ở tầng `navigator.requestMIDIAccess` (Chromium không có đàn thật). Mọi phần sau API đó là mã thật.
