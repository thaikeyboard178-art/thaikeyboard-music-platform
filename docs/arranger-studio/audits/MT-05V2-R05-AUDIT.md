# MT-05V2.R05 — Audit: Musical Quality Validation

Nhánh `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R04 `8389e60e58de8f473d27af3ccad5ba30a07c78eb`.
Checkpoint mã nguồn R05: `78b19a2a5c7c5854b36d14f428600aca0f88a7fd` (mã, công cụ, báo cáo Voice Matching, bằng chứng). Lượt chạy lại trên file tham chiếu thật (§1, §5, §8) nằm ở commit tiếp theo, ghi ở cuối §12. Commit chứa Audit này và `PROJECT_STATUS.md` nằm ngay sau checkpoint mã.
Production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`, `main`, Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID âm sắc), Arranger Engine, Authentication, Authorization, Admin Dashboard, hosting, D1/Worker: **không đổi**. Không merge, không deploy, không tạo PR, không migration production. Không bắt đầu R06.

## 1. Kết luận ngắn

- **Chất lượng âm nhạc: CHƯA ĐÁNH GIÁ. Không ghi PASS.** Chỉ chủ dự án nghe và quyết định. Mọi số đo trong Audit này là kỹ thuật (mẫu có được phát không, có clip không, âm vực có khớp không), không phải kết luận về nhạc.
- **Đã chạy lại trên file tham chiếu thật.** Lượt đầu file `FunkPopRock.T108.prs` không có trong môi trường nên R05 chạy trên fixture gốc. Chủ dự án đã cấp lại file; SHA-256 **khớp** `00272bcdb14d8c44b0de6f393465079947ba1d7536ddad23fe065b3d0797f6db`. Ánh xạ đúng chỉ đạo: Main B→Main A, Main C→Main B, Fill In BB→Fill A, Fill In CC→Fill B (note-on thô 558 / 753 / 160 / 198, khớp phân tích đã ghi). Âm thanh nằm trong gói bàn giao; file nguồn và WAV từ file **không nằm trong Git**.
- **Đã làm:** (1) panel “Nghe liên tục” trong Lab (Musical Audition Lab), (2) bộ WAV trên file thật: Full Mix bốn section, 38 stem, chuyển tiếp, loop-join, A–E ở Global và Section (18 kết xuất, 56 WAV), (3) Voice Matching Report đo trên file thật, (4) danh sách giới hạn thật kèm tệp nghe minh họa, (5) một lỗi giao diện thật đã sửa, (6) công cụ chạy lại quy trình.
- **Kết quả kỹ thuật trên file thật:** mọi event được lên lịch đều được khởi chạy (Main A 526/526, Main B 717/717, chuỗi chuyển tiếp 2109/2109), không clip, không cắt release, tổng stem = Full Mix. Mọi key trống khai báo (Dance 6 key, Standard 9 key) có mẫu đích trong Core.
- **Giới hạn thật cần chủ dự án nghe (§8):** nốt vượt âm vực voice Core ở bốn track (bass 5 bán cung dưới, guitar 7 trên, organ 4 trên, guitar thứ hai 2 trên) — kể cả với vòng A mặc định; theo luật Lab hiện có (đã thấy từ chối phát trên fixture) quản trị viên phải bật “Ngoài âm vực”; guitar nổi hơn bass khoảng 10 dB theo RMS; mix tổng nhỏ (RMS ≈ −28 dB); một số khối dữ liệu của file chưa được Runtime phát (OTSc, Auto Start, Ctb2 extension, SysEx). Chưa đề xuất sửa Core hay Engine trước khi nghe.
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
| §4 Reference Style `FunkPopRock.T108.prs`, ánh xạ Main B→A, Main C→B, Fill In BB→A, Fill In CC→B | **Đã chạy trên file thật** (SHA-256 khớp); dữ liệu gốc giữ nguyên, không có pattern thay thế; file và WAV không vào Git | `evidence/r05/render-report-reference-FunkPopRock.json` (số đo tổng hợp) |
| §5 Voice Matching theo track | **Đã đo trên file thật** (10 track, key trống, âm vực, velocity, gate, mix/pan) | [`voice-matching-r05.md`](../voice-matching-r05.md) |
| §6 Kiểm chứng âm nhạc bốn section | **Đã có dữ liệu để nghe; chưa có kết luận nhạc** | WAV Full Mix + stem; số đo (§5) |
| §7 Năm vòng hòa âm A–E, Global và Section | **Đã có ở cả hai chế độ** (10 WAV + 5 preset trong Lab) | `audition-scenarios.test.ts` 7 test; `progressions/` |
| §8 Musical Audition Lab | **Đạt về chức năng** | panel “Nghe liên tục” trong Style Import Lab; `check-audition-lab.mjs` 7/7; chọn Style, Main A/B, Fill A/B, hợp âm, tempo, Play/Stop/Loop, solo/mute/volume, đổi âm sắc qua Sound Library hiện có (TrackMixer đã có) |
| §9 WAV: Full Mix, stem, chuyển tiếp, A–E | **Đã tạo từ file thật** (56 WAV) | gói bàn giao; `index.html` ghi tempo, section, mapping voice, vòng hòa âm từng bản |
| §11 Baseline regression | **Đạt, không mất tính năng R01–R04** | §2 |
| §12 Danh sách lỗi/giới hạn, đề xuất | §8, §9 | — |

## 4. Musical Audition Lab

Bổ sung vào Style Import Lab, tái dùng `TrackMixer`, `compileSffStyle`, `compileArrangement`, `ArrangerPlayer`, Sampler và Sound Library hiện có. **Không có Engine mới và không có hệ quản trị mới.**

- `audition-scenarios.ts`: định nghĩa năm vòng A–E (`C | G | Am | F`; `Am | F | Dm | E7`; `Cmaj7 | G/B | Am7 | F/A`; `Dm7 | G7(b9) | Cm | Cm`; `C, Am7 | Dm7, G7`) và các chuỗi section (Main A, Main B, Fill A, Fill B, Main A → Fill A → Main B, Main B → Fill B → Main A, Main A → Fill A → Main B → Fill B → Main A). `planAudition` dựng dự án nhiều section. **Global Mode:** cả vòng chạy qua các section. **Section Mode:** mỗi Main nhận cả vòng (hoặc lặp), mỗi Fill nhận hợp âm của ô nhịp cuối; có thể gõ hợp âm riêng cho từng bước. Không sửa pattern.
- `ContinuousAudition.tsx`: chọn chuỗi, Global/Section, năm nút preset, ô nhập vòng, hợp âm riêng từng bước, Phát/Dừng, vị trí đang phát; từ chối rõ ràng nếu section chưa gán (“Chưa gán section nguồn cho: …”).
- Đổi tempo chỉ đổi tempo (test).
- Khi voice vượt âm vực, Lab **từ chối phát như trước** và người quản trị phải tick “Ngoài âm vực · cho nội suy mẫu”; bảng nghe liên tục không âm thầm bỏ qua.

## 5. Số đo kỹ thuật trên file tham chiếu (18 kết xuất, 56 WAV)

Công cụ `render-r05-validation.mjs` kết xuất offline qua Chromium bằng đúng Sampler/Scheduler của Lab (tempo 95 BPM, 4/4, master mặc định). Số đo từ `render-report.json`:

- Mọi voice được lên lịch đều được khởi chạy: Main A 526/526, Main B 717/717, Fill A 151/151, Fill B 189/189, chuyển tiếp 2109/2109, loop 1052 và 1434. Không nốt rớt; `releaseCutoffs` 0; đỉnh 34–43 voice đồng thời.
- Số event sau CASM so với note-on thô (vòng A): 526/558, 717/753, 151/160, 189/198 — phần chênh do mask hợp âm CASM, không phải nốt rớt.
- Không clip: 0 mẫu ≥ 0,999. Peak −9,7…−11,6 dBFS; RMS ≈ −27,5…−30,7 dB.
- Tổng stem = Full Mix (≤ 1e-7); WAV stereo 44,1 kHz 16 bit (kiểm bằng `python3 -I wave`, 56/56).
- Biên section (RMS 120 ms trước → sau): Main A→Fill A −27,9→−28,2; Fill A→Main B −27,2→−26,4; Main B→Fill B −34,8→−27,1; Fill B→Main A −29,7→−30,0; loop Main A −27,9→−29,1; loop Main B −34,4→−25,3; bước mẫu lớn nhất 0,027–0,043.
- Hợp âm hiển thị theo ô nhịp cho A–E khớp văn bản vòng (Global chạy cả vòng; Section Mode: Fill nhận ô cuối).
- Cảnh báo importer: chưa phát OTSc; CASM Auto Start chưa hỗ trợ (15 section); Ctb2 extension chưa hỗ trợ (11 section); SysEx chưa hỗ trợ (15 section) — số liệu cả file.

**Điều những số đo này không cho biết:** groove, cảm giác nhấn, màu âm của mẫu Core so với voice Yamaha gốc, cân bằng theo tai, ảnh hưởng của các khối chưa phát.

Lượt chạy trước trên fixture gốc (`lab-original-sff2.sty`, 18 kết xuất, 50 WAV) chỉ là vật thay thế khi chưa có file, **không còn là sản phẩm chính** và không được dùng để kết luận về Style tham chiếu.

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

Mọi tệp nằm trong gói bàn giao, thư mục `render-ref/` (từ file thật). Chủ dự án quyết định có chấp nhận hay không.

| # | Giới hạn | Số đo | Nghe ở đâu |
| --- | --- | --- | --- |
| L1 | **Bass 0:11 xuống thấp hơn voice Core 5 bán cung** (Fingered Electric Bass 33–51; phát từ 28 = E1) | 14/18 kết xuất | `stems/main-a/0-11_bass.wav`, `full-mix/main-a.wav` |
| L2 | **Guitar 0:12 vượt +7 bán cung** (Clean Electric Guitar 52–74; tới 81 = A5) | 14/18 | `stems/main-a/0-12_guitar.wav`, `main-b` |
| L3 | **Organ 0:14 vượt +4 bán cung** (Drawbar Organ 52–72; tới 76 = E5) | 14/18 | `stems/main-a/0-14_organ.wav` |
| L4 | Guitar 0:15 vượt +2 bán cung (tới 76 = E5) | 8/18 | `stems/main-b/0-15_guitar.wav` |
| L5 | Mọi nốt ngoài âm vực được nội suy; theo luật Lab hiện có phát bị từ chối nếu chưa bật “Ngoài âm vực” (từ chối đã thấy trên fixture; công cụ render bật sẵn nên không thử từ chối trên file thật), **kể cả với vòng A mặc định** | — | panel “Nghe liên tục” |
| L6 | Cân bằng: guitar 0:12 nổi hơn bass ≈ 10 dB theo RMS (guitar −33,6 dB, bass −43,4/−48,2 dB; peak −12,2 so với −21,8 dB) dù gain mix của bass (−4,5) cao hơn guitar (−12,5/−16,0) | — | `stems/main-a/` |
| L7 | Mix tổng nhỏ: RMS ≈ −28 dB, peak ≈ −10 dB (≈ 10 dB headroom) | — | mọi Full Mix |
| L8 | Cuối Main B thưa hơn: RMS 120 ms trước nối Main B→Fill B −34,8 dB so với −27,1 dB sau; loop Main B −34,4 → −25,3 dB (khoảng 8–9 dB). Không có nhảy mức lớn tại điểm nối | — | `transitions/*.wav`, `loop-join_main-b_x2.wav` |
| L9 | Velocity rất thấp (10–14, nốt ma) trên guitar chỉ có hai lớp lực; chưa biết có nghe được | — | `stems/*/0-12_guitar.wav` |
| L10 | Khối dữ liệu chưa được Runtime phát: OTSc, CASM Auto Start, Ctb2 extension, SysEx. Chưa biết tác động lên bốn section | — | cần chủ dự án nghe so với Yamaha gốc |
| L11 | Track 0:5 (organ gốc) im với hợp âm trưởng đơn giản (vòng A) vì mask CASM; bass 0:2 im ở vòng C, E | — | `progressions/` |
| L12 | Kiểm tra “không kẹt nốt” bằng đuôi âm yếu (đã thêm 2,3 s đệm) | — | — |
| L13 | Voice Core là mẫu khác nguồn; màu âm khác Yamaha gốc — chỉ tai chủ dự án quyết định | — | — |
| L14 | Chưa kết xuất fixture 3/4 và bản A/B đổi voice; panel chạy trong Lab dev server, chưa tích hợp production | — | — |

## 9. Đề xuất (chỉ dựa trên số đo thật; chờ chủ dự án nghe)

1. Nghe trước. Mọi đề xuất dưới đây chưa được áp dụng.
2. L1–L4: sau khi nghe, chọn một trong (a) chấp nhận nội suy, (b) bổ sung mẫu gốc cho vùng thấp của bass và vùng cao của guitar/organ (thay đổi Core, cần duyệt riêng), (c) chuyển sang voice cùng chức năng có âm vực rộng hơn (ví dụ `rock-organ` 36–88, `electric-muted` 50–77 — chưa thử, đổi màu âm). Không tự chọn thay chủ dự án.
3. L5: nếu chấp nhận nội suy, cho Style đã duyệt lưu sẵn lựa chọn “Ngoài âm vực” theo track để người dùng không cần quyền quản trị mới nghe được — thay đổi nằm ở Style Manager, cần quyết định riêng.
4. L6–L7: nếu nghe thấy lệch, đặt gain mặc định theo mức mẫu Core (không chỉ CC7) và chuẩn hóa mức nghe.
5. L8: nghe chỗ nối Main B; nếu muốn mượt hơn thì xét đuôi/crossfade — thay đổi Engine, không làm trong R05.
6. L10: xác định khối dữ liệu nào ảnh hưởng bốn section trước khi quyết định hỗ trợ thêm trong Runtime.
7. L12: đo đuôi âm không đệm. Bổ sung test tự động cho `blockingMessage`.

## 10. Tệp thay đổi

Mới/sửa trong `client/src/modules/arranger-studio/`:

- `style-import-lab/audition-scenarios.ts` (mới), `audition-scenarios.test.ts` (mới, 7 test)
- `style-import-lab/ContinuousAudition.tsx` (mới)
- `style-import-lab/StyleImportLab.tsx` (sửa: `playSequence`, panel, `blockingMessage`)
- `style-import-lab/styles.css` (sửa: style panel)
- `tools/check-audition-lab.mjs` (mới), `tools/render-r05-validation.mjs` (mới)

Tài liệu: `docs/arranger-studio/voice-matching-r05.md` (mới), `docs/arranger-studio/audits/MT-05V2-R05-AUDIT.md` (mới), `docs/arranger-studio/audits/evidence/r05/` (mới, 14 tệp nhỏ, không WAV, không file nguồn), `PROJECT_STATUS.md`, `CLAUDE.md` (baseline).

Không chạm: `core-sound-library.ts`, `style-authoring/`, `audio-assets`, `worker/`, `db/`, `drizzle/`, `server/`, module khác. Đã kiểm `git status`/`git diff` chỉ gồm các tệp trên.

## 11. Ảnh hưởng regression

Không có test cũ bị đổi hay bỏ. Hai kiểm tra Chromium cũ từng thất bại do lỗi R05 và đã đạt sau khi sửa mã (không sửa test). Số test tăng 7.

## 12. Cần chủ dự án quyết định / chạy lại

1. **Nghe** `index.html` trong gói bàn giao (`render-ref/`: Full Mix, stem, chuyển tiếp, A–E) và cho biết nhạc có đạt không; đặc biệt L1–L8.
2. Quyết định hướng xử lý L1–L5 sau khi nghe.
3. Cho biết có cần kết xuất bổ sung (A/B voice thay thế có nhãn, fixture 3/4) hay không.

Chạy lại:

```bash
ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
node client/src/modules/arranger-studio/tools/render-r05-validation.mjs <thu-muc-ngoai-repo> --source file:<FunkPopRock.T108.prs> --rights-confirmed \
  --map "main-a=Main B,main-b=Main C,fill-a=Fill In BB,fill-b=Fill In CC"
node client/src/modules/arranger-studio/tools/check-audition-lab.mjs <thu-muc-ngoai-repo>
```
