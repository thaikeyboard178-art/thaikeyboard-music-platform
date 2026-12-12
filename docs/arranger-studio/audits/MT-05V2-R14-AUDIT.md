# MT-05V2.R14 — Audit: độ phủ Style (kit, phím trống, voice) — sửa tận gốc

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ `dd25687` (R13). Đã `git fetch`: nhánh GitHub chưa có commit nào khác.
- **Không đổi:** production V42, `main`, Modules 1–4, Piano Academy, auth/DB/shared/router/build/deploy, Core Sound Library 03D (24 preset, 401 mẫu), `package.json`. Không thêm hay đổi mẫu âm thanh; không có file Yamaha nào trong Git.
- **Không làm:** merge, deploy, PR, vá riêng phím 37 hay riêng từng style, mã theo checksum/tên file.

## 1. Kết luận ngắn

Lỗi họ `MIDI 37 chưa có drum mapping cho standard` đã được sửa ở cả năm lớp nguyên nhân, không vá từng phím:

| Lớp | Trước | Sau |
|---|---|---|
| 1. Nhận diện kit | so khớp chuỗi `127/0/0`, `127/0/27` | MSB 127 = trống, MSB 126 = SFX; mọi chương trình kit lạ vẫn có bố cục GM mở rộng + cảnh báo |
| 2. Bảng phím | 10 phím, hai từ vựng (bảng phím ≠ thư viện) | một bảng GM 35–81 + extra 26–34, 82–87 (`drum-key-map.ts`), alias sang tên thư viện |
| 3. Lỗ của thư viện | lỗi chặn | thay thế cùng họ có kiểm soát; không bịa mẫu |
| 4. Chính sách lỗi | dừng ở phím đầu tiên | một lần quét cả Style; chỉ chặn khi cả track không còn phát đáng kể; liệt kê **mọi** phím |
| 5. Voice có cao độ | họ nhạc chỉ khi LSB = 0 | họ theo số chương trình với mọi LSB; `byBank` chỉ còn là ghi đè chính xác |

## 2. Bước 0 — tái hiện, và chênh lệch so với đề bài (phải đọc)

- **`style_coverage_baseline.py` không có trong repo hoặc môi trường**, và **8 file style của owner không có ở đâu trong container** (chỉ có `FunkPopRock.T108.prs` nội bộ và các fixture tổng hợp của repo). Vì vậy **không thể chạy bảng "trước/sau" trên 8 file local của owner**. Bảng đó cần owner chạy bằng công cụ ở mục 6.
- Thay vào đó đã làm hai phép đo bằng **cùng một bộ đo** (`style-coverage-measure.ts`, chỉ dùng API công khai tồn tại trước và sau R14) trên mã **trước** (`dd25687`, worktree riêng) và mã **sau**:

**(a) Style tổng hợp dựng theo đúng hồ sơ của đề bài** (15 track trống: chương trình kit 0×7, 1×2, 40×2, 59×1, 86×3; phím vượt bảng cũ; phím ngoài GM; 93 voice-set LSB 107–123). *Đây không phải dữ liệu của owner*; số nốt do tôi đặt (6.256, gần 6.237 trong đề bài).

| Chỉ số | Trước | Sau |
|---|---|---|
| Track trống có ít nhất một phím map được | 7/15 | 15/15 |
| Nốt trống phát được | 1.955/6.256 (31%) | 5.418/6.256 (87%) |
| Voice-set có họ nhạc cụ | 8/93 | 93/93 |
| Voice-set có instrument mặc định trong pack | 8/93 | 93/93 |

Số "trước" tái hiện đúng hình dạng đề bài: 7 track nhận ra, 8 voice-set (5 mặc định + 3 `byBank`). Số nốt 31% khác 23% của đề bài vì hồ sơ tổng hợp khác dữ liệu thật.

Sau R14, trong 6.256 nốt: 4.575 đúng hit, 843 thay thế cùng họ, 838 bỏ qua có cảnh báo (phím quy ước 26–34/82–86, bộ latin 60–70/75 trên kit thường, 56 cowbell). Hai track có bộ gõ latin chỉ phát phần kit và được cảnh báo "dưới ngưỡng 70%".

**(b) Một file thật nội bộ** (`FunkPopRock.T108.prs`, không nằm trong Git): nốt trống phát được 1.603/1.798 (89,1%) → 1.796/1.798 (99,9%). Hai fixture SFF của repo: 119/119 trước và sau (đã đủ).

- Tempo: `tempoFromHeader` của công cụ đọc từ tiêu đề file, không từ tên (`T108` đọc ra 95 BPM). Cần owner xác nhận trên 8 file thật.

## 3. Thay đổi (danh sách file)

Mới:
- `drum-key-map.ts` — bảng phím GM + extra (nhãn `convention`), bố cục Dance, alias, bảng thay thế tường minh, `resolveDrumKey` (không bao giờ ném lỗi/`undefined`: `exact | alias | substituted | skipped`).
- `style-import-lab/CoverageReport.tsx` — báo cáo preflight gộp (trong "Báo cáo tương thích" của vùng Nâng cao; không thêm màn hình).
- Test: `drum-key-map.test.ts` (12), `style-coverage.test.ts` (15), 3 test thêm trong `auto-style.test.ts`; công cụ đo `style-coverage-fixtures.ts` (dữ liệu **tổng hợp**), `style-coverage-measure.ts`, `style-coverage-baseline.test.ts`, `style-coverage-local.test.ts` (tắt mặc định, đọc file local qua biến môi trường).

Sửa:
- `sff-style.ts`: bỏ `drumKeys`/`gmStandardKeys`/`sampleAliases`; `TrackChoice.kit` → `layout` + `kitNote`; `sourceFamily` theo chương trình với mọi LSB (`gmFamilyOfProgram`); `noteSound` không còn lỗi theo từng phím; `drumCoverage`/`describeTrackCoverage`/`describeStyleCoverage`; cờ `allowPartialDrums`; `drumPlayableThreshold = 0.7`. Thay thế "nhẹ hơn" dùng `velocityScale` (vd. side-stick → snare ×0,6).
- `style-import-lab/auto-style.ts`: `decideCoverage` — chọn bộ trống phát được nhiều nốt nhất (giữ kit của file khi hòa, tôn trọng lựa chọn đã lưu trong registry); track không phát được nốt nào, hoặc họ nhạc cụ thư viện không có → **tắt tiếng + thông báo**, không chặn cả Style; `withAutoDefaults` thêm `allowPartialDrums`.
- `StyleImportLab.tsx` (gắn `CoverageReport`), `simple.css`, `tools/check-r13-simple.mjs` (thêm một khẳng định bảng độ phủ).

## 4. Kiểm thử

Lượt 1 (`run-all.sh a`, trước khi thêm chính sách "phát một phần"): mọi bước exit 0 (Arranger 431 + 1 bỏ qua, toàn bộ 2.028).
Mã đã đổi một lần (cờ `allowPartialDrums`, vì ở lượt 1 hai track latin bị tắt tiếng dù vẫn phát được ~50% nốt), nên chạy lại **toàn bộ** — lượt 2 (`b`) là bản cuối:

- tsc 0; Vitest Arranger **432 passed + 1 skipped** (R13: 401; +31, test đọc file local bị bỏ qua khi không có biến môi trường); Vitest toàn bộ **2.029 passed + 1 skipped** (R13: 1.998); Python OK; build static/sites/lab, test-sites OK.
- Mọi bài Chromium exit 0: style-manager 32, r13-simple 17, r12 10, r11 8, r10 12, r09 12, r08 10, r07 30, r06b 27, r06 26, style-server 23, style-recovery 14, audition-lab 7, config-restore, core-sound, isolation, live24, r05a-mix.
- **Không sửa test cũ** (kể cả `sff-style.test.ts`): hai test kỳ vọng "ném lỗi MIDI 127/17 chưa có drum mapping" vẫn đạt vì các track đó thực sự dưới ngưỡng. Nội dung thông báo lỗi giữ cụm cũ "MIDI N chưa có drum mapping cho X" nhưng nay liệt kê mọi phím và số nốt.

## 5. Điểm chưa chắc

1. **Dữ liệu thật chưa được đo** (mục 2). Hồ sơ tổng hợp chỉ chứng minh cơ chế.
2. **Dance Kit**: các phím ngoài bảng đặc biệt (17, 18, 26, 32, 42, 46) nay theo bảng GM (trước: lỗi). Giả định này chưa kiểm với kit thật.
3. **`kit 127/0/40`** là GM2 Brush nhưng thư viện không có chổi: xử lý như kit chưa định danh (cảnh báo), không giả định.
4. **Phím `convention`** (26–34, 82–87) gắn nhãn theo GM2/XG, **chưa xác nhận bằng Data List từng kit**; chỉ `shaker` (82) có mẫu tương ứng.
5. **Một instrument cho một track**: kit lẫn bộ gõ latin (phím 60–70 trên kit thường) chỉ phát phần kit; chia một track cho hai instrument là thay đổi lớn hơn, chưa làm.
6. Họ nhạc cụ ước lượng từ chương trình cho MSB khác 0/121 (có thông báo "ước lượng"); chương trình 8–15, 52–54, 104–127 không có họ trong pack → "thiếu mẫu cho họ X", track tắt tiếng.
7. Lớp mẫu theo velocity thiếu (hiếm) làm rơi nốt kèm cảnh báo; không tính vào "phát được".

## 6. Cách owner chạy trên 8 file của mình (chỉ đọc local, không vào Git)

```bash
R14_STYLE_DIR=/duong/dan/thu-muc-style R14_REPORT_OUT=/tmp/r14-bao-cao.json \
  pnpm exec vitest run client/src/modules/arranger-studio/style-coverage-local.test.ts
```

Báo cáo gồm với mỗi file: tempo từ tiêu đề, số track trống/được map, số nốt phát được, số voice-set có họ, và tóm tắt độ phủ mới. Nguồn gốc của 8 file (tên nội bộ, tham chiếu Multi Pad trông giống preset gốc của Yamaha) **cần owner xác nhận trước khi dùng làm fixture hoặc phát hành**; repo chỉ chứa dữ liệu tổng hợp.

## 7. Bốn quyết định cần owner trả lời

1. **Ngưỡng chặn.** Đã đặt hằng số `drumPlayableThreshold = 0,7`. Chính sách đang áp dụng: API biên dịch chặt (không cờ) **chặn** track dưới 70%; xử lý tự động của Admin cho **phát phần phát được kèm cảnh báo** và chỉ tắt tiếng khi không nốt nào phát được. Có muốn thêm điều kiện "mất kick/snare/hi-hat thì chặn" không?
2. **Phím `extra`** (26–34, 82–87): hiện **bỏ qua có cảnh báo** (nêu số nốt, ghi "quy ước, xác nhận bằng Data List"). Hay cho tự gán trong Nâng cao (đã có, qua ánh xạ phím từng track) hoặc bỏ qua im lặng?
3. **Bảng thay thế** (`hitSubstitutes` trong `drum-key-map.ts`, duyệt từng dòng). Đề xuất cần duyệt nhất: **ride** → hi-hat đóng (×0,9) → crash (×0,5) vì thư viện không có ride; **ride-bell** → cowbell → tambourine → hi-hat đóng; side-stick → snare (×0,6); hand-clap → side-stick → snare; china/splash → crash; tom lạ → tom gần nhất; timbale → bongo/tom; phím không có dòng (còi, cuica, vibraslap) bị bỏ qua.
4. **Kit chương trình lạ**: hiện chấp nhận bố cục GM mở rộng + cảnh báo "kit … chưa có trong danh mục", không hỏi owner khi import. Có muốn bắt xác nhận kit ở lần import đầu không?

## 8. Phạm vi và đường lui

Chỉ Module 5. Không đổi định dạng Style đã lưu (trường mới `allowPartialDrums` là tùy chọn). Hoàn tác: revert commit R14.
