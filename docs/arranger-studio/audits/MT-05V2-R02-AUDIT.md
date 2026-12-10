# MT-05V2.R02 — Post-Implementation Audit (Music Theory Correction)

Ngày 10/12/2026. Branch `mt-05v2-arranger-studio`, nền `9ed54f3`. Commit local: **`e63d0c2e5b81d46fdc16d8808acf0041a5a4126f`**.

> **GitHub:** quyền ghi đã được khôi phục. Commit code `e63d0c2e5b81d46fdc16d8808acf0041a5a4126f` đã có trên `origin/mt-05v2-arranger-studio` (đã xác minh bằng `git ls-remote`). File Audit này nằm ở commit tiếp theo trên cùng nhánh. [Commit code](https://github.com/thaikeyboard178-art/thaikeyboard-music-platform/commit/e63d0c2e5b81d46fdc16d8808acf0041a5a4126f). Không merge `main`, không deploy.

## 1. Xác minh trước khi sửa
Checkout chính của phiên là `claude/elegant-galileo-6u3y1j` tại `8d960db` (V42), **không sửa**. Công việc làm trong worktree `scratchpad/r02` trên branch local `mt-05v2-arranger-studio` = `origin/mt-05v2-arranger-studio` = `9ed54f3`, working tree sạch. Không đụng `main`. Working tree chính sạch sau nhiệm vụ.

## 2. Nguyên nhân lỗi
- **BUG-01** `harmony.ts` `chooseBassNote`: nhánh `if (chord.hasSlashBass || choice === "root-or-slash") return nearestInRange(chord.bass…)` chạy **trước** nhánh nốt dẫn và nhánh bậc. Mọi event bass (bậc 3/5/7, nốt dẫn) thành một nốt khi hợp âm có slash.
- **BUG-02** `progression-text.ts`: `(n − 1) * PPQ` với PPQ=960 cố định, không theo mẫu số. Trong khi `style.ts` đã tính `beatTicks = PPQ·4/denominator` nên compiler dùng đơn vị đúng cho nhãn. Hai nơi lệch nhau. `Progression` lưu `tickInBar` (tick) nên dữ liệu lưu không bị lỗi, chỉ phần đọc/ghi văn bản.

## 3. Phạm vi file đã sửa (11 file, +397/−24)
| File | Thay đổi |
|---|---|
| `harmony.ts` | Thứ tự nhánh: nốt dẫn → (root-or-slash hoặc bậc `1`/`8`) dùng bass của slash → các bậc khác dùng `chooseDegreeNote` |
| `progression-text.ts` | `readProgressionText(input, barTicks, unitTicks = PPQ)`, `progressionText(p, unitTicks = PPQ)`, thêm `convertLegacyProgressionText`; thông báo lỗi nêu "@1 đến @N" |
| `arrangement.ts` | Nhãn lỗi "phách" → "vị trí" (chỉ chữ) |
| `prototype/App.tsx`, `style-import-lab/StyleImportLab.tsx` | Truyền unitTicks theo meter; nhãn "Phách" → "Vị trí"; Lab xuất cấu hình `schemaVersion: 2`, nạp v1 có chuyển đổi |
| `style-import-lab/mapping-registry.ts` | `StyleConfiguration.schemaVersion: 1 \| 2` (registry giữ v1) |
| `music-theory-r02.test.ts` (mới) | 29 test |
| `harmony.test.ts` | **Một kỳ vọng cũ đổi** (xem §5) |
| `tools/render-r02-listening.mjs` (mới) | Dựng bản nghe |
| `data-formats.md`, `PROJECT_STATUS.md` | Tài liệu |

Không đổi: CASM Runtime (`casm*.ts`), parser SFF/Python, sampler, scheduler, mixer, sound library, `model.ts`, `style.ts`, Module 1–4, Piano Academy, shared.

## 4. Giải pháp
**BUG-01.** Slash bass chỉ áp cho event mang chức năng bass gốc: `root-or-slash` và `degree` `1`/`8`. Bậc 3/5/7 tính từ gốc hợp âm như thường. Nốt dẫn tính bán cung dưới bass của hợp âm kế tiếp (kể cả slash), hành vi cũ khi không slash giữ nguyên. Register/octave: dùng cùng `reference`/`sourceMidi`; timing, duration, velocity không đi qua hàm này nên không đổi. Không thêm event. Không công thức cố định theo ví dụ. Đường CASM (`renderCasmNote`) không gọi `chooseBassNote`, nên bassline SFF vẫn theo CASM.
Lưu ý quy ước: bậc "1"/"8" được coi là chức năng gốc. Với `C/G`, bậc 1 → G; bậc 5 cũng G.

**BUG-02.** `@n` = `(n − 1) × PPQ·4/denominator`, n từ 1 đến numerator; số thập phân vẫn dùng được nếu ra tick nguyên (giữ test cũ `@2.125`, `@3.5`). `Calt@3` 4/4 không đổi. Unit là đơn vị nhập/hiển thị hợp âm, tách khỏi phách chính, nhóm nhịp và tick timeline. Engine hiện **chưa có metronome/accent** nên không có gì phải đổi (không đụng). Tham số `unitTicks` mặc định = nốt đen, chính xác cho mọi nhịp x/4; mọi nơi gọi trong production đã truyền giá trị thật. Nơi gọi mới nhịp x/8 phải truyền tường minh. Đây là rủi ro đã biết: mặc định để test cũ gọi 2 tham số vẫn chạy nguyên văn.

## 5. Test trước/sau
`music-theory-r02.test.ts`: 29 ca.
- **Baseline `9ed54f3` (trước sửa): 21 fail / 6 pass** (6 ca pass bảo vệ hành vi vốn đúng, suy ra từ danh sách ca thất bại: `C` không slash, "không đổi hợp âm thường", 4/4, 3/4, 2/4 và lỗi vị trí ngoài vòng; log `scratchpad/r02-baseline-fail.log`). Chạy với test file mới trên mã gốc.
- **Sau sửa: 29/29 pass.**
Kiểm tối thiểu yêu cầu: C, C/E, C/G, Am/C, G7/B, Dm7/F, C/D và C/F# (bass ngoài hợp âm), nốt dẫn bán cung (4 hợp âm hiện tại × 4 đích), octave qua `sourceMidi` (31/40/43/52), thay đổi hợp âm giữa ô (`C/E, G/B@2 | Am/C`), chuỗi slash; compile end-to-end cùng tick/duration/velocity giữa `C` và `C/E`. BUG-02: 3/8, 6/8, 9/8, 12/8, 4/4, 3/4, 2/4 (mọi vị trí 1..numerator, từ chối 0 và numerator+1), round trip văn bản, Global và Section Mode cùng tick (6/8, 9/8), nhãn lỗi project ngoài vòng.

**Đổi test cũ (phải nêu rõ):** `harmony.test.ts` có `C/D` + `degree 5` kỳ vọng pc 2 (D). Kỳ vọng này **chính là hành vi lỗi** (slash đè bậc 5). Đổi thành 7 (G) và thêm kiểm root-event vẫn ra D. Không test cũ nào khác bị sửa.

## 6. Bản nghe kiểm chứng
`/tmp/claude-0/s/060944055288/scratchpad/r02-listening/index.html` (mở cùng thư mục với `A.wav`…`E.wav`; dựng bằng compiler, scheduler, sampler và Core Sound Library hiện hành qua Chromium; công cụ `tools/render-r02-listening.mjs`, tái sử dụng khung `check-core-sound.mjs`). Trang hiển thị bảng chuyển hợp âm và **note event thực tế** (track, ô, vị trí, tick, giây, hợp âm, nốt, velocity), hàng đang phát được tô vàng. Dữ liệu thô: `listening.json`.
| | Nội dung | Kết quả đo |
|---|---|---|
| A | 4/4 `C \| F \| G7 \| C`, bass thường | peak 0,213 |
| B | cùng bass, `C/E \| F/A \| G7/B \| C/G` | peak 0,178. Ví dụ ô 1: E2, G2, E2, Ab2 (nốt dẫn tới A của F/A) |
| C | 8 ô nhiều slash, gồm `G7/B, C@3` | peak 0,265 |
| D | 6/8 `C, G@4 \| Am, F@4 \| Dm, G@4 \| C` | đổi hợp âm tại tick **1440**, 4320…; peak 0,258 |
| E | 9/8 `C, F@4, G@7 \| …` | tick **1440** và **2880**; peak 0,217 |
Cả năm bản: Global Mode và Section Mode cho **cùng lịch hợp âm và cùng note event** (tự động kiểm trong script). Đây là bằng chứng kỹ thuật. **Chưa có thẩm âm bằng tai**: chờ chủ dự án nghe A→E. Click kick/hi-hat trong D/E chỉ để đối chiếu thời điểm (kick nhấn vị trí 1/4 hoặc 1/4/7).

## 7. Ảnh hưởng tới dữ liệu cũ
- **Project/Progression** (`tickInBar`): **không ảnh hưởng**, không cần migration.
- **Văn bản hợp âm** trong cấu hình Style của Lab (`schemaVersion: 1`, người dùng tự tải về): đọc `@n` theo nốt đen cũ. Xử lý đã áp dụng (tương thích ngược, không phá dữ liệu): file mới xuất `schemaVersion: 2`; file v1 có `@` được đổi sang đơn vị mới theo meter của section đã map (4/4, 3/4: giữ nguyên vì cùng đơn vị; x/8: đổi, ví dụ `G@3` 6/8 cũ → `G@5`); nếu không xác định được meter hoặc văn bản không khớp bar thì **báo lỗi rõ, không đoán**. Hai fixture SFF hiện có đều có mẫu số 4 nên không bị ảnh hưởng. Hàm đổi có test; **luồng nạp v1 x/8 trong Lab chưa chạy trên trình duyệt** vì chưa có fixture 6/8. Đây là thay đổi tương thích nên tôi áp dụng luôn; nếu chủ dự án muốn quy trình khác, nói lại.
- Mọi file chứa văn bản vòng hợp âm khác (prototype: state React, không lưu): không có.
- Tài liệu `data-formats.md` đã ghi quy ước.

## 8. Giới hạn còn tồn tại
- Bass slash: "bậc 1/8 = chức năng gốc" là quy ước của tôi; pattern lưu bằng degree khác (ví dụ degree "R") không nhận. Cần chủ dự án xác nhận nếu muốn mở rộng.
- Bass của các pattern khác (`voicing`, `strum`, `degree` không phải bass) chưa dùng slash (không thuộc yêu cầu).
- Nốt dẫn khi `next` bass nằm ngoài range: giữ hành vi cũ (bỏ).
- Phương diện nhịp ghép: chưa có nhóm nhịp/metronome accent trong engine; chưa thiết kế.
- Chưa có kiểm tra thiết bị thật; chưa thẩm âm.
- 404 trong Lab: `/favicon.ico` trả 404 (đã kiểm bằng curl) và `index.html` của Lab không khai báo icon. Đây là nguyên nhân rất có thể của hai dòng console 404 (chưa bắt được request ngay lúc sự kiện). Không sửa.

## 9. Kết quả kiểm thử sau sửa (lượt đầu, không retry; không có retry nào được dùng)
| Loại | Baseline R01 | Sau R02 |
|---|---|---|
| TypeScript | PASS | PASS |
| Build app / Sites / Lab / Prototype | PASS | PASS (4/4) |
| Arranger Studio | 100/100 | **129/129** (+29 mới) |
| Python | 11/11 | **11/11** |
| Full regression | 1692/1692 | **1721/1721**, 155 file |
| Sites smoke | 5/5 | **5/5** |
| Chromium: 24 preset live | 24/24 | **24/24** |
| Chromium: check-core-sound (24 render, live fixture) | 24/24, 0 miss | **24/24**, 32 event, 0 miss, 0 voice sau Stop |
| Chromium: 5 bản nghe R02 | — | 5/5 render |
Sound library: 401/401 SHA-256 khớp, không đổi gì trong sample, ID, manifest.

## 10. Sound library
Không đổi. ZIP không commit. Bản sao dự phòng: `scratchpad/sound-backup/MT-05V2.03D-Core-Sound-Library.zip`, SHA-256 ZIP `88e8b78799c6f6289697a5e9166a668718d27e2c9650ee97067bbb87500bc5d6` (`SHA256SUMS.zip.txt`). Scratchpad là tạm thời. **Chủ dự án cần lưu ZIP + checksum vào kho bền vững** (tôi không có nơi lưu như vậy).

## 11. Quyết định thiết kế
1. Slash chỉ áp cho event gốc (`root-or-slash`, bậc 1/8); nốt dẫn nhắm bass kế tiếp kể cả slash.
2. `@n` theo mẫu số; `unitTicks` mặc định nốt đen để không sửa test cũ, mọi caller production truyền tường minh.
3. Cấu hình Lab versioned (v1 → chuyển đổi, v2 mới) thay vì đổi âm thầm.
4. Không thêm helper meter dùng chung: caller tự tính `PPQ*4/denominator` (như `style.ts`).

## 12. Ảnh hưởng regression
Không đổi `casm*.ts`, parser SFF/Python, sampler, scheduler, mixer, sound library. Toàn bộ 1692 test cũ đạt trừ một kỳ vọng sửa có lý do (§5). Xem bảng §9.

## 13. Bằng chứng nghiệm thu
Log baseline fail, bản nghe A–E (`index.html`, `A.wav`–`E.wav`, `listening.json`), log test sau sửa, bundle/patch nằm trong gói bàn giao `MT-05V2-R02-DELIVERY.zip`. Công cụ tái tạo bản nghe: `client/src/modules/arranger-studio/tools/render-r02-listening.mjs`.

## 14. GitHub checkpoint
Code: `e63d0c2e5b81d46fdc16d8808acf0041a5a4126f` (cha `9ed54f3`), đã push. Audit + CLAUDE.md + PROJECT_STATUS: commit kế tiếp (xem hash ở báo cáo chat). Dừng chờ nghiệm thu; R03 chưa bắt đầu.
