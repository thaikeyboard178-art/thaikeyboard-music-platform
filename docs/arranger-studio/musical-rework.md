# MT-05V2.03C — Musical Arrangement Rework

Acoustic Pop đối chứng ở `7c89e3131c0a9aa5e01aea5b5a8fb7d45c9934f9`. Bản thử Funk Pop Rock gồm Main A và Main B, mỗi Main bốn ô nhịp 4/4 ở 95 BPM. Cả hai dùng engine và sound bank của baseline.

## A — Phân tích trực tiếp FunkPopRock.T108.prs

SHA-256 `00272bcdb14d8c44b0de6f393465079947ba1d7536ddad23fe065b3d0797f6db`. Track MIDI của file có 1.920 PPQ, 16.705 sự kiện và 7.860 cặp note-on/off. Tempo meta ở hai Main là 95 BPM. Các marker đặt Main A tại tick 7.680–38.400 và Main B tại tick 38.400–69.120, mỗi Main bốn ô nhịp. Bảng đếm các note-on trong mỗi đoạn, với gate và velocity lấy trung vị. Kênh MIDI đánh số từ 1, program đánh số từ 0.

| Nguồn MIDI | Note-on A → B | Gate A → B | Velocity A → B | Phân bố và vai trò |
| --- | ---: | ---: | ---: | --- |
| Ch. 9, percussion `127/0/27` | 54 → 54 | 6,58 → 6,58 ms | 60 → 60 | Lớp gõ giữ nền, có onset móc kép ở cả hai đoạn. Note 17, 18, 26 và 32 cần đúng mapping của kit. |
| Ch. 10, trống `127/0/0` | 60 → 104 | 6,58 → 6,58 ms | 80 → 80 | Kick MIDI 36 giữ 20 nốt. Snare MIDI 40 tăng 8 → 20. Main B thêm 32 nốt MIDI 54. Số vị trí tấn công móc kép ngoài lưới móc đơn tăng 4 → 20. Gate MIDI ở đây chủ yếu là xung kích mẫu. |
| Ch. 2 hoặc 11, bass `0/114/33` | 20 → 20 mỗi nguồn | 190,79 → 190,79 ms | 75 → 75 | MIDI 36 lặp với 8 onset trên phách, 8 ở móc đơn lệch phách và 4 ở móc kép mỗi Main. Trung vị onset trễ lưới 6,58 ms. 20 → 16 vị trí cùng kick khi nhóm theo móc kép gần nhất. |
| Ch. 4, piano trầm `0/113/0` | 32 → 24 | 180,92 → 263,16 ms | 107 → 109 | Hai quãng tám C, MIDI 24/36. Main B thưa hơn, giữ nốt dài hơn và có onset móc kép. |
| Ch. 12, guitar `0/110/27` | 144 → 192 | 19,74 → 74,34 ms | 30 → 57 | Bè E–G–B trong MIDI 59–71. Cụm quạt lên/xuống 24/20 → 30/26, độ giãn trung vị 26,32 ms. Main B phân bố theo ô 44/52/44/52. |
| Ch. 13, piano trên `0/113/0` | 48 → 96 | 178,29 → 84,21 ms | 97 → 87 | G3–B3–E4. Main A có 16 cụm trên phách, Main B có thêm 16 cụm lệch móc đơn. Số cụm cùng vị trí móc kép với guitar tăng 12 → 30. |
| Ch. 5 và 14, organ `0/121/16` | 0 → 12 và 0 → 36 | — → 309,21 ms | — → 50 | Ch. 5 đánh C, ch. 14 voicing E–G–B. Hai nguồn về cùng đích PAD, với điều kiện hợp âm riêng. |

Ch. 7 và 15 xuất hiện trong CASM, không có note-on trong hai Main. Với guitar, cụm được nhận diện theo onset gần nhất trên lưới móc kép rồi xét hướng theo thứ tự MIDI. Velocity trung vị của nốt có gate dưới 40 ms là 23/20 ở A/B. Với gate từ 40 ms, số này là 94,5/89. Cùng với độ giãn onset và việc hai Main không có pitch bend ở bè guitar, đây là bằng chứng về hai nhóm transient/ngân. Việc gán chính xác articulation cần bản đồ voice Yamaha.

### Source chord và luật chuyển hợp âm

Đọc trực tiếp `CASM → CSEG → Sdec/Ctb2` áp dụng chung cho Main A/B. Source root `0` và chord type `2` tương ứng Cmaj7. Bass nguồn 2 và 11 đi vào cùng đích 11. Hai mặt nạ hợp âm phân chia 8 và 26 trong 34 loại. Vùng trung tâm có NTR `0`, NTT `1` kèm cờ bass, giới hạn MIDI 28–127 và RTR `2`. Đây là hai nguồn có điều kiện cho một bè bass. Piano trầm nguồn 4 đi vào đích 13 và giữ luật bass; guitar 12 và piano 13 dùng NTR `1`, NTT `2`, RTR `1` ở vùng trung tâm. Hai nguồn organ đi tới đích 14 với mặt nạ 18/34 và 34/34. Đọc note-on từng kênh MIDI như một mix cố định sẽ làm sai lớp nhạc cụ nghe được.

**Reference audition** giữ ở mức phân tích dữ liệu vì chưa xác minh được quyền render bản Yamaha để bàn giao. Việc chạy MIDI thẳng qua sound bank hiện tại cũng chỉ là bản xấp xỉ. Các kit bank 127, voice guitar `0/110/27`, organ `0/121/16`, điều kiện CASM và hiệu ứng Yamaha chưa có mapping tương đương đã được kiểm chứng. MIDI cho thấy biến thiên gate và velocity. Chưa xác minh được voice có dùng MegaVoice hay velocity layer cụ thể nào.

## B và C — So sánh bản nghe

Nghe **B Main A → C Main A**, rồi **B Main B → C Main B**. Cả bốn mix dùng cùng sound bank, tempo 95 BPM và vòng `Cmaj7 | Am7 | Dm7 | G7`. Các fader riêng của từng style được giữ để nghe đúng bản phối. RMS của đoạn có nhạc cao hơn bản đối chứng khoảng 1,3 dB ở C Main A và 0,7 dB ở C Main B. Mỗi Main dài khoảng 10,1 giây trước đuôi âm. Sáu stem của C chứa Main A rồi Main B, chuyển đoạn tại **10,105 giây**.

- **Main A** giữ khoảng trống giữa kick và bass. Bass bám điểm tựa đầu ô rồi đáp bằng bậc 5 và nốt hợp âm theo câu bốn ô. Guitar đan nốt ngắn và vừa, rải voicing B3–E4–G4 ở source Cmaj7. Piano trả lời ở quãng thấp hơn và thưa hơn. Hai bè gõ giữ chuyển động trong chỗ trống. PAD nghỉ.
- **Main B** tăng chuyển động của hi-hat và percussion, đổi vị trí nối câu bass và dành nhịp cuối cho reset về hợp âm kế. Guitar dùng gate dài hơn ở các điểm nhấn và thêm shell B3–C4–E4 ở Cmaj7. Piano dùng dyad và triad lệch móc đơn. Viola trả lời ở ô 2 và 4 trong các khoảng hở. Sound bank giữ guitar nylon và viola của baseline. Độ chặn tiếng guitar được mô phỏng bằng onset, gate và velocity.
- C có 199 note-on ở Main A và 260 ở Main B, từ hai MIDI nguyên bản của dự án. Các số đếm và việc render giúp kiểm tra dữ liệu. Quyết định về groove, độ tự nhiên của guitar và tương tác các bè thuộc về lượt thẩm âm.

## Quy trình biên soạn từ MIDI

Soạn và sửa trong DAW với một source chord khai báo cho mỗi section. Xuất SMF PPQ format 0 hoặc 1, một clip mỗi section. `authoring-map.json` ánh xạ chỉ số track từ 0 và kênh MIDI từ 1 sang track ID, nhạc cụ, drum hit, bậc hợp âm hoặc vai trò bass. Override xác định bằng track, kênh, tick và cao độ, cho phép chỉnh articulation hoặc ý định hòa âm từng nốt. Khi biên dịch, engine áp hợp âm đầu vào lên các bậc, bass root/slash và nốt dẫn đã khai báo.

Importer đổi hai đầu note-on/off về 960 PPQ và giữ velocity. Công cụ từ chối MIDI có CASM, tempo map động, thay patch giữa đoạn và automation biểu cảm chưa chuyển thành note/articulation. Source chord và cách ánh xạ bậc cần được biên soạn cùng MIDI. Bốn section khác có danh sách sự kiện rỗng để đúng schema hiện tại. Hai Main chỉ xuất hiện trong quy trình thử này.

Tái tạo JSON và bản nghe từ thư mục gốc repo. Dùng môi trường Playwright Core/Chromium và khôi phục sample theo bàn giao Master Style. [Công cụ và sample](master-style-handoff.md)

```bash
arranger=client/src/modules/arranger-studio
source_dir="$arranger/style-authoring/funk-pop-rock"
python3 -B "$arranger/tools/import-style-midi.py" "$source_dir/authoring-map.json" /tmp/funk-pop-rock-style.json
cmp "$source_dir/style.json" /tmp/funk-pop-rock-style.json
npx --no-install vite --config "$arranger/prototype/vite.config.ts" --host 127.0.0.1 --port 4179 --strictPort
```

Chạy ở terminal khác khi Vite đang chạy. Khi có bản MIDI tham chiếu được cấp quyền truy cập, công cụ phân tích chỉ xuất thống kê MIDI/CASM.

```bash
arranger=client/src/modules/arranger-studio
node "$arranger/tools/render-rework.mjs" dist/arranger-rework-auditions
python3 -B "$arranger/tools/analyze-style-reference.py" /path/to/FunkPopRock.T108.prs > /tmp/funk-reference-report.json
```

## Kết quả kiểm tra

- Hai MIDI nguyên bản nhập lại cho JSON khớp từng byte. Cả 459 note-on giữ đúng tick, trường độ và velocity. Importer từ chối file tham chiếu có CASM.
- TypeScript, build app và 1.658 regression test đạt. Ba ca mới kiểm tra tempo/hòa âm qua compiler, timing và articulation, tương phản gate của guitar, PAD và các section rỗng.
- Chromium render 10 WAV stereo PCM16 ở 44,1 kHz. Tổng sáu stem trước lượng tử hóa sai khác tối đa khoảng `5,5 × 10⁻⁸` full scale so với render chung từ engine.

Chờ duyệt hai Main trước khi soạn Intro, Fill A, Fill B và Outro. MT-05V2.04A tiếp tục tạm dừng.
