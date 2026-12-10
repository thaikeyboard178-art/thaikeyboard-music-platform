# MT-05V2.03C — Stage 2 Style Import Pipeline

Checkpoint nền `a73d7bdafd7beee20aea297d1da83ebf922b2989`. Stage 2 dùng lại dữ liệu Stage 1, sound pack `reference-voice-check@stage-1` và Arranger Engine hiện tại. Đã dựng một bản nghe kỹ thuật từ MIDI do dự án sở hữu. Bốn mix Yamaha và các stem chờ xác minh quyền kết xuất nội bộ.

## Pipeline có thể tái sử dụng

1. `style_source.import_style(bytes)` đọc SMF PPQ format 0/1 và container SFF/SFF GE. Model giữ event MIDI, note on/off đã ghép, track, section marker, tempo, meter và CASM trong bộ nhớ. Tempo, Bank Select và Program Change được đọc từ sự kiện MIDI. Voice được đối chiếu bằng cả ba giá trị MSB/LSB/PC0 ở thời điểm note-on. Các chunk bổ sung và luật CASM ngoài `Ctb2` được báo cáo.
2. `style_source.analyze_style(source, voice_catalog)` xuất thống kê section, track, setup, velocity, gate, độ lệch lưới móc kép, độ giãn cụm nốt, controller và CASM. `analyze_mapping(source, plan)` kiểm tra section, từ điển voice và điều kiện bass. Báo cáo kiểm toán phân tích articulation từ dữ liệu onset/gate. Loại articulation của Yamaha cần mapping được xác minh.
3. Section Mapper chọn marker nguồn theo `sectionMap`. SMF không có marker được đặt tên `Full MIDI`. `trackLayout` tạo ID bất biến theo `trackIndex:channel`, đánh số track từ 0 và channel từ 1. `voiceMap.byTrack` ưu tiên trên `voiceMap.byBank`. Nhiều track có thể trỏ đến cùng instrument ID và giữ pattern, vai trò và mixer riêng. Nếu SMF chia setup và nốt của một kênh qua nhiều track, dùng mapping tường minh cho track có nốt.
4. `compile_style(source, plan, sound_pack)` chuyển MIDI nguyên bản/đã được cấp quyền thành `{style, report}`. Admin có thể dùng từng khối cấu hình JSON riêng cho `style` metadata, `sectionMap`, `trackLayout`, `voiceMap`, `harmony` và `mixer`. Sound Library chỉ cấp cấu hình theo `{id, revision}`. Metadata hòa âm khai báo source chord và luật theo track, với override có khóa `track:channel:tick-relative:note` khi cần. Không có UI/hosting/upload trong contract này.
5. Style Data Format v2 được đưa vào `compileArrangement` và scheduler/sampler hiện có. Event `degree` hoặc `bass-degree` nhập từ MIDI có `sourceMidi` làm mốc quãng tám. Giữ source pitch ở source chord, giúp một track nhập được các quãng tám như C2 + C3. Các event cũ bỏ trống trường này dùng hành vi cũ. Compiler cho biết sai số khi quy đổi riêng hai đầu nốt về 960 PPQ. Section chưa map được để rỗng một ô trong output schema và được liệt kê rõ trong `unmappedDestinations`.

## Mapping đã đọc trực tiếp từ FunkPopRock

| THAIKEYBOARD | Yamaha | Ô nhịp | Track nguồn hoạt động | Note-on trước CASM |
| --- | --- | ---: | ---: | ---: |
| Main A | Main B | 4 | 9 | 558 |
| Main B | Main C | 4 | 10 | 753 |
| Fill A | Fill In BB | 1 | 9 | 160 |
| Fill B | Fill In CC | 1 | 10 | 198 |

Mười lăm section được nhận diện ở 1.920 PPQ. Bốn section trên cùng 95 BPM, 4/4. So sánh với Stage 1 cho kết quả timing/CASM giống nhau. 1.669 cặp on/off trong bốn section nằm đúng lưới 960 PPQ sau quy đổi, sai số 0. Source chord là Cmaj7. Mỗi section có 408 tổ hợp root bit × chord-type bit. Phép thử trên bit thô kích hoạt đúng một nguồn bass 2 hoặc 11 ở cả 408 tổ hợp, không có trường hợp trùng hoặc vắng. Đây là kiểm tra bộ lọc nguồn theo chỉ số bit, chưa định nghĩa cách engine chuyển ký hiệu hợp âm người dùng thành bit Yamaha.

| Kênh nguồn → đích | Yamaha MSB/LSB/PC0 | Instrument ID Stage 1 |
| --- | --- | --- |
| 9 → 9 | Dance Kit `127/0/27` | `dance` |
| 10 → 10 | Standard Kit 1 `127/0/0` | `standard` |
| 2 hoặc 11 → 11 | ElectricBass `0/114/33` | `bass` |
| 12 → 12 và 15 → 15 | SlideSolid `0/110/27` | `guitar` |
| 4 → 13 và 13 → 13 | GrandPiano `0/113/0` | `piano` |
| 5 → 14 và 14 → 14 | CurvedBars `0/121/16` | `organ` |

Ch. 15 chỉ hoạt động trong Main C và Fill In CC của tập đã chọn. Hai kênh guitar có track ID riêng trong plan. Hai nguồn organ và hai nguồn piano vẫn phân biệt theo source channel. Danh sách drum key đặc thù, NTR/NTT/RTR, note limits và nguồn âm sắc lưu trong báo cáo Stage 1. [Đối chiếu MIDI/CASM và sound bank](reference-voice-matching.md)

## Giới hạn và quyền sử dụng

- `FunkPopRock.T108.prs` có quyền sử dụng làm tài liệu tham khảo trong yêu cầu. File không có MIDI copyright meta event hoặc văn bản cấp quyền kết xuất. Chưa có xác nhận quyền kết xuất và lưu bản dựng. Plan đặt `reference-analysis-only`. Compiler yêu cầu khai báo nguồn được sở hữu/cấp quyền và chỉ kết xuất style từ SMF PPQ không có chunk CASM/vendor. Repo chỉ lưu phần mềm, hai plan và tài liệu, không lưu MIDI Yamaha, pattern trích xuất hoặc WAV tái dựng.
- CASM `Ctb2` đọc điều kiện root/chord, source chord, vùng âm vực, NTR/NTT/RTR, bit bass và đích. Pipeline kiểm tra bộ lọc và nhóm bass loại trừ. Chuyển hợp âm NTR/NTT/RTR, high-key, giới hạn articulation khi đổi cao độ và xử lý mask trong playback Yamaha vẫn chưa triển khai. `Ctab`/`Cntt` và OTS không được suy diễn khi biên dịch.
- Pitch bend, channel/poly pressure, SysEx, automation CC, thay patch giữa các nốt của một section, tempo/meter động và nốt băng qua marker được báo hoặc làm compiler dừng. Dữ liệu gốc vẫn được importer đọc vào model. Chưa có runtime tương đương SysEx/CC94 Yamaha hoặc slide riêng của SlideSolid. Mẫu định danh như hit có thể được gán riêng trong plan và không bị transpose.
- Bước dựng bốn đoạn được phép tiến hành khi có xác nhận quyền kết xuất/lưu nội bộ cho bốn marker, hoặc khi dự án có một nguồn thay thế được cấp quyền. Tính tương đương âm sắc và xử lý DSP cần được đối chiếu với bản nghe Yamaha được phép sử dụng.

## Bản nghe kỹ thuật và kiểm tra

Bản nghe dùng `main-b.mid` do dự án đã biên soạn ở `076a90f`, bốn ô ở Cmaj7 và 95 BPM, cùng pack Stage 1. Hai track gõ dùng chung `standard` với ID và thiết lập mixer riêng. Plan chọn closed hat cho nốt gõ 82 của fixture để kiểm tra việc đổi voice không đổi pattern. Bộ kiểm tra so khớp toàn bộ 260 sự kiện đầu vào và score ở đúng source chord, gồm onset, gate, velocity, hit hoặc cao độ. Chromium dựng WAV stereo 44,1 kHz, peak 0,190 FS. Đây là bản nghe thử pipeline; việc thẩm âm độ giống Yamaha vẫn thuộc bản dựng tham chiếu sau khi xác minh quyền.

Năm ca Python dùng fixture format 0/1 và SFF GE tổng hợp, bao gồm marker khác tên, giữ quãng tám, hai track chung sound, đổi mapping không đổi event, sai số PPQ, word mask bass và từ chối thao tác chưa hỗ trợ. Test TypeScript thêm kiểm tra giữ C2/C3 đồng thời khi biên dịch bằng Arranger Engine. TypeScript, build và toàn bộ 1.659 regression test đạt.

## Lệnh tái tạo

```bash
arranger=client/src/modules/arranger-studio
# Chỉ phân tích file tham chiếu trong workspace được phép truy cập.
python3 -B "$arranger/tools/style-import.py" inspect /path/to/FunkPopRock.T108.prs \
  --plan "$arranger/style-authoring/import-plans/funk-pop-rock-reference.json" > /tmp/reference-analysis.json

# Dùng MIDI nguyên bản trong repo để kiểm chứng compiler.
python3 -B "$arranger/tools/style-import.py" compile "$arranger/style-authoring/funk-pop-rock/main-b.mid" \
  --plan "$arranger/style-authoring/import-plans/owned-midi-audition.json" \
  --pack "$arranger/style-authoring/voice-check/sample-pack.json" > /tmp/owned-midi-import.json
python3 -B "$arranger/tools/test_style_pipeline.py"
```

Khởi động Vite prototype như Stage 1 rồi chạy renderer với Chromium/Playwright và `sound-assets` của gói Stage 1. Tải các WAV từ gói Stage 1 cũng khôi phục được đúng byte mẫu đã kiểm tra trong run này. [Khởi động môi trường render](reference-voice-matching.md)

```bash
node "$arranger/tools/render-import-audition.mjs" /tmp/owned-midi-import.json /path/to/sound-assets /tmp/import-audition
```

Stage 3, MT-05V2.04A và release production giữ nguyên tại điểm dừng hiện tại.
