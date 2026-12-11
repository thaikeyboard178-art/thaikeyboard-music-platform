# MT-05V2.R05 — Voice Matching Report

Baseline `8389e60e58de8f473d27af3ccad5ba30a07c78eb`. Báo cáo này **không** kết luận chất lượng âm nhạc. Số đo chỉ cho biết dữ liệu có khớp âm vực, velocity, độ dài nốt và key trống hay không. Chỉ chủ dự án quyết định nghe có đạt hay không.

## 1. File tham chiếu

Chủ dự án đã cấp lại `FunkPopRock.T108.prs` (79.283 byte). SHA-256 **khớp đúng** giá trị đã ghi ở R03/R04: `00272bcdb14d8c44b0de6f393465079947ba1d7536ddad23fe065b3d0797f6db`. File được đọc qua importer Python hiện có của Lab với xác nhận quyền (`--rights-confirmed`), 1.920 PPQ, 4/4, 95 BPM. File và WAV sinh từ file **chỉ dùng kiểm chứng nội bộ**, không nằm trong Git hay thư viện phát hành; Git chỉ có số đo tổng hợp (`audits/evidence/r05/render-report-reference-FunkPopRock.json`, không chứa dữ liệu nốt).

Ánh xạ dùng đúng chỉ đạo: **Main A = Main B** (4 ô, 558 note-on thô), **Main B = Main C** (4 ô, 753), **Fill A = Fill In BB** (1 ô, 160), **Fill B = Fill In CC** (1 ô, 198). Các số note-on thô khớp phân tích đã ghi ở `reference-voice-matching.md`. Dữ liệu biểu diễn gốc được giữ nguyên, không bịa pattern thay thế.

## 2. Core Sound Library 03D (không đổi)

24 preset, 401 mẫu. Các voice được dùng:

| ID | Tên | Âm vực phím | Lớp lực |
| --- | --- | --- | --- |
| `standard` | Standard Kit | trống | kick/snare nhẹ–mạnh |
| `dance` | Dance Kit (natural, vinyl) | trống | một lớp |
| `bass` | Fingered Electric Bass | 33–51 | p, mp, mf, f |
| `guitar` | Clean Electric Guitar | 52–74 | soft, regular |
| `piano` | Grand Piano | 21–108 | một lớp |
| `organ` | Drawbar Organ | 52–72 | một lớp |

Lựa chọn khác có sẵn nhưng **chưa áp dụng** vì đổi màu âm là quyết định của chủ dự án: `electric-muted` (50–77), `synth-bass` (24–64), `rock-organ` (36–88), `rock-kit`.

## 3. Voice Matching đo trên file thật

Mỗi hàng là một track nguồn. “Âm vực nguồn” là phạm vi MIDI trong file. “Âm vực phát” là phạm vi thực sự đưa vào voice Core sau CASM và các lần đổi hợp âm của năm vòng A–E (18 kết xuất). Voice nguồn → Core: chỉ cùng loại chức năng, không đổi sang loại khác.

| Track | Voice nguồn (bank) | Core | Âm vực nguồn | Velocity min / trung vị / max | Gate ms | Mix dB / pan |
| --- | --- | --- | --- | --- | --- | --- |
| 0:2 Bs b | ElectricBass Cool! `0/114/33` | `bass` | 36–48 | 68 / 75 / 95 | 66 / 191 / 625 | −4,46 / 0 |
| 0:11 Bs a | ElectricBass Cool! `0/114/33` | `bass` | 36–48 | 68 / 75 / 95 | 66 / 191 / 625 | −4,46 / 0 |
| 0:4 Pf Bs | GrandPiano Live! `0/113/0` | `piano` | 24–36 | 105 / 109 / 113 | 145 / 263 / 388 | −10,10 / +0,16 |
| 0:13 Pf | GrandPiano Live! `0/113/0` | `piano` | 55–64 | 58 / 98 / 116 | 46 / 87 / 582 | −10,10 / +0,16 |
| 0:5 Ogn Rt | CurvedBars Cool! `0/121/16` | `organ` | 60 | 50 / 50 / 50 | 230 / 1816 / 2447 | −8,03 / 0 |
| 0:14 Ogn | CurvedBars Cool! `0/121/16` | `organ` | 59–67 | 50 / 50 / 50 | 230 / 1816 / 2447 | −8,03 / 0 |
| 0:9 Pc | Dance Kit `127/0/27` | `dance` | 17–46 | 24 / 60 / 127 | 7 (vinyl 5046) | −10,03 / 0 |
| 0:10 Dr | Standard Kit 1 `127/0/0` | `standard` | 36–54 | 14 / 80 / 116 | 1–12 | −6,51 / 0 |
| 0:12 60Cl | SlideSolid Cool! `0/110/27` | `guitar` | 59–71 | 10 / 76 / 104 | 20 / 132 / 171 | −12,53 / −0,50 |
| 0:15 ClGt | SlideSolid Cool! `0/110/27` | `guitar` | 55–67 | 10 / 77 / 104 | 20 / 132 / 487 | −16,02 / +0,51 |

Pan và gain đến từ CC10 và CC7/CC11 trong file. Mọi track dùng articulation `natural`; Dance Kit dùng thêm `vinyl` (key 26).

### Key trống: mọi key khai báo đều có đích trong Core

| Kit | Key nguồn → mẫu Core |
| --- | --- |
| Dance Kit | 17 scratch a → `scratch-a`; 18 scratch b → `scratch-b`; 26 vinyl → `@vinyl`; 32 snare → `dance-snare`; 42 hi-hat closed → `dance-closed`; 46 hi-hat open → `dance-open` |
| Standard Kit 1 | 36 kick → `kick`; 40 snare → `snare`; 42 hi-hat closed → `hi-hat-closed`; 44 hi-hat pedal → `hi-hat-pedal`; 45 low tom → `low-tom`; 46 hi-hat open → `hi-hat-open`; 47 mid tom → `mid-tom`; 49 crash → `crash`; 54 tambourine → `tambourine` |

“Có đích” chỉ nghĩa tên mẫu tồn tại. Chưa nói mẫu nghe giống kit gốc.

### Âm vực sau CASM — vượt âm vực voice Core

Engine từ chối phát nếu không bật “Ngoài âm vực · cho nội suy mẫu” (luật hiện có). Công cụ render bật cho các track đó và **ghi lại rõ**. Với chính vòng A (`C | G | Am | F`) Main A cũng bị ảnh hưởng.

| Track | Core | Âm vực Core | Phát thấp nhất | Phát cao nhất | Lệch | Số kết xuất (trên 18) |
| --- | --- | --- | --- | --- | --- | --- |
| 0:11 Bass | `bass` | 33–51 | 28 (E1) | 50 | **−5 bán cung dưới** | 14 |
| 0:12 Guitar | `guitar` | 52–74 | 57 | 81 (A5) | **+7 bán cung trên** | 14 |
| 0:14 Organ | `organ` | 52–72 | 57 | 76 (E5) | **+4 bán cung trên** | 14 |
| 0:15 Guitar | `guitar` | 52–74 | 55 | 76 (E5) | **+2 bán cung trên** | 8 |

Các nốt này được nội suy từ mẫu gần nhất; **cần nghe** (xem `full-mix/main-a.wav`, `main-b.wav`, các stem `0-11_bass`, `0-12_guitar`, `0-14_organ`, `0-15_guitar`).

### Cân bằng và mức

- Full Mix: peak −9,7…−11,6 dBFS, RMS khoảng −27,5…−30,7 dB. Không có mẫu ≥ 0,999, không clip. Dư khoảng 10 dB headroom; mix **khá nhỏ**.
- Peak/RMS stem Main A (dB): guitar 0:12 −12,2 / −33,6; organ 0:14 −20,8 / −38,8; standard kit −19,4 / −42,9; piano 0:13 −21,8 / −42,1; bass 0:11 −21,8 / −43,4; bass 0:2 −21,7 / −48,2; dance −23,0 / −49,1; piano 0:4 −25,1 / −41,7. Guitar nổi hơn bass khoảng 10 dB theo RMS (dù gain mix của bass cao hơn guitar: mẫu Core có mức khác nhau). Cần nghe cân bằng.
- Velocity 10–14 (nốt ma, hi-hat nhẹ) có trong dữ liệu; Core guitar chỉ có hai lớp lực — cần nghe xem nốt velocity thấp có nghe được không.

### Số nốt: nguồn so với phát

Sau CASM, số event ở vòng A (Main A / Main B / Fill A / Fill B) là 526 / 717 / 151 / 189 so với note-on thô 558 / 753 / 160 / 198: chênh do mask loại hợp âm và nguồn bass/organ loại trừ nhau (đúng thiết kế CASM). Track 0:5 organ nguồn không phát gì với vòng A (hợp âm trưởng thường); phát khi vòng có Am7/G7/Cm… (5–18 event). Bass 0:2 không phát với vòng C và E (bass dùng 0:11). Mọi event được lên lịch đều được khởi chạy (ví dụ Main A 526/526, Main B 717/717, chuỗi chuyển tiếp 2109/2109), không cắt release, tổng stem = Full Mix (≤ 1e-7).

### Biên section

Trong chuỗi Main A → Fill A → Main B → Fill B → Main A (Global A), RMS 120 ms trước / sau mỗi chỗ nối: Main A→Fill A −27,9 → −28,2; Fill A→Main B −27,2 → −26,4; Main B→Fill B **−34,8 → −27,1**; Fill B→Main A −29,7 → −30,0 dB. Loop Main A: −27,9 → −29,1; loop Main B: **−34,4 → −25,3**. Cuối Main B có đoạn thưa (khoảng 8–9 dB tụt). Bước mẫu lớn nhất tại chỗ nối 0,027–0,043 (thấp hơn peak 0,32): không có nhảy mức lớn.

### Dữ liệu chưa được phát

Importer báo: *chưa phát khối mở rộng OTSc*; *CASM Auto Start chưa hỗ trợ ở 15 section*; *Ctb2 extension chưa hỗ trợ ở 11 section*; *SysEx chưa hỗ trợ ở 15 section* (số liệu cả file, không riêng bốn section). Chưa biết các phần này có làm Main A/B, Fill A/B khác bản Yamaha gốc hay không — cần chủ dự án nghe, và đây là giới hạn của Runtime hiện tại.

## 4. Lượt chạy trên fixture gốc (tham khảo, đã thay bằng mục 3)

Trước khi có file, R05 đã chạy cùng quy trình trên fixture `lab-original-sff2.sty` (nguồn gốc dự án; không phải Style tham chiếu): bass vượt +1 bán cung, guitar +7/+2, guitar nổi hơn bass ≈ 12 dB, khoảng lặng ≈ 25 dB trước chỗ nối do nốt cuối nhỏ. Số đo kỹ thuật không cho biết chất lượng nhạc. Các bản WAV fixture không còn là sản phẩm chính; dùng bản từ file thật ở mục 3.

## 5. Điều R05 chưa chứng minh

- Chưa có đánh giá nghe: groove, nhấn, cân bằng cảm nhận, màu âm Core so với voice Yamaha gốc, nốt nội suy ngoài âm vực.
- Chưa so với bản Yamaha gốc (không có audio gốc để đối chiếu).
- Các khối chưa phát (OTSc, Auto Start, Ctb2 extension, SysEx) chưa được đánh giá tác động.
