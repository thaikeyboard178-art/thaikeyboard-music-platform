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
| Harmony Adaptation Engine | Chọn cao độ, âm khu, voicing và nốt dẫn dựa trên hợp âm thực tế, vai trò track và ngữ cảnh liền kề |
| Arranger Engine | Ghép pattern đã mở rộng với hòa âm, phát sinh sự kiện track theo tick, xử lý biên đổi hợp âm, section và loop |
| Sound Library | Tra instrument, vùng phím, lớp velocity, articulation, biến thể và quyền sử dụng từ manifest được ghim revision |
| Audio Engine, Mixer | Lập lịch start/release chính xác và xử lý gain, pan, mute, solo, master bus theo trạng thái project |
| Recording Engine | Ghi timestamp của các sự kiện biểu diễn hoặc ghi tín hiệu từ mixer nếu chế độ đó được hỗ trợ |
| Project Persistence, Export Engine | Lưu project có phiên bản và dựng WAV, MIDI hoặc MP3 từ bản phối, mixer và tài nguyên tương ứng |

## Hòa âm và biên dịch bản phối

1. **Chốt cấu trúc.** Section Controller tính vùng tick đầu/cuối của từng lần xuất hiện. Timeline Engine nhận các khoảng hợp âm đã kiểm tra. Trong Global, `phase = songTick % progressionLengthTicks`. Trong Section, tick cục bộ tính từ đầu instance, áp dụng modulo chỉ khi `fit` là `repeat`.
2. **Đặt pattern vào bài.** Các pattern giữ thời điểm và trường độ gốc. Ở Main, pattern lặp theo tick cục bộ của section, độc lập với pha hòa âm Global. Harmony Adaptation giải nốt tại thời điểm nốt bắt đầu. Chord change có thể xảy ra ở bất kỳ vị trí lưới nào trong ô.
3. **Giải theo vai trò.** Trống dùng tên hit. Trên phách cấu trúc, bass ưu tiên slash bass hoặc root thật. Piano lấy bậc của hợp âm, ưu tiên giữ các bậc định danh chất hợp âm rồi chọn voicing trong âm khu và chuyển động nhỏ từ voicing trước. Nốt dẫn chỉ hợp lệ khi pattern khai báo chức năng và có cao độ đích được xác định.
4. **Xử lý biên.** Khoảng tick dùng quy ước `[start, end)`. Nếu hòa âm thay đổi trong khi nốt hòa âm còn giữ, ưu tiên nhả nốt tại biên. Giữ qua biên chỉ khi chính sách track cho phép và cao độ vẫn hợp lệ ở cả hai phía. Trống có thể giữ đuôi sample qua biên. Khi nhả và đánh lại cùng phím trên một track, xếp note-off trước note-on ở cùng tick. Một loop hoặc lượt playback mới có danh tính sự kiện riêng để tránh lập lịch trùng.

Những hợp âm có bậc biến đổi giữ công thức đầy đủ sau parse. Một voicing gọn có thể bỏ bậc 5 thông thường để tránh chật âm khu, nhưng không được thay chức năng của bậc đặc trưng. Ví dụ `C7(b9)` vẫn giữ bậc 7 thứ và bậc 9 giáng ở bè hòa âm có khả năng thể hiện chúng. Nếu một cấu hình style không voicing được hợp âm trong âm khu, trình biên dịch trả lỗi có track, ô nhịp và ký hiệu. Intro và Outro tuân theo hợp âm đã soạn, kể cả khi người dùng chọn kết lửng. [Hợp đồng dữ liệu và vector kiểm chứng](data-formats.md)

## Đồng bộ âm thanh

- Dùng tick nguyên ở **960 PPQ**. Một ô 4/4 có 3.840 tick. Tempo của project tính theo nốt đen để giữ cùng đơn vị MIDI. Ở 84 BPM, 960 tick ứng với khoảng 714,286 ms. Nhịp có cảm nhận phách chấm dôi có thể hiển thị đơn vị đó khi bổ sung style, với phép quy đổi sang tempo nốt đen ở lớp timeline.
- Khi phát, ánh xạ tick vào thời gian tuyệt đối của `AudioContext.currentTime`. Với tempo cố định, `seconds = tick × 60 / (PPQ × BPM)`. Tính mỗi thời điểm từ mốc neo, kể cả qua biên loop, để tránh sai số tích lũy. Bộ hẹn giờ JS chỉ nạp trước sự kiện trong cửa sổ đề xuất 100–200 ms, kiểm tra hàng đợi khoảng 25 ms một lần. Các con số cần hiệu chỉnh qua đo trên thiết bị. [Web Audio API](https://www.w3.org/TR/webaudio/) · [A tale of two clocks](https://web.dev/articles/audio-scheduling)
- Play, resume, đổi tempo khi chạy và seek đều neo lại từ tick hiện tại hoặc tick đích. Hủy sự kiện tương lai thuộc lượt phát cũ, nhả voice đang giữ và duy trì duy nhất một scheduler. Prototype áp dụng thay đổi cấu trúc, hòa âm, transpose hoặc meter khi Stop. Pause giữ vị trí, Stop trả về mốc đầu. Loop đoạn `[a,b)` quay về pha hòa âm của tick `a` trong bài, kể cả khi điểm cắt nằm giữa section. Khung hình hiển thị đọc cùng mốc tick, độc lập với thời điểm bắt đầu âm thanh.
- Mở `AudioContext` sau thao tác của người dùng. Khi trình duyệt ngưng audio hoặc tab đi nền, lưu vị trí và chờ người dùng tiếp tục. Khi rời Studio, dừng lịch phát và nhả voice. Một context realtime cho Studio, và `OfflineAudioContext` riêng khi render xuất tệp. [AudioContext.resume](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/resume) · [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext)

## Sound Engine và Mixer

Chọn Web Audio API với một lớp sampler mỏng cho prototype. `AudioBufferSourceNode` đọc bản thu đã giải mã, dùng root MIDI và tuning để đặt playback rate. Mỗi track qua gain và pan tới master bus. Mute ưu tiên hơn solo trên cùng track. Âm lượng và pan điều chỉnh bằng ramp ngắn để giảm tiếng bật. Một voice giữ nguyên lớp velocity và biến thể cho tới release. Trình chọn sample ưu tiên articulation, vùng nốt, lớp velocity, sau đó round robin được quyết định từ số thứ tự sự kiện của track. Dự kiến hỗ trợ velocity layers, round robin, sustain vùng loop, release envelope, release sample tùy instrument và giới hạn polyphony có quy tắc ưu tiên voice.

Tải trước kit đủ phát style đã chọn, giải mã theo nhóm và dùng lại buffer. Cấu hình không giải được sample phải hiện lỗi tên instrument hoặc nhóm sample. Dùng âm sắc thu thật của bộ sample đã duyệt. Bộ sample và giấy phép được theo dõi riêng với engine. [So sánh engine](technical-research.md) · [Manifest và khôi phục asset](asset-manifest.md)

## Lưu, thu và xuất

- **Project Persistence** dùng IndexedDB cho project cục bộ. Trong cùng một transaction, so revision đã đọc và ghi bản mới. Nếu một tab khác đã lưu, giữ cả bản chỉnh sửa hiện tại và bản đã lưu để người dùng quyết định mở lại hoặc lưu bản sao. Khi mở, kiểm tra phiên bản, tham chiếu asset và khả năng migrate. Xuất và nhập JSON để sao lưu hoặc chuyển project sang thiết bị khác. Tệp project lưu cấu hình nhạc và bản phối. Session playback, định danh tài khoản và buffer đã giải mã nằm ngoài payload. [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) · [Quota và eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- **Recording** có thể thu sự kiện biểu diễn theo cùng mốc thời gian audio, lưu track riêng trong project. Khi cần bản ghi realtime của master bus, đánh giá `MediaStreamAudioDestinationNode` và `MediaRecorder` theo MIME mà thiết bị hỗ trợ. Web MIDI là tùy chọn do hỗ trợ trình duyệt và quyền thiết bị. [MediaRecorder.isTypeSupported](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static) · [Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)
- **WAV** render offline các track đã qua mixer từ cùng bản phối tick, với khoảng phát hữu hạn và độ dài tail xác định, rồi mã hóa PCM. **MP3** là bước mã hóa riêng sau khi kiểm tra thư viện, quyền phân phối, bộ nhớ và tốc độ. MIME của `MediaRecorder` không bảo đảm tệp MP3 hoặc WAV. **MIDI** xuất Note On/Off, tempo và meter về SMF Type 1. Dùng mapping channel/instrument tường minh, bao gồm mapping trống khi cần mở file trong DAW. MIDI mang nốt, timing và controller cơ bản, còn sound pack và cách phối giọng đặc thù được giữ trong project. [Standard MIDI Files](https://midi.org/standard-midi-files) · [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext)
