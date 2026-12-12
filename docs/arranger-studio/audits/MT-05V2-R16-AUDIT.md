# MT-05V2.R16 — Audit: AI Style Generator

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ `916a29b` (R15). Đã `git fetch` ngay trước khi commit.
- **Không đổi:** production V42, `main`, Modules 1–4, Piano Academy, auth/DB/shared/router/hosting/build/deploy, `package.json`, Arranger Engine, Sound Library (chỉ sửa metadata nhóm, mục 7). Không PR, không merge, không deploy.
- **Chưa làm (cần phê duyệt):** mô hình ngôn ngữ phía máy chủ (mục 3). **Chưa nghe bằng tai** (mục 9).

## 1. Kết quả

- Nút **AI** cạnh tên Style; mức **Nhẹ / Vừa (mặc định) / Cao**; tạo biến thể mà **không ngắt nhạc đang phát**; nghe A/B với Style gốc; **Sử dụng / Sinh lại / Hủy / Về Style gốc**.
- Biến thể là **dữ liệu Style tương thích engine hiện có** (không MP3/WAV cố định). Hỗ trợ đổi hợp âm, transpose, đổi tempo, Mixer, Global và Section Mode, Arrangement, thu MIDI/audio, xuất MIDI/WAV/MP3 (cùng bản dịch với phát nhạc).
- Lưu **trong dự án cá nhân** và mở lại đúng; không ghi đè Style gốc, không đưa lên thư viện chung.
- Không đổi Engine, Sound Library (số preset vẫn 126), Style bank.

## 2. Kiểm tra khả năng AI của nền tảng

| Hạng mục | Kết quả |
|---|---|
| Hosting hiện tại | OpenAI Sites: Worker (`worker/index.js`) + D1 (`.openai/hosting.json`: `d1: "DB"`, `r2: null`) |
| AI binding / route gọi LLM trong Worker | **Không có** |
| `server/_core/llm.ts`, `ENV.forgeApiUrl/forgeApiKey` | Phần thừa của template Manus; `invokeLLM` không có nơi gọi; **Worker triển khai không dùng** |
| Khóa API trong frontend | Không có và **không được thêm** |

Kết luận: không thể gọi mô hình ngôn ngữ mà không cần dịch vụ ngoài trả phí và một bí mật phía máy chủ. Theo yêu cầu, phần đó **không được làm khi chưa có phê duyệt** (mục 3). Không giả lập AI.

## 3. Phương án mô hình ngôn ngữ (cần chủ dự án quyết định)

**Hiện tại đã có và chạy thật:** toàn bộ đường ống *phân tích Style → đề xuất có cấu trúc → kiểm tra → dựng Style → engine*, cùng **bộ soạn cục bộ theo luật** (không phải LLM, giao diện nói rõ như vậy). Nhà cung cấp là một giao diện (`VariantProvider`); mô hình ngôn ngữ chỉ cần trả **cùng định dạng đề xuất** và sẽ đi qua đúng bước `checkProposal` — một đề xuất sai bị từ chối trước khi phát (đã có test với nhà cung cấp giả lập hợp lệ và không hợp lệ).

**Nếu muốn dùng LLM thật, cần:**

1. Một tài khoản API trả phí của nhà cung cấp mô hình và một khóa API.
2. **Thay đổi hạ tầng chung** (cần phê duyệt riêng): thêm một route Worker (ví dụ `POST /api/style-ai/variant`) trong `worker/` và một **secret của Worker** chứa khóa (không bao giờ ở frontend). Có thể cần thêm bảng D1 hạn mức dùng theo người dùng (migration).
3. Route kiểm tra phiên đăng nhập, giới hạn tần suất theo người dùng, chỉ nhận **bản phân tích Style** (vai trò, nhịp, từ vựng, ràng buộc engine; không gửi dữ liệu cá nhân), yêu cầu mô hình trả JSON theo schema đề xuất, **kiểm tra lại phía máy chủ** rồi trả về; trình duyệt kiểm tra thêm một lần.
4. Giao diện thêm lựa chọn nguồn soạn; nếu máy chủ không có khóa/hạn mức hết thì tự dùng bộ soạn cục bộ và nói rõ.

**Chi phí ước tính** (theo bậc giá công khai, cần xác nhận lại khi chọn mô hình): mỗi lần sinh khoảng 6–10 nghìn token vào (phân tích + từ vựng + ràng buộc) và 6–15 nghìn token ra (các nốt của khoảng 6 đoạn × 4–8 track). Với mô hình hạng trung (≈3 USD / 15 USD mỗi triệu token vào / ra) khoảng **0,15–0,25 USD mỗi biến thể**; với mô hình nhỏ khoảng **0,03–0,06 USD**. 1.000 lần sinh mỗi tháng ≈ 30–250 USD tùy mô hình. Đây là **ước tính chưa đo**, chưa có lời gọi thật nào được thực hiện.

**Rủi ro cần quyết định:** độ trễ 10–40 giây mỗi lần; chất lượng nhạc của mô hình chưa kiểm chứng (chỉ nghe bằng tai mới biết, và nên so với bộ soạn cục bộ); chi phí theo lượt dùng; lộ dữ liệu phân tích Style ra dịch vụ ngoài (không có dữ liệu cá nhân).

Chưa làm: tạo secret, sửa Worker, gọi API ngoài. Khi chủ dự án đồng ý, kế hoạch trên là phạm vi một nhiệm vụ riêng.

## 4. Thiết kế (tóm tắt, chi tiết ở [ai-style-generator-r16.md](../ai-style-generator-r16.md))

`analysis.ts` → `composer.ts` (hoặc nhà cung cấp khác) → `proposal.ts` (`checkProposal`, `applyProposal`, `validateStyle`) → `variant.ts` / `apply.ts` → `StudioProject.variant` → `studio/AiStylePanel.tsx` + `ArrangerStudio.tsx`.

- Đề xuất chỉ chọn **payload có sẵn trong từ vựng của chính track** (hit, bass, voicing, strum, degree, casm-note…): âm sắc, vai trò và việc thích nghi hợp âm do engine hiện có đảm nhiệm.
- Bộ soạn có phối hợp: trống trước (giữ phách nhấn và mấu chốt, soạn lại phần còn lại), **bass khóa vào kick mới**, nhạc cụ hòa âm đặt vào khoảng trống, pad/giai điệu, fill cuối đoạn. Hạt giống xác định, cùng đầu vào cho cùng kết quả.
- Giữ độ lệch nhân hóa (humanize) của file thật; gom nốt hợp âm theo cụm để không làm mất hợp âm của track comping.

## 5. File thay đổi

Mới: `ai-style/{analysis,proposal,composer,variant,apply,fixtures}.ts`, `ai-style/ai-style.test.ts` (36), `ai-style/ai-style-sff.test.ts` (3 + 1 cục bộ), `studio/AiStylePanel.tsx`, `tools/check-r16-ai.mjs`, `docs/arranger-studio/ai-style-generator-r16.md`, Audit này.
Sửa: `studio/project.ts` (trường `variant`, đọc/kiểm tra, `switchStyle`), `studio/ArrangerStudio.tsx` (nút AI, Style dẫn xuất, khóa biên dịch), `studio/studio.css`, `style-authoring/core-sound-library/expansion.json` + `tools/expansion_recipes.py` + `sound-library-r15.test.ts` (mục 7), README, PROJECT_STATUS, CLAUDE.md.

## 6. Kiểm thử

**Lượt đầu, không retry, mọi bước đạt:**

| Bước | Kết quả |
|---|---|
| tsc | 0 lỗi |
| Vitest Arranger | **485 đạt + 2 bỏ qua** (R15: 445 + 1; +40 mới) |
| Vitest toàn bộ | **2082 đạt + 2 bỏ qua** (R15: 2042 + 1) |
| Python | 12 OK |
| build static / sites / lab, test:sites | đạt, Sites smoke 5 |
| Chromium | config-restore 12, style-manager 32, core-sound (126 preset), audition-lab 7, isolation, live24 126/126, r05a, style-server 23, recovery 14, r06 26, r06b 27, r07 30, r08 10, r09 12, r10 12, r11 8, r12 10, r13 17, **r16-ai 10** |

Hai bỏ qua: bài đọc file R14 cục bộ (đã có) và bài đọc file thật R16 cục bộ (bật bằng `R16_STYLE_DIR`).

**Test R16 (tự động chỉ xác nhận tính hợp lệ kỹ thuật):** trên ba nhóm (Pop Rock/Funk, Ballad = Acoustic Pop master, Latin/Jazz) × ba mức: tempo, nhịp, track, nhạc cụ, số ô, Mixer được giữ; `validateStyle` đạt; cùng seed cùng kết quả, khác seed khác; Style gốc không đổi; độ khác tăng theo mức (Vừa ≥ 25%); phách nhấn giữ ≥ 80% (Nhẹ, Vừa); mật độ trong 0,6–1,6; biên dịch với 4 vòng hợp âm × 3 mức transpose × đổi tempo, Global và Section Mode; xuất MIDI; đề xuất sai (chỉ số từ vựng, tick ngoài mẫu, velocity, track lạ, track bị rỗng, quá số nốt, fingerprint không khớp) bị từ chối; nhà cung cấp "mô hình" giả lập hợp lệ được nhận, không hợp lệ bị từ chối; lưu và mở lại dự án; Style gốc đổi thì biến thể rơi về Style gốc có lý do; `switchStyle` bỏ biến thể.

**Chromium R16** (môi trường tích hợp, hai tài khoản): nút AI, Vừa mặc định, tạo biến thể khi đang phát (vị trí tiếp tục chạy, audio vẫn `running`), A/B, Sinh lại khác bản trước, Hủy không lưu gì, Sử dụng lưu vào dự án, tải lại mở đúng và MIDI xuất giống hệt, Về Style gốc trả lại **đúng từng nốt**, dự án vẫn ghim Style gốc; không lỗi console.

### Số đo (trung bình seed 1–4; fixture viết bằng mã, KHÔNG phải Style thư viện)

| Nhóm | Mức | Khác bản gốc | Giữ phách nhấn | Mật độ / gốc | Bass khớp kick |
|---|---|---|---|---|---|
| Pop Rock / Funk | Nhẹ | 0,06 | 1,00 | 0,99 | 0,74 (gốc 0,74) |
| | Vừa | 0,28 | 0,92 | 1,03 | 0,90 |
| | Cao | 0,35 | 0,85 | 1,08 | 0,86 |
| Ballad | Nhẹ | 0,09 | 1,00 | 1,00 | 0,89 (gốc 0,93) |
| | Vừa | 0,30 | 0,98 | 1,07 | 0,80 |
| | Cao | 0,37 | 0,90 | 1,13 | 0,83 |
| Latin / Jazz | Nhẹ | 0,08 | 1,00 | 1,00 | 0,97 (gốc 0,97) |
| | Vừa | 0,30 | 0,91 | 1,00 | 0,88 |
| | Cao | 0,40 | 0,88 | 1,09 | 0,85 |

File thật cục bộ (FunkPopRock, 10 track, ngoài Git, chỉ dùng nội bộ): Nhẹ 0,05 / Vừa 0,50 / Cao 0,49; mật độ ≈ 1,0; giữ phách nhấn 0,98 / 0,86 / 0,89; bass–kick 0,97 → 0,89 / 0,84.

## 7. Quyết định R15 của chủ dự án đã thực hiện

- Giữ các preset tổng hợp; **không mua thêm sample, không mở rộng Sound Library** (vẫn 126 preset).
- **Folk Harp và Đàn tranh không còn là Guitar Nylon:** nhóm đổi `nylon-guitar` → `plucked-strings`, bỏ chương trình GM 24 khỏi folk harp (đàn tranh giữ GM 107). Đây là sửa metadata, không đổi mẫu âm, không đổi `family` (họ đo âm lượng). Hệ quả: nhóm `nylon-guitar` chỉ còn các preset gốc, nên test R15 "mỗi nhóm ≥ 2" bỏ `nylon-guitar` (vì test đó mã hóa cách phân loại cũ) và thêm một test ghi quyết định này. Mục 5 của Audit R15 ("nylon-guitar chỉ có 2 preset mới") nay lỗi thời: guitar nylon mới = 0.
- **Ghi công theo từng giấy phép trước khi phát hành:** metadata nguồn và giấy phép vẫn đầy đủ. **Trang ghi công CC-BY vẫn chưa được dựng**; cần làm trước phát hành (nhắc lại từ R15).

## 8. Giới hạn và lỗi đã biết

1. **Chưa nghe bằng tai.** Số đo ở trên cho biết biến thể khác và hợp lý về cấu trúc, **không** chứng minh nó hay. Quyết định chất lượng là của chủ dự án. Gói MIDI so sánh gốc/biến thể cho ba nhóm nằm trong gói bàn giao (nghe bằng bất kỳ trình phát MIDI nào; âm sắc khác âm sắc của ứng dụng). Cách nghe đúng nhất: mở Arranger Studio, chọn Style, bấm AI.
2. Bộ soạn là **luật + thống kê, không phải mô hình ngôn ngữ**: nó xáo trộn và soạn lại **trong từ vựng sẵn có** của Style, nên không tạo ra kiểu bass hoặc strum chưa từng có trong Style gốc. Mức Cao đổi mật độ, nhịp hi-hat, vị trí và fill, không tạo kỹ thuật mới.
3. Fixture Ballad dùng Style master Acoustic Pop có sẵn; Pop Rock/Funk và Latin/Jazz là fixture viết bằng mã, đơn giản hơn Style thật. Một Style thật (FunkPopRock) chỉ được thử cục bộ.
4. Trên file thật mức Cao đo gần bằng mức Vừa (0,49 so với 0,50): số đo chỉ đếm nốt đổi vị trí hoặc payload, không đếm đổi mật độ, nhịp hi-hat và fill. Cần nghe để đánh giá.
5. Style nhịp lẻ hoặc swing triplet: lưới được chọn tự động (240/320/160/120), chưa có fixture 6/8 hay triplet riêng; chưa thử.
6. Biến thể không mở rộng tới Intro ngoài trống (engine chỉ cho trống) và không thay đổi độ dài đoạn.
7. Một biến thể không mang theo khi dự án chuyển sang Style khác hoặc sang bản (revision) khác của Style; nó rơi về Style gốc có thông báo.
8. Mỗi lần sinh chạy trong luồng giao diện chính; với Style rất lớn có thể thấy khựng ngắn. Chưa đo trên Style hàng chục nghìn nốt.

## 9. Ảnh hưởng regression

Không đổi hành vi Style không có biến thể: `variant` là trường tùy chọn, dự án cũ đọc như cũ (có test). Thay đổi duy nhất ngoài module mới là `ArrangerStudio.tsx` (Style dẫn xuất và nút AI), `project.ts` và metadata hai preset. Test R15 sửa theo quyết định của chủ dự án (mục 7), không sửa chỉ để đạt.

## 10. Chờ chủ dự án

1. Nghe thử trong ứng dụng (AI trên ba Style khác nhau) và cho biết mức Nhẹ/Vừa/Cao có đạt về âm nhạc không.
2. Có muốn làm **bước LLM phía máy chủ** (mục 3) không; nếu có, chọn mô hình/nhà cung cấp, ngân sách và phê duyệt thay đổi Worker + secret.
3. Trang ghi công CC-BY cho Sound Library trước phát hành.
