# MT-05 V2 — System Architecture

Đề xuất giữ lõi soạn đệm thuần TypeScript và tách khỏi React, Web Audio và lưu trữ. Playback trong trình duyệt và export dùng cùng bản phối đã biên dịch. Có thể kiểm thử hòa âm và timeline bằng các sự kiện nốt và tick trước khi cần thiết bị âm thanh.

```mermaid
flowchart TD
    Project[Project và bộ chỉnh sửa] --> Chord[Chord Engine]
    Project --> Section[Section Controller]
    Library[Style Library] --> Parser[Style Parser]
    Authoring[Style Authoring Tools] --> Parser
    Parser --> Section
    Section --> Timeline[Timeline Engine]
    Chord --> Timeline
    Timeline --> Arranger[Arranger Engine]
    Parser --> Arranger
    Arranger --> Harmony[Harmony Adaptation Engine]
    Harmony --> Plan[Bản phối theo tick]
    Plan --> Audio[Audio Engine]
    Samples[Sound Library] --> Audio
    Audio --> Mixer[Mixer]
    Plan --> Export[Export Engine]
    Mixer --> Export
    Recording[Recording Engine] --> Project
    Project <--> Storage[Project Persistence]
```

| Thành phần | Trách nhiệm |
| --- | --- |
| Style Library, Style Parser | Tìm đúng style theo ID và revision. Kiểm chứng meter, năm section, track, độ dài và giới hạn pattern trước khi biên dịch |
| Style Authoring Tools | Kiểm tra pattern biên soạn, chuyển các track MIDI gốc do dự án sở hữu thành mẫu tiết tấu và chỉ dẫn hòa âm đã khai báo |
| Chord Engine | Phân tích và chuẩn hóa ký hiệu thành root, bass, công thức theo bậc và danh sách cao độ. Giữ ký hiệu đã nhập và trả lỗi có vị trí |
| Section Controller | Mở rộng danh sách section theo thứ tự project, tính điểm đầu/cuối và kiểm tra độ dài cố định hay được phép thay đổi |
| Timeline Engine | Giải hai chế độ hòa âm thành cùng một chuỗi khoảng thời gian hợp âm, rồi gắn chúng với phách, ô, tempo và biên section |
| Harmony Adaptation Engine | Chọn cao độ, âm khu, voicing và nốt dẫn theo quy tắc sự kiện của từng track, hợp âm thực tế và ngữ cảnh liền kề |
| Arranger Engine | Ghép pattern đã mở rộng với hòa âm, phát sinh sự kiện track theo tick, xử lý biên đổi hợp âm, section và loop |
| Sound Library | Tra instrument, vùng phím, lớp velocity, articulation, biến thể và quyền sử dụng từ manifest được ghim revision |
| Audio Engine, Mixer | Tạo bus theo track ID và lập lịch start/release. Áp gain, pan, mute và solo độc lập theo project |
| Recording Engine | Ghi timestamp của các sự kiện biểu diễn hoặc ghi tín hiệu từ mixer nếu chế độ đó được hỗ trợ |
| Project Persistence, Export Engine | Lưu project có phiên bản và dựng WAV, MIDI hoặc MP3 từ bản phối, mixer và tài nguyên tương ứng |

## Hòa âm và biên dịch bản phối

Style khai báo track ID ổn định, vai trò phối khí, nhạc cụ, âm khu nếu có nốt và cấu hình mixer mặc định tùy chọn. Vai trò dùng khi biên soạn và hiển thị. Compiler chọn quy tắc từ loại sự kiện, chẳng hạn nốt bass theo slash, voicing hợp âm, một bậc hợp âm hoặc tiếng gõ theo ID. Hai track dùng chung nhạc cụ vẫn có trạng thái voicing, pattern và mixer riêng. Project tham chiếu style đã ghim revision và lưu mix theo track ID. Mixer sinh điều khiển từ danh sách track của style.

1. **Chốt cấu trúc.** Song Timeline tính tick đầu/cuối của từng instance. Harmony Timeline tích lũy tick của các đoạn có hòa âm. Với style v2, mỗi Intro chiếm một ô trên Song Timeline và có `harmonyStartTick === harmonyEndTick`. Global dùng `harmonyTick % progressionLengthTicks`, rồi chiếu các khoảng hợp âm về tick của bài. Section lấy hòa âm từ ID của đoạn có hòa âm, với `fit: "repeat"` nếu cần lặp. Seek vào Intro hiện hợp âm trống và giữ nguyên pha. Style v1 vẫn dùng quy tắc hòa âm đã lưu theo revision.
2. **Đặt pattern vào bài.** Mỗi track lặp theo chu kỳ riêng nếu section khai báo `trackPatternBars`, mặc định theo `patternBars`. Chu kỳ bắt đầu tại đầu instance. Track vắng sự kiện sẽ nghỉ. Độ dài của section quyết định điểm cắt cho mọi track, kể cả khi bài kết thúc giữa chu kỳ. Pha Global đi xuyên các instance. Chord change có thể xảy ra ở bất kỳ vị trí lưới nào trong ô.
3. **Giải theo sự kiện.** Tiếng gõ giữ ID hit. Bass trên phách cấu trúc ưu tiên slash bass hoặc root. Một bè hợp âm giữ bậc định danh chất hợp âm và chọn voicing trong âm khu track, dựa trên voicing trước đó của track đó. Sự kiện `degree` lấy bậc so với gốc hợp âm, cho phép câu đệm đi riêng với slash bass. Nốt dẫn bass tìm đích trên cùng track. Sự kiện giữ `articulation` từ pattern đến trình chọn sample.
4. **Xử lý biên.** Khoảng tick dùng quy ước `[start, end)`. Nếu hòa âm đổi trong khi nốt còn giữ, nhả tại biên hoặc giữ cao độ phù hợp. Scheduler cắt đuôi nốt có cao độ trước một Intro trong bài. Outro cho phép đuôi tự nhiên sau ô cuối. Khi nhả và đánh lại cùng phím trên một track, xếp note-off trước note-on ở cùng tick. Một loop hoặc lượt playback mới có danh tính sự kiện riêng để tránh lập lịch trùng.

Với sự kiện quạt dây, compiler chọn cụm cao độ thuộc hợp âm theo tuning và giới hạn thế bấm đã khai báo. Thứ tự dây và spacing tạo các lần gảy tại tick riêng. Khi vượt qua biên hòa âm, compiler dừng thế cũ và giải thế mới. Sampler vẫn phát các bản thu gảy thật theo cùng lịch và envelope.

Những hợp âm có bậc biến đổi giữ công thức đầy đủ sau parse. Một voicing gọn có thể bỏ bậc 5 thông thường để tránh chật âm khu, nhưng không được thay chức năng của bậc đặc trưng. Ví dụ `C7(b9)` vẫn giữ bậc 7 thứ và bậc 9 giáng ở bè hòa âm có khả năng thể hiện chúng. Nếu một cấu hình style không voicing được hợp âm trong âm khu, trình biên dịch trả lỗi có track, ô nhịp và ký hiệu. Intro và Outro tuân theo hợp âm đã soạn, kể cả khi người dùng chọn kết lửng. [Hợp đồng dữ liệu và vector kiểm chứng](data-formats.md)

## Đồng bộ âm thanh

- Dùng tick nguyên ở **960 PPQ**. Một ô 4/4 có 3.840 tick. Tempo của project tính theo nốt đen để giữ cùng đơn vị MIDI. Ở 84 BPM, 960 tick ứng với khoảng 714,286 ms. Nhịp có cảm nhận phách chấm dôi có thể hiển thị đơn vị đó khi bổ sung style, với phép quy đổi sang tempo nốt đen ở lớp timeline.
- Khi phát, ánh xạ tick vào thời gian tuyệt đối của `AudioContext.currentTime`. Với tempo cố định, `seconds = tick × 60 / (PPQ × BPM)`. Tính mỗi thời điểm từ mốc neo, kể cả qua biên loop, để tránh sai số tích lũy. Bộ hẹn giờ JS chỉ nạp trước sự kiện trong cửa sổ đề xuất 100–200 ms, kiểm tra hàng đợi khoảng 25 ms một lần. Các con số cần hiệu chỉnh qua đo trên thiết bị. [Web Audio API](https://www.w3.org/TR/webaudio/) · [A tale of two clocks](https://web.dev/articles/audio-scheduling)
- Play, resume, đổi tempo khi chạy và seek đều neo lại từ tick hiện tại hoặc tick đích. Hủy sự kiện tương lai thuộc lượt phát cũ, nhả voice đang giữ và duy trì duy nhất một scheduler. Prototype áp dụng thay đổi cấu trúc, hòa âm, transpose hoặc meter khi Stop. Pause giữ vị trí, Stop trả về mốc đầu. Loop đoạn `[a,b)` quay về pha hòa âm của tick `a` trong bài, kể cả khi điểm cắt nằm giữa section. Khung hình hiển thị đọc cùng mốc tick, độc lập với thời điểm bắt đầu âm thanh.
- Mở `AudioContext` sau thao tác của người dùng. Khi trình duyệt ngưng audio hoặc tab đi nền, lưu vị trí và chờ người dùng tiếp tục. Khi rời Studio, dừng lịch phát và nhả voice. Một context realtime cho Studio, và `OfflineAudioContext` riêng khi render xuất tệp. [AudioContext.resume](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/resume) · [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext)

## Sound Engine và Mixer

Web Audio dùng `AudioBufferSourceNode` để đọc bản thu và đặt playback rate theo root MIDI, tuning. Mỗi track qua gain và pan tới master bus. Mute ưu tiên hơn solo trên cùng track. Âm lượng và pan điều chỉnh bằng ramp ngắn. Sound pack khai báo articulation, release, nhóm cắt đuôi, lớp velocity và các mẫu tương ứng. Trình chọn sample dùng instrument ID, articulation, velocity và tên hit hoặc cao độ. Các take của cùng hit được chọn theo số sự kiện và vòng lặp. Hai bus dùng chung nhạc cụ có thể dùng chung buffer và vẫn nhả voice độc lập.

Player nhận hàm tra sound pack theo ID và revision. Trước khi phát, player tìm các track có sự kiện trong bản phối, gộp nhạc cụ dùng chung, rồi tải và giải mã mẫu của nhóm nhạc cụ cần phát. Resume và project dùng cùng pack cùng nhóm nhạc cụ tái sử dụng lần nạp. Khi nhóm nhạc cụ hoặc style đổi, player tạo lại các bus cần thiết. Thiếu nhạc cụ báo cả ID của pack. Thiếu articulation hoặc sample báo nhạc cụ và tiếng cần phát. Prototype HTML nhúng tài nguyên của kit vào tệp để chạy offline. Sound pack phục vụ thư viện online có thể dùng URL riêng để tải qua mạng theo nhu cầu. [Manifest và khôi phục asset](asset-manifest.md)

Sampler theo dõi voice theo track từ lúc lập lịch đến release, giải phóng voice khi Stop, seek hoặc đổi bản phối và đo đỉnh polyphony. Khi thẩm âm bộ 6–8 track có sample thật, bổ sung chính sách phân bổ voice và ngân sách buffer theo thiết bị, gồm tải, giải phóng buffer và xử lý ưu tiên voice. Các số đo từ bộ ba nhạc cụ dùng để so sánh benchmark. Số track, ngân sách RAM và polyphony của bản hoàn chỉnh được kiểm chứng độc lập. [Kế hoạch kiểm chứng](validation-plan.md)

## Lưu, thu và xuất

- **Project Persistence** dùng IndexedDB cho project cục bộ. Trong cùng một transaction, so revision đã đọc và ghi bản mới. Nếu một tab khác đã lưu, giữ cả bản chỉnh sửa hiện tại và bản đã lưu để người dùng quyết định mở lại hoặc lưu bản sao. Khi mở, kiểm tra phiên bản, tham chiếu asset và khả năng migrate. Xuất và nhập JSON để sao lưu hoặc chuyển project sang thiết bị khác. Tệp project lưu cấu hình nhạc và bản phối. Session playback, định danh tài khoản và buffer đã giải mã nằm ngoài payload. [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) · [Quota và eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- **Recording** có thể thu sự kiện biểu diễn theo cùng mốc thời gian audio, lưu track riêng trong project. Khi cần bản ghi realtime của master bus, đánh giá `MediaStreamAudioDestinationNode` và `MediaRecorder` theo MIME mà thiết bị hỗ trợ. Web MIDI là tùy chọn do hỗ trợ trình duyệt và quyền thiết bị. [MediaRecorder.isTypeSupported](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static) · [Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)
- **Audio** render từ cùng bản phối theo tick. Full Mix dùng mixer của project. Với stem, enumerator tạo một tệp cho mỗi track được xuất, giữ cùng mốc đầu, tempo và thời lượng để ghép trong DAW. Prototype dựng WAV kiểm chứng nội bộ. MP3 cần bước mã hóa riêng đã kiểm tra hiệu năng và quyền phân phối. [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext)
- **MIDI** ở mốc export dùng SMF Type 1 với một conductor track mang tempo và meter, cùng một track cho mỗi track nhạc cụ xuất. Mapping MIDI note của hit, channel và program do cấu hình export quy định. Các track độc lập cần mapping phù hợp ngay cả khi dùng cùng âm sắc. Xác minh giới hạn channel của thiết bị đích và cách giữ gain, pan, note-on/off theo track ID. [Standard MIDI Files](https://midi.org/standard-midi-files)
