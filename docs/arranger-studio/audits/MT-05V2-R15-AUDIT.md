# MT-05V2.R15 — Audit: mở rộng Core Sound Library

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ `51792b5` (R14). Đã `git fetch` ngay trước khi commit; nhánh GitHub chưa có commit nào khác của Codex.
- **Không đổi:** production V42, `main`, Modules 1–4, Piano Academy, auth/DB/shared/router/hosting/build/deploy, `package.json`, UI. Hai manifest 03D (`sampled.json`, `synthesized.json`) **không sửa một byte**; 24 preset và 401 sample vẫn nguyên và có test.
- **Không làm:** merge, deploy, PR, AI Style Generator, nghe thử bằng tai (xem mục 9).

## 1. Kết quả

| | Trước | Sau |
|---|---|---|
| Preset | 24 | **126** (24 gốc + 87 thu âm thật + 15 tổng hợp của dự án) |
| Sample | 401 | 401 + 1808 MP3 + 167 FLAC = 2376 tệp |
| Tải một preset lớn nhất | 2,9 MB (`guitar` gốc) | không đổi; preset mới lớn nhất 1,35 MB (Steinway). Bộ nhớ giải mã lớn nhất: Osiris 34,6 MB (gốc lớn nhất: trumpet 31,5 MB) |
| Nhóm âm sắc | 12 họ thô | 18 nhóm có metadata + họ thô giữ nguyên |
| Ride / Ride Bell / Side Stick / Clap / Latin | 1 kit có Ride không có | có trong kit mới (mục 3) |

Số lượng **126** nằm đúng ở mốc trên của khoảng 90–126. Ban đầu đã dựng 138 preset; 12 preset yếu nhất hoặc trùng chức năng bị bỏ khỏi manifest (`dark-black-ghost-bass`, `sneaky-upright-mute`, `baby-blue-bass`, `black-bridge-guitar`, `scary-piano`, `renaissance-organ-4`, `hohner-special20-harmonica`, `saxello-vibrato`, `cyborg-zinc-strings`, `trumpet-straight-mute`, `bigcat-cello-pizz`, `vibraphone-soft`) để không vượt mục tiêu và vì chất lượng.

### Theo nhóm (preset mới / tổng gồm preset gốc cùng nhóm)

| Nhóm | Mới | Tổng | Ghi chú |
|---|---|---|---|
| drum-kit | 7 | 10 | 3 kit gốc: standard, dance, rock-kit |
| percussion | 4 | 6 | gồm 2 bộ gốc |
| acoustic-piano | 4 | 6 | |
| electric-piano | 7 | 9 | CP80, Pianet, Wurlitzer, FM, Clavisynth, 2 harpsichord |
| organ | 5 | 7 | 3 organ + 2 pipe organ + harmonica |
| nylon-guitar | 2 | 3 | **dưới mục tiêu 5** (mục 5) |
| steel-guitar | 3 | 4 | gồm banjo và strumstick |
| electric-guitar-clean | 4 | 6 | |
| overdrive-lead | 4 | 4 | **toàn bộ do dự án tổng hợp** (mục 5) |
| bass | 11 | 13 | |
| strings | 10 | 11 | |
| brass | 9 | 11 | |
| saxophone | 3 | 4 | |
| accordion | 2 | 2 | **do dự án tổng hợp, không có mẫu thật** (mục 5) |
| woodwind | 9 | 10 | |
| synth-lead | 5 | 6 | tổng hợp |
| synth-pad | 5 | 6 | tổng hợp |
| chromatic-percussion | 8 | 8 | marimba, vibraphone, xylophone, glockenspiel, chuông ống, chime, kalimba, steel drum |

## 2. Nguồn và giấy phép (đã đọc tệp LICENSE ở đúng commit được ghim)

Mọi nguồn được ghim theo commit; manifest ghi credit, URL, revision, license, URL giấy phép, và với từng tệp: đường dẫn gốc, git blob, SHA-256 đầu vào và đầu ra, các phép biến đổi.

| Giấy phép | Nguồn dùng |
|---|---|
| CC0-1.0 | Karoryfer (Unruly Drums, Ergo/Fashion/Swag/Growly/Pasta/Big Little/Sneaky/Meat bass, Emily, Black and Green guitars, Shinyguitar, String Cyborgs, War Tuba, Weresax, Bear Sax, Squidpipes, Cowsynth, bigcat cello), Virtuosity Drums, Osiris Piano, Body Percussion, Ganjo, VCSL, VSCO-2-CE |
| CC-BY-4.0 | DRSKit và MuldjordKit (DrumGizmo) — cần ghi công |
| CC-BY-3.0 | Greg Sullivan E-Pianos (CP80, Pianet T, Wurlitzer EP200) — tác giả yêu cầu ghi công |
| Unlicense | jSteelDrum |
| Project-generated | 15 preset tổng hợp (`prepare-expansion-synth.py`) |

**Loại vì không xác minh được quyền phân phối của dữ liệu gốc** (không dùng để chạy chỉ tiêu): SplendidGrandPiano (repo không có tệp giấy phép), Headroom Piano (quyền gắn với điều kiện giữ tên), MTG Solo Sax và Ixox Flute (mẫu gốc từ nguồn thứ ba, chưa kiểm được), Naked Drums (quyền gốc của Wilkinson Audio không rõ), dim-cabasa; các kho giấy phép CC-BY-SA hoặc "Other" (Sonatina, SamsSonor…) không dùng.

**Lưu ý CC-BY:** 3 nguồn (DRS, Muldjord, Greg) yêu cầu ghi công. Credit đã nằm trong manifest và catalog (`sourceDetails`), nhưng **trang "Giấy phép/ghi công" hiển thị cho người dùng cuối chưa tồn tại** — việc này ngoài phạm vi R15 (UI) và cần làm trước khi phát hành.

## 3. Trống và bộ gõ

7 kit mới, mỗi kit có kick, snare (2 lớp), hi-hat đóng/mở, crash (và nhiều kit có tom, ride, side-stick…): Unruly Sticks / Brushes / Piccolo (mỗi kit một kick và một snare khác nhau, CC0), Virtuosity Jazz (có ride, ride bell, splash), DRS Rock, Muldjord Hard (có china), Orchestral/Marching (VCSL). Bốn bộ bộ gõ: Latin metals (agogo, cowbell, triangle, vibraslap, bell tree, sleigh bell), Shakers & rubs, Cajon & claps, Body percussion. Tên hit đều là tên chuẩn (có test).

Hai kit mới chia nhau 2 sample nguồn (Unruly Sticks và Piccolo dùng chung hi-hat/crash). Test giới hạn mức chia sẻ giữa hai preset ≤ 25% sample nguồn của preset nhỏ hơn; không preset nào lặp sample của 24 preset gốc.

## 4. Metadata và tích hợp

* Mỗi preset có `group, gmPrograms, role, character, keyRange|drumKeys, origin, sources[]` (xem [tài liệu](../sound-library-r15.md)). Bảng metadata cho 24 preset gốc nằm trong `core-sound-library.ts` (manifest 03D giữ nguyên).
* Mixer, Style Manager, Studio và Lab dùng chung `createCoreSoundPack`; không đổi kiến trúc. Lab dev (`style-import-lab/vite.config.ts`) được nạp thêm hai manifest để phục vụ sample mới (một dòng).
* Calibration: `instrumentCalibration` giữ nguyên 24 dòng đo bằng engine (R05A); `instrument-calibration-r15.ts` thêm 102 dòng **ước lượng cấp sample** (độ ồn 400 ms lớn nhất, trừ 2,9 dB — độ lệch trung vị so với số đo engine của 24 preset gốc, độ lệch chuẩn 3,4 dB). Đây là điểm xuất phát cho Basic Mix, chưa phải số đo engine.

## 5. Chỗ chưa đạt và lý do (trung thực)

1. **Accordion — không có nguồn mẫu thật có giấy phép xác minh được.** VCSL chỉ có harmonica. Hai preset accordion/musette là **mô hình tổng hợp** của dự án, ghi rõ `origin: synthesized`.
2. **Guitar overdrive/distortion/power lead — không tìm được nguồn mẫu high-gain xác minh được.** 4 preset trong nhóm này là tổng hợp (Karplus-Strong + méo) hoặc `ironface-dist-lead` (Karoryfer, CC0, lead méo).
3. **Nylon guitar chỉ có 2 preset mới** (folk-harp, dan-tranh — cả hai là đàn dây gảy dây ruột, không phải guitar nylon). Thiếu nguồn guitar nylon mới xác minh được ngoài preset gốc. Nhóm **chưa đạt** mục tiêu 5–7.
4. **Steel guitar**: Shinyguitar, banjo (Ganjo), strumstick — đa dạng nhưng chỉ Shiny là guitar steel đúng nghĩa.
5. **Sample giữ nốt là độ dài cố định 3–5 s (không loop)** vì sample thu âm không có điểm loop; chỉ preset tổng hợp (FLAC) có loop. Nốt giữ lâu hơn độ dài mẫu sẽ tắt dần.
6. Bass có 11 preset mới (nhiều hơn 5–7) vì nguồn Karoryfer dồi dào; không bị cắt thêm.

## 6. QA kỹ thuật

* **Cao độ:** `expansion_build.py` hiệu chỉnh gốc từng sample (tìm ±7 bán cung, dịch nguyên bán cung nếu ≥50% mẫu đồng thuận, tìm tinh ±1,5 bán cung → `detune` cent). Kiểm độc lập bằng tổng hài (HPS): đa số preset lệch trung vị ≤ 10 cent. **Chưa xác minh được:** `bear-baritone-sax` (lệch tản mạn, sax baritone kêu gằn; gốc lấy từ SFZ), `tubular-bells` (chuông có phổ không hài hòa, không có cao độ đơn trị), một số mẫu `war-tuba-solo` và `cyborg-blackheart-strings`, và mẫu "unverified" của `osiris-grand`/`steinway-b-grand`. Chúng dùng gốc từ SFZ gốc và không bị loại, nhưng cần nghe.
* **Độ ồn/peak:** mọi sample giải mã ≤ −0,8 dBFS theo `ffmpeg astats` (peak theo kênh). Công cụ `expansion_check.py` đọc cao hơn khoảng 3 dB ở tệp stereo; hai piano (Steinway, Osiris) ban đầu stereo bị đo peak sai (đo mono) nên bị **clip +5 dB**; lỗi đã sửa ở `measure()` và hai piano được dựng lại ở mono, 4 s (giảm bộ nhớ giải mã từ 84/78 MB xuống 34,6/31,4 MB, ngang preset gốc lớn nhất 31,5 MB).
* **Chromium, toàn bộ 126 preset** (`check-core-sound.mjs`): nạp được, render audition có tiếng (peak 0,03–0,34, không clip), cache dùng lại, sustain và note-off đúng, vòng lặp scheduler đúng. `live24` (nút nghe thử trong Lab) **126/126**.
* **Phổ rộng trong từng preset:** độ chênh RMS giữa các sample của một preset còn lớn ở vài preset (Yamaha upright, marimba, green twang, strumstick: 24–44 dB) vì độ dài mẫu cố định khác nhau theo âm vực — số liệu ở `qa-sampled.json` (không trong Git).

## 7. Mapping theo chức năng, và chính sách sau R14

* `defaultInstrument` chấm điểm theo chương trình GM (1000) > họ GM (200) > họ cũ (100); hòa → giữ thứ tự gói, nên các mặc định gốc không đổi (test). Chương trình 25 → `steel-guitar`, 24 → `nylon-guitar`, 60 → kèn Pháp, 38 → `synth-bass`, 52 → `choir-pad`, 21 → accordion, 12 → nhóm chromatic.
* Kit trống chọn theo `functionalCoverage` (trọng số chức năng của từng hit), không theo tỉ lệ nốt thô.
* Quyết định owner sau R14: (1) ngưỡng 70% chỉ cảnh báo, track chỉ bị chặn khi không nốt nào phát được; (2) phím phụ tự xử lý nếu có âm tương thích; (3) bỏ mọi thay thế khác chức năng (ride→hi-hat, ride-bell→cowbell/tambourine, side-stick→snare, clap→snare); (4) tự chọn kit, không cần Admin xác nhận.
* **Giới hạn:** engine chỉ gán **một instrument cho mỗi track trống**. Nếu một phím phụ chỉ có trong kit khác thì không thể dùng cả hai kit trên cùng track; kit được chọn là kit mang nhiều chức năng nhất. Muốn "kit chính + bộ gõ phụ" cần đổi engine/mô hình — ngoài phạm vi R15.
* **Đo trên hồ sơ tổng hợp 15 track trống của R14** (không phải 8 file thật, chưa có): nốt phát được 80,9% (thư viện 24 preset, chính sách mới) → **83,7%** (126 preset); độ phủ theo chức năng trung bình 0,881 → 0,918. Con số thấp hơn 87% của R14 vì R14 phát ride bằng hi-hat — điều owner đã bác. Kit được chọn: standard, rock-kit → standard, unruly-sticks, rock-kit, orchestral-kit.

## 8. Kỳ vọng cũ mã hóa thiết kế cũ (đã sửa, nêu rõ — không sửa chỉ để PASS)

| Test | Kỳ vọng cũ | Lý do đổi |
|---|---|---|
| `drum-key-map.test.ts` (2 test) | phím 37 → snare ×0,6; ride → hi-hat đóng | owner bác (quyết định 3); nay `skipped`, và kit jazz có ride thật |
| `style-coverage.test.ts` (3 test) | track dưới 70% bị chặn; phím 37 phát như snare nhỏ | owner quyết định 1 và 3; nay chỉ cảnh báo |
| `sff-style.test.ts` | compile ném lỗi "MIDI 127 chưa có drum mapping" | cùng quyết định 1; nay là cảnh báo |
| `style-coverage.test.ts` (2 test), `auto-style.test.ts` | "Choir (chương trình 52) không có trong thư viện", bass chương trình 38 → `bass` | thư viện nay có Choir; chương trình 38 là Synth Bass nên `synth-bass` đúng chức năng hơn. Đổi sang chương trình 125 (Sound FX, vẫn không có) |

`basic-mix.test.ts` (`toHaveLength(24)`) **không phải sửa** vì 24 dòng R05A được giữ và 102 dòng mới nằm ở mảng riêng.

## 9. Điều chưa làm được / rủi ro

* **Chưa nghe bằng tai.** Mọi kết luận về chất lượng là số đo (cao độ, độ ồn, clip, kiểm thử browser). Chất lượng âm nhạc, độ sống động của kit, độ khớp giữa các lớp velocity cần owner/biên tập viên nghe.
* **Kích thước bundle Worker:** `dist/server/index.js` hiện 13,0 MB (gzip 4,85 MB) vì manifest mở rộng (1,9 MB JSON, phần lớn là provenance từng sample) được gộp vào bundle server. Máy chủ staging của Codex cần kiểm tra giới hạn Worker; nếu cần, có thể loại `sourceUrl`/`transforms` khỏi bản chạy (suy ra được từ revision và đường dẫn gốc).
* `tools/package-sff-lab-preview.py` (gói preview Lab công khai R03D) vẫn chỉ đóng gói 24 preset. Không đổi vì ngoài yêu cầu.
* Gói tài nguyên phải được đưa lên máy chủ sample (R2/nơi hiện đang chứa 401 mẫu) trước khi staging dùng preset mới; xem mục 10.

## 10. Gói giao hàng (ngoài Git)

`$SP/deliver/r15-core-sound-assets.tar` (57 MB): `r15-assets/` 1975 tệp (1808 MP3 + 167 FLAC) và `r15-SHA256SUMS.txt`. SHA-256 của tar: `50ca5bf646bfa228ea04352e84e2e1f1a90fcc147d84f6b00e45fa8bfe4ec310`. Mỗi tệp khớp `sha256` trong manifest (đã kiểm bằng script và bằng việc Lab từ chối tệp sai checksum).

## 11. Kiểm thử

Lần chạy đầu: **tất cả đạt, không phải chạy lại** — tsc; Arranger Vitest **445 đạt + 1 bỏ qua** (R14: 432+1; thêm 13 test R15); toàn bộ Vitest **2042 + 1 bỏ qua** (R14: 2029+1); Python 12; `build:static`, `build:sites`, build Lab, test:sites 5; Chromium: config-restore, Style Manager 32, Core Sound 126 preset, Audition Lab 7, isolation, live24 126/126, R05A, Style Server 23, recovery 14, R06 26, R06B 27, R07 30, R08 10, R09 12, R10 12, R11 8, R12 10, R13 17.

Test mới (`sound-library-r15.test.ts`, 13): 24 preset gốc giữ thứ tự và 401 tệp; 126 id duy nhất; mọi nhóm yêu cầu có mặt; metadata đầy đủ; giấy phép thuộc danh sách cho phép, có credit và revision; không tái dùng sample của 24 preset gốc, mức chia sẻ nguồn giữa hai preset ≤ 25%; sample mã hóa không trùng; tên hit chuẩn; kit mới đủ xương sống và thư viện có ride/ride-bell/side-stick/clap/Latin; mapping chương trình → preset đúng chức năng; mặc định gốc không đổi; track ride chuyển sang kit có ride; calibration.

## 12. Cần owner quyết định

1. Có chấp nhận accordion và overdrive/distortion là **tổng hợp** (chưa có mẫu thật xác minh được), hay muốn tìm nguồn trả phí/tự thu?
2. Guitar nylon: bổ sung nguồn nào? (không có nguồn mở đủ chất lượng đã xác minh được)
3. Có làm trang ghi công CC-BY cho người dùng cuối trước khi phát hành không?
4. Khi nào nghe thử các kit/preset mới để quyết định giữ hay bỏ từng preset.
