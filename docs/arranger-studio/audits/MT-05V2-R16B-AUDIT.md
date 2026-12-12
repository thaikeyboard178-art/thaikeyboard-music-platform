# MT-05V2.R16B — Audit: sửa chất lượng âm nhạc (Auto Voice Mapping, Sample Mapping, Intro/Outro, Style Generator)

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ `e21ac66` (R16). Đã `git fetch` ngay trước khi commit: không có commit nào của Codex trên nhánh này, nên không có thay đổi triển khai nào cần hợp nhất.
- **Không đổi:** production V42, `main`, Modules 1–4, Piano Academy, auth/DB/shared/router/hosting/build/deploy, `package.json`, Arranger Engine, giao diện, **số preset Sound Library (vẫn 126)**. Không PR, không merge, không deploy, không API trả phí.
- **Bối cảnh:** chủ dự án nghiệm thu trên staging và **không chấp nhận R15 và R16** (nhiều track cùng Piano, Knight Upright thiếu mẫu ở velocity 85/118, Outro không tự xử lý, bộ sinh Style sai nhịp/phong cách). Đây là lỗi chất lượng sản phẩm, được xử lý theo nguyên nhân gốc dưới đây.
- **Chưa làm / giới hạn trung thực:** **chưa nghe bằng tai** (không có người nghe trong phiên này); bộ sinh vẫn là **bộ soạn theo luật, không phải AI** và biến thể của một Style lặp vòng như Funk Pop Rock là thay đổi **khiêm tốn có chủ đích** (mục 5, 9).

## 1. Auto Voice Mapping — nguyên nhân gốc và cách sửa

**Tái hiện bằng mô phỏng, không đoán.** Chạy `decideRegisters` trên 440 cặp (preset × âm vực) của 126 preset: **118 lần đổi âm sắc, 69 lần đổi sang `piano`** từ guitar, kèn, sax, synth, bộ gõ giai điệu… Đây chính là "nhiều track cùng Piano".

| Nguyên nhân | Chỗ trong mã | Sửa |
|---|---|---|
| Khi nốt vượt âm vực quá 12 bán cung, `decideRegisters` đổi sang **bất kỳ họ nào** phủ được âm vực; Piano (21–108, dời 0) luôn thắng | `style-import-lab/auto-style.ts` | **Không bao giờ rời nhóm âm sắc (`group`)** của preset đang chọn và không chọn preset có điểm chức năng thấp hơn; thay vào đó **sampler dời cao độ** mẫu gần nhất. Ứng viên chỉ được chọn trong cùng nhóm và phải giảm ≥ 3 bán cung dời |
| Khi không có âm sắc, track bị tắt tiếng với lời giải thích mơ hồ | `decideCoverage` | Thông báo rõ **giới hạn của Sound Library** (program, họ) và vẫn tắt tiếng thay vì gán âm sắc sai; không dùng Piano thay thế chung |
| Chấm điểm chức năng chỉ theo họ GM thô + chương trình; `ImportInstrument` không biết `group` | `sff-style.ts` `functionScore` | Thêm `group`, `role` vào kiểu; điểm: **chương trình GM khớp** (+1000, ưu tiên preset sinh cho chương trình đó) → **nhóm âm sắc của chương trình** (+400, bảng `timbreGroupsOfProgram`) → họ GM (+200) → họ thô (+100); guitar chương trình 24–31 không chọn preset `lead`. Pack hiện đại (có `group`) mà điểm < 400 thì **không có gợi ý** (báo giới hạn) thay vì khớp tên thô |
| Dữ liệu sai: French Horn khai báo chương trình 69 (English Horn, họ woodwind) | `expansion.json`, `tools/expansion_recipes.py` | Bỏ 69 khỏi `french-horn-sus` (English Horn nay về nhóm woodwind) |

Bank Select MSB/LSB đã được dùng sẵn từ R14 (kit, voice đã duyệt theo bank qua `stageVoices`); R16B thêm thứ tự ưu tiên theo yêu cầu: **loại âm sắc → họ → đặc tính → âm vực/artikulation → chất lượng mẫu**.

**Bảng 128 chương trình GM → preset** (test `r16b-mapping.test.ts`): mọi chương trình có nhóm âm sắc phù hợp đều được gán preset **thuộc nhóm đó**; chương trình ≥ 4 **không** bao giờ rơi về `acoustic-piano`. Ví dụ đã kiểm: 24→nylon-guitar, 25→steel-guitar, 27→guitar sạch, 29→overdrive-guitar, **30→distortion-guitar**, 32→bass đôi (ergo-pizz-bass), 33→bass điện, 16→organ, 48→strings, 65/66→sax, 56→trumpet, 4→rhodes. **Giới hạn thật còn lại (báo, không che):** chương trình **47 Timpani** và **120–127 Sound FX** không có âm sắc đúng loại trong Sound Library 126 preset → track được tắt tiếng **kèm thông báo rõ**, không gán Piano. (Mở rộng Sound Library nằm ngoài phạm vi R16B.)

**Style thật Funk Pop Rock** (`r16b-real-style.test.ts`, file chỉ ở máy, không vào Git): 10 track → Standard Kit/Dance Kit→kit trống, ElectricBass→`bass` (bass điện), GrandPiano×2→`piano`, CurvedBars×2→`organ`, SlideSolid×2→`guitar` (guitar điện sạch); **không track nào bị tắt, không đổi cross-family**, chỉ thông báo bass dời 5 bán cung.

## 2. Sample Mapping — cơ chế chung, không sửa riêng Knight Upright

- **Nguyên nhân:** cả bước kiểm tra lúc dựng (`noteSound`) lẫn lúc phát (`SoundBank.select`) yêu cầu **đúng lớp velocity**; preset có lớp một phần (Knight Upright chỉ 1–70, `rock-kit` 1–87) làm nốt velocity 85/118 **báo thiếu mẫu**, còn nốt trống thì **bị bỏ lặng lẽ**.
- **Sửa:** hàm thuần `chooseSample` (`sound-bank.ts`): lớp chứa velocity thắng; nếu không có thì dùng **lớp gần nhất** (khoảng cách tới dải velocity); rồi chọn gốc gần nhất theo cao độ và để sampler **dời cao độ**; articulation **không bao giờ bị lẫn**. `noteSound` dùng cùng quy tắc (không còn lỗi/bỏ nốt vì velocity).
- **Dữ liệu:** nguồn VCSL của Knight chỉ có một lớp → lớp duy nhất nay phủ **1–127** (`expansion.json`, 23 mẫu) và trình dựng `expansion_build.py` luôn mở lớp lớn nhất tới 127 cho mọi preset mới. Không đổi file mẫu (gói tài nguyên `r15-core-sound-assets.tar` và SHA-256 giữ nguyên, không cần đóng gói lại).
- **Test** (`r16b-mapping.test.ts`): **cả 126 preset × velocity 1–127 × mọi phím/hit** đều có mẫu (không thiếu); riêng Knight 70/71/85/100/118/127; lớp một phần; giữ cao độ và articulation.

## 3. Intro / Outro

**Nguyên nhân:** Funk Pop Rock có `Intro A` (1 ô nhịp) và `Ending A` (2), `Ending B` (4), `Ending C` (5), nhưng bản đồ section tham chiếu cố định (khớp checksum) **không có intro/outro**, và `suggestSectionMapping` lấy section đầu tiên theo tên bất kể độ dài; engine chỉ chạy Intro/Outro **một ô nhịp**, nên bị loại.

**Sửa:**

1. Ưu tiên section **một ô nhịp có sẵn** của file (Intro A); nếu không, chọn section ngắn nhất.
2. `withDerivedSections` (idempotent): với Intro/Ending dài hơn một ô nhịp, lấy **trọn một ô nhịp có nhạc cuối cùng** làm section dẫn xuất `<tên> · ô cuối` (ô kết/cadence và nốt chốt của Ending, ô dẫn vào Main của Intro). **Không cắt MIDI tùy tiện:** giữ nguyên thời điểm và velocity mọi nốt bắt đầu trong ô đó; nốt kéo từ ô trước được đếm là `carryIn` và báo; section gốc không đổi; thông báo "Section một ô nhịp lấy trọn ô nhịp…" hiện trong báo cáo.
3. Luật engine "Intro chỉ trống": track giai điệu của ô Intro không đưa vào Intro và **được báo** (không rơi lặng lẽ).
4. Lab: `StyleImportLab` gọi `withDerivedSections` khi mở file; `autoProcess` trả `source` đã có section dẫn xuất.

Funk Pop Rock: **cả 6 section phát được** — Intro A, Main B, Main C, Fill In BB, Fill In CC, **Ending A · ô cuối** (trước đây chỉ 4).

## 4. Phân tích Funk Pop Rock trước khi sinh lại bộ sinh

Phân tích thật từ file (16 bước/ô nhịp, 95 BPM, thẳng):

| Vai | Điều file thực sự làm |
|---|---|
| Trống | Snare **backbeat** ở bước 4 và 12 (velocity cao), snare **ghost** nhỏ ở 1, 9, 15; kick ở 0, 7/8, 10, 13/14 (kiểu funk, đẩy trước phách 3); hi-hat nửa nhịp có **nhấn theo vị trí**; một track gõ phụ 16 nốt; fill ở ô nhịp cuối |
| Bass | Rơi gần như **đúng vào kick** (khóa kick–bass ≈ 0,97), nốt gốc ở phách 1, đệm ở 14 |
| Piano | Stab ở 0, 10, 12 (chừa chỗ giữa), **độ dài ngắn** (staccato) |
| Organ | Stab dài ở 0, 10, 12 |
| Guitar | **Quét 16 liên tục** (tay phải không dừng): nhấn ở 2–5, 8, nốt chết nhỏ ở 0, 1, 6, 7, 10–13; ô lẻ có **mô-típ kết câu** ở 14–15 |
| Phrase | Vòng 4 ô nhịp gần như lặp; khác biệt thật nằm ở ô 2 và ô 4 (kết câu) |

## 5. Bộ sinh Style — thiết kế lại (không xáo nốt ngẫu nhiên)

R16 xáo ngẫu nhiên vị trí nốt rồi đo "tỷ lệ khác biệt". R16B **soạn như người phối khí** (`ai-style/composer.ts`, phiên bản 2, `local-arranger`):

- **Câu nhạc:** ô đầu (statement) **giữ nguyên**; ô *answer*, *repeat*, *turnaround* mang biến thể; ngân sách toán tử theo mức Nhẹ/Vừa/Cao.
- **Trống:** backbeat và kick phách 1 **không bao giờ dời**; kick dùng toán tử có nghĩa nhạc (đón nhịp trước vạch ô nhịp, đẩy sớm, trễ, lặp ở nửa nhịp, bỏ kick yếu) có ràng buộc (không trùng backbeat, không hai kick sát nhau, tối thiểu 2 kick); ghost snare chỉ **cạnh backbeat** và không trùng kick; hi-hat mở trước vạch ô nhịp; **fill** chạy xuống các tom vào ô nhịp kế, crescendo, **giữ backbeat** ngoài vùng fill; section Fill gốc không bị viết lại.
- **Bass:** soạn **từ kick mới** — theo kick đã dời, nghỉ khi kick bị bỏ, đi cùng kick thêm, nốt dẫn vào ô sau, trả lời lên quãng tám ở ô answer; giữ độ dài nốt gốc.
- **Guitar quét liên tục:** tay không dừng; biến thể là **nhịp chết thành nghỉ** (chừa chỗ cho ghost snare/kick) và **ghép nửa sau của ô kế** (đảo cách kết câu) — chỉ dùng chính các ô của file.
- **Piano/Organ (stab):** giữ nhịp stab; đẩy sớm, báo trước hợp âm kế, bỏ một stab để chừa chỗ, rơi cùng kick; **giữ độ dài stab gốc** (staccato vẫn staccato).
- **Pad/dây:** nền hòa âm, giữ hợp âm và độ dài; **Line:** chỉ vào sớm ở đầu câu answer.
- **Phối hợp cả ban nhạc:** thứ tự trống → bass → comping; bass/comping dùng kick/snare mới của trống. Mọi toán tử đã áp dụng ghi trong `summary` của đề xuất (tiếng Việt).
- Vẫn chỉ dùng **payload có sẵn** trong từ vựng của Style (hợp âm, transpose, tempo giữ nguyên).

**Bằng chứng không dựa vào tỷ lệ nốt đổi:** `ai-style/musical-checks.ts` kiểm 8 tiêu chí âm nhạc trên mọi mức, 4 seed, 3 fixture và **Funk Pop Rock thật**: nốt trong ô nhịp; **giữ ≥ 98% backbeat**; kick không trùng backbeat; **kick phách 1 còn**; **ô statement của trống nguyên vẹn**; **bass đi cùng kick** không kém bản gốc quá 0,05; mật độ mỗi track 0,8–1,25; **độ dài stab đổi ≤ 35%**. Các tiêu chí này đã **bắt được lỗi thật của R16**: toàn bộ stab ngắn của Piano/Guitar bị kéo dài thành một nấc đầy đủ (127→242 tick, gấp đôi) do `Math.max(1, …)`; kick ở bước cuối ô bị xóa làm bass mất khóa; backbeat bị tính nhầm gồm cả ghost. Đã sửa.

**Số đo trên Funk Pop Rock thật (seed 1):** Nhẹ 0,03 / Vừa 0,07 / Cao 0,09 khác biệt; backbeat giữ 100%; bass–kick 0,97 → 0,95; mật độ 0,99–1,0. **Giá trị này thấp có chủ đích:** file lặp vòng 4 ô, sự khác biệt âm nhạc thật nằm ở ô 2 và ô 4; nó **không** được dùng làm bằng chứng chất lượng.

**Đánh giá trung thực:** bộ luật này giữ đúng nhịp/groove/phong cách và tạo biến thể hợp lý, nhưng **không thể tạo ý tưởng nhạc mới** (một riff, một đoạn hòa âm khác) vì chỉ biến đổi chất liệu của chính Style. Nếu chủ dự án muốn biến thể khác biệt rõ rệt, **cần phương pháp tốt hơn** — đề xuất: (a) mô hình ngôn ngữ phía máy chủ nhận bản phân tích của `analysis.ts` và trả cùng lược đồ đề xuất, đi qua đúng `checkProposal` + `musicalChecks` làm cổng chất lượng (phương án, chi phí 0,03–0,25 USD/lần ở mục 3 của Audit R16); hoặc (b) thư viện mô-típ nhịp (groove/strum/comping) tuyển chọn theo thể loại do người soạn. **Chưa làm:** không dùng API trả phí, không đổi hạ tầng; cần phê duyệt riêng.

## 6. File thay đổi

Sửa: `sff-style.ts`, `sound-bank.ts`, `style-import-lab/auto-style.ts`, `style-import-lab/StyleImportLab.tsx`, `ai-style/{composer,variant}.ts`, `style-authoring/core-sound-library/expansion.json`, `tools/{expansion_build,expansion_recipes}.py`, test `style-import-lab/auto-style.test.ts`, `ai-style/{ai-style,ai-style-sff}.test.ts`, README, PROJECT_STATUS, CLAUDE.md, `ai-style-generator-r16.md`.
Mới: `ai-style/musical-checks.ts`, `r16b-mapping.test.ts`, `r16b-real-style.test.ts` (chỉ chạy khi có file thật), Audit này.

## 7. Test cũ mã hóa thiết kế cũ (nêu rõ, không sửa chỉ để PASS)

1. `auto-style.test.ts` “keeps the first choice…”: kỳ vọng sáo (flute) bị đổi sang **piano** khi âm vực rộng hơn — chính là lỗi R16B sửa. Nay kỳ vọng sáo giữ nguyên và dời cao độ 20 bán cung.
2. `auto-style.test.ts` “reports a section the engine cannot build…”: kỳ vọng Intro 2 ô nhịp **không dùng được**; nay Intro dài được xử lý bằng ô cuối (test mới), và test báo-lỗi dùng một Intro thật sự không dựng được (có đổi tempo).
3. `auto-style.test.ts` SFX: đổi câu thông báo (`thiếu mẫu cho họ Sound FX` → `chưa có âm sắc đúng loại`), hành vi (tắt tiếng + thông báo) không đổi.
4. `ai-style.test.ts` “is musically different…”: kỳ vọng `difference ≥ 0,25` ở mức Vừa — chính là tiêu chí tỷ lệ mà chủ dự án bác bỏ; thay bằng test `musicalChecks` + biên hợp lý của tỷ lệ.

## 8. Kiểm thử

**Lượt chạy đầu tiên, không retry, mọi bước đạt** (`regress-first/summary.txt`, chạy sau khi code đã đóng băng):

| Bước | Kết quả |
|---|---|
| `tsc --noEmit` | 0 lỗi |
| Vitest Arranger | **510 đạt + 3 bỏ qua** (R16: 485 + 2) |
| Vitest toàn bộ | **2107 đạt + 3 bỏ qua** (R16: 2082 + 2) |
| Python | 12 |
| Build static / sites / lab, `test:sites` | đạt, 5 |
| Chromium config-restore / style-manager / core-sound / audition-lab / isolation | 12 / 32 / 126 preset / 7 / đạt |
| Chromium live24 (nghe thử cả 126 preset) | 126/126 |
| Chromium r05a, style-server, recovery | 6 / 23 / 14 |
| Chromium r06 / r06b / r07 / r08 | 26 / 27 / 30 / 10 |
| Chromium r09 / r10 / r11 / r12 / r13 | 12 / 12 / 8 / 10 / 17 |
| Chromium **r16-ai** (nút AI trên dev tích hợp) | 10 |

- Thêm mới **25 test**: `r16b-mapping.test.ts` (20: velocity cho 126 preset × 1–127 × phím/hit, Knight, lớp một phần, giữ cao độ/articulation, bảng 128 chương trình GM, không đổi chéo nhóm cho mọi preset), 2 test Intro dẫn xuất / Intro một ô nhịp, test ghi toán tử vào summary, test `musicalChecks` theo mức × seed × fixture (thay test tỷ lệ), `r16b-real-style.test.ts` (1, chỉ chạy khi có file thật).
- **Kiểm tra trên file thật Funk Pop Rock (cục bộ, ngoài Git):** `r16b-real-style.test.ts` (10 track đúng họ, 6/6 section phát được) và `ai-style-sff.test.ts` cục bộ (biến thể Nhẹ/Vừa/Cao qua `musicalChecks`, `validateStyle`, biên dịch) đều đạt.
- **Mặc định giữ nguyên chất lượng R14:** `check-core-sound`, `live24`, `check-r05a-mix` (Style Funk Pop Rock + Mixer R05A) và các bộ Chromium cũ đều đạt không đổi.
- Không có bước nào phải chạy lại.


## 9. Việc chủ dự án cần quyết định / nghe

1. **Nghe bằng tai** trên staging: Funk Pop Rock gốc so với ba mức biến thể (có MIDI và bảng ASCII đối chiếu trong gói giao hàng) — đây là kiểm tra nhịp/groove/hòa âm thật sự mà máy không thay thế được.
2. Chấp nhận mức biến thể khiêm tốn của bộ luật, hay phê duyệt riêng phương án LLM / thư viện mô-típ (mục 5).
3. Programs **47 Timpani và 120–127 Sound FX** không có âm sắc: để tắt tiếng có thông báo, hay đưa vào kế hoạch mở rộng thư viện sau.
4. Trang ghi công CC-BY (dự kiến R17) vẫn cần dựng trước phát hành.
