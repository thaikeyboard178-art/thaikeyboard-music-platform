# MT-05V2.R10 — Thu âm micro / audio interface trong Arranger Studio

Học viên thu giọng hát hoặc nhạc cụ qua micro hay audio interface, cùng lúc với nhạc đệm. Bản thu thành **một track âm thanh riêng tên "Bản thu"** trong dự án, có dải mixer riêng, và xuất được cùng hoặc không cùng nhạc đệm.

Bản thu **không đụng tới hòa âm hay Style**: nhạc đệm vẫn chỉ theo các hợp âm viết ở phần Hòa âm.

## 1. Người dùng thấy gì

Bảng **"Thu âm (micro / audio interface)"** nằm ở cột giữa, ngay dưới bảng "Biểu diễn (MIDI)". Trên điện thoại, bảng này nằm trong thẻ "Hòa âm".

| Trạng thái | Hiển thị |
|---|---|
| Trình duyệt không thu được (thiếu `getUserMedia` hoặc `AudioWorklet`) | "Trình duyệt này không thu âm được…". Không có nút Thu |
| Chưa cho phép | Nút "Cho phép micro". Trình duyệt chỉ hỏi quyền micro khi học viên bấm nút này |
| Từ chối quyền / không có thiết bị | Báo lỗi và cách cho phép lại. Không có nút Thu |
| Đã cho phép | Chọn "Thiết bị thu" (danh sách micro / audio interface, tự cập nhật khi cắm), "Bù trễ khi thu (ms)", nút "● Thu" |

Micro được mở **không** có khử tiếng vang, khử nhiễu hay tự chỉnh âm lượng (các xử lý dành cho gọi điện), để giữ nguyên tiếng hát / nhạc cụ.

### Thu

1. Bấm **● Thu**. Nhạc đệm phát từ vị trí hiện tại.
   - Nếu bật Đếm vào, Studio đếm trước; bản thu bắt đầu ở vị trí bắt đầu phát.
   - Lặp tạm tắt khi thu. Nút Phát và nút Ghi MIDI tắt trong lúc thu.
   - Bản thu cũ (nếu có) không phát trong lúc thu, để không lọt vào micro.
2. Trong lúc thu có **đồng hồ mức vào** (dB) và thời gian đã thu.
3. Bấm **■ Dừng thu**, Tạm dừng hoặc Dừng. Bản thu cũng kết thúc khi:
   - hết bài (bản thu giữ thêm phần ngân bằng đúng độ trễ đã bù);
   - tua (thanh vị trí, bấm vào đoạn);
   - đổi tempo;
   - đạt 15 phút.
4. **Một bản thu cho mỗi dự án.** Thu lại thì bản mới thay bản cũ ("● Thu lại").
5. Nếu bản thu gần như im lặng, Studio báo để học viên kiểm tra micro.

### Sau khi thu

- **Mixer:** có thêm dải "Bản thu · Micro / audio interface" với Âm lượng, Pan, Tắt tiếng, Solo và đồng hồ mức.
  - Mix của dải này lưu trong dự án.
  - "Về mix của Style" không đụng tới dải này.
- **−10 ms / +10 ms:** dời bản thu sớm hoặc muộn hơn so với nhạc đệm.
- **Bù trễ khi thu (ms):**
  - Chỉnh cho lần thu sau, trong khoảng −500 đến 500.
  - Giá trị dương nghĩa là bản thu đang muộn, nên Studio dời sớm lại.
  - Lưu theo thiết bị (trình duyệt), không theo dự án.
- **Xóa bản thu:** hỏi xác nhận rồi xóa. Nhạc đệm, hợp âm và phần biểu diễn MIDI không đổi.
- **Tempo:** âm thanh thu không co giãn được. Bản thu chỉ phát và xuất ở đúng tempo đã thu.
  - Đổi tempo thì bảng báo rõ và có nút "Đặt lại N BPM".
  - Đổi hợp âm, Style hay cấu trúc vẫn được; bản thu giữ vị trí theo thời gian.
- Bấm **Lưu** để giữ bản thu trong dự án.

### Lưu ở đâu

- **Âm thanh** của bản thu nằm trong **IndexedDB của trình duyệt trên thiết bị đã thu**, dạng PCM 16-bit mono.
  - Không tải lên máy chủ, không nằm trong tệp dự án `.tkarranger.json`, không vào localStorage.
  - Bảng luôn ghi rõ điều này và nhắc xuất WAV để giữ bản thu.
- **Dự án** chỉ lưu mô tả: vị trí bắt đầu, tempo, tần số mẫu, số mẫu, mix, tên thiết bị, bù trễ.
- Mở dự án (hay tệp dự án) trên thiết bị khác: Studio báo "Âm thanh của bản thu không có trên thiết bị này". Không có nút xuất bản thu. Học viên thu lại hoặc xóa.
- **Dọn dẹp:** sau mỗi lần Lưu và mỗi lần xóa dự án, âm thanh không còn dự án nào dùng sẽ bị xóa khỏi IndexedDB.
  - "Lưu bản sao" dùng chung âm thanh với bản gốc. Xóa bản thu ở bản sao không mất âm thanh của bản gốc.

### Xuất (hộp "Xuất…")

| Nút | Nội dung |
|---|---|
| WAV / MIDI nhạc đệm | **Như R07**: chỉ nhạc đệm |
| WAV / MIDI nhạc đệm + biểu diễn, chỉ biểu diễn | **Như R09** (khi có phần biểu diễn MIDI) |
| WAV nhạc đệm + bản thu (hoặc "WAV toàn bộ" khi có cả phần biểu diễn) | Nhạc đệm, phần biểu diễn và bản thu, theo mixer. Hậu tố `-toan-bo` |
| WAV chỉ bản thu | Chỉ bản thu, cùng độ dài bài. Hậu tố `-ban-thu` |

- Hai nút bản thu chỉ hiện khi âm thanh có trên thiết bị và tempo đúng.
- Nếu không, hộp xuất ghi lý do.
- MIDI không chứa bản thu âm thanh.
- MP3 làm ở R11.

## 2. Thời gian và độ trễ

- Âm thanh micro được thu trong **chính `AudioContext` của player** bằng một `AudioWorklet` nhỏ. Mỗi khối mẫu mang số khung hình của đồng hồ âm thanh đó, nên vị trí của bản thu được tính trên cùng đồng hồ với nhạc đệm, không qua đồng hồ hệ thống.
- **Bù trễ** = trễ đầu ra (`outputLatency`, loa / tai nghe) + trễ đầu vào (`MediaTrackSettings.latency` nếu trình duyệt báo) + "Bù trễ khi thu".
- Vị trí bắt đầu của bản thu lưu theo **tick** (PPQ 960), tính ở tempo lúc thu. Bản thu phát lại bằng cùng scheduler với nhạc đệm, kể cả khi bật Lặp: đoạn nằm trong vòng lặp được phát lại ở mỗi vòng.
- Độ trễ còn lại (driver, Bluetooth) chỉnh bằng ±10 ms sau khi thu hoặc "Bù trễ khi thu" cho lần sau.

## 3. File

| File | Thay đổi |
|---|---|
| `$M/studio/audio-take.ts` (mới) | Logic thuần: kiểu dữ liệu, track "Bản thu", kiểm tra tempo, căn vị trí, mixer và gain, trộn vào WAV (có đổi tần số mẫu), đọc dữ liệu lưu |
| `$M/studio/capture.ts` (mới) | Thu bằng AudioWorklet, nối khối mẫu, cắt theo vị trí bài |
| `$M/studio/take-storage.ts` (mới) | IndexedDB cho âm thanh bản thu (PCM 16-bit), bộ nhớ thay thế cho test, dọn dẹp âm thanh không còn dùng |
| `$M/studio/use-audio-input.ts` (mới) | Hook micro: hỏi quyền khi bấm, danh sách thiết bị, chọn thiết bị, đóng micro khi rời trang |
| `$M/studio/AudioTakePanel.tsx` (mới) | Bảng "Thu âm (micro / audio interface)" |
| `$M/studio/ArrangerStudio.tsx` | Thu, phát bản thu, dải mixer, xuất, dọn dẹp sau khi lưu / xóa, khóa lẫn nhau với ghi MIDI |
| `$M/studio/project.ts` | `StudioProject.audioTake?`, đọc và kiểm tra khi mở dự án |
| `$M/studio/exporters.ts` | `renderWav` nhận thêm bản thu (tùy chọn) |
| `$M/studio/StudioMixer.tsx` | Chú thích "Micro / audio interface" cho track âm thanh |
| `$M/studio/studio.css` | Đồng hồ mức vào |
| `$M/schedule.ts` | `clipPieces`: chia một đoạn âm thanh theo lượt phát, kể cả vòng lặp |
| `$M/sampler.ts` | `playClip`: phát một đoạn âm thanh qua bus của track |
| `$M/player.ts` | `setClip`, `runTiming`, `audioContext`, `contextTime`, `outputLatencySeconds`; phát bản thu trong `pump` |
| `$M/studio/audio-take.test.ts` (mới) | Vitest |
| `$M/tools/check-r10-audio.mjs` (mới) | Kiểm thử Chromium |

`$M` = `client/src/modules/arranger-studio`.

Không có engine hay sampler thứ hai. Bản thu là thêm một track cho cùng `ArrangerPlayer` / `Sampler`, đi qua cùng bus, mixer và master.

Không sửa file dùng chung, không thêm dependency.

## 4. Giới hạn

- **Không nghe lại micro qua loa trong lúc thu** (monitor). Lý do: tránh hú, và tránh độ trễ khó chịu trên trình duyệt. Dùng tai nghe; nếu audio interface có direct monitor thì dùng nó.
- **Độ trễ thực tế** phụ thuộc thiết bị. Trình duyệt không luôn báo trễ đầu vào. Cần chỉnh tay bằng ±10 ms hoặc "Bù trễ khi thu" nếu nghe lệch.
- **Một bản thu mono mỗi dự án.** Không có nhiều lớp thu chồng, không cắt / sửa sóng âm, không thu stereo (ngoài phạm vi Module 5 đã thống nhất).
- **Đổi tempo** làm bản thu không phát cho tới khi đặt lại tempo lúc thu.
- **Mở cùng lúc nhiều thẻ:** dọn dẹp chỉ biết các dự án đã lưu. Bản thu vừa thu ở một thẻ khác mà chưa Lưu có thể bị dọn khi thẻ này Lưu. Hãy Lưu ngay sau khi thu.
- **Xóa dữ liệu trang** của trình duyệt cũng xóa âm thanh bản thu. Xuất WAV để giữ.
- Kiểm thử tự động dùng micro giả của Chromium (sóng 440 Hz đọc từ tệp, cờ `--use-fake-device-for-media-stream`). Mọi phần sau `getUserMedia` là mã thật: AudioWorklet, căn vị trí, IndexedDB, phát và xuất.
