# MT-05V2.R05 — Audit: Musical Quality Validation

Nhánh `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R04 `8389e60e58de8f473d27af3ccad5ba30a07c78eb`.
Checkpoint mã nguồn R05: `78b19a2a5c7c5854b36d14f428600aca0f88a7fd` (mã, công cụ, báo cáo Voice Matching, bằng chứng). Commit chứa Audit này và `PROJECT_STATUS.md` nằm ngay sau checkpoint mã.
Production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`, `main`, Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID âm sắc), Arranger Engine, Authentication, Authorization, Admin Dashboard, hosting, D1/Worker: **không đổi**. Không merge, không deploy, không tạo PR, không migration production. Không bắt đầu R06.

## 1. Kết luận ngắn

- **Chất lượng âm nhạc: CHƯA ĐÁNH GIÁ. Không ghi PASS.** Chỉ chủ dự án nghe và quyết định. Mọi số đo trong Audit này là kỹ thuật (mẫu có được phát không, có clip không, âm vực có khớp không), không phải kết luận về nhạc.
- **Không có file tham chiếu. `FunkPopRock.T108.prs` không còn trong môi trường này** (đã tìm toàn bộ hệ tệp, lịch sử Git, thư mục gắn kèm). Theo §4 của chỉ đạo, báo rõ và **đề nghị chủ dự án cấp lại file**. Chưa tái dựng, chưa thay bằng mẫu tự sáng tác rồi nói là giống bản gốc.
- **Âm thanh R05 hiện có đến từ fixture gốc của THAIKEYBOARD** (`lab-original-sff2.sty`, 95 BPM, 4/4, cùng bố cục 10 track và cùng danh mục voice, không chứa dữ liệu của FunkPopRock). Mọi WAV và trang nghe phải được hiểu là **“không phải Style tham chiếu”**; Verse→Main A, Chorus→Main B, Turn A→Fill A, Turn B→Fill B.
- **Đã làm được:** (1) bảng nghe liên tục trong Lab (Musical Audition Lab), (2) bộ WAV Full Mix, stem, chuyển tiếp, loop và năm vòng hòa âm A–E ở cả Global và Section Mode, (3) báo cáo Voice Matching hai mức bằng chứng, (4) danh sách giới hạn thật kèm tệp nghe minh họa, (5) một lỗi giao diện thật đã sửa, (6) công cụ để chạy lại đúng quy trình trên file thật khi có.
- **Giới hạn thật tìm thấy, có ví dụ nghe được (§8):** nốt vượt âm vực của voice Core sau khi CASM đổi hợp âm (bass +1 bán cung, guitar tới +7), cân bằng guitar lấn bass khoảng 12 dB, mix tổng nhỏ (RMS ≈ −27 dB), khoảng lặng cuối nhịp trước mỗi chỗ nối section. Chưa đề xuất sửa Core hay Engine trước khi chủ dự án nghe.
- **Lỗi do chính R05 gây ra và đã sửa trước khi bàn giao:** panel mới dùng trùng class `chord-input` làm hỏng hai kiểm tra Chromium cũ ở lượt đầu (§2, §6). Đã đổi tên class; không sửa test cũ.
- **Hạ tầng dùng chung: không chạm.** Mọi thay đổi nằm trong Module 5, kèm tài liệu, `CLAUDE.md`, `PROJECT_STATUS.md`.

## 2. Kết quả kiểm thử

Lượt đầu và retry ghi riêng. Nhật ký rút gọn nằm trong `docs/arranger-studio/audits/evidence/r05/`; nhật ký thô nằm trong gói bàn giao (ngoài working tree).

| Hạng mục | Baseline R04 | **R05 lượt đầu** | **Retry (sau sửa class)** |
| --- | --- | --- | --- |
| TypeScript `tsc --noEmit -p tsconfig.json` | PASS | **PASS** | **PASS** |
| Build `pnpm build:static` | PASS | **PASS** | **PASS** |
| Build `pnpm build:sites` | PASS | **PASS** | **PASS** |
| Build Lab (Style Import Lab) | PASS | **PASS** | **PASS** |
| Arranger Studio (Vitest) | 283/283 | **290/290** (24 file) | **290/290** |
| Python (4 file `test_*.py`) | 12/12 | **12/12** | **12/12** |
| Full regression (`vitest run`) | 1875/1875 | **1882/1882, 166 file** | **1882/1882, 166 file** |
| Sites smoke (`pnpm test:sites`) | 5/5 | **5/5** | **5/5** |
| Chromium config-restore | 12/12 | **FAIL** (strict-mode: `.chord-input input` khớp 2 phần tử) | **12/12** |
| Chromium Style Manager | 32/32 | **FAIL** (cùng nguyên nhân) | **32/32, 0 lỗi console** |
| Chromium check-core-sound | 24 render | **PASS** | **PASS** |
| Chromium 24 preset live | 24/24 | không chạy ở lượt đầu | **24/24** |
| Chromium Audition Lab (`check-audition-lab.mjs`, mới) | — | **7/7** | **7/7** |
| Chromium cô lập Draft/Revision IndexedDB | PASS | **PASS** | **PASS** |
| Nghiệm thu hai trình duyệt Worker + D1 (`check-style-server.mjs`) | 23/23 | không chạy ở lượt đầu | **23/23** (0 lỗi console, 11 lỗi mạng dự kiến) |
| Sao lưu → D1 mới → khôi phục (`check-style-recovery.mjs`) | 14/14 | không chạy ở lượt đầu | **14/14** |

Ghi trung thực:

- Lượt đầu chạy Chromium **hỏng hai kiểm tra cũ (config-restore, Style Manager)**. Nguyên nhân là lỗi của R05 (§6), không phải môi trường. Hai kiểm tra đó, `live24`, nghiệm thu hai trình duyệt và khôi phục được chạy lại **cùng một lượt sau khi sửa**; tất cả đạt. Các test Vitest, Python, build ở lượt đầu đã đạt vì thay đổi class chỉ ảnh hưởng DOM trong trình duyệt; vẫn chạy lại toàn bộ ở retry.
- Số test mới: 7 (`audition-scenarios.test.ts`) → Arranger 283+7=290, full 1875+7=1882.
- Kiểm tra panel mới (`check-audition-lab.mjs`) trong quá trình phát triển thất bại vài lần (§6); lượt cuối đạt 7/7 và đạt lại ở retry.
- Chromium ghi một dòng chặn proxy tới `redirector.gvt1.com:443` — không liên quan Arranger.
- Không sửa test cũ. Không có kỳ vọng cũ nào mã hóa lỗi.

## 3. Đối chiếu yêu cầu R05

| Yêu cầu | Trạng thái | Bằng chứng |
| --- | --- | --- |
| §3 Dùng Core Sound Library 03D nguyên trạng | **Đạt** | `core-sound-library.ts` không đổi; không mẫu/ZIP trong Git |
| §4 Reference Style `FunkPopRock.T108.prs`, ánh xạ Main B→A, Main C→B, Fill In BB→A, Fill In CC→B | **CHƯA LÀM ĐƯỢC — file thiếu, cần chủ dự án cấp lại** | `render-r05-validation.mjs --source file:… --rights-confirmed --map …` đã sẵn sàng; chưa chạy được. Fixture gốc dùng làm vật thay thế, ghi rõ trên mọi sản phẩm |
| §5 Voice Matching theo track | **Một phần** — bảng đo thật trên fixture; bảng reference lấy từ phân tích đã ghi, **chưa kiểm lại** với file | [`voice-matching-r05.md`](../voice-matching-r05.md) |
| §6 Kiểm chứng âm nhạc bốn section | **Đã có dữ liệu để nghe; chưa có kết luận** | WAV Full Mix + stem; số đo (§5 dưới) |
| §7 Năm vòng hòa âm A–E, Global và Section | **Đã có ở cả hai chế độ** (10 WAV + 5 preset trong Lab) | `audition-scenarios.test.ts` 7 test; `progressions/` |
| §8 Musical Audition Lab | **Đạt về chức năng** | panel “Nghe liên tục” trong Style Import Lab; `check-audition-lab.mjs` 7/7; chọn Style, Main A/B, Fill A/B, hợp âm, tempo, Play/Stop/Loop, solo/mute/volume, đổi âm sắc qua Sound Library hiện có (TrackMixer đã có) |
| §9 WAV: Full Mix, stem, chuyển tiếp, A–E | **Đã tạo** từ fixture | gói bàn giao; `index.html` ghi tempo, section, mapping voice, vòng hòa âm từng bản |
| §11 Baseline regression | **Đạt, không mất tính năng R01–R04** | §2 |
| §12 Danh sách lỗi/giới hạn, đề xuất | §8, §9 | — |

## 4. Musical Audition Lab

Bổ sung vào Style Import Lab, tái dùng `TrackMixer`, `compileSffStyle`, `compileArrangement`, `ArrangerPlayer`, Sampler và Sound Library hiện có. **Không có Engine mới và không có hệ quản trị mới.**

- `audition-scenarios.ts`: định nghĩa năm vòng A–E (`C | G | Am | F`; `Am | F | Dm | E7`; `Cmaj7 | G/B | Am7 | F/A`; `Dm7 | G7(b9) | Cm | Cm`; `C, Am7 | Dm7, G7`) và các chuỗi section (Main A, Main B, Fill A, Fill B, Main A → Fill A → Main B, Main B → Fill B → Main A, Main A → Fill A → Main B → Fill B → Main A). `planAudition` dựng dự án nhiều section. **Global Mode:** cả vòng chạy qua các section. **Section Mode:** mỗi Main nhận cả vòng (hoặc lặp), mỗi Fill nhận hợp âm của ô nhịp cuối; có thể gõ hợp âm riêng cho từng bước. Không sửa pattern.
- `ContinuousAudition.tsx`: chọn chuỗi, Global/Section, năm nút preset, ô nhập vòng, hợp âm riêng từng bước, Phát/Dừng, vị trí đang phát; từ chối rõ ràng nếu section chưa gán (“Chưa gán section nguồn cho: …”).
- Đổi tempo chỉ đổi tempo (test).
- Khi voice vượt âm vực, Lab **từ chối phát như trước** và người quản trị phải tick “Ngoài âm vực · cho nội suy mẫu”; bảng nghe liên tục không âm thầm bỏ qua.

## 5. Số đo kỹ thuật trên fixture (18 kết xuất, 50 WAV)

Công cụ `render-r05-validation.mjs` kết xuất offline qua Chromium bằng đúng Sampler/Scheduler của Lab. Số đo (tất cả từ `render-report.json`):

- Mọi voice được lên lịch đều được khởi chạy (Main A 124/124, Main B 128/128, Fill A 34/34, Fill B 35/35, chuyển tiếp 445/445). Không nốt rớt. `releaseCutoffs` 0.
- Không clip: 0 mẫu ≥ 0,999. Peak −5,85…−8,91 dBFS; RMS ≈ −26,5…−29 dB.
- Tổng stem = Full Mix (sai số ≤ 1e-7).
- Tệp WAV: stereo, 44,1 kHz, 16 bit (kiểm bằng `python3 -I wave`).
- Đo âm vực theo track/section, velocity, độ dài nốt, hợp âm theo ô nhịp: có trong báo cáo.

**Điều những số đo này không cho biết:** groove, cảm giác nhấn, màu âm của mẫu Core so với voice gốc, cân bằng theo tai.

## 6. Lỗi tìm thấy

1. **Lỗi giao diện thật (có từ trước) — đã sửa.** Khi phát bị từ chối, thông báo lấy `check.warnings[0]`, có thể thuộc một track đã được cho phép, trong khi track khác mới là thủ phạm. Sửa bằng hàm `blockingMessage(check)` (nêu đúng cảnh báo của track chặn), dùng ở cả `play` và `playSequence`. **Chưa có test tự động riêng cho nhánh này**; đã thấy thông báo từ chối nêu đúng track khi chạy panel trong Chromium (ví dụ `0:2 → bass: cao độ sau CASM 36–52 vượt âm vực 33–51`). Nên bổ sung test ở lượt sau.
2. **Lỗi do R05 gây ra — đã sửa.** Panel mới dùng class `chord-input` trùng với ô “Hợp âm” cũ; kiểm tra config-restore và Style Manager (`page.locator(".chord-input input")`) hỏng ở lượt đầu vì khớp hai phần tử. Đổi class panel thành `continuous-chords` (CSS tương ứng). Không sửa test cũ. Biện pháp phòng: tránh dùng lại class hiện có; kiểm tra cũ đã bắt được lỗi này đúng như thiết kế.
3. **Lỗi trong công cụ kiểm tra mới (đã sửa trong quá trình phát triển):** selector “Chuỗi section” mơ hồ với nút “Phát chuỗi section” (thêm `exact`); `Promise.race` timeout thành unhandled rejection; bộ lọc cảnh báo quá rộng; nhấn Dừng khi chuỗi một section đã tự kết thúc.
4. Không phát hiện lỗi Engine hay lỗi Core.

## 7. Quyết định thiết kế

- Tái dùng Style Import Lab thay vì tạo trang mới, vì đã có mixer từng track, chọn voice, mapping trống, kiểm tra âm vực, nhập file có xác nhận quyền.
- Công cụ render chỉ **đo và kết xuất**, không sửa Engine. Khi bắt gặp voice vượt âm vực, nó bật `allowOutOfRange` có ghi lại (`overshoot`), có thể tắt bằng `--no-relax`.
- Đầu ra từ file nguồn có bản quyền chỉ để kiểm chứng nội bộ; công cụ yêu cầu `--rights-confirmed`; không đưa ra khỏi gói bàn giao hay vào Git.
- Không đổi voice sang loại khác chức năng. Các voice thay thế Core (`electric-muted` 50–77, `synth-bass` 24–64, `rock-organ`) chỉ được nêu như lựa chọn cho chủ dự án.
- Không đổi Core để “chữa” giới hạn âm vực trước khi chủ dự án nghe ví dụ.

## 8. Giới hạn thật và ví dụ nghe được

(Mọi tệp nằm trong gói bàn giao, thư mục `render-sff2/`; fixture, không phải Style tham chiếu.)

| # | Giới hạn | Số đo | Nghe ở đâu |
| --- | --- | --- | --- |
| L1 | **Bass vượt âm vực +1 bán cung** (Fingered Electric Bass 33–51; nốt cao nhất sau CASM 52 = E3) | 14/18 kết xuất | `full-mix/main-a.wav`, `main-b.wav`, `progressions/A_global.wav` |
| L2 | **Guitar Two vượt +7 bán cung** (Clean Electric Guitar 52–74; tới 81 = A5) | 8/18 | `progressions/C_global.wav`, `C_section.wav`, `B_*.wav`, `D_*.wav` |
| L3 | **Guitar One vượt +2 bán cung** (tới 76 = E5) | 4/18 | `progressions/C_*.wav`, `E_*.wav` |
| L4 | Cân bằng: guitar nổi hơn bass ≈ 12 dB theo đỉnh stem (guitar −8,4 / −10,7 dB, bass −20,1 / −19,8 dB) | — | `stems/main-a/` |
| L5 | Mix tổng nhỏ: RMS ≈ −27 dB, đỉnh −8 dB (master −9 dB mặc định) | — | mọi Full Mix |
| L6 | Khoảng lặng cuối ô nhịp trước chỗ nối section: RMS 120 ms trước nối −41…−47 dB so với ≈ −21 dB sau (≈ 25 dB) vì nốt cuối pattern là cú trống nhỏ. Không tiếng lách tách (bước mẫu lớn nhất tại nối 0,0028–0,0146) | — | `transitions/*.wav`, `loop-join_*.wav` |
| L7 | Chỉ ba key trống (Dance) và bốn key (Standard) được dùng trong fixture; file thật dùng 6 và 9 key — độ phủ mẫu Core cho các key còn lại **chưa kiểm** | — | cần file thật |
| L8 | Kiểm tra “không kẹt nốt” bằng đuôi âm −180 dB là **yếu** (đã thêm 2,3 s đệm) | — | — |
| L9 | Chưa kết xuất fixture 3/4 (Lantern Waltz) và bản A/B đổi voice | — | — |
| L10 | Voice Core là mẫu khác nguồn; màu âm sẽ khác file gốc — chỉ tai chủ dự án quyết định | — | — |
| L11 | Panel nghe liên tục chạy trong Lab dev server; chưa tích hợp vào ứng dụng production | — | — |

## 9. Đề xuất (chỉ dựa trên số đo thật; chờ chủ dự án nghe)

1. **Cấp lại `FunkPopRock.T108.prs`**, rồi chạy lại quy trình để có bộ WAV thật và biết L1–L3, L7 có xảy ra trên dữ liệu gốc không.
2. L1–L3: sau khi nghe, chọn một trong (a) chấp nhận nội suy, (b) thêm mẫu gốc cho bass/guitar ở vùng cao (đây là thay đổi Core, cần duyệt), (c) chuyển Style sang voice khác cùng chức năng. Không chọn thay chủ dự án.
3. L4–L5: nếu nghe thấy lệch, đặt gain mặc định theo CC7/mix của Style và chuẩn hóa mức nghe; làm sau khi nghe.
4. L6: nghe chỗ nối; nếu muốn mượt hơn có thể xét đuôi/crossfade, nhưng đó là thay đổi Engine, không làm trong R05.
5. L8: đo đuôi âm không đệm.
6. Nếu chủ dự án muốn, bổ sung kết xuất Lantern Waltz và A/B voice thay thế có nhãn.

## 10. Tệp thay đổi

Mới/sửa trong `client/src/modules/arranger-studio/`:

- `style-import-lab/audition-scenarios.ts` (mới), `audition-scenarios.test.ts` (mới, 7 test)
- `style-import-lab/ContinuousAudition.tsx` (mới)
- `style-import-lab/StyleImportLab.tsx` (sửa: `playSequence`, panel, `blockingMessage`)
- `style-import-lab/styles.css` (sửa: style panel)
- `tools/check-audition-lab.mjs` (mới), `tools/render-r05-validation.mjs` (mới)

Tài liệu: `docs/arranger-studio/voice-matching-r05.md` (mới), `docs/arranger-studio/audits/MT-05V2-R05-AUDIT.md` (mới), `docs/arranger-studio/audits/evidence/r05/` (mới, 13 tệp nhỏ, không WAV), `PROJECT_STATUS.md`, `CLAUDE.md` (baseline).

Không chạm: `core-sound-library.ts`, `style-authoring/`, `audio-assets`, `worker/`, `db/`, `drizzle/`, `server/`, module khác. Đã kiểm `git status`/`git diff` chỉ gồm các tệp trên.

## 11. Ảnh hưởng regression

Không có test cũ bị đổi hay bỏ. Hai kiểm tra Chromium cũ từng thất bại do lỗi R05 và đã đạt sau khi sửa mã (không sửa test). Số test tăng 7.

## 12. Cần chủ dự án quyết định / chạy lại

1. **Cấp lại `FunkPopRock.T108.prs`** (hoặc xác nhận dùng fixture làm Style kiểm chứng).
2. **Nghe** `index.html` trong gói bàn giao (Full Mix, stem, chuyển tiếp, A–E) và cho biết nhạc có đạt không; đặc biệt L1–L6.
3. Quyết định hướng xử lý L1–L3 sau khi nghe.

Chạy lại:

```bash
ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
node client/src/modules/arranger-studio/tools/render-r05-validation.mjs <thu-muc-ngoai-repo> --source fixture:sff2
node client/src/modules/arranger-studio/tools/check-audition-lab.mjs <thu-muc-ngoai-repo>
```
