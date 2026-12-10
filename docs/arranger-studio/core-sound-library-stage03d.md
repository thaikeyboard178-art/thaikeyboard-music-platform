# MT-05V2.03D — Core Sound Library và Flexible Voice Mapping

Baseline `e9509beeb84c72832538b468135247bce27209a9`. Lab dùng `core-sound-library@1` như một kho riêng của Arranger Studio. Style có section, pattern, CASM và mixer của nó. Các track chỉ tham chiếu instrument ID, kể cả khi nhiều track dùng chung một bộ mẫu. Lab 2B và dữ liệu Style cũ vẫn có checkpoint riêng.

## 24 âm sắc để thẩm âm

| Họ nhạc cụ | Preset |
| --- | --- |
| Piano | Grand Piano, Bright Piano (Kawai) |
| Electric piano | Rhodes Mark I, DX Electric Piano |
| Organ | Drawbar Organ, Rock Organ |
| Guitar acoustic | Nylon Guitar, Steel String Guitar |
| Guitar điện | Clean Electric Guitar, Muted Electric Guitar (staccato) |
| Bass | Fingered Electric Bass, Synth Bass |
| Strings | Viola Ensemble |
| Brass | Trumpet |
| Woodwind | Flute, Tenor Saxophone |
| Synth | Warm Pad, Synth Lead, Synth Brass |
| Drums | Standard Kit, Rock Kit, Dance Kit |
| Percussion | Latin Percussion, Standard Percussion |

Các mẫu kế thừa gồm Salamander, Darkblack, FreePats, Karoryfer, VCSL, VSCO 2 CE và jRhodes3d. DX Electric Piano, Rock Organ, Synth Bass, Warm Pad, Synth Lead và Synth Brass dùng sáu mô hình tổng hợp riêng được lưu cùng mã nguồn. Muted Electric Guitar dùng bản thu staccato, không đại diện cho mọi kiểu palm mute. Viola Ensemble là một bè viola thu thật. Các mục còn thiếu trong danh sách 30 là Overdrive Guitar, Distortion Guitar, Picked Electric Bass, Slap Bass, Slow Strings và Brass Section. Chất lượng phối khí và âm sắc cuối cùng chờ chủ dự án thẩm âm.

Hai manifest `sampled.json` và `synthesized.json` ghi provenance cho từng sample, gồm source, revision, license, SHA-256, bytes, frames, channels và sample rate. Mỗi instrument có ID, tên, family, register khi phù hợp, lớp lực, articulation và cấu hình phát. Gói asset bàn giao chứa một bản sao mỗi file, manifest hợp nhất và ghi công. [Manifest mẫu thu](../../client/src/modules/arranger-studio/style-authoring/core-sound-library/sampled.json) · [Manifest tổng hợp](../../client/src/modules/arranger-studio/style-authoring/core-sound-library/synthesized.json)

## Style Import Lab

- **Sound Audition:** tìm kiếm, lọc family và nghe trực tiếp trong sampler hiện có. Drum mapping có nút nghe riêng hit hoặc articulation có note-off của sample đích. Điều khiển gồm volume, pan, mute và solo riêng từng track.
- **Voice mapping:** ưu tiên lựa chọn riêng của track, cấu hình Style theo SHA-256, mặc định đã lưu của voice nguồn, đề xuất theo family và chọn thủ công. Track có cao độ được phép dùng bất kỳ preset có cao độ. Bank/PC không nhận ra vẫn có thể chọn thủ công. Thay âm sắc không đổi timing, velocity, section, CASM hoặc mixer.
- **Drum mapping:** hiển thị MIDI key nguồn, tên chức năng nếu biết, và hit/articulation đích. Mỗi kit dùng bảng key riêng. Cho phép gán hoặc chủ động bỏ qua từng key, lưu thiết lập theo kit nguồn/đích. Scratch và hiệu ứng thiếu mẫu phải được xử lý rõ ràng trước khi phát, không ánh xạ tùy tiện sang tiếng trống.
- **Cảnh báo:** ngoài âm vực hoặc thiếu articulation cần quyết định trên track. Người dùng có thể chọn âm sắc khác hoặc xác nhận nội suy ngoài vùng/phiên bản articulation thường, khi có mẫu phù hợp. CASM tiếp tục phát đúng các kỹ thuật Stage 2B đã hỗ trợ.
- **Registry và JSON:** lưu cục bộ trong trình duyệt, xuất/nhập registry hoặc cấu hình Style. Cấu hình Style chứa section map, instrument theo track, drum map và mixer. Cấu hình đã chốt giữ nguyên khi cập nhật mặc định nguồn. JSON cấu hình không chứa file Style, MIDI, audio hoặc thông tin tài khoản.
- **Quyền playback:** file mới đọc trong Web Worker. Phân tích metadata khả dụng trước khi người dùng xác nhận quyền dựng/phát. Hai fixture nguyên bản được phép phát gồm bài kiểm chứng SFF1/SFF2 của Stage 2B và Lantern Waltz 3/4 ở 112 BPM. Lantern Waltz có voice nguồn chưa nhận dạng và drum key 109 yêu cầu gán thủ công. [Hai bộ fixture nguyên bản](../../client/src/modules/arranger-studio/style-lab/fixtures/README.md)

## Tải theo nhu cầu, sustain và release

Sound Bank chỉ đọc các asset của instrument có event trong score hoặc instrument đang nghe thử. Cache decode có trần cho Lab, ưu tiên mẫu vừa dùng và chia sẻ buffer trùng trong một phiên ngữ cảnh âm thanh. Bộ mẫu của score đang phát có thể giữ thêm buffer ngoài phần cache. Không dùng cache như trần polyphony hoặc tổng RAM. Loop sample đã khai báo dùng WebAudio sustain với thời gian release của instrument. Mẫu gõ đánh một lần. `Stop`, mute/solo và lịch đổi hợp âm giữ đường phát hiện tại.

## Đo trên Chromium

- Cả 24 preset nạp và kết xuất được ở 44,1 kHz. Kho có 401 file, **24.458.247 byte** âm thanh. Từng preset dùng khoảng 0,08–2,89 MB dữ liệu mã hóa. Mẫu lớn nhất khi giải mã trong lượt thử là Trumpet khoảng 31,5 MB. Pyodide xử lý SFF chiếm thêm khoảng 13,9 MB dữ liệu ở bản preview. Âm thanh chỉ bắt đầu tải khi chọn phát.
- Khi đổi Warm Pad → guitar → Warm Pad, lần đầu đọc khoảng 1,76 MB và quay lại đọc 0 byte âm thanh mới. Lượt nghe đủ 24 preset dùng cache thử 24 MiB và đo cao nhất 25.156.744 byte. Lab dùng giới hạn cache 32 MiB. Fixture phát thực tế dùng 71 sample của các instrument cần thiết, khoảng 10,03 MB dữ liệu mã hóa và 44,68 MB bộ đệm giải mã đang tham chiếu.
- Fixture SFF2 chạy qua AudioContext thật với 32 event đã lịch, 0 bị bỏ trong lượt đo, p95 trễ 0 ms và còn 0 voice sau Stop. Warm Pad giữ nốt 5 giây từ mẫu khoảng 2,04 giây, PCM bằng 0 sau release. Bốn vòng lặp liên tiếp giữ nguyên tick bắt đầu và kết thúc.

## Kết quả kiểm thử

TypeScript, build ứng dụng, build Lab, 1.692 regression test Vitest và 11 test Python đều đạt. Fixture SFF1/SFF2 có vòng mặc định trong register nguồn `C | Cm | Dm | C/E`; fixture Lantern Waltz dùng `Fmaj7` khi chọn từ vòng mặc định. Chromium kiểm tra upload hai Style khác nhau, đổi organ sang Rhodes, đổi guitar sang acoustic, giữ pan và volume khi đổi, hai track dùng chung instrument, lưu/khôi phục Voice Mapping Registry và cấu hình Style. Khi đổi Dance Kit sang Standard Kit, scratch thiếu mẫu cần quyết định riêng. Với Lantern Waltz, MIDI key 109 được gán, nghe thử rồi bỏ qua theo lựa chọn. Phát và tải file chỉ sử dụng tài nguyên cùng origin. Preview xử lý thông tin upload trong trình duyệt, không gửi file lên máy chủ.

## Chạy lại ở workspace

Giải nén `sound-assets` từ gói Core Sound Library. [Lệnh chạy Lab và bản tĩnh](../../client/src/modules/arranger-studio/style-import-lab/README.md)

Định hướng Admin Style Manager tiếp tục dùng registry/section mapping, cùng dữ liệu Style và Sound Library riêng. AI Style Generator về sau sẽ tạo pattern hoặc phối khí trên cùng thư viện và engine, với thẩm âm trước khi phát hành. Hai hạng mục này chưa được triển khai trong MT-05V2.03D.
