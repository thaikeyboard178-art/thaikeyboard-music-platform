# MT-05 V2 — Product Specification

Arranger Studio tạo phần đệm cho bản hòa âm và cấu trúc bài nhạc do người dùng soạn trước. Hệ thống chuyển bản phối đó thành một timeline có thể nghe, chỉnh, lưu và xuất. Người dùng quyết định từng hợp âm, vị trí đổi hòa âm và thứ tự các section.

Project là đơn vị làm việc của Studio. Level, XP, Scoring và Ranking thuộc các module luyện tập. Công cụ AI nếu được dùng ở khâu biên soạn style sẽ tạo chất liệu để người biên soạn thẩm định. Playback chạy theo dữ liệu style và project đã lưu.

## Luồng sử dụng

1. Chọn style, tempo và cấu trúc mặc định hoặc tự sắp xếp section.
2. Nhập một vòng hòa âm chung cho bài hoặc soạn hòa âm theo từng section. Có thể đặt nhiều hợp âm trong một ô nhịp.
3. Nghe toàn bài hoặc lặp đoạn đã chọn. Điều chỉnh âm lượng, pan, mute và solo theo track.
4. Lưu hoặc mở project. Khi các bước xuất được nghiệm thu, xuất audio để nghe và MIDI để tiếp tục biên tập.

Arranger Studio là công cụ soạn và nghe phần đệm. Các điều khiển vận chuyển playback gồm Play, Pause, Stop, Loop, Count-in và Metronome. Nếu bổ sung MIDI Input, dữ liệu biểu diễn được ghi vào track riêng. Hai chế độ hòa âm đều đọc bản nhập đã lưu trong project. [Kiến trúc playback](technical-architecture.md)

## Style và cấu trúc bài

| Section | Vai trò | Độ dài |
| --- | --- | --- |
| Intro | Thiết lập groove và đưa bài vào Main | Cố định theo style |
| Main A | Phần đệm cơ bản, chừa khoảng cho giai điệu | Số ô do người dùng đặt |
| Main B | Phát triển Main A bằng cách đổi groove, mật độ, nhạc cụ tham gia và cách phối khí | Số ô do người dùng đặt |
| Fill | Câu chuyển chuẩn bị cho section kế tiếp | Cố định theo style |
| Outro | Khép câu và nhả các track có sustain | Cố định theo style |

Mỗi style có một định nghĩa cho từng loại trong bảng. Một bài nhạc có thể dùng bất kỳ số lần xuất hiện nào của từng loại, thay thứ tự, nhân bản hoặc xóa từng section, và bỏ Intro hay Outro. Mỗi lần xuất hiện có ID riêng để giữ đúng phần hòa âm khi sắp xếp. Main A và Main B lặp mô típ tới số ô được chọn, kể cả khi kết thúc giữa chu kỳ mô típ. Intro, Fill và Outro sử dụng độ dài đã biên soạn. [Định dạng dữ liệu](data-formats.md)

### Các track phối khí

Style hoàn chỉnh hướng tới 6–8 track độc lập. Mỗi style khai báo danh sách track, nhạc cụ và tên hiển thị. Engine dùng danh sách đó để hỗ trợ cả style có số track ngoài khoảng này. Các vai trò sau là điểm tham chiếu khi biên soạn.

| Vai trò | Công dụng |
| --- | --- |
| RHY1 — Primary Rhythm | Giữ phần tiết tấu chính |
| RHY2 — Secondary Rhythm | Thêm percussion hoặc nhấn phụ |
| BASS — Bass | Liên kết groove và hòa âm |
| CHD1 — Primary Chord Accompaniment | Chơi bè hợp âm chính |
| CHD2 — Secondary Chord Accompaniment | Bổ sung bè hợp âm với âm khu hoặc tiết tấu khác |
| PAD — Harmonic Background | Tạo nền hòa âm giữ dài |
| PHR1 — Phrase Accompaniment | Chơi câu đệm |
| PHR2 — Phrase Accompaniment | Đáp câu hoặc bổ sung điểm nhấn |

Mỗi track có pattern riêng trong từng section và có thể nghỉ cả section. Hai track có thể dùng chung nhạc cụ với pattern, articulation và thiết lập mixer khác nhau. Trong Main B, người biên soạn có thể cho track mới vào, cho track cũ nghỉ hoặc thay cách chơi của cùng track. Người dùng chỉnh volume, pan, mute và solo theo track. MIDI và audio stem ở các mốc xuất tệp sẽ giữ danh tính từng track.

FunkPopRock là tài liệu tham chiếu phối khí từ báo cáo MT-05.03C.1 Gate 1, trang 4. Hai lớp trống giữ nhịp chính và nhấn phụ. Bass bám kick ở các điểm trụ. Guitar đánh lệch phách, piano có thể đáp ở khoảng trống và organ vào sau để mở rộng Main B. Dùng những nguyên tắc đó để viết groove, bassline, câu đệm và articulation mới. Pattern và tài nguyên Yamaha thuộc bộ tham chiếu của chủ dự án. Thư viện Studio phân phối nội dung nguyên bản.

## Hai chế độ nhập hòa âm

| Chế độ | Cách nhập | Quy tắc phát |
| --- | --- | --- |
| Global Chord Progression | Một vòng có độ dài xác định cho cả bài | Vị trí vòng được tính từ đầu bài và tiếp tục đi qua Intro, Main A, Main B, Fill và Outro |
| Section Chord Progression | Một bản hòa âm cho từng lần xuất hiện của section | Dùng vị trí trong section. Nếu muốn lặp bản hòa âm ngắn hơn section, người dùng phải chọn lặp rõ ràng |

Chord Editor hiển thị tên hợp âm người dùng đã nhập và vị trí đổi trên ô nhịp. Ký hiệu nhập sai, chưa hỗ trợ hoặc mơ hồ phải trả lỗi tại đúng vị trí. Playback và export chỉ sử dụng hòa âm đã hợp lệ. Transpose dịch toàn bộ cao độ có tính hòa âm, kể cả slash bass, theo số bán âm đã chọn. Ký hiệu gốc vẫn được lưu cùng project.

## Phạm vi tính năng theo mốc

| Mốc | Trải nghiệm |
| --- | --- |
| MT-05V2.01 | Đặc tả, thiết kế kỹ thuật, dữ liệu đề xuất và kịch bản kiểm chứng |
| Prototype | Acoustic Pop 4/4 với Piano, Bass và Drums, đủ năm section mẫu. Fixture tám track kiểm chứng compiler và timeline bằng dữ liệu nhạc cụ mẫu |
| Sản phẩm đầu tiên | Chọn style, soạn hòa âm và cấu trúc, tempo, transpose, mixer, điều khiển phát, lưu và mở project trên thiết bị |
| Các bản mở rộng | Thêm số chỉ nhịp được biên soạn, metronome và count-in, biến thể style, ghi phần biểu diễn, WAV, MIDI, MP3 và chia sẻ theo các mốc được duyệt |

Tiêu chí sản phẩm tập trung vào chất lượng phần đệm và tính lặp lại của project. Quyền sở hữu hòa âm thuộc người dùng. Thư viện style dùng Master Style nguyên bản, đủ năm section được thẩm âm. Một biến thể cần có khác biệt nghe được về groove, bè bass, voicing, sắc thái, nhạc cụ hoặc cách phát triển section. Chia sẻ giai đoạn đầu có thể dùng tệp project với các style và sound pack được nhận diện theo phiên bản.

## Master Style đầu tiên đề xuất

**Acoustic Pop 4/4**, mặc định **84 BPM**. Intro 2 ô, mô típ Main A 4 ô, mô típ Main B 4 ô, Fill 1 ô và Outro 2 ô. Bố cục mặc định gồm năm section theo thứ tự này. Prototype dùng bộ trống acoustic, bass điện và piano acoustic. Việc chọn các track cho Master Style tiếp theo dựa trên phần phối khí và thẩm âm thực tế.

- **Intro** mở thưa và xác lập nhịp. Bass và piano thích ứng từ hợp âm đầu tiên.
- **Main A** dùng trống, bass và piano nhẹ để giữ không gian cho giai điệu.
- **Main B** phát triển cùng groove bằng hi-hat, vị trí nhấn bass và voicing mở hơn.
- **Fill** tạo chuyển động trống trong một ô. Bass chỉ dùng nốt dẫn khi phù hợp với hợp âm đang có và đích kế tiếp.
- **Outro** giảm mật độ, kết vào hợp âm cuối do người dùng chọn và để đuôi âm tắt tự nhiên.

Thẩm âm qua vòng trưởng, thứ, có slash bass và có dominant ngoài giọng. Nghe đủ từng section và các điểm nối, gồm Main A → Fill → Main B, Main B → Main A và Main B → Outro. Chỉ chốt Master Style khi phần đệm rõ hòa âm, groove nhất quán và Main B nghe khác Main A ngay cả khi dùng cùng bộ nhạc cụ. [Kế hoạch kiểm chứng](validation-plan.md)
