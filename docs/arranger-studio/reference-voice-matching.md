# MT-05V2.03C — Reference Style Reconstruction & Voice Matching

Baseline kỹ thuật `7c89e3131c0a9aa5e01aea5b5a8fb7d45c9934f9`. Checkpoint `076a90f` là lượt biên soạn nguyên bản trước khi có chỉ đạo dùng Main B/C và Fill In BB/CC. Mốc mới xác minh file gốc và tách riêng thử âm sắc. Acoustic Pop, bản thử cũ và engine tiếp tục nằm trong lịch sử để đối chứng.

## Bốn đoạn nguồn

`FunkPopRock.T108.prs` có marker `SFF2`, 1.920 PPQ, 4/4, 95 BPM theo MIDI tempo meta. SHA-256 `00272bcdb14d8c44b0de6f393465079947ba1d7536ddad23fe065b3d0797f6db`. Phân tích lần này đọc trực tiếp file nhị phân và đối chiếu voice bằng Yamaha PSR-S910/S710 Data List. [Data List, voice và drum/key assignment](https://usa.yamaha.com/files/download/other_assets/7/313997/psrs910_en_dl_v10a.pdf)

| THAIKEYBOARD | Marker Yamaha | Tick nguồn, đầu gồm và cuối loại trừ | Ô nhịp | Note-on thô trước áp CASM |
| --- | --- | --- | ---: | ---: |
| Main A | Main B | 38.400–69.120 | 4 | 558 |
| Main B | Main C | 69.120–99.840 | 4 | 753 |
| Fill A | Fill In BB | 138.240–145.920 | 1 | 160 |
| Fill B | Fill In CC | 145.920–153.600 | 1 | 198 |

Cả 1.669 note-on và 1.669 note-off nằm trên tick chẵn khi đo tương đối theo marker. Quy đổi `tick ÷ 2` từ 1.920 sang 960 PPQ giữ nguyên thời điểm và trường độ của tập nốt này. Không có nốt kéo qua biên bốn đoạn. Mỗi đoạn có tám SysEx, có CC94 trên các kênh đang đánh và có Bank Select/PC khai báo lại ở một số bè. Ch. 15 còn nhận CC7 trong Main C và Fill In CC. Không có pitch-bend trong các kênh đang đánh của bốn đoạn. Số liệu này chưa chứng minh tương đương DSP, velocity curve hoặc kỹ thuật thu gốc của Yamaha.

## Voice, register và articulation

Velocity và cao độ MIDI lấy phạm vi hợp của bốn đoạn. Số note-on theo thứ tự Yamaha Main B / Main C / Fill In BB / Fill In CC. Bảng Yamaha dùng PC từ 1 với voice giai điệu. Bảng dưới quy về PC0 giống byte trong file.

| Nguồn → đích | Bank MSB/LSB/PC0 | Voice và vai trò | Nốt / velocity | Số note-on |
| --- | --- | --- | --- | --- |
| 2 → 11 | `0/114/33` | ElectricBass Cool!, nguồn bass có điều kiện. Ở Main C thêm G2 và C3 bên cạnh C2. | 36–48 / 68–95 | 20 / 30 / 6 / 8 |
| 11 → 11 | `0/114/33` | ElectricBass Cool!, nguồn bass bổ sung. Main C dùng A2 thay cho G2 ở một phần câu của nguồn 2. | 36–48 / 68–95 | 20 / 30 / 6 / 8 |
| 4 → 13 | `0/113/0` | GrandPiano Live!, đánh quãng tám ở âm vực trầm với luật bass. | 24–36 / 105–113 | 24 / 32 / 6 / 8 |
| 5 → 14 | `0/121/16` | CurvedBars Cool!, bè organ một nốt gốc. Lưu ý mask loại hợp âm và thời gian giữ. | 60 / 50 | 12 / 6 / 3 / 1 |
| 9 → 9 | `127/0/27` | Dance Kit, scratch/vinyl, snare điện và hi-hat. | 17–46 / 24–127 | 54 / 64 / 17 / 19 |
| 10 → 10 | `127/0/0` | Standard Kit 1, kick, snare tight, hi-hat, tom, crash, tambourine. | 36–54 / 14–116 | 104 / 149 / 31 / 42 |
| 12 → 12 | `0/110/27` | SlideSolid Cool!, guitar điện đệm, hai chiều quạt, nốt ngắn và nốt ngân. | 59–71 / 10–104 | 192 / 232 / 58 / 58 |
| 13 → 13 | `0/113/0` | GrandPiano Live!, voicing G3–B3–E4 ở source chord. | 55–64 / 58–116 | 96 / 48 / 24 / 15 |
| 14 → 14 | `0/121/16` | CurvedBars Cool!, voicing B3–E4–G4 ở source chord. | 59–67 / 50 | 36 / 18 / 9 / 3 |
| 15 → 15 | `0/110/27` | SlideSolid Cool!, guitar điện thứ hai ở Main C và Fill In CC. | 55–67 / 10–104 | 0 / 144 / 0 / 36 |

Ch. 7 có quy tắc CASM với nhãn `CCCRASH` và đích 10. Bốn đoạn không có note-on ở kênh này. PC0 `27` và bank `0/110` là SlideSolid Cool!, không có căn cứ dùng velocity split của MegaVoice cho voice này. Ch. 12 có độ dài nốt trung vị 74,34 ms ở Main B và 131,58 ms ở Main C. Độ giãn giữa các onset trong cụm guitar trung vị lần lượt 26,32 và 19,74 ms. Main C dày hơn ở guitar và trống, piano trên thưa và ngân hơn. Gate organ trung vị tăng từ 309,21 lên 1.815,79 ms. Hai Fill tăng mật độ trống và dùng lại tổ chức bè chính của Main tương ứng, với Fill In CC giữ bè organ gần trọn ô.

### Drum mapping theo Yamaha Data List

- **Dance Kit** 17 Scratch Dance 1, 18 Scratch Dance 2, 26 Vinyl Noise, 32 Snare Dance 1, 42 Hi-Hat Closed 3, 46 Hi-Hat Open 3. Nhóm hi-hat chặn nhau theo nhóm 1 và hai scratch thuộc nhóm 4. Vinyl 26 đáp ứng note-off.
- **Standard Kit 1** 36 Kick, 40 Snare Tight, 42 Hi-Hat Closed, 44 Hi-Hat Pedal, 45 Low Tom, 46 Hi-Hat Open, 47 Mid Tom L, 49 Crash Cymbal 1, 54 Tambourine. Nhóm hi-hat chặn nhau theo nhóm 1. Key 40 cần snare tight, key 54 là tambourine riêng của kit acoustic.

## CASM và giới hạn dựng lại

Một `CSEG` tham chiếu cả bốn marker. `Ctb2` ghi source root C và source chord type `2` (Maj7). Tất cả kênh khai báo đều mở 12 root. NTR, NTT và RTR dưới đây ghi dạng mã byte để dễ đối chiếu với dữ liệu; cờ bass nằm trong byte NTT. Ba vùng có cấu hình giống nhau cho từng kênh. Ranh giữa của vùng bao toàn dải 0–127.

| Nguồn | NTR / NTT / RTR | Giới hạn nốt / High Key | Loại hợp âm bật |
| --- | --- | --- | --- |
| 2 và 11 | `0 / 1+bass / 2` | 28–127 / 3 | 8 và 26, hai mask loại trừ nhau và phủ đủ 34 bit loại hợp âm |
| 4 | `0 / 1+bass / 2` | 0–127 / 11 | 34 |
| 5 | `0 / 2 / 1` | 0–127 / 6 | 18 |
| 7 | `1 / 0 / 3` | 0–127 / 6 | 0 |
| 9, 10 | `1 / 0 / 1` | 0–127 / 6 | 34 |
| 12, 13, 14, 15 | `1 / 2 / 1` | 0–127 / 7 | 34 |

Hai biến thể bass chỉ được chọn một khi áp mask, kể cả khi dữ liệu MIDI có cả hai. Hai nguồn organ về cùng đích nhưng dùng mask khác. Trống giữ nguyên key theo kit. Guitar và piano cao dùng luật hợp âm, piano trầm và bass dùng cờ bass. Mẫu articulation và tiếng động phải có mapping độc lập với biến đổi cao độ. Chưa xác nhận mapping thuật toán Yamaha về re-trigger, giới hạn nốt, SysEx DSP và CC94. Importer của checkpoint `076a90f` hỗ trợ MIDI do dự án sở hữu/có quyền sử dụng cùng metadata hòa âm, và từ chối SFF/CASM. Phân tích này chưa tích hợp CASM Yamaha vào Harmony Engine.

Tái tạo báo cáo thống kê trong workspace riêng:

```bash
arranger=client/src/modules/arranger-studio
python3 -B "$arranger/tools/inspect-reference-sections.py" /path/to/FunkPopRock.T108.prs > /tmp/reference-sections.json
```
