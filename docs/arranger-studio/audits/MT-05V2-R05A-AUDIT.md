# MT-05V2.R05A — Audit: Instrument Gain & Style Mixer Calibration

Nhánh `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R05 `61179360e259db351b6847baff44f3c0c2435cbc`.
Checkpoint mã nguồn R05A: `5bb93424f77fcec2e61023df97348dfa3e5b503f` (công cụ đo, ba hồ sơ Style Mixer, test, bằng chứng tổng hợp). Commit chứa Audit này và `PROJECT_STATUS.md` nằm ngay sau, ghi ở cuối §12.
Production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`, `main`, Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID âm sắc), Arranger Engine, pattern, CASM, Harmony Engine, Authentication, Authorization, Admin Dashboard, hosting, D1/Worker: **không đổi**. Không merge, không deploy, không tạo PR, không migration production, không bắt đầu R06.

## 1. Kết luận ngắn

- **Chất lượng âm nhạc và lựa chọn phương án mixing: CHƯA ĐÁNH GIÁ. Không ghi PASS.** Chỉ chủ dự án nghe và chọn A, B hoặc C. Mọi số đo ở đây là số đo kỹ thuật.
- **Nguyên nhân gốc của “guitar to hơn bass khoảng 10 dB” nằm ở tầng Instrument Gain, không phải ở pattern hay hòa âm.** Với cùng velocity và mixer 0 dB, mẫu Core của `guitar` lớn hơn `bass` **11,4 dB** (−10,4 so với −21,7 LUFS ở velocity 90) và lớn hơn piano/bộ trống khoảng 13 dB. Sáu âm sắc FunkPopRock **không có Instrument Gain nào** (manifest không khai `gainDb`); mức Style Mixer mặc định lại suy ra từ CC7×CC11 của Yamaha, vốn giả định cân bằng giọng Yamaha chứ không phải mẫu Core. Trong bản R05 (A) stem guitar 0:12 cao hơn Standard Kit **+13,3 dB**, bass **+1,1 dB**, nghĩa là guitar hơn bass **12,2 dB**.
- **Ba tầng được tách bạch trong mã và kiểm chứng bằng test**: Instrument Gain (manifest, theo mẫu) → Style Mixer (`defaultMix` + `mixer` lưu cùng Style/Revision) → User Mixer (tùy chọn phát, không ghi ngược vào Style). Không có chỗ nào nhân đôi hoặc bỏ sót gain trong đường đi (§6). Chưa có tầng Instrument Gain cho sáu âm sắc này là **lỗ hổng thiết kế**, không phải lỗi nhân đôi.
- **Ba phương án có sẵn để nghe**, cân bằng độ lớn tổng (K-weighted, gated) trong ±0,02 LU so với A trên vòng hòa âm A (−24,42 / −24,41 / −24,40 LUFS), master giữ −9 dB cho cả ba: A = bản R05 nguyên trạng (khớp bản kết xuất R05 đến 1 LSB), B = Balanced, C = Groove-focused. Bản nào lớn hơn **không** có nghĩa là hay hơn; trang nghe có chế độ nghe mù.
- **Không đổi pattern, CASM, Harmony Engine, mẫu âm thanh, Core Sound Library.** Mọi event giữ nguyên (dấu vân tay event bằng nhau giữa A/B/C trong cả 5 kịch bản; số voice bắt đầu = số voice lên lịch, ví dụ 1583/1583).
- **Không áp dụng thay đổi Instrument Gain toàn cục.** Đề xuất kèm phân tích ảnh hưởng ở §10; cần chủ dự án duyệt trước khi áp.
- **Hạ tầng dùng chung: không chạm.** Chỉ Module 5, tài liệu, `CLAUDE.md`, `PROJECT_STATUS.md`. Một tiện ích test (`style-library/test-support.ts`) được mở rộng thêm tùy chọn `mixer`, mặc định không đổi.

## 2. Kết quả kiểm thử

Lượt đầu và retry ghi riêng. Nhật ký thô nằm trong gói bàn giao (ngoài working tree); số liệu tổng hợp ở `docs/arranger-studio/audits/evidence/r05a/`.

| Hạng mục | Baseline R05 | **R05A lượt đầu** | **Retry** |
| --- | --- | --- | --- |
| TypeScript `tsc --noEmit -p tsconfig.json` | PASS | **PASS** | không cần |
| Build `pnpm build:static` | PASS | **PASS** | không cần |
| Build `pnpm build:sites` | PASS | **PASS** | không cần |
| Build Lab (Style Import Lab) | PASS | **PASS** | không cần |
| Arranger Studio (Vitest) | 290/290 | **306/306** (27 file) | không cần |
| Python (4 file `test_*.py`) | 12/12 | **12/12** | không cần |
| Full regression (`vitest run`) | 1882/1882, 166 file | **1897/1898, 169 file: 1 FAIL** (`piano-academy/piano-reading-lesson.test.tsx`, xem dưới) | **1898/1898, 169 file** |
| Sites smoke (`pnpm test:sites`) | 5/5 | **5/5** | không cần |
| Chromium config-restore | 12/12 | **12/12** | không cần |
| Chromium Style Manager | 32/32 | **32/32** | không cần |
| Chromium 24 preset (`live24.cjs`) | 24/24 | **24/24** | không cần |
| Chromium Core Sound (`check-core-sound.mjs`) | exit 0 | **exit 0** | không cần |
| Chromium Audition Lab | 7/7 | **7/7** | không cần |
| Chromium cô lập IndexedDB | PASS | **PASS** | không cần |
| Hai trình duyệt Worker + D1 | 23/23 | **23/23** | không cần |
| Sao lưu/khôi phục D1 | 14/14 | **14/14** | không cần |
| **Mới:** Chromium R05A (`check-r05a-mix.mjs`) | — | **PASS** (6 lần nạp hồ sơ, 3 kiểm tra trang nghe) | không cần |

**Về lỗi duy nhất ở lượt đầu.** `piano-reading-lesson.test.tsx > saves page 11 …` không tìm thấy chữ “Đã học xong trang này.” trong lần chạy toàn bộ. Tôi **không** sửa mã Piano Academy và không có thay đổi nào trong `client/src/modules/piano-academy` (`git status` sạch ở đó). Chạy riêng file đó: 16/16 đạt. Chạy lại toàn bộ: 1898/1898 đạt. Đây là test phụ thuộc thời gian (chạy lần đầu khi nhiều file jsdom cùng chạy) và tôi xếp nó là **flaky đã thấy**, không phải lỗi do R05A, nhưng tôi chưa tìm nguyên nhân gốc và không khẳng định nó đã được sửa. Nếu chủ dự án muốn, đây là một việc riêng ngoài phạm vi Module 5.

Số test mới: +16 (loudness 5, mixer-tiers 5, mix-profiles 6). Không test cũ nào bị sửa hay bỏ.

## 3. Đối chiếu yêu cầu R05A

| Yêu cầu | Trạng thái | Chỗ xem |
| --- | --- | --- |
| §3 Ba tầng không gộp thành một Volume | Có: mã đã tách sẵn; có test và mô tả | §4, §8 |
| §4 Instrument Gain Audit toàn Core | Có: 24 âm sắc đo thật (peak, LUFS, transient, sustain, velocity, layer, key trống) | §5 |
| Kiểm cả đường đi gain, tìm gain bị bỏ sót/nhân đôi | Có | §6 |
| §5 Cân FunkPopRock theo vai trò trên file .prs thật, giữ nguyên event | Có (B, C); A nguyên trạng | §7 |
| Guitar ≈ 10 dB trên bass: kiểm tra | Có: 12,2 dB ở bản A | §7 |
| §6 Style Mixer lưu cùng Style và Revision; mở lại tái tạo đúng; User Mixer không ghi đè mặc định | Có: 5 test + kiểm tra Chromium khứ hồi | §8 |
| §7 A/B/C, cân độ lớn, bảng mixer dB và Volume | Có: trang HTML + 15 WAV | §7, gói bàn giao |
| §8 Không đổi pattern/CASM/Harmony/mẫu; không auto EQ/compressor/limiter/reverb; không hạ tầng mới | Giữ nguyên | §9 |
| Đổi Instrument Gain mặc định của Core cần duyệt | **Không áp dụng**; chỉ đề xuất | §10 |
| §9 Audit, PROJECT_STATUS, checkpoint, gói ngoài cây | Có | §12 |

## 4. Ba tầng gain

| Tầng | Là gì | Nơi lưu / áp dụng | Trạng thái |
| --- | --- | --- | --- |
| **Instrument Gain** | Mức nền của một âm sắc: gain theo mẫu (`gainDb` trong manifest Core) và đường cong velocity | `sampled.json`/`synthesized.json`; `sampler.ts` (`level = (velocity/127)^1.1 × 10^(gainDb/20)`) | Chỉ 5 âm sắc có `gainDb` (viola-ensemble, flute, trumpet, tenor-sax, standard-percussion). **Sáu âm sắc FunkPopRock không có.** |
| **Style Mixer** | Cân bằng các track trong một Style: Volume, Pan, Mute, Solo, Master | `track.defaultMix` + `mixer` của Style Document, mỗi Revision giữ bộ riêng; cấu hình Style (`tracks.<id>.mix`, `masterGainDb`) | Có sẵn; R05A hiệu chỉnh giá trị |
| **User Mixer** | Chỉnh của người dùng khi nghe | tùy chọn phát (`options.mixer`), `mixForTrack()` | Không ghi ngược vào Style/Library |

Ghi chú thiết kế (không sửa): mục `settings.tracks[id]` **thay hẳn** `TrackMix` của track (ghi đè tuyệt đối, không phải điều chỉnh tương đối). Nghĩa là một User Mixer chỉ muốn “bass +2 dB” phải mang theo cả gain Style hiện hành. Đó là hành vi đúng nhưng cần nhớ khi thiết kế giao diện cho Member sau này; nếu muốn, có thể thêm trường trim tương đối, việc đó thuộc vòng sau.

## 5. Instrument Gain Audit

**Phương pháp.** Chạy bằng Chromium qua đúng `Sampler` của sản phẩm với track 0 dB, pan 0, master 0 dB (tức chỉ có mẫu → velocity → Instrument Gain). Mỗi âm sắc: 3 cao độ × velocity 16, 40, 64, 90, 110, 127; nốt 1 s, kết xuất 4 s; cặp velocity quanh mọi ranh giới layer; mọi key trống ở velocity 16…127 và nhiều lần lấy mẫu round-robin. Độ lớn đo bằng ITU-R BS.1770 (K-weighting, khối 400 ms; thang LUFS dùng **tương đối**), kèm peak thật, crest, thời gian đến đỉnh, sustain, release. Bộ lọc K-weighting được kiểm bằng test với hệ số 48 kHz đã công bố và sin 997 Hz (−3,01 LUFS mono, 0,0 LUFS stereo). Với tiếng gõ ngắn LUFS khối 400 ms **thấp hơn** nốt kéo dài cùng peak, nên với trống phải đọc thêm cột peak. Dữ liệu thô: `docs/arranger-studio/audits/evidence/r05a/instrument-gain.json`.

### 5.1 Toàn bộ 24 âm sắc (mixer 0 dB, velocity 90, cao độ giữa)

| Âm sắc Core | Loại | Mẫu | gainDb manifest | LUFS@v90 | Peak@v90 (dBFS) | Crest (dB) | Sustain (dB) | Release (ms) | Dải velocity v16→v127 (dB) | Chênh theo âm vực (dB) |
|---|---|---|---|---|---|---|---|---|---|---|
| Clean Electric Guitar (`guitar`) | pitched | 12 | 0 | -10.35 | -3.29 | 10.75 | -0.78 | 40 | 18.15 | 4.18 |
| Warm Pad (`warm-pad`) | pitched | 14 | 0 | -11.08 | -6.01 | 19.07 | 22.95 | 580 | 22.07 | 1.95 |
| Drawbar Organ (`organ`) | pitched | 4 | 0 | -12.17 | -6.33 | 8.12 | 1.22 | 150 | 19.79 | 0.57 |
| Synth Lead (`synth-lead`) | pitched | 14 | 0 | -12.22 | -10.01 | 3.74 | -0.73 | 140 | 19.83 | 1.76 |
| Rock Organ (`rock-organ`) | pitched | 7 | 0 | -12.83 | -9.89 | 5.39 | -0.1 | 100 | 19.79 | 3.14 |
| Synth Brass (`synth-brass`) | pitched | 14 | 0 | -13.56 | -9.18 | 8.3 | -1.26 | 140 | 19.91 | 1.91 |
| DX Electric Piano (`dx-electric-piano`) | pitched | 14 | 0 | -13.61 | -9.97 | 6.57 | -1.62 | 190 | 19.87 | 2.85 |
| Rhodes Mark I (`rhodes`) | pitched | 42 | 0 | -15.17 | -6.36 | 8.53 | -3.49 | 150 | 15.79 | 3.68 |
| Nylon Guitar (`nylon-guitar`) | pitched | 18 | 0 | -16.33 | -6.41 | 9.37 | -15.17 | 80 | 19.79 | 4.92 |
| Bright Piano (Kawai) (`bright-piano`) | pitched | 18 | 0 | -17.28 | -5.21 | 13.83 | -23.37 | 110 | 17.87 | 5.85 |
| Tenor Saxophone (`tenor-sax`) | pitched | 24 | -2.6,-0.5,0.9,2.9,3.1,4,4.4,4.5,4.7,5.3,5.6,6.2,6.4,6.6,6.7,7.7,7.9,8,9,9.3,11.8 | -17.58 | -11.35 | 8.2 | 2.63 | 120 | 27.63 | 1.88 |
| Synth Bass (`synth-bass`) | pitched | 10 | 0 | -17.62 | -12.9 | 5.39 | -0.13 | 90 | 21.19 | 4.44 |
| Flute (`flute`) | pitched | 20 | -3.8,-1.4,0.6,0.9,1.3,1.5,1.8,2.4,2.5,2.7,4.6,9.1,9.8,10.2,12.4,12.7,16.2,21.3,24.3,24.4 | -17.84 | -13.15 | 8.8 | 5.28 | 140 | 26.33 | 1.74 |
| Trumpet (`trumpet`) | pitched | 26 | -5.7,-5,-4.2,-3.6,-3.2,-2.7,-2.2,-0.7,-0.5,-0.3,0.3,1.1,3,3.1,3.8,4.3,4.8,8.3,9.6,9.7,11.9,12.2,14,16.7,17,23.8 | -17.93 | -8.07 | 12.94 | 2.47 | 110 | 25.94 | 3 |
| Viola Ensemble (`viola-ensemble`) | pitched | 12 | -4,8 | -21.67 | -13.07 | 11.91 | 6.82 | 240 | 27.86 | 6.02 |
| Fingered Electric Bass (`bass`) | pitched | 20 | 0 | -21.73 | -8.04 | 16.01 | -5.33 | 80 | 28.59 | 1.41 |
| Dance Kit (`dance`) | drum | 6 | 0 | -23.17 | -7.56 | — | — | — | 19.79 | — |
| Grand Piano (`piano`) | pitched | 16 | 0 | -23.89 | -11.16 | 12.82 | -15.34 | 130 | 19.8 | 14.49 |
| Standard Kit (`standard`) | drum | 13 | 0 | -24.46 | -4.64 | — | — | — | 20.77 | — |
| Steel String Guitar (`steel-guitar`) | pitched | 33 | 0 | -25.09 | -13.36 | 13.08 | -9.88 | 100 | 23.42 | 9.89 |
| Rock Kit (`rock-kit`) | drum | 34 | 0 | -26.91 | -7.66 | — | — | — | 20.38 | — |
| Muted Electric Guitar (staccato) (`electric-muted`) | pitched | 14 | 0 | -32.11 | -11.38 | 23.1 | -59.39 | 0 | 19.79 | 8.63 |
| Latin Percussion (`latin-percussion`) | drum | 14 | 0 | -32.46 | -6.84 | — | — | — | 21.58 | — |
| Standard Percussion (`standard-percussion`) | drum | 10 | 0,2,3,9 | -38.21 | -22.52 | — | — | — | 22.84 | — |

Chênh toàn Core ở cùng velocity: khoảng 27 dB (Warm Pad −11,1 so với Standard Percussion −38,2). Các hàng trống không có cột crest/sustain.

### 5.2 Sáu âm sắc FunkPopRock

| Âm sắc | LUFS@v90 | Peak@v90 | Velocity v16→v127 | Layer velocity | Bước layer ngoài đường cong (dB) | Chênh âm vực @v90 (dB) |
| --- | --- | --- | --- | --- | --- | --- |
| Clean Electric Guitar | −10,35 | −3,29 | 18,2 dB | ranh 93 | −0,22 (92→93) | 4,2 (nốt 55: −8,3; 71: −12,5) |
| Drawbar Organ | −12,17 | −6,33 | 19,8 dB | — | — | 0,6 |
| Fingered Electric Bass | −21,73 | −8,04 | 28,6 dB | ranh 52, 71, 87 | **+5,03** (51→52), **+3,88** (70→71), **−1,41** (86→87) | 1,4 |
| Grand Piano | −23,89 | −11,16 | 19,8 dB | — | — | **14,5** (nốt 105: −35,8; 24: −21,3) |
| Standard Kit | −24,46 | −4,64 | 20,8 dB | 76, 83 | snare **+5,8** (75→76), kick **+3,05** (82→83) | chênh key 22,3 dB |
| Dance Kit | −23,17 | −7,56 | 19,8 dB | — | — | chênh key 19,1 dB |

Cách đọc: với âm sắc một layer, 19,8 dB giữa velocity 16 và 127 chỉ là đường cong `(v/127)^1,1`. Bass có 28,6 dB vì ba bước layer cộng thêm; layer *f* (velocity ≥ 87) lại **nhỏ hơn** layer *mf* ngay ranh giới 1,4 dB, nên một nốt velocity 87 nhỏ hơn nốt 86. Guitar có hai layer nhưng gần như liền mạch (−0,22 dB).

### 5.3 Thuộc tính transient/sustain (velocity 90, cao độ giữa)

| Âm sắc | Crest (dB) | Đến đỉnh (ms) | Sustain so với đỉnh (dB) | Release (ms) |
| --- | --- | --- | --- | --- |
| Guitar | 10,8 | — | −0,8 | 40 |
| Organ | 8,1 | 680 | +1,2 | 150 |
| Bass | 16,0 | — | −5,3 | 80 |
| Piano | 12,8 | 20 | −15,3 | 130 |

(Organ tăng chậm đến đỉnh 680 ms; vì vậy LUFS khối 400 ms của một nốt ngắn đánh giá thấp organ so với nốt dài; trong mix thật các nốt organ được giữ.)

### 5.4 Bộ trống (velocity 100)

**Standard Kit**

| Key | Mẫu | LUFS@v100 | Peak (dBFS) | Crest (dB) | Giảm 20 dB sau (ms) | Chênh giữa các lần lấy mẫu (dB) |
|---|---|---|---|---|---|---|
| kick | 2 | -23.01 | -4.8 | 17.06 | 90 | 0 |
| snare | 2 | -22.68 | -4.64 | 19.11 | 80 | 0 |
| hi-hat-closed | 2 | -41.98 | -24.83 | 21.8 | 70 | 0.61 |
| hi-hat-open | 1 | -22.33 | -13.41 | 13.95 | 490 | — |
| crash | 1 | -22.02 | -11.97 | 15.09 | 1190 | — |
| hi-hat-pedal | 1 | -44.29 | -26.82 | 21.23 | 80 | — |
| low-tom | 1 | -24.16 | -7.91 | 16.8 | 470 | — |
| mid-tom | 1 | -22.47 | -7.66 | 15.91 | 430 | — |
| tambourine | 2 | -40.37 | -26.99 | 18.49 | 120 | 0.9 |

**Dance Kit**

| Key | Mẫu | LUFS@v100 | Peak (dBFS) | Crest (dB) | Giảm 20 dB sau (ms) | Chênh giữa các lần lấy mẫu (dB) |
|---|---|---|---|---|---|---|
| scratch-a | 1 | -22.27 | -10.97 | 13.61 | 190 | — |
| scratch-b | 1 | -20.08 | -11.14 | 12.26 | 280 | — |
| @vinyl | 1 | -39.16 | -19.72 | 26.15 | 560 | — |
| dance-snare | 1 | -23.18 | -7.56 | 18.27 | 100 | — |
| dance-closed | 1 | -28.03 | -10.97 | 22.13 | 70 | — |
| dance-open | 1 | -21.74 | -9.88 | 17 | 360 | — |

Nhận xét: trong Standard Kit, hi-hat đóng, hi-hat pedal và tambourine nhỏ hơn snare/kick khoảng **18–22 dB** (LUFS) và khoảng **20–22 dB peak**; tambourine còn có đỉnh đến muộn (đỉnh trong cửa sổ onset −50,7 dBFS so với đỉnh toàn mẫu −27,0 dBFS), nghĩa là mẫu có đoạn đầu rất nhẹ trước tiếng đập chính. Đây là chênh lệch trong mẫu Core, **không** do Style Mixer; khi một Style dùng hi-hat nhiều, hi-hat sẽ lép trừ khi bù ở track (mà track Standard Kit chung một gain cho mọi key). Dance Kit: @vinyl nhỏ hơn dance-snare 16 dB và kéo dài 560 ms. Chênh giữa các lần lấy mẫu round-robin nhỏ (≤ 0,9 dB).

## 6. Phân tích gain staging (đường đi của gain)

Thứ tự thật trong mã (`sampler.ts`, `sound-bank.ts`, `model.ts`, `sff-style.ts`), đã đọc từng bước:

1. **Chọn mẫu theo velocity** (`bank.select`, layer `lowVelocity/highVelocity`).
2. **Đường cong velocity** `(velocity/127)^1,1`, cộng `gainDb` của chính mẫu (Instrument Gain).
3. **Envelope của voice.**
4. **Track bus** = `mixForTrack(settings, track)`: `settings.tracks[id]` nếu có (thay hẳn), nếu không thì `track.defaultMix`. Với Style nhập từ Yamaha, `defaultMix` do `staticMix()` đặt: `level = CC7×CC11/(127×127)`, `gainDb = 20·log10(level)` (sàn −60 dB), pan từ CC10. CC7/CC11 chỉ được dùng một lần; các thay đổi CC động giữa bài không được áp dụng.
5. **Panner** `StereoPannerNode` (equal-power): mẫu mono mất 3 dB mỗi kênh ở giữa, mẫu stereo giữ nguyên.
6. **Master** `masterGainDb` (thanh trượt Lab: −32…0 dB, mặc định −9; thanh Volume track: −60…+6 dB).

**Kết quả kiểm tra:**

- **Không phát hiện gain bị áp hai lần hoặc bị bỏ sót.** CC7×CC11 chỉ vào `defaultMix`; hồ sơ Style Mixer chỉ thay giá trị đó; master chỉ áp một lần ở bus cuối. Tổng stem trùng Full Mix (sai số ≈ 1e-7, tức bằng rounding 32-bit).
- **Velocity tác động hai lần**: chọn layer *và* đường cong. Đó là chủ ý nhưng làm “độ động” của bass (28,6 dB) lớn hơn guitar/organ (≈ 18–20 dB) ở cùng dải velocity, và tạo bước nhảy khi velocity vượt ranh layer (+5,0 dB ở 51→52, −1,4 dB ở 86→87 trên bass; snare +5,8 dB tại 75→76). Pattern Yamaha có velocity quanh những ranh này nên người nghe sẽ thấy “lúc to lúc nhỏ” không do nhạc. **Không sửa trong R05A** (đó là mẫu/manifest của Core).
- **Thiếu Instrument Gain cho sáu âm sắc.** Mức nền của guitar/organ cao hơn bass/piano/trống 10–14 dB mà không có bù. Mixer mặc định của Yamaha (guitar −12,5 dB, bass −4,5 dB, kit −6,5 dB) vì thế không cân bằng được trên mẫu Core.
- **Chuẩn hóa máy móc không đúng**: peak của trống (kick −4,8 dBFS) cao hơn nhiều so với LUFS khối 400 ms; guitar peak −3,3 dBFS. Đưa mọi mẫu về cùng peak/RMS sẽ làm hỏng cân bằng giữa trống và nhạc cụ giai điệu, nên không làm.
- **Master chỉ −32…0 dB**: không thể nâng; nên mọi phương án B/C (cần bass/kit trên 0 dB) được thực hiện bằng gain track, tối đa +5,2 dB, trong dải thanh trượt +6 dB; peak sau mix −6,8 dBFS.
- Mono/stereo: bass (20 mẫu), organ (4), dance (6) mono; piano (16), standard (13) stereo; guitar (10 stereo + 2 mono): nghĩa là bass/organ ở giữa mất 3 dB do pan law so với piano/trống ở cùng gain. Hiệu ứng này đã nằm trong số đo ở trên.

## 7. FunkPopRock: Style Mixer A / B / C

### 7.1 Bản A (R05 nguyên trạng): đo gain staging

Vòng hòa âm A, K-weighted gated, stem so với Standard Kit (Standard Kit = −39,4 LUFS stem): guitar 0:12 **+13,3**, guitar thứ hai 0:15 +9,7, organ 0:14 +7,0, Piano Bass 0:4 +2,0, bass 0:2 +1,1, bass 0:11 +1,1, Grand Piano 0:13 +0,7, Dance 0:9 −3,1. Guitar đang là nguồn năng lượng chính; bass và trống thấp hơn guitar thứ nhất 12–13 dB. Điều này khớp cảm nhận “nhạc cụ nền quá nổi, thiếu chiều sâu”.

### 7.2 Mục tiêu theo vai trò (dB so với Standard Kit, đo bằng stem)

| Vai trò | Track | B Balanced | C Groove-focused |
| --- | --- | --- | --- |
| Nền nhịp | 0:10 Standard Kit | 0 | 0 |
| Nền nhịp (percussion) | 0:9 Dance Kit | −4 | −3 |
| Bass | 0:2, 0:11 | −1 | +1 |
| Piano Bass | 0:4 | −5 | −3 |
| Hòa âm | 0:13 Piano | −6 | −10 |
| Guitar chính | 0:12 | −3 | −7 |
| Guitar phụ | 0:15 | −7 | −11 |
| Organ | 0:14 | −9 | −14 |
| Organ root (CASM thay thế, chỉ phát với vòng C) | 0:5 | −11 | −16 |

Bass và trống luôn lên trước; harmony/trang trí lùi, tập trung ở C. Hồ sơ B đặt guitar thấp hơn bass 2,2 dB; C thấp hơn 8,2 dB. Track CASM thay thế được chỉnh theo chức năng: 0:5 (organ root) là nền hòa âm thấp, nên nhỏ nhất.

Cách suy ra: `gain = gain Yamaha + (mục tiêu − mức stem đo được) + trim chung`. Trim chung (B +10,0 dB, C +9,8 dB) nhúng vào gain track để độ lớn tổng khớp A và master giữ −9 dB cho cả ba. Pan không đổi.

### 7.3 Bảng mixer thật (dB, Volume tuyến tính, CC7 tương đương)

Volume = 10^(dB/20) × 100%. “CC7*” là giá trị CC7 tương đương chỉ khi gain ≤ 0 dB (Yamaha CC7 không thể nâng); bass/trống ở B và C trên 0 dB, ghi “—”. Master −9 dB cho cả ba. Pan: 0:4 và 0:13 +0,16; 0:12 −0,5; 0:15 +0,51; còn lại 0.

| Track | Vai trò | Nguồn Yamaha | Âm sắc Core | Pan | A dB | A Volume | A CC7* | B dB | B Volume | B CC7* | C dB | C Volume | C CC7* |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0:2 | Bs b | ElectricBass Cool! | bass | +0.00 | -4.5 | 60% | 76 | 3.4 | 148% | — | 5.2 | 182% | — |
| 0:4 | Pf Bs | GrandPiano Live! | piano | +0.16 | -10.1 | 31% | 40 | -6.7 | 46% | 59 | -4.9 | 57% | 72 |
| 0:5 | Ogn Rt | CurvedBars Cool! | organ | +0.00 | -8.0 | 40% | 50 | -10.0 | 32% | 40 | -15.2 | 17% | 22 |
| 0:9 | Pc | Dance Kit | dance | +0.00 | -10.0 | 31% | 40 | -1.0 | 89% | 113 | -0.2 | 98% | 124 |
| 0:10 | Dr | Standard Kit 1 | standard | +0.00 | -6.5 | 47% | 60 | 3.5 | 150% | — | 3.3 | 146% | — |
| 0:11 | Bs a | ElectricBass Cool! | bass | +0.00 | -4.5 | 60% | 76 | 3.2 | 145% | — | 5.0 | 178% | — |
| 0:12 | 60Cl | SlideSolid Cool! | guitar | -0.50 | -12.5 | 24% | 30 | -19.0 | 11% | 14 | -23.2 | 7% | 9 |
| 0:13 | Pf | GrandPiano Live! | piano | +0.16 | -10.1 | 31% | 40 | -6.7 | 46% | 59 | -10.9 | 29% | 36 |
| 0:14 | Ogn | CurvedBars Cool! | organ | +0.00 | -8.0 | 40% | 50 | -14.1 | 20% | 25 | -19.3 | 11% | 14 |
| 0:15 | ClGt | SlideSolid Cool! | guitar | +0.51 | -16.0 | 16% | 20 | -22.8 | 7% | 9 | -27.0 | 4% | 6 |

### 7.4 Kết quả đo sau khi chỉnh (stem so với Standard Kit, dB)

| Track | Vai trò | A (vòng A) | B (vòng A) | C (vòng A) | Mục tiêu B | Mục tiêu C | A (vòng C) | B (vòng C) | C (vòng C) |
|---|---|---|---|---|---|---|---|---|---|
| 0:10 | Dr | 0.0 | 0.0 | 0.0 | +0 | +0 | 0.0 | 0.0 | 0.0 |
| 0:9 | Pc | -3.1 | -4.0 | -3.0 | -4 | -3 | -3.0 | -4.0 | -3.0 |
| 0:2 | Bs b | +1.1 | -1.0 | +1.0 | -1 | +1 | — | — | — |
| 0:11 | Bs a | +1.1 | -1.2 | +0.8 | -1 | +1 | +1.5 | -0.9 | +1.1 |
| 0:4 | Pf Bs | +2.0 | -4.6 | -2.6 | -5 | -3 | +1.2 | -5.5 | -3.5 |
| 0:13 | Pf | +0.7 | -5.9 | -9.9 | -6 | -10 | +0.4 | -6.2 | -10.2 |
| 0:12 | 60Cl | +13.3 | -3.2 | -7.2 | -3 | -7 | +13.6 | -2.9 | -6.9 |
| 0:15 | ClGt | +9.7 | -7.1 | -11.1 | -7 | -11 | +9.9 | -6.9 | -10.9 |
| 0:14 | Ogn | +7.0 | -9.0 | -14.0 | -9 | -14 | +7.1 | -9.0 | -14.0 |
| 0:5 | Ogn Rt | — | — | — | -11 | -16 | +1.0 | -11.0 | -16.0 |

Mọi stem nằm trong 0,5 dB so với mục tiêu (lệch lớn nhất ở Piano Bass 0:4: −5,5 so với −5 trong B và −3,5 so với −3 trong C ở vòng hòa âm C).

### 7.5 Cân độ lớn giữa ba phương án

Độ lớn so trên vòng hòa âm A (Main A → Fill A → Main B → Fill B): A −24,42, B −24,41, C −24,40 LUFS; offset master cần thêm = 0 dB cho B và C (đã nhúng vào gain track). Độ lớn từng bản nghe:

| Kịch bản | A LUFS | B LUFS | C LUFS | A peak | B peak | C peak | Voice (start/schedule) |
|---|---|---|---|---|---|---|---|
| Main A · main-a | -26.1 | -25.4 | -25.4 | -10.9 | -7.1 | -7.1 | 526/526 |
| Main B · main-b | -23.5 | -24.2 | -24.3 | -11.2 | -7.4 | -7.2 | 717/717 |
| Chuỗi Main A → Fill A → Main B → Fill B → Main A · sequence | -24.9 | -24.6 | -24.6 | -10.3 | -6.9 | -6.8 | 2109/2109 |
| Vòng hòa âm A · progression-a | -24.4 | -24.4 | -24.4 | -10.3 | -6.9 | -6.8 | 1583/1583 |
| Vòng hòa âm C · progression-c | -24.2 | -24.4 | -24.5 | -10.3 | -6.8 | -6.8 | 1587/1587 |

Hai điều cần biết khi nghe: (a) độ lớn từng đoạn **không** giống nhau giữa các phương án vì tỉ lệ năng lượng khác nhau: Main B lớn hơn Main A 2,6 LU ở A nhưng chỉ 1,2 LU ở B/C (guitar/organ vốn làm Main B nổi hơn đã bị kéo lùi); (b) peak của B/C (−6,8 đến −7,4 dBFS) cao hơn A (−10,3 đến −11,2) vì kit và bass được nâng; không có clip. So sánh công bằng nhất là vòng hòa âm A.

### 7.6 Kết xuất và trang nghe

15 WAV 44,1 kHz 16-bit stereo (3 phương án × 5 kịch bản: Main A, Main B, chuỗi Main A → Fill A → Main B → Fill B → Main A, vòng hòa âm A, vòng hòa âm C) và `index.html`: nút A/B/C đổi bản **giữ nguyên vị trí phát**, chỉ một bản phát tại một thời điểm, chế độ nghe mù (xáo thứ tự, ẩn tên, nút Tiết lộ), bảng mixer, bảng stem, bảng độ lớn. Kiểm Chromium: đã đạt. Bản A khớp bản kết xuất R05 (chênh tối đa 3,05e-5, tức 1 LSB) cho Main A, vòng A và vòng C. **Các WAV được dựng từ file Yamaha của chủ dự án, chỉ dùng nội bộ, không nằm trong Git.**

## 8. Style Mixer được lưu cùng Style và Revision (§6)

Bằng chứng ở hai mức:

- **Vitest `style-library/mixer-tiers.test.ts` (5 test, đạt):** mixer lưu đúng trong tài liệu Style (`mixer` và `track.defaultMix` khớp nhau); mở lại từ danh mục mới cho cùng mixer; mỗi Revision giữ mixer của nó (sửa Revision 2 không đổi Revision 1); `options.mixer` của người dùng chỉ đổi một lần phát và **không** đổi Style đã lưu; `mixForTrack` rơi về mặc định Style khi người dùng không đặt.
- **Chromium `tools/check-r05a-mix.mjs`:** nạp file .prs thật, nhập lần lượt hồ sơ B, C, A, C, B, A. Mỗi lần: thanh trượt Volume (0,1 dB) và Master khớp hồ sơ, xuất lại cấu hình khớp hồ sơ (gain, master, section, `allowOutOfRange`), và sau khi nhập A không còn dấu vết của B/C.

Hồ sơ nằm ở `docs/arranger-studio/mix-profiles/` (có README). Hồ sơ **không** tự trở thành mặc định Style Library; chủ dự án chọn phương án thì mới nạp vào Style và lưu thành Revision. `UserStyleLibrary` (Member) không có giao diện mixer nên chưa có chỗ nào để User Mixer ghi đè; `SavedStyleEditor` (Admin) sửa mixer và xuất bản Revision mới, giữ nguyên Revision cũ.

## 9. Lỗi, giới hạn, quyết định thiết kế

**Lỗi do chính R05A gây ra và đã sửa trong lúc làm:**
- Bộ lọc K-weighting dựng ban đầu lệch 0,21 dB ở 1 kHz so với hệ số 48 kHz đã công bố; đã khớp lại tham số và thêm test hiệu chuẩn (997 Hz = −3,01/0,0 LUFS).
- `measure-instrument-gain.mjs` báo lỗi và dừng ở `rock-kit` (một key không có mẫu ở một velocity); đã cho phép ghi nhận `gaps` thay vì dừng.
- `render-r05a-mix.mjs` lỗi `names` dùng trước khi khai báo ở bước dựng HTML (sau khi WAV đã xong); đã sửa và thêm `--page-only` để dựng lại trang mà không kết xuất lại.
- `mix-profiles.test.ts`: hai lần viết test so sánh sai (so gain giữa hai nhạc cụ khác nhau; đưa Piano Bass 0:4 vào nhóm “lùi” trong khi C có chủ đích nâng nó cùng bass). Sửa test cho đúng thiết kế; không động tới mã sản phẩm.

**Giới hạn thật:**
- G1 Độ lớn LUFS ở đây là thang tương đối của công cụ này, không dùng để so với chuẩn phát sóng. Cảm nhận độ lớn phụ thuộc loa/tai nghe và mức nghe; cần chủ dự án nghe.
- G2 B và C được dẫn từ stem của một vòng hòa âm; vòng khác (ví dụ C) lệch tối đa 0,5 dB so với mục tiêu, vì nốt và âm vực khác.
- G3 Hồ sơ B/C **phụ thuộc vào Instrument Gain hiện tại của Core**. Nếu sau này đổi Instrument Gain (§10) thì phải suy lại hồ sơ.
- G4 Hi-hat/tambourine yếu trong mẫu Core (§5.4) không thể bù riêng từng key bằng Style Mixer (một gain cho cả track trống).
- G5 Các nốt vượt âm vực của bốn track (`allowOutOfRange`) đã nêu ở R05; không đổi.
- G6 Các bước layer và đường cong velocity (§6) làm động lực không đều; không sửa vì là mẫu/manifest Core.
- G7 Một test Piano Academy flaky ở lượt đầu (§2).

**Quyết định thiết kế:**
- D1 Dẫn gain từ **số đo stem theo vai trò**, không chuẩn hóa mẫu.
- D2 Độ lớn tổng khớp bằng gain track (không đổi master), để ba phương án cùng master −9 và hồ sơ khép kín.
- D3 Công cụ đo/kết xuất nằm trong `tools/` (không vào bundle sản phẩm); `loudness.mjs` là mô-đun thuần dùng chung Node và trang Lab.
- D4 Không thêm EQ, nén, limiter, reverb, không đổi mẫu.

## 10. Đề xuất (chưa áp dụng, chờ chủ dự án)

**P1. Chọn một phương án mixing cho FunkPopRock** sau khi nghe (có thể chọn B hoặc C rồi tinh chỉnh một vài track; hồ sơ là JSON nhỏ, dễ chỉnh).

**P2. Thêm tầng Instrument Gain cho sáu âm sắc trong Core (thay đổi toàn cục, KHÔNG áp dụng).** Từ số đo ở §5, một bộ lệch ứng viên ở velocity 90 là: guitar −11 dB, organ −9 dB, bass/piano/Standard Kit/Dance Kit 0 dB (kit đã sát peak, không nâng). Khi đó guitar/organ ngang bass ngay ở mixer 0 dB và Style Mixer của Yamaha gần đúng hơn.

Ảnh hưởng nếu áp (đã nhận diện, chưa kiểm hết):
- Mọi Style/fixture/bản xem thử dùng `guitar` hoặc `organ` nhỏ đi đúng bằng lệch đó; Style đã lưu với mixer cũ sẽ thay đổi âm lượng khi mở lại.
- Hồ sơ B/C ở §7 sẽ lệch tương ứng và phải suy lại (G3).
- Sửa `gainDb` trong manifest đổi SHA-256 manifest và vi phạm điều kiện “Core Sound Library 03D không đổi” (24 preset, 401 mẫu, manifest, SHA-256); mọi kiểm tra ghim hash phải được cập nhật có chủ đích.
- Tầng Instrument Gain không sửa bước layer velocity, độ chênh âm vực của piano (14,5 dB) hay hi-hat yếu; các vấn đề này cần xử lý riêng (mẫu/manifest).

**Cần chủ dự án duyệt rõ ràng trước khi áp P2.** R05A không làm.

**P3.** Cân nhắc trim tương đối cho User Mixer (§4) khi có giao diện mixer cho Member.

## 11. Tệp thay đổi

Tạo mới (Module 5):
- `client/src/modules/arranger-studio/tools/loudness.mjs`, `loudness.test.ts`
- `client/src/modules/arranger-studio/tools/measure-instrument-gain.mjs`
- `client/src/modules/arranger-studio/tools/render-r05a-mix.mjs`, `derive-r05a-profiles.mjs`, `check-r05a-mix.mjs`
- `client/src/modules/arranger-studio/style-library/mixer-tiers.test.ts`
- `client/src/modules/arranger-studio/style-import-lab/mix-profiles.test.ts`
- `docs/arranger-studio/mix-profiles/` (README + 3 hồ sơ JSON)
- `docs/arranger-studio/audits/evidence/r05a/` (`instrument-gain.json`, `mix-summary.json`, tóm tắt kiểm thử)
- `docs/arranger-studio/audits/MT-05V2-R05A-AUDIT.md`

Sửa: `client/src/modules/arranger-studio/style-library/test-support.ts` (thêm tùy chọn `mixer`, mặc định như cũ), `CLAUDE.md` (số baseline), `PROJECT_STATUS.md`.

**Không chạm:** Core Sound Library, `style-authoring`, mẫu, `worker/`, `db/`, `drizzle/`, `server/`, các module khác, Piano Academy.
Không có WAV, file Yamaha hay dữ liệu nốt trong Git.

## 12. Ảnh hưởng regression và cần chủ dự án làm

Không test cũ bị đổi hay bỏ; số test tăng 16. Lỗi flaky Piano Academy ở lượt đầu: §2.

Cần chủ dự án:
1. **Nghe** `index.html` trong gói bàn giao (A/B/C trên Main A, Main B, chuỗi, vòng A, vòng C; nên thử cả chế độ nghe mù) và **chọn phương án mixing** (hoặc yêu cầu chỉnh B/C).
2. Quyết định về P2 (Instrument Gain toàn cục) và P3.

Chạy lại:

```bash
ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
node client/src/modules/arranger-studio/tools/measure-instrument-gain.mjs <thu-muc-ngoai-repo>
node client/src/modules/arranger-studio/tools/render-r05a-mix.mjs <thu-muc-ngoai-repo> --source file:<FunkPopRock.T108.prs> --rights-confirmed \
  --map "main-a=Main B,main-b=Main C,fill-a=Fill In BB,fill-b=Fill In CC" \
  --profiles "A=docs/arranger-studio/mix-profiles/funkpoprock-A-original.json,B=docs/arranger-studio/mix-profiles/funkpoprock-B-balanced.json,C=docs/arranger-studio/mix-profiles/funkpoprock-C-groove-focused.json"
node client/src/modules/arranger-studio/tools/check-r05a-mix.mjs <thu-muc-ngoai-repo> <FunkPopRock.T108.prs> <thu-muc-ket-xuat>
```
