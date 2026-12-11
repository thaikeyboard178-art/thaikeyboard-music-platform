# MT-05V2.R06 — Audit: Admin Style Manager & Mixing Workflow

Nhánh `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R05A `aa5a9d208de33699086f5d00de909d7d7a44f29f`.
Checkpoint mã nguồn R06: `f4438267a120e48097813a5bff4a52d3f97704f9` (mã, test, công cụ, tài liệu, bằng chứng tổng hợp). Commit chứa Audit này, `PROJECT_STATUS.md` và `CLAUDE.md` nằm ngay sau, ghi ở cuối §12.
Production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`, `main`, Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID âm sắc), Arranger Engine (đường tín hiệu, pattern, CASM, Harmony Engine), Authentication, Authorization, Admin Dashboard, hosting, D1/Worker, Module 1–4, Piano Academy: **không đổi**. Không merge, không deploy, không migration production, không bắt đầu R07.

## 1. Kết luận ngắn

- **Chất lượng âm nhạc của Basic Mix: CHƯA ĐÁNH GIÁ. Không ghi PASS.** Chỉ chủ dự án nghe. Mọi số đo ở đây là số đo kỹ thuật. Bảng mục tiêu theo thể loại là giá trị khởi điểm tôi viết theo thực hành mixing thông thường; không lấy từ hồ sơ C và chưa ai nghe đánh giá.
- **Quy trình trọn vẹn đã chạy được trong Chromium** trên Worker thật + D1 thật, hai trình duyệt độc lập (Admin A, Member B), với **ba nhóm thể loại** dùng fixture nguyên bản (được phân phối): Pop (SFF2 4/4), Waltz (Lantern Waltz 3/4), Jazz (Harbor Swing 6/8). Mỗi nhóm: nhập → ánh xạ Section → ánh xạ Voice → đo mức → Basic Mix → Áp dụng → so Trước/Sau → phát chuỗi có đồng hồ mức → chỉnh tay (có Solo) → Lưu Draft → đóng, mở lại → Xuất bản → Member thấy đúng Admin Style Mix. Sau đó Admin sửa **Revision mới** của Waltz: bản đang xuất bản không đổi. 26/26 kiểm tra PASS.
- **Mixing có bốn tầng tách bạch**: Instrument Calibration (dữ liệu chỉ đọc), Basic Mix (bộ tạo sinh bản khởi điểm), Admin Style Mix (lưu cùng Revision), User Mixer (không ghi ngược). Không dùng AI, không EQ/nén/limiter.
- **Solo không bao giờ được lưu**; **Mute được lưu** (giữ hành vi cũ mà bản nghiệm thu R03 yêu cầu) và editor nêu rõ track nào sẽ lưu ở trạng thái tắt.
- **Chưa làm, đang chờ duyệt (§10):** tích hợp vào Admin Dashboard dùng chung (`AdminPage.tsx`, `adminData.ts`) — theo mục 12 của yêu cầu tôi **không sửa** file dùng chung nào trước khi được duyệt; bản vá nháp nằm ngoài cây mã nguồn. Hiện Style Manager chạy trong Lab dev app (`style-import-lab`), chưa gắn vào ứng dụng chính; chạy production còn cần phương án phục vụ trình phân tích Python và Sound Library (xem §10).
- **Không áp dụng guitar −11 dB / organ −9 dB.** Chỉ có đề xuất và phân tích tác động (`instrument-calibration-r06.md`); cần chủ dự án duyệt riêng.

## 2. Kết quả kiểm thử

Lượt đầu và retry ghi riêng. Nhật ký thô nằm trong gói bàn giao (ngoài working tree); số liệu tổng hợp ở `docs/arranger-studio/audits/evidence/r06/`.

| Hạng mục | Baseline R05A | **R06 lượt đầu** | **Retry** |
| --- | --- | --- | --- |
| TypeScript `tsc --noEmit -p tsconfig.json` | PASS | **PASS** | không cần |
| Build `build:static` / `build:sites` / build Lab | PASS | **PASS** (cả ba) | không cần |
| Arranger Studio (Vitest) | 306/306 | **334/334** (29 file) | không cần |
| Python (4 file `test_*.py`) | 12/12 | **12/12** | không cần |
| Full regression (`vitest run`) | 1898/1898 sau retry | **1926/1926** (171 file) | không cần |
| Sites smoke (`pnpm test:sites`) | 5/5 | **5/5** | không cần |
| Chromium config-restore | 12/12 | **12/12** | không cần |
| Chromium Style Manager | 32/32 | **FAIL**: 18 kiểm tra PASS rồi dừng ở kiểm tra 19 (xem dưới) | **32/32** (chạy lại hai lần độc lập, đều 32/32) |
| Chromium 24 preset (`live24.cjs`) | 24/24 | **24/24** | không cần |
| Chromium Core Sound | exit 0 | **exit 0** | không cần |
| Chromium Audition Lab | 7/7 | **7/7** | không cần |
| Chromium cô lập IndexedDB | PASS | **PASS** | không cần |
| Chromium R05A (`check-r05a-mix.mjs`) | PASS | **PASS** (6 lần nạp hồ sơ, 3 kiểm tra trang) | không cần |
| Hai trình duyệt Worker + D1 (`check-style-server.mjs`) | 23/23 | **23/23** | không cần |
| Sao lưu/khôi phục D1 | 14/14 | **14/14** | không cần |
| **Mới:** Chromium workflow R06 (`check-r06-workflow.mjs`) | — | **26/26** trên bản cuối (xem “Lượt phát triển” dưới) | không cần |

**Về lỗi ở lượt đầu của Chromium Style Manager.** Kiểm tra dừng ở `check-style-manager.mjs:313`: sau khi bấm “Gỡ xuất bản”, chuyển sang tab “Thư viện người dùng” rồi quay lại “Quản lý kho”, kịch bản **đếm ngay** số dòng `data-status="unpublished"` và thấy 0. Nguyên nhân: `StyleCatalogAdmin` được dựng lại khi chuyển tab (`StyleManager.tsx:71`, `tab === "admin" &&`) và nạp danh sách **bất đồng bộ** (`StyleCatalogAdmin.tsx:46`); kịch bản không chờ danh sách nạp xong trước khi đếm. Đây là cuộc đua của kịch bản cũ, không do R06 đổi hành vi (R06 không đụng `StyleCatalogAdmin`/`StyleManager`). Bằng chứng: cùng kịch bản đạt 32/32 trong ba lần chạy khác của cùng cây mã (một lần ngay trước đó, hai lần chạy lại độc lập). **Tôi không sửa kịch bản cũ** để che; đề nghị chủ dự án cho phép thêm bước chờ (`waitFor` dòng đầu tiên) ở một task bảo trì riêng. Chưa chứng minh bằng chạy lặp trên checkpoint R05A; kết luận “đua của kịch bản” dựa trên đọc mã và hành vi quan sát.

**Lượt phát triển của `check-r06-workflow.mjs` (kịch bản mới, ghi trung thực).** Trong lúc viết kịch bản, các lần chạy đầu dừng vì lỗi của chính kịch bản chứ không phải lỗi sản phẩm: đếm hai bản `basic-mix` (tab Import Lab bị ẩn vẫn nằm trong DOM → chuyển sang bộ chọn `:visible`); chuỗi 5 bước mặc định không phát được với Style chỉ có Main A/B (Jazz) → kịch bản chọn chuỗi “Main B”; Waltz Fill A và Harbor Main B có nốt bass ngoài âm vực của âm sắc nên phép **đo** dừng với thông báo rõ “cho phép dời mẫu ngoài âm vực” → kịch bản bật tùy chọn đó như người nghe sẽ làm (đây là hành vi đúng của sản phẩm: lỗi hiển thị đúng cho quản trị viên). Lần chạy cuối trên bản build cuối: 26/26, 0 lỗi console.

Số test mới: +28 Vitest (`basic-mix.test.ts` 17, `mixer-workflow.test.ts` 11). Không test cũ nào bị sửa hay bỏ. Một công cụ bàn giao cũ (`tools/render-r05a-mix.mjs`) được mở rộng thêm tùy chọn (`--labels`, bỏ qua kịch bản cần section chưa gán); hành vi mặc định không đổi và `check-r05a-mix.mjs` vẫn PASS.

## 3. Đối chiếu yêu cầu R06

| Yêu cầu | Trạng thái | Chỗ xem |
| --- | --- | --- |
| §1 Phương án C chỉ là cấu hình FunkPopRock, **không** là mixer mặc định cho mọi Style | Giữ: Basic Mix không dùng số của C (có test “không bằng C” và bảng mục tiêu riêng theo nhóm) | §5, `basic-mix.test.ts` |
| §3 Quy trình Import → Mapping → Basic Mix → Audition → Manual → Draft → Publish trong giao diện, không JSON/commit/build | Có (Chromium, hai trình duyệt) | §6 |
| §4 Style Library (danh sách, tìm kiếm, Category, Draft/Published, Revision History, Nhân bản, Unpublish, Hard Revoke) | Có từ R03/R04, không đổi, regression PASS | tab “Quản lý kho” |
| §4 Import Style (định dạng, phân tích Section/Track, Voice Mapping, Drum Mapping, kiểm tra quyền, tương thích) | Có từ R02–R04; R06 thêm vai trò track, nhãn CASM-alternate | `StyleImportLab`, `TrackMixer` |
| §4 Style Editor (tên, thể loại, tempo, nhịp, mô tả, Section/Track/Sound Mapping, Mixer, Audition) | Có; Style đã lưu nay có cùng cột nghe thử + Basic Mix + mixer có đồng hồ | `SavedStyleEditor` |
| §4 Tích hợp Admin Dashboard hiện có | **CHƯA** — chờ duyệt (hạ tầng dùng chung) | §10 |
| §4 Màu `#FF583B`, tối giản, desktop trước; Mixer/Playback không phải cuộn dài | Có: hai cột, cột studio dính (Playback + Nghe liên tục + Basic Mix + Mixer); `--brand: #FF583B` | §7 |
| §5 Bốn tầng mixing | Có, tách trong mã và tài liệu | `basic-mix-r06.md` |
| §6 Instrument Calibration từ báo cáo 24 âm sắc; không chuẩn hóa máy móc; không áp −11/−9 | Có (dữ liệu chỉ đọc + đề xuất chưa áp dụng) | `instrument-calibration-r06.md` |
| §7 Basic Mix: tái dùng được, theo genre/vai trò/âm sắc/calibration/Source Mix/số đo; Áp dụng/Giữ Source Mix/sửa tay/so sánh/Reset; không AI | Có | §5 |
| §8 Manual Mixer: tên, vai trò, âm sắc, Volume, Pan, Mute, Solo, đồng hồ, cảnh báo clip, Master + Master Meter, đổi trực tiếp không mất vị trí, CASM-alternate, Solo không lưu, khôi phục chính xác | Có (đồng hồ là nhánh `AnalyserNode`; `setMix` làm mượt có sẵn) | §4, §6 |
| §9 Audition tích hợp: chọn Section, chuỗi, Global/Section Mode, hợp âm, Tempo, Play/Stop/Loop, đổi âm sắc, Mixer | Có trong cả editor nhập và editor Style đã lưu | §6 |
| §10 Publish: Draft không hiện, sửa Draft không đổi bản xuất bản, Revision mới giữ bản cũ, người dùng nhận Style/Category/Tempo/Section/Sound Mapping/Admin Style Mix, không xuất bản khi thiếu quyền | Có (R04 + Chromium R06) | §6 |
| §11 Không UI admin song song | Giữ: dùng chính `StyleManager` có sẵn | §7 |
| §12 Liệt kê file dùng chung và xin duyệt trước khi sửa | Làm ở §10; **chưa sửa file nào** | §10 |
| §13 Xem trước tương tác, quy trình 12 bước, Basic Mix ≥3 nhóm thể loại, không tự đánh PASS âm nhạc | Có (gói bàn giao: ảnh chụp, trang nghe Trước/Sau cho 3 nhóm) | §5, §6 |
| §14 Regression baseline; báo lượt đầu và retry riêng | Có | §2 |
| §15 Audit, Basic Mix spec, checkpoint, PROJECT_STATUS | Có | §12 |

## 4. Mã đã thêm hoặc sửa (chỉ Module 5, `client/src/modules/arranger-studio/`)

Thêm:

- `style-library/basic-mix.ts` — bộ tạo Basic Mix thuần, xác định (vai trò, nhóm thể loại, bảng mục tiêu, thuật toán).
- `style-library/instrument-calibration.ts` — 24 hàng chỉ đọc từ R05A; `proposedInstrumentOffsetsDb` và `proposedOffsetsApplied = false`.
- `style-library/mixer-state.ts` — `persistentMixer` (bỏ Solo), `sameStoredMixer`, `mixerNotes`.
- `style-manager/measure-stems.ts` — đo từng track một mình qua engine thật (`renderAudition`, ITU-R BS.1770).
- `style-manager/BasicMixPanel.tsx`, `LevelMeter.tsx`, `use-levels.ts`, `mix-input.ts`, `workbench.css`.
- `tools/loudness.d.mts`, `tools/check-r06-workflow.mjs`.
- Test: `style-library/basic-mix.test.ts`, `style-library/mixer-workflow.test.ts`.
- Tài liệu: `docs/arranger-studio/basic-mix-r06.md`, `instrument-calibration-r06.md`, `admin-style-manager-r06.md`.

Sửa:

- `sampler.ts`, `player.ts` — **thêm** nhánh đo (`AnalyserNode` gắn song song sau pan và sau master), `levels()`, `resetClipping()`. Đường tín hiệu âm thanh không đổi: mọi nhánh đo chỉ là điểm gắn thêm, nên bản nghe không khác.
- `style-import-lab/StyleImportLab.tsx`, `TrackMixer.tsx`, `main.tsx` — bố cục hai cột, Basic Mix, đồng hồ, nhãn vai trò, Solo không lưu, so sánh Trước/Sau.
- `style-manager/SavedStyleEditor.tsx` — cùng bố cục + Nghe liên tục + Basic Mix + đồng hồ; Solo không lưu/không làm “chưa lưu”; khôi phục mixer qua `persistentMixer`.
- `tools/render-r05a-mix.mjs` — thêm `--labels` và bỏ qua kịch bản cần section chưa gán (mặc định không đổi).
- `CLAUDE.md`, `PROJECT_STATUS.md` — số baseline, mục R06.

## 5. Basic Mix: kiểm chứng trên ba nhóm thể loại (số đo kỹ thuật, **chưa phải đánh giá âm nhạc**)

Đặc tả đầy đủ: `docs/arranger-studio/basic-mix-r06.md`. Dữ liệu thô: `evidence/r06/r06-basic-mix-evidence.json`, `evidence/r06/render-summary.json`.

Nguồn: toàn bộ là fixture nguyên bản của THAIKEYBOARD (được phân phối); không dùng `FunkPopRock.T108.prs` hay WAV từ nó. Mỗi nhóm đo từng track riêng (gain 0 dB) trên Main/Fill đã gán, xem trước, rồi áp dụng. Cột “Trước” là Source Mix (Yamaha CC7×CC11); “Sau” là gain sau Áp dụng (dB trên thanh trượt).

**Pop — Fixture SFF2 (4/4), nhóm `pop`** · dựa trên số đo, giữ tổng độ lớn, hạ chung 2,7 dB chừa headroom:

| Track | Vai trò | Trước | Sau |
| --- | --- | --- | --- |
| 0:10 Standard Kit 1 | Trống/nhịp chính | −2,7 | **+3,0** |
| 0:9 Dance Kit | Bộ gõ phụ | −3,2 | **+6,0** (chạm giới hạn) |
| 0:2 / 0:11 ElectricBass Cool! | Bass | −3,2 / −3,2 | **+4,0 / +4,1** |
| 0:12 SlideSolid Cool! | Hòa âm 1 | −2,7 | **−13,0** |
| 0:13 GrandPiano Live! | Hòa âm 2 | −3,2 | −2,7 |
| 0:14 CurvedBars Cool! | Nền | −4,1 | −8,9 |
| 0:15 SlideSolid Cool! | Giai điệu | −3,2 | −10,0 |

**Waltz — Lantern Waltz (3/4), nhóm `waltz`** · dựa trên số đo, hạ chung 0,5 dB:

| Track | Vai trò | Trước | Sau |
| --- | --- | --- | --- |
| 0:10 Kit | Trống/nhịp chính | −3,3 | **+6,0** (chạm giới hạn) |
| 0:11 Bass | Bass | −2,7 | +0,3 |
| 0:3 Piano | Hòa âm 1 | −3,2 | −0,6 |
| 0:5 Warm Pad | Nền | −4,4 | −13,4 |
| 0:8 Flute | Giai điệu | −4,0 | −4,1 |

**Jazz — Harbor Swing (6/8), nhóm `jazz`** · dựa trên số đo; ba track, thay đổi nhỏ (|Δ| ≤ 1,0 dB).

Hai tham số mô tả ảnh hưởng: sau khi so độ lớn tổng bằng một độ dịch Master duy nhất (không nén/limiter) giữa Source Mix (A) và Basic Mix (B): Pop cần +2,9 dB Master cho B (do hạ chung chừa headroom), Waltz +0,7 dB, Jazz −0,2 dB (`render-summary.json`).

**Điều tôi quan sát và cần chủ dự án nghe thay vì tin số:**

1. Trên Pop và Waltz, bộ tạo **đẩy trống/bộ gõ lên rất mạnh** (+9 dB, chạm +6 dB) và **hạ guitar/pad mạnh**. Hướng hạ các track guitar/đàn phím có Instrument Gain cao phù hợp phát hiện R05A (mẫu guitar to hơn bass ~11 dB); tôi chưa kiểm từng âm sắc được chọn cho các track Pop này. Nhưng mức đẩy trống đến giới hạn thanh trượt có thể do số đo LUFS tích hợp đánh giá thấp trống thưa; đây là điểm nhiều khả năng cần chỉnh tay hoặc chỉnh bảng mục tiêu sau khi nghe.
2. Bảng mục tiêu theo nhóm chưa được ai nghe đánh giá. Kết quả là **bản khởi điểm để quản trị viên nghe và sửa**, đúng như yêu cầu, không phải bản mix cuối.
3. Với Style chỉ có hai Main (Jazz), bộ tạo thay đổi rất ít; hợp lý vì Source Mix gần cân bằng, nhưng chưa có đánh giá bằng tai.

Gói bàn giao có trang nghe **Source Mix ↔ Basic Mix** (cân độ lớn) cho cả ba nhóm, mỗi nhóm 4–5 kịch bản (Main A, Main B, chuỗi, hai vòng hòa âm) kèm bảng mixer dB và độ lớn từng stem.

## 6. Quy trình 12 bước: bằng chứng Chromium (`check-r06-workflow.mjs`, 26/26)

Môi trường: Worker thật trên workerd + D1 persist (Miniflare), proxy đăng nhập thử; UI từ Lab dev server (cùng nguồn). Hai trình duyệt độc lập, hai tài khoản.

| Bước | Kiểm tra | Kết quả |
| --- | --- | --- |
| 1 Import | Nạp fixture, xác nhận quyền, phát hiện section/track | PASS (3/3 nhóm) |
| 2 Section Mapping | Gán Main A/B (và Fill) | PASS |
| 3 Voice Mapping | Waltz: chọn Warm Pad/Rock Kit, bỏ MIDI 109; cho phép bass ngoài âm vực | PASS |
| 4 Basic Mix | Chọn thể loại → đo → xem trước (“dựa trên số đo”) → Áp dụng; ≥2 track đổi; Pan/Mute giữ nguyên | PASS (3/3) |
| 5 So sánh | Nghe TRƯỚC/SAU; mixer trên màn hình không đổi khi nghe TRƯỚC | PASS |
| 6 Play | Phát chuỗi; đồng hồ ≥2 track + Master có tín hiệu; chỉnh Volume lúc đang phát, **vị trí phát tiếp tục** | PASS |
| 7 Manual Mix | Bật Solo một track | PASS |
| 8 Save Draft | Lưu lên server; đọc lại Revision 1 qua API: **không Solo nào được lưu**, Volume khớp từng track, Master khớp | PASS |
| — | Draft **không hiện** với Member (danh sách rỗng, đọc trực tiếp trả 404) | PASS |
| 9 Đóng và mở lại | Tải lại trang, mở từ “Quản lý kho”: Volume/Mute/Master khôi phục đúng, **Solo tắt**; Style đã lưu phát được, đồng hồ chạy | PASS (3/3) |
| 10 Publish | Xuất bản từ danh sách (kiểm tra xác nhận quyền như R04) | PASS |
| 11 Member | Trình duyệt khác thấy Style đúng Category, đúng nhịp/tempo, nghe thử được; **tài liệu Member nhận có `mixer` bằng đúng Admin Style Mix** | PASS (3/3) |
| 12 Revision mới | Waltz: sửa một Volume, lưu Draft 2; Member vẫn nhận Revision 1; mixer Revision 1 không đổi; Draft 2 mang giá trị mới | PASS |

Ảnh chụp từng bước nằm trong gói bàn giao (không nằm trong Git).

## 7. Giao diện

- **Hai cột trên desktop (≥1181 px).** Trái: nguồn + ánh xạ Section + thiết lập nâng cao + cảnh báo. Phải (cột studio dính, cuộn riêng): Phát/Dừng + Hợp âm, Nghe liên tục, Basic Mix, Mixer. Thanh Phát/Dừng ở đáy màn hình vẫn giữ. Trước R06 trang nhập dài 2322 px một cột; nay 1505 px, và Playback + Mixer luôn trong tầm tay.
- Mixer mỗi track hai dòng gọn: tên + vai trò + âm sắc + Solo/Mute; Volume + đồng hồ + Pan. Ghi chú CASM-alternate (“Thay thế theo CASM với kênh …”).
- Màu nhấn `#FF583B` cho nút chính, thanh trượt, trạng thái đang chọn; chữ/link dùng sắc đậm hơn (`#c8381c`) vì chữ trắng trên `#FF583B` chỉ đạt tương phản ≈3,2:1 (không đạt AA cho chữ thường). Nút chính dùng chữ đậm tối màu.
- Dưới 1181 px xếp một cột như cũ; kiểm tra tràn ngang ở 1280, 820 và 390 px: PASS (Style Manager check).

## 8. Quyết định thiết kế (có lý do)

- **Solo không lưu, Mute lưu.** Kiểm tra cũ (nghiệm thu R03) yêu cầu Mute còn lại sau khi tải lại; tôi không sửa kỳ vọng cũ. Vì vậy Mute được lưu nhưng báo rõ trong editor (“N track đang Mute và sẽ được lưu ở trạng thái tắt”). Nếu chủ dự án muốn Mute cũng không lưu, đó là một thay đổi hành vi riêng cần quyết định.
- **Không đổi schema Style.** Vai trò track được suy ra mỗi lần (kênh đích SFF nếu có, sau đó nhãn/họ âm sắc/âm vực); quản trị viên ghi đè trong bảng xem trước chỉ trong phiên. Thêm trường vai trò vào schema là thay đổi lớn hơn, để dành cho quyết định sau.
- **Đo thật qua engine, không giả lập.** Mỗi track render riêng ở 0 dB qua `renderAudition`, K-weighting + gating theo `tools/loudness.mjs`. Track không phát trong đoạn đo (nhánh CASM vắng) dùng số của track cùng âm sắc hoặc bảng hiệu chuẩn và được đánh dấu `*`.
- **Đo là bất đồng bộ và hủy được** (nút “Hủy đo”); không chặn giao diện.
- **Engine đã hỗ trợ đổi mix trực tiếp** (`setMix` làm mượt 12 ms, không dựng lại graph), nên không cần thay đổi engine ngoài đồng hồ đo; kiểm bằng test (cùng bus được tái dùng) và Chromium (vị trí phát tiếp tục).

## 9. Lỗi, giới hạn, rủi ro

- **Style Manager chưa nằm trong ứng dụng chính.** Nó chạy trong Lab dev app. Nhập Yamaha cần trình phân tích Python (Pyodide chạy trong trình duyệt) và Sound Library Core phục vụ từ máy chủ; hai phần này chưa có đường phục vụ production (R04 đã để ngỏ vấn đề lưu trữ mẫu âm). Cần phương án riêng (§10).
- **Chromium Style Manager có một cuộc đua của kịch bản cũ** (§2); chưa sửa.
- **Đo yêu cầu phát được** (Style đã gán đủ Section, bass ngoài âm vực phải được cho phép trước, như khi nghe). Đây là hành vi đúng; thông báo lỗi nêu rõ track và nốt.
- **Phép đo LUFS tích hợp thiên lệch với bộ gõ thưa** (xem §5). Chỉ chủ dự án nghe mới quyết định bảng mục tiêu có cần chỉnh.
- **Tab Import Lab ẩn vẫn nằm trong DOM** khi mở tab khác (hành vi có từ R03); kịch bản mới dùng bộ chọn `:visible`.
- **Vai trò ghi đè không được lưu** (xem §8).
- Những hạng mục “Hard Revoke, Nhân bản, Category” dùng nguyên R03/R04; R06 không thêm giao diện mới cho chúng.

## 10. Hạ tầng dùng chung — XIN DUYỆT (chưa sửa gì)

Theo mục 12: **trước khi sửa thành phần dùng chung tôi liệt kê file, phạm vi và tác động**. Đề xuất sau là phần duy nhất của R06 chạm ngoài Module 5.

**File dự kiến sửa** (bản vá nháp: `r06-shared-infra/proposed-admin-nav.patch` trong gói bàn giao, **không nằm trong Git, chưa áp dụng, chưa kiểm tsc/test**):

1. `client/src/features/admin/AdminPage.tsx` — thêm một mục điều hướng “Style Manager” (+ icon), một `React.lazy` nạp `StyleManager` (chỉ nạp khi mở mục), và một `case "styles"` trong `view()`. Khoảng +9 dòng.
2. `client/src/features/admin/adminData.ts` — thêm `"styles"` vào kiểu `Section`. +1 dòng.
3. (Tùy chọn) `client/src/features/admin/AdminPage.test.tsx` — thêm một kiểm tra mục điều hướng mới; test cũ giữ nguyên.

**Phạm vi:** chỉ trang Admin Dashboard `/admin/styles`. Không đổi route trong `App.tsx`, không đổi Authentication/Authorization (trang đã chỉ cho quản trị viên; API Style vẫn do Worker kiểm quyền phía máy chủ), không đổi XP/Scoring/User Management/D1.

**Tác động:** (a) bundle Dashboard không đổi (mục nạp lười); (b) cần nhập CSS của Style Manager (`style-import-lab/styles.css`, `manager.css`, `workbench.css`) khi mục mở, nếu không giao diện thiếu kiểu — dự kiến import trong chính `StyleManager`, thuộc Module 5, nhưng việc đó phải được kiểm không làm rò CSS sang phần còn lại của Dashboard (các lớp `.panel`, `.primary` có thể trùng); (c) `catalog-instance` hiện chọn kho cục bộ hoặc máy chủ theo `?library=server`; trong Dashboard cần mặc định kho máy chủ; (d) **chưa giải quyết** nhập Yamaha trong production (Pyodide/trình phân tích Python + Sound Library Core) — cần quyết định riêng về nơi phục vụ.

Tôi không dùng AI API, không thêm dịch vụ, không đổi hosting.

**Câu hỏi duyệt (tách riêng ở cuối thông báo bàn giao):** chủ dự án có cho phép sửa hai file `AdminPage.tsx` và `adminData.ts` (và tùy chọn thêm một test vào `AdminPage.test.tsx`) để thêm mục “Style Manager” vào Admin Dashboard hay không.

## 11. Đề xuất khác (chưa áp dụng)

- Instrument Calibration: giữ nguyên, hoặc tạo phiên bản âm sắc mới cho guitar/organ (xem `instrument-calibration-r06.md`). Cần quyết định riêng.
- Sau khi nghe Trước/Sau cho ba nhóm, chủ dự án cho biết nhóm nào cần chỉnh bảng mục tiêu (ví dụ giảm mức đẩy trống) rồi tôi chỉnh theo đó. Nên nghe cả Style khác ngoài ba fixture, vì fixture nhỏ (3–8 track).
- Task bảo trì riêng: thêm `waitFor` vào kiểm tra đếm “unpublished” của `check-style-manager.mjs`.

## 12. Checkpoint, an toàn, việc chủ dự án cần làm

- Checkpoint mã nguồn R06 (mã, test, công cụ, tài liệu): `f4438267a120e48097813a5bff4a52d3f97704f9`. Audit + `PROJECT_STATUS.md` + `CLAUDE.md` ở commit kế tiếp (hash ghi ở bàn giao).
- `main` vẫn `8d960db691aee07c9efff226f468ee6bff9ceb9b`; không force push, không viết lại lịch sử; không PR.
- Không có mẫu âm thanh, ZIP hoặc WAV nào trong Git. WAV/ảnh chụp/trang nghe nằm trong gói bàn giao ngoài cây mã nguồn.
- Không dùng dữ liệu tham chiếu Yamaha trong quy trình xuất bản: ba fixture là nguyên bản dự án.

**Cần chủ dự án:** (1) nghe Source ↔ Basic Mix cho Pop, Waltz, Jazz và cho biết bản nào chấp nhận được, bản nào cần chỉnh bảng mục tiêu; (2) quyết định về tích hợp Admin Dashboard (§10); (3) quyết định về Mute có lưu hay không, và về Instrument Calibration; (4) nghiệm thu hoặc yêu cầu sửa. Chưa bắt đầu R07.
