# MT-05 V2 — Roadmap & Validation Plan

Các ngưỡng dưới đây là mục tiêu đề xuất cho nguyên mẫu. Ghi trình duyệt, thiết bị, cấu hình âm thanh, revision dữ liệu và cách đo cùng kết quả để chủ dự án có thể đối chiếu.

## Mốc và tiêu chí bàn giao

| Mốc | Bàn giao | Điều kiện chuyển mốc |
| --- | --- | --- |
| MT-05V2.01 — Đặc tả | Hợp đồng sản phẩm, kiến trúc, dữ liệu, benchmark và phương án asset | Chủ dự án duyệt phạm vi và phương án thử tối thiểu |
| MT-05V2.02 — Prototype | Trình biên dịch tick, trình phát local với một style thử 4/4, ba track và bộ sample nhỏ có nguồn rõ | Vector hòa âm/section đúng, timeline ổn định trên desktop và Safari iPhone, có bản nghe thử để duyệt hướng |
| Addendum kiến trúc — Multi-track | Vai trò, chu kỳ, instrument mapping, articulation và mixer khai báo theo track. Kiểm thử với fixture tám track | Cả hai mode giữ đúng pha, chu kỳ và biên section. Acoustic Pop ba track qua regression |
| MT-05V2.03A — Section Architecture | Sáu section, Intro trống giữ pha hòa âm, hai Fill và Outro một ô | Hai mode cùng compiler. Project v1 vẫn giữ revision và cách phát đã lưu |
| MT-05V2.03B — Master Style | Acoustic Pop 4/4 với 6–8 track dùng mẫu thật. WAV Full Mix, riêng Fill, stems, sound check và trace | Chủ dự án duyệt groove, âm sắc, phối giọng, fill, outro và chuyển section |
| MT-05V2.04A — UI/UX | Mockup tương tác của workspace desktop và mobile | Chủ dự án duyệt mockup trước khi triển khai sản phẩm |
| MT-05V2.04B — Project Studio | Bộ chỉnh hòa âm và cấu trúc, chọn style, tempo, transpose, mixer, transport, lưu/mở và nhập/xuất project | Save/reload, chuyển thiết bị bằng tệp, tình huống lưu trữ lỗi và giao diện desktop/mobile đạt |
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
| Tài nguyên | Đo lần tải đầu trên mobile, dung lượng tải, tổng `AudioBuffer`, số voice và peak khi chuyển chế độ | Benchmark kit thử ≤ 8 MiB tải, ≤ 64 MiB buffer đã giải mã trên mobile, ≤ 32 voice đồng thời. Đo lại ngân sách bộ nhớ và polyphony khi có sound pack thật cho 6–8 track trên thiết bị tham chiếu |
| Chất lượng âm nhạc | Nghe từng section, các điểm nối và cùng một style qua vòng trưởng, thứ, slash bass và dominant biến đổi | Chủ dự án thẩm âm groove, bass, voicing, articulation, release và sự khác biệt Main A/Main B |

Kiểm thử bổ sung sau prototype gồm Chrome Android, Safari macOS, WAV stem/mix, đọc lại SMF trong DAW, WAV/MP3 trên Safari, hai tab cùng lưu project, asset thiếu hoặc sai revision, và quota đầy. `OfflineAudioContext` giữ PCM float trong bộ nhớ. Stereo 48 kHz trong 3 phút dùng khoảng 66 MiB cho buffer đầu ra, chưa tính mẫu và bộ mã hóa. Với mobile, bắt đầu bằng đoạn xuất ngắn, đo peak memory và chỉ mở rộng giới hạn sau khi có số liệu. [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext) · [AudioBuffer](https://developer.mozilla.org/en-US/docs/Web/API/AudioBuffer)

## Kiểm chứng kiến trúc 6–8 track

| Ca | Điều kiện đạt |
| --- | --- |
| Compiler và timeline tám track | Fixture nguyên bản dùng RHY1, RHY2, BASS, CHD1, CHD2, PAD, PHR1, PHR2. Cả Global và Section sinh đúng track, tick và hòa âm khi các cycle dài ngắn khác nhau. Ca đảo thứ tự và thêm track thứ chín xác nhận engine dùng ID và danh sách động |
| Phối khí theo section | Main A và Main B có tập track hoạt động khác nhau. Fill giữ đúng biên. Track vắng event và section yên lặng giữ đúng thời lượng. Hai track dùng chung nhạc cụ giữ pattern, articulation, mix và nốt riêng |
| Harmony và transport | Bass theo slash, câu đệm theo bậc của root. Loop giữ đủ sự kiện từng track và seek vào Main B trả đúng hợp âm của mode tương ứng |
| Sound pack | Kiểm thử với bộ mẫu giả nhỏ, chỉ nạp nhạc cụ được yêu cầu và giải mã một lần khi hai track dùng chung. Thiếu nhạc cụ hoặc articulation có lỗi chỉ danh |
| Tương thích Acoustic Pop | So sánh lại 10 project, event trace và WAV Full Mix của A–E cùng ba stem ca C Global với checkpoint MT-05V2.02. Chạy bản HTML với các mẫu âm thật và các thao tác chuyển transport/mixer |
| Mốc sound pack và export | Khi có nhạc cụ thật cho cả style, đo tải theo nhu cầu, RAM, polyphony và nghe các điểm đổi mật độ. Đọc lại SMF Type 1 nhiều track trong DAW. So sánh stem đã căn mốc với Full Mix theo cùng mixer |

Fixture kiểm chứng compiler và timeline bằng ID nhạc cụ tượng trưng. Bản dựng ba track là mốc đối chiếu Web Audio. Ca tám track với bản thu thật, MIDI và stem xuất từ giao diện thuộc mốc có đầy đủ sound pack và tính năng export. [Fixture](../../client/src/modules/arranger-studio/multi-track.test.ts)

Kết quả checkpoint ngày 09/12/2026. TypeScript, build ứng dụng, build Sites và build prototype đều đạt. Regression 1.638/1.638, trong đó 46 ca Arranger Studio. Sites smoke 5/5. Chromium 156 kiểm tra được bản HTML trên desktop và viewport cảm ứng 390×844, 740×360. Ca đổi style phát với 13 mẫu piano, tái sử dụng toàn bộ ở style khác dùng cùng nhạc cụ, rồi chỉ nạp 9 mẫu trống cho hai track dùng chung kit. Mười project và mười trace khớp checksum với MT-05V2.02. Mười Full Mix và ba stem giữ cùng thời lượng, sai khác tối đa một đơn vị PCM16.

## Kết quả MT-05V2.03

Fixture sáu section kiểm chứng hai Intro, bài bỏ Intro, hai Fill ở vị trí tùy ý, đổi hợp âm giữa ô, slash bass sau transpose và Outro giữ hợp âm cuối. Master Style kiểm chứng mẫu thu thật ở cả sáu track với hai mode. Trên Chromium, ca C Global chạy 181,11 giây, qua bốn vòng hoàn chỉnh và không bỏ sự kiện lập lịch nào. Bộ 21 WAV và mười trace phục vụ đối chiếu và thẩm âm. [Bàn giao và kết quả chi tiết](master-style-handoff.md)

## Rủi ro và hướng xử lý

| Rủi ro | Hướng xử lý |
| --- | --- |
| Cách hiểu ký hiệu jazz khác nhau hoặc voicing không vừa âm khu | Hợp đồng ký hiệu có phiên bản, lưu bản nhập gốc, kiểm tra bậc bắt buộc và báo lỗi đúng vị trí. Thẩm âm trước khi mở nhóm hợp âm mới |
| Trễ main thread, tab nền, đổi thiết bị âm thanh | Clock audio và look-ahead nhỏ có thể đo, nhả voice theo lượt phát và thao tác resume rõ ràng. Dùng bộ test đồng hồ và thiết bị thật |
| Sample lớn hoặc quyền phân phối chưa rõ | Giới hạn kit đầu, giải mã theo nhóm, ghim checksum và xác minh quyền trước khi thu nhận. So kích thước Worker build trước mọi tích hợp |
| Bài lưu khác phiên bản, thiếu dữ liệu hoặc cạn bộ nhớ lưu trữ | Revision bất biến, validate khi import, cập nhật dữ liệu có transaction và cho xuất bản sao JSON. Báo đúng lỗi lưu trữ khi phát sinh |
| Format ghi âm không đồng nhất | Kiểm thử MIME tại thiết bị. Dùng render offline cho WAV và SMF cho MIDI. Đánh giá encoder MP3, công suất và chi phí bộ nhớ riêng |
| Nhân rộng style làm giảm chất lượng | Duyệt một Master Style đủ năm section, so sánh biến thể trên cùng các project thử và yêu cầu khác biệt nghe được |

Ghi lại mỗi mốc bằng commit trên nhánh phát triển, bản thử nghiệm có revision, kết quả test và manifest asset.
