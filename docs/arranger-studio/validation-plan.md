# MT-05 V2 — Roadmap & Validation Plan

Các ngưỡng dưới đây là mục tiêu đề xuất cho nguyên mẫu. Ghi trình duyệt, thiết bị, cấu hình âm thanh, revision dữ liệu và cách đo cùng kết quả để chủ dự án có thể đối chiếu.

## Mốc và tiêu chí bàn giao

| Mốc | Bàn giao | Điều kiện chuyển mốc |
| --- | --- | --- |
| MT-05V2.01 — Đặc tả | Hợp đồng sản phẩm, kiến trúc, dữ liệu, benchmark và phương án asset | Chủ dự án duyệt phạm vi và phương án thử tối thiểu |
| MT-05V2.02 — Prototype | Trình biên dịch tick, trình phát local với một style thử 4/4, ba track và bộ sample nhỏ có nguồn rõ | Vector hòa âm/section đúng, timeline ổn định trên desktop và Safari iPhone, có bản nghe thử để duyệt hướng |
| MT-05V2.03 — Master Style | Biên soạn và thẩm âm đủ năm section Acoustic Pop 4/4, ghi manifest sound pack, lưu bản demo cho nhiều vòng hòa âm | Chủ dự án duyệt groove, âm sắc, phối giọng, fill, outro và những chỗ chuyển giữa section |
| MT-05V2.04 — Project Studio | Bộ chỉnh hòa âm và cấu trúc, chọn style, tempo, transpose, mixer, transport, lưu/mở và nhập/xuất project | Save/reload, chuyển thiết bị bằng tệp, tình huống lưu trữ lỗi và giao diện desktop/mobile đạt. Các biến thể cần một lượt thẩm âm riêng |
| MT-05V2.05 — Recording và export | WAV, SMF Type 1, ghi biểu diễn hoặc master bus nếu được duyệt. MP3 sau khi đánh giá encoder | WAV/MIDI khớp timing và mixer theo hợp đồng. Hỗ trợ format, chất lượng và thời gian xuất được đo |
| MT-05V2.06 — Tích hợp | Bản phát hành riêng của Arranger Studio và bộ regression liên module | Duyệt phạm vi tích hợp, tài nguyên và kết quả nghiệm thu trước phát hành |

## Nguyên mẫu nhỏ nhất sau khi duyệt

1. Chạy compiler với hai ví dụ trong hợp đồng dữ liệu. In một bản phối tick có section, hợp âm và sự kiện note-on/off để đối chiếu độc lập với audio.
2. Cho chạy một style thử 4/4 có đủ Intro, Main A, Main B, Fill, Outro. Dùng playback local tối giản. Thử Play, Pause, Stop, seek, đổi tempo, loop đoạn và loop toàn bài. Dùng sample thu đã duyệt cho kick/snare/hi-hat, bass và piano.
3. Thử các vòng `Cmaj7 – Am7 – F/A – G7`, `Dm7 – A7(b9) – Dm`, và một đoạn kết có hòa âm do người nghe chọn. Mỗi vòng thử cả Global và Section Mode. Nghe cả bản đầy đủ và từng track riêng để phát hiện bass tranh âm khu hoặc voicing lệch hòa âm.
4. Dùng một bộ vị trí event đã biết để so sánh playback theo clock và kết quả `OfflineAudioContext` ngắn. Đo timer, onset, số voice, số event bị hủy và dung lượng mẫu sau giải mã. Tách số liệu engine khỏi độ trễ đến loa.

## Ca bắt buộc ở mốc prototype

| Mục | Ca kiểm chứng | Ngưỡng đề xuất |
| --- | --- | --- |
| Hòa âm | Hai hợp âm trong một ô, slash bass trong và ngoài hợp âm, chuyển giọng, chất hợp âm thứ và `7(b9)`, ký hiệu thiếu hoặc ngoài hợp đồng | Event resolve khớp vector tick/nốt. Ô lỗi hiển thị nguyên ký hiệu cần sửa. Bass slash và bậc biến đổi giữ đúng |
| Cấu trúc | Thêm, xóa, nhân bản, đổi vị trí và đổi số ô Main. Cắt Main giữa chu kỳ, bỏ Intro/Outro. Chuyển Mode A/B và seek vào giữa section | Chính xác start/end ở tick nguyên. Hai mode dùng cùng đầu ra compiler. Pha Global tiếp tục qua mỗi section |
| Loop và transport | So sánh 100 chu kỳ ở clock mô phỏng với thời gian kỳ vọng. Chạy tempo mặc định và hai tempo khác, đổi tempo khi phát, pause/resume, stop/restart | Sai lệch tick tích lũy bằng 0 trong vector. Mỗi điểm nối chỉ có event đúng một lần. Stop giải phóng voice và lịch còn chờ |
| Audio thực | Ba track phát ít nhất 3 phút trên Chromium desktop và Safari iPhone. Thử tab nền, khóa/mở màn hình và audio context bị ngưng | Không có note thừa, mất nhịp hay voice kẹt trong kịch bản đã chọn. So onset sau khi bù độ trễ cố định, mục tiêu p95 sai lệch ≤ 10 ms ở foreground. Ghi số liệu và môi trường thực tế |
| Tài nguyên | Đo lần tải đầu trên mobile, dung lượng tải, tổng `AudioBuffer`, số voice và peak khi chuyển chế độ | Mục tiêu kit thử ≤ 8 MiB tải, ≤ 64 MiB buffer đã giải mã trên mobile, ≤ 32 voice đồng thời. Đo và cập nhật giới hạn dựa trên thiết bị tham chiếu |
| Chất lượng âm nhạc | Nghe từng section, các điểm nối và cùng một style qua vòng trưởng, thứ, slash bass và dominant biến đổi | Chủ dự án thẩm âm groove, bass, voicing, articulation, release và sự khác biệt Main A/Main B |

Kiểm thử bổ sung sau prototype gồm Chrome Android, Safari macOS, WAV stem/mix, đọc lại SMF trong DAW, WAV/MP3 trên Safari, hai tab cùng lưu project, asset thiếu hoặc sai revision, và quota đầy. `OfflineAudioContext` giữ PCM float trong bộ nhớ. Stereo 48 kHz trong 3 phút dùng khoảng 66 MiB cho buffer đầu ra, chưa tính mẫu và bộ mã hóa. Với mobile, bắt đầu bằng đoạn xuất ngắn, đo peak memory và chỉ mở rộng giới hạn sau khi có số liệu. [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext) · [AudioBuffer](https://developer.mozilla.org/en-US/docs/Web/API/AudioBuffer)

## Rủi ro và hướng xử lý

| Rủi ro | Hướng xử lý |
| --- | --- |
| Cách hiểu ký hiệu jazz khác nhau hoặc voicing không vừa âm khu | Hợp đồng ký hiệu có phiên bản, lưu bản nhập gốc, kiểm tra bậc bắt buộc và báo lỗi đúng vị trí. Thẩm âm trước khi mở nhóm hợp âm mới |
| Trễ main thread, tab nền, đổi thiết bị âm thanh | Clock audio và look-ahead nhỏ có thể đo, nhả voice theo lượt phát và thao tác resume rõ ràng. Dùng bộ test đồng hồ và thiết bị thật |
| Sample lớn hoặc quyền phân phối chưa rõ | Giới hạn kit đầu, giải mã theo nhóm, ghim checksum và xác minh quyền trước khi thu nhận. So kích thước Worker build trước mọi tích hợp |
| Bài lưu khác phiên bản, thiếu dữ liệu hoặc cạn bộ nhớ lưu trữ | Revision bất biến, validate khi import, cập nhật dữ liệu có transaction và cho xuất bản sao JSON. Báo đúng lỗi lưu trữ khi phát sinh |
| Format ghi âm không đồng nhất | Kiểm thử MIME tại thiết bị. Dùng render offline cho WAV và SMF cho MIDI. Đánh giá encoder MP3, công suất và chi phí bộ nhớ riêng |
| Nhân rộng style làm giảm chất lượng | Duyệt một Master Style đủ năm section, so sánh biến thể trên cùng các project thử và yêu cầu khác biệt nghe được |

Đề xuất ghi lại mỗi mốc bằng commit trên nhánh phát triển, bản thử nghiệm có revision, kết quả test và manifest asset. Bước tiếp theo thuộc MT-05V2.02 sau quyết định phê duyệt.
