# MT-05V2.R05 — Voice Matching Report

Baseline `8389e60e58de8f473d27af3ccad5ba30a07c78eb`. Báo cáo này **không** kết luận chất lượng âm nhạc. Số đo chỉ cho biết dữ liệu có khớp âm vực, velocity, độ dài nốt và key trống hay không. Chỉ chủ dự án quyết định nghe có đạt hay không.

## 1. Tình trạng file tham chiếu — cần chủ dự án cấp lại

`FunkPopRock.T108.prs` (SHA-256 ghi trước đó `00272bcdb14d8c44b0de6f393465079947ba1d7536ddad23fe065b3d0797f6db`) **không còn trong môi trường R05**. Đã tìm toàn bộ hệ thống tệp, lịch sử Git và các thư mục gắn kèm. Chỉ còn tài liệu phân tích, danh mục voice trong `style-authoring/import-plans/funk-pop-rock-reference.json` và hai đoạn MIDI do dự án tự biên soạn.

Hệ quả:

- Mọi âm thanh R05 hiện có đến từ **fixture gốc của THAIKEYBOARD** `lab-original-sff2.sty` (95 BPM, 4/4, cùng bố cục 10 track và cùng danh mục voice). Đó **không phải** Style tham chiếu và không được nghe như thể là nó.
- Mục 3 dưới đây dựa trên phân tích đã ghi ở `reference-voice-matching.md`. R05 **không kiểm chứng lại** các con số đó với file.
- Để hoàn tất đối chiếu thật: chủ dự án cấp lại file, sau đó chạy cục bộ (kết quả nằm ngoài repo):

```bash
node client/src/modules/arranger-studio/tools/render-r05-validation.mjs <thu-muc-ra> \
  --source file:/duong/dan/FunkPopRock.T108.prs --rights-confirmed \
  --map "main-a=Main B,main-b=Main C,fill-a=Fill In BB,fill-b=Fill In CC"
```

Lệnh này cho cùng bộ WAV, `render-report.json` và `index.html` trên dữ liệu thật. Công cụ từ chối chạy nếu thiếu `--rights-confirmed`. Không đưa đầu ra vào Git hay thư viện phát hành.

## 2. Core Sound Library 03D (không đổi)

24 preset, 401 mẫu. Các voice dùng ở đây:

| ID | Tên | Âm vực phím | Articulation | Lớp lực |
| --- | --- | --- | --- | --- |
| `standard` | Standard Kit | trống | natural | kick/snare nhẹ–mạnh |
| `dance` | Dance Kit | trống | natural, vinyl | một lớp |
| `bass` | Fingered Electric Bass | 33–51 | natural | p, mp, mf, f |
| `guitar` | Clean Electric Guitar | 52–74 | natural | soft, regular |
| `piano` | Grand Piano | 21–108 | natural | một lớp |
| `organ` | Drawbar Organ | 52–72 | natural | một lớp |

Lựa chọn khác có sẵn nhưng **chưa áp dụng** vì đổi màu âm là quyết định của chủ dự án: `electric-muted` (50–77), `synth-bass` (24–64), `rock-organ` (36–88), `rock-kit`.

## 3. Đối chiếu voice nguồn → Core (từ phân tích đã ghi, chưa kiểm lại)

| Nguồn | Bank MSB/LSB/PC0 | Voice nguồn | Note / velocity nguồn | Voice Core | Nhận xét |
| --- | --- | --- | --- | --- | --- |
| ch 2, 11 | `0/114/33` | ElectricBass Cool! | MIDI 36–48 / 68–95 | `bass` | Cùng loại. Nguồn tới 48 (C3) trước CASM; Core dừng ở 51. Còn dư địa nhỏ nhưng CASM dời cao độ có thể vượt (mục 4). |
| ch 4 | `0/113/0` | GrandPiano Live! quãng tám trầm | 24–36 / 105–113 | `piano` | Core phủ từ 21. Cần nghe độ trầm có lấn bass. |
| ch 5, 14 | `0/121/16` | CurvedBars Cool! | 55–67 / 50 | `organ` | Âm vực Core 52–72 phủ nguồn. Một lớp lực, nên không có khác biệt velocity. |
| ch 9 | `127/0/27` | Dance Kit | key 17, 32, 42 (và 18, 26, 46 ở nguồn) | `dance` | Core có đủ vinyl/scratch cho key đã khai báo; phân tích trước ghi mỗi key một biến thể. |
| ch 10 | `127/0/0` | Standard Kit 1 | key 36, 40, 42, 46 (và 44, 45, 47, 49, 54) | `standard` | Core xử lý kick/snare/hat; tom, crash, tambourine phụ thuộc mapping cho từng key. |
| ch 12, 15 | `0/110/27` | SlideSolid Cool! | 55–72 / 10–104 | `guitar` | Cùng loại guitar điện sạch. Core chỉ có hai lớp lực; âm vực tối đa 74. |
| ch 7 | CASM `CCCRASH` → 10 | không có note-on trong bốn đoạn | — | — | Không cần voice. |

Nguồn → Core là **sự tương đương gần đúng về chức năng**. Voice nguồn là bộ lấy mẫu của hãng khác. Core là mẫu CC0/CC-BY khác nguồn, nên màu âm sẽ khác. Không có voice nào bị thay bằng voice chức năng khác.

## 4. Số đo trên fixture (R05, fixture SFF2, nguồn gốc dự án)

Từ `render-report.json` (không commit; bản tóm tắt nằm trong evidence). Section ánh xạ: Verse→Main A, Chorus→Main B, Turn A→Fill A, Turn B→Fill B.

| Track | Voice nguồn | Core chọn | Âm vực nguồn | Velocity min/trung vị/max | Gate ms | Mix (dB / pan) | Key trống |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0:2 | ElectricBass Cool! `0/114/33` | `bass` | 36–47 | 76 / 85,5 / 91 | 163 / 194 / 260 | −3,19 / 0 | — |
| 0:9 | Dance Kit `127/0/27` | `dance` | 17–42 | 54 / 67,5 / 77 | 31 / 42 / 42 | −3,19 / 0 | 17→scratch-a; 32→dance-snare; 42→dance-closed |
| 0:10 | Standard Kit 1 `127/0/0` | `standard` | 36–46 | 62 / 87,5 / 108 | 31 / 47 / 145 | −2,67 / 0 | 36→kick; 40→snare; 42→hi-hat-closed; 46→hi-hat-open |
| 0:11 | ElectricBass Cool! | `bass` | 36–43 | 74 / 84,5 / 96 | 125 / 176 / 330 | −3,19 / 0 | — |
| 0:12 | SlideSolid Cool! `0/110/27` | `guitar` | 60–67 | 79 / 84,5 / 95 | 115 / 174 / 201 | −2,67 / −0,27 | — |
| 0:13 | GrandPiano Live! `0/113/0` | `piano` | 48–67 | 75 / 75 / 75 | 319 | −3,19 / 0 | — |
| 0:14 | CurvedBars Cool! `0/121/16` | `organ` | 55–60 | 70 / 73 / 76 | 432 / 534 / 637 | −4,12 / 0 | — |
| 0:15 | SlideSolid Cool! | `guitar` | 64–72 | 69 / 75 / 82 | 105 / 137 / 168 | −3,19 / +0,30 | — |

Tất cả track dùng articulation `natural`; Dance Kit còn có `vinyl`. CC7, CC10, CC11 có trong dữ liệu.

### Âm vực sau khi CASM đổi hợp âm — vượt âm vực voice

Với năm vòng hòa âm A–E, **engine từ chối phát nếu không tick "Ngoài âm vực · cho nội suy mẫu"** (đúng luật hiện có). Công cụ render tự bật cho các track bị vượt và ghi lại rõ ràng.

| Track | Core | Âm vực cho phép | Cao nhất sau CASM | Vượt | Số kết xuất bị ảnh hưởng (trong 18) |
| --- | --- | --- | --- | --- | --- |
| 0:2 Bass | `bass` | 33–51 | 52 (E3) | +1 bán cung | 14 |
| 0:15 Gtr Two | `guitar` | 52–74 | 81 (A5) | +7 bán cung | 8 |
| 0:12 Gtr One | `guitar` | 52–74 | 76 (E5) | +2 bán cung | 4 |

Vượt âm vực phụ thuộc vòng: A chỉ chạm bass (+1); B thêm guitar 0:15 tới 76; C chạm 0:12 tới 76 và 0:15 tới 81; D bass 42–52 và guitar 0:15 tới 79; E chỉ guitar, tới 76. Không có trường hợp xuống dưới âm vực. Các nốt đó được nội suy từ mẫu gần nhất, nên **cần nghe** (file `progressions/B_*.wav`, `C_*.wav` cho guitar; `main-a.wav` cho bass).

### Cân bằng và mức

- Peak −5,85…−8,91 dBFS, RMS khoảng −26,5…−29 dB (master mặc định −9 dB, còn khoảng 8 dB headroom). Không có mẫu ≥ 0,999, không clip.
- Peak stem Main A: guitar 0:12 −8,4 dB; guitar 0:15 −10,7; standard kit −15,8; bass −20,1/−19,8; dance −24,4; piano −22,6; organ −22,6. Guitar nổi hơn bass khoảng 12 dB. Cần nghe xem cân bằng này có hợp ý không.
- Bass và guitar có gain mix −3,19/−2,67 dB; chỉ guitar có pan (−0,27/+0,30). Các track khác ở giữa.

### Toàn vẹn phát

- Mọi voice được lên lịch đều được khởi chạy (ví dụ Main A 124/124, Main B 128/128, Fill A 34/34, Fill B 35/35, chuỗi 445/445). Không có nốt rớt, không cắt release.
- Tổng stem bằng Full Mix (sai số ≤ 1e-7).
- Đuôi âm −180 dB, nhưng do thêm 2,3 s đệm, kiểm chứng "không kẹt nốt" **yếu**.

### Biên section

Ở 120 ms trước mỗi chỗ nối section, RMS −41…−47 dB so với khoảng −21 dB sau, tức rớt ≈ 25 dB. Nốt cuối trước chỗ nối là cú đánh Dance Kit nhỏ (ví dụ Main A: hit bắt đầu tick 15246/15360). Đây là đặc tính mẫu fixture, không phải lỗi engine. Bước nhảy mẫu lớn nhất tại chỗ nối 0,0028–0,0146, nhỏ hơn mức điển hình 0,094, nên không có tiếng lách tách.

## 5. Điều R05 chưa chứng minh

- Chưa có kết quả trên file tham chiếu thật.
- Số đo kỹ thuật không nói gì về chất lượng âm nhạc: groove, nhấn, cân bằng cảm nhận, màu âm Core so với voice gốc.
- Các nốt vượt âm vực chỉ được nội suy; chưa biết chúng nghe chấp nhận được không.
