# MT-05V2.03C — Stage 2B SFF Playback & CASM Runtime

Nền phát triển `e490cf1103b94a1c8b09818ae0664524f0a3b225`. Hai fixture SFF1/SFF2 trong repo là dữ liệu kiểm thử nguyên bản của THAIKEYBOARD. Chúng dùng cùng tám track nguồn và bốn đoạn để đối chiếu decoder lẫn playback. `FunkPopRock.T108.prs` vẫn ở phạm vi phân tích dữ liệu. Không dựng hoặc lưu audio từ file Yamaha vì quyền kết xuất nội bộ chưa được xác minh.

## Công cụ và dữ liệu thử

- **Style Import Lab** có tải file, bảng section/voice gốc và Bank MSB/LSB/PC0, chọn mapping bốn đoạn, chọn nhạc cụ, hợp âm, Main/Fill, mute/solo/volume độc lập, và cảnh báo các quy tắc chưa phát. Dùng pack Stage 1 đã kiểm tra SHA-256. Nguồn chưa khai báo quyền chỉ trả metadata; nguồn đã khai báo quyền có thể được thử trong phiên Lab. Bản preview dùng Web Worker và Pyodide 0.27.7 để xử lý bytes trong trình duyệt. Chromium xác nhận chỉ có GET tài nguyên cùng origin, không gửi file. Có tùy chọn chạy server Python cục bộ. [Cách chạy Lab](../../client/src/modules/arranger-studio/style-import-lab/README.md)
- **SFF importer** đọc MIDI, `Ctab`, `Ctb2` và `Cntt` theo scope đã giải mã. Metadata giữ section, tempo, program/bank, route, source chord, các vùng CASM, controller và cảnh báo. Output hợp lệ được chuyển thành Style v2. Section mapping, source pattern, lựa chọn sample và mixer giữ độc lập. Hai guitar có ID và mixer riêng dù cùng dùng một instrument.
- **Fixture nguyên bản** có marker `Verse`, `Chorus`, `Turn A`, `Turn B` lần lượt dài 4/4/1/1 ô, 95 BPM, 4/4. Có thể tái tạo hai tệp nhị phân với `tools/make-sff-lab-fixtures.py`. Nhạc phẩm chỉ phục vụ kiểm chứng các tính năng SFF, CASM và kết xuất. [Fixture và provenance](../../client/src/modules/arranger-studio/style-lab/fixtures/README.md)

Kế hoạch phân tích FunkPopRock vẫn chọn `Main B → Main A`, `Main C → Main B`, `Fill In BB → Fill A`, `Fill In CC → Fill B`. Bảng MSB/LSB/PC0 Stage 1 được giữ. Không dùng fixture để kết luận chất lượng phối khí hoặc tương đương Yamaha. [Bảng voice và phân tích Stage 1](reference-voice-matching.md)

## CASM thực thi trong compiler và sampler

| Quy tắc | Hành vi hiện tại |
| --- | --- |
| Source Root và Source Chord | Áp khóa nguồn và loại hợp âm từ `Ctab/Ctb2`, giữ cao độ nguồn khi hợp âm trùng. Parser hợp âm ánh xạ cú pháp hỗ trợ sang 34 bit CASM, gồm các biến thể mở rộng theo bảng Yamaha. |
| Root Mask và Chord Type Mask | Kiểm tra theo từng chord span trong Song Timeline. `Cm` và `Cm7` dùng bit khác. Những track điều kiện thay đổi tiếp tục được kiểm tra khi nốt còn đang giữ. |
| Source → Destination, bass | Mỗi nguồn có track/mixer riêng. Compiler dùng kênh đích để phát hiện hai nguồn bass cùng được bật và chặn biên dịch trường hợp xung đột. Khi mask đổi, sampler giới hạn đuôi âm của nguồn cũ ở đúng mốc đổi. |
| NTR 0/1, NTT 0/1/2 | Root Transpose, Root Fixed và Bypass; Melody/Chord dùng bậc và voicing theo register. Voice-leading là mô hình gần đúng dựa trên các quy tắc công khai. Pattern source vẫn giữ thứ tự note-on, velocity và các khoảng gảy, kể cả khi chuyển voicing. |
| Bass Inversion | Với Bass On, bậc gốc dùng nốt slash khi có. Các nốt bass còn lại tiếp tục theo bậc nguồn và hợp âm đang chơi. |
| High Key và Note Limit | High Key áp trên đổi root ở Root Transpose; Note Limit gập theo quãng tám trong vùng tương ứng. Nốt không có quãng tám hợp lệ bị tắt. |
| RTR 0–4 | Stop, đổi cao độ trên cùng voice, đổi về root trên cùng voice, đánh lại và đánh lại ở root. Sampler dùng lịch `playbackRate` theo tick cho RTR 1/2; RTR 3/4 tạo note-on mới. Sau seek áp cao độ tại vị trí phát tiếp. |
| Drum / articulation / controller | Drum hit và articulation key đã biết giữ key sample. Vinyl là tiếng có note-off. CC7, CC10 và CC11 ở đầu section được dùng trong mixer tĩnh; automation khác được giữ trong dữ liệu phân tích kèm cảnh báo. |

Tham chiếu kỹ thuật để kiểm tra thứ tự bit, NTR/NTT/RTR, High Key và Note Limit. [Yamaha PSR-S910/S710 Reference Manual, trang 32–35](https://usa.yamaha.com/files/download/other_assets/6/313996/psrs910_en_rm_a0.pdf) · [JJazzLab Ctab/Ctb2 reader](https://github.com/jjazzboss/JJazzLab/blob/cd1944afdf8a18b659cdbf63538b6df625a515ec/plugins/YamJJazz/src/main/java/org/jjazz/yamjjazz/CASMDataReader.java#L255-L448)

## Kết quả nghe và kiểm chứng

Chromium dùng cùng `compileArrangement`, `PlaybackSchedule` và sampler ở 95 BPM. Lịch các note event SFF1/SFF2 khớp ở cả bốn đoạn. Hai Main thử `C, Cm@2 | Cm | F | G/B`; hai Fill thử `C, Cm@2, F@3, G/B@4`. Các đoạn xuất WAV stereo 44,1 kHz. Mức đỉnh lớn nhất khoảng 0,309 FS.

| Đoạn | Marker fixture | Event sau điều kiện CASM |
| --- | --- | ---: |
| Main A | Verse | 127 |
| Main B | Chorus | 131 |
| Fill A | Turn A | 34 |
| Fill B | Turn B | 35 |

- **Bass** C kích hoạt ch. 2, Cm chuyển sang ch. 11 ở tick 960, F và G/B ở ngoài đoạn Cm dùng nguồn tương ứng. Đo PCM khi solo cho thấy bass ch. 2 có peak 0,077 trước mốc và bằng 0 trong khoảng Cm. Ch. 11 bằng 0 trước và sau khoảng Cm, peak 0,082 trong khoảng Cm. Dải dưới G/B vẫn có nốt ngoài B.
- **Guitar** ch. 12 giữ onset tick 916 rồi retrigger ở 960. Ch. 15 đổi MIDI 64 → 63 ở tick 960 trên cùng voice. Đo PCM so với cùng voice đã bỏ lịch đổi cao độ cho sai số 0 trước tick 960 và chênh khoảng 0,100 FS sau mốc. Hai track dùng chung mẫu Stage 1 với pan và mức riêng. Organ tuân thủ Root Mask, chỉ hoạt động ở các root được cấu hình.
- **Timing** tempo khớp 95 BPM và giữ microtiming đến độ phân giải 960 PPQ. Fixture cố ý có tick lẻ ở 1.920 PPQ. Sai số làm tròn được cảnh báo, ở tempo này tối đa khoảng 0,329 ms trên từng đầu nốt.

## Kiểm thử kỹ thuật

- TypeScript, build app, build Lab, 90 test Arranger Studio và 9 test parser/pipeline Python đạt.
- Regression toàn repo đạt 1.680/1.682 ở lượt đầy đủ. Hai ca lazy-route Chord/Rhythm hết thời gian chờ ở lượt này và đạt khi chạy lại riêng. Cả hai timeout tái hiện ở worktree nền `e490cf1`. App Router, Chord Recognition và Rhythm Training giữ nguyên mã nguồn.
- Chromium kiểm tra cả Lab cục bộ và bản tĩnh ở 390px/desktop. SFF1/SFF2 phát qua mẫu Stage 1; mapping, đổi nhạc cụ, mute/solo/volume và quyền playback đã được kiểm tra. Lần kiểm tra upload trên bản tĩnh có 79 yêu cầu cùng origin và đều là GET. File được chuyển vào Web Worker trong bộ nhớ.

## Các giới hạn còn lại

- NTR Guitar, các bảng NTT chuyên biệt (Melodic/Harmonic/Natural Minor, Dorian và biến thể), RTR Note Generator, MegaVoice/SA/SlideSolid đặc thù và Auto Start không có playback tương đương. Khi một rule chưa hỗ trợ được dùng hoặc mẫu không phù hợp, Lab cảnh báo và không phát nốt bị ảnh hưởng. Không tuyên bố bit-exact với firmware Yamaha ngay cả cho Melody/Chord đã hỗ trợ.
- SysEx/DSP, CC94, automation CC, pitch-bend nguồn, pressure, thay âm sắc giữa nốt, OTS và đuôi `Ctb2` chưa giải mã không có playback đầy đủ. Controller đã đọc vẫn có trong báo cáo. Note Limit và gate vận hành trong giới hạn length/loop của pack Stage 1. Volume/pan thay đổi trong đoạn cần một đợt triển khai riêng. Các đoạn đổi tempo/meter bên trong, ranh giới cắt qua một số nốt, và Intro pitched nằm ngoài điều kiện ánh xạ an toàn hiện tại.
- Mẫu Dance và SlideSolid trong Stage 1 là màu âm đối chiếu. Các kết quả SFF1/SFF2 xác nhận tái tạo từ fixture có quyền và hoạt động đổi hợp âm. Quyền dựng FunkPopRock và độ giống âm thanh Yamaha vẫn chưa được xác nhận.
