# AI Style Generator (MT-05V2.R16)

Nút **AI** cạnh tên Style đang dùng trong Arranger Studio. Bấm AI, chọn mức sáng tạo, hệ thống soạn **một biến thể** của chính Style đó (không phải chọn ngẫu nhiên Style khác trong thư viện), nghe thử không ngắt nhạc, rồi **Sử dụng / Sinh lại / Hủy**. Có thể **Về Style gốc** bất cứ lúc nào.

## Bộ sinh hiện tại là gì (nói thẳng)

Nền tảng hiện chạy trên OpenAI Sites: Worker + D1, **không có AI binding và không có route gọi mô hình ngôn ngữ** (`server/_core/llm.ts` là phần thừa của template cũ, `invokeLLM` không có nơi gọi và Worker triển khai không dùng nó). Vì vậy R16 làm đầy đủ phần đường ống và **bộ soạn cục bộ theo luật (local composer)**, chạy ngay trong trình duyệt:

- Đọc **phân tích Style thật**: lưới nhịp, vai trò từng track (trống / bass / comping / pad / giai điệu), từ vựng mẫu của từng track, mật độ, vị trí nhấn, phách nhấn (backbeat).
- Soạn theo thứ tự ban nhạc: **trống → bass khóa theo kick mới → nhạc cụ hòa âm (đặt vào khoảng trống trống và bass để lại) → pad / giai điệu**, có fill ở cuối đoạn.
- **Không phải MIDI ngẫu nhiên** và **không phải mô hình ngôn ngữ**. Giao diện ghi rõ "theo luật và phân tích Style, không phải mô hình ngôn ngữ". Cùng (Style, mức, seed) luôn cho cùng kết quả.
- Một mô hình ngôn ngữ phía máy chủ là **lựa chọn nâng cấp cần phê duyệt riêng** (mục "Phương án mô hình ngôn ngữ" trong Audit R16). Giao diện của nhà cung cấp (`VariantProvider`) đã có sẵn và mọi đề xuất, của luật hay của mô hình, đều đi qua cùng một bước kiểm tra. Chưa có nhà cung cấp từ xa nào được bật.

## Đường ống

```
Style gốc ──analyzeStyle──► phân tích (vai trò, lưới, từ vựng)
                                 │
                 VariantProvider.propose(level, seed)   (hiện: local-composer)
                                 ▼
              StyleVariantProposal  (dữ liệu có cấu trúc, gọn)
                                 │ checkProposal  (từ chối nếu sai)
                                 ▼
              applyProposal ─► Style mới ─► validateStyle ─► engine hiện có
```

- `ai-style/analysis.ts` — phân tích Style; mỗi track có **từ vựng** (các payload engine đang dùng: `hit`, `bass`, `voicing`, `strum`, `degree`, `casm-note`…) theo thứ tự xác định.
- `ai-style/proposal.ts` — định dạng đề xuất `thaikeyboard-style-variant` v1: mỗi nốt là `[tick, độ dài, velocity, chỉ số từ vựng]`. Đề xuất **chỉ có thể chọn trong từ vựng của chính track đó**, nên hợp âm, transpose, tempo vẫn do engine hiện có xử lý và biến thể **tự thích nghi với mọi vòng hợp âm**. Có `fingerprint` của Style gốc để từ chối đề xuất không khớp.
- `ai-style/composer.ts` — bộ soạn cục bộ.
- `ai-style/variant.ts` — `generateVariant`, `buildVariant` (kiểm tra rồi dựng), số đo (độ khác, giữ phách nhấn, khóa bass–kick, mật độ), giao diện `VariantProvider`.
- `ai-style/apply.ts` — dựng lại biến thể từ dự án; hỏng hoặc Style gốc đổi thì quay về Style gốc và báo lý do.

## Giữ nguyên / được tạo

Giữ nguyên: thể loại, tempo, nhịp, danh sách track và nhạc cụ, âm sắc (mọi payload lấy từ chính track), cấu trúc đoạn và số ô, vòng hợp âm của người dùng, Mixer hiện tại, Global / Section Mode.

Được tạo: groove trống, bass, kiểu strum/pattern guitar, comping piano / electric piano / organ, nốt dẫn, syncopation, velocity, fill và chuyển đoạn.

## Ba mức

| Mức | Cách làm |
|---|---|
| Nhẹ | Biến đổi nhỏ trên mẫu gốc: dịch vài nốt không phải mấu chốt, thêm ghost note, đổi velocity. Backbeat, kick/snare chính giữ nguyên. |
| Vừa (mặc định) | Soạn lại mẫu, giữ mấu chốt (phách 1, backbeat), thay đổi mật độ vừa phải, thêm fill cuối đoạn. |
| Cao | Chỉ giữ phách 1; sắp xếp lại phần đệm, đổi mật độ và nhịp hi-hat từng ô, nhiều fill hơn, giai điệu đổi nhịp điệu. |

## Lưu trữ

Biến thể lưu **trong dự án cá nhân** (`StudioProject.variant`) dưới dạng đề xuất gọn (vài chục KB), dựng lại từ Style đã ghim khi mở dự án. **Không ghi đè Style gốc, không đưa lên thư viện chung.** Đổi sang Style khác sẽ bỏ biến thể. Mở dự án mà Style gốc đã đổi thì biến thể không còn khớp: phát Style gốc và báo lý do.

Xuất MIDI / WAV / MP3 dùng cùng bản dịch (compile) với phát nhạc nên **luôn theo biến thể đang dùng**.

## Chạy kiểm thử

```bash
pnpm exec vitest run client/src/modules/arranger-studio/ai-style
```

Kiểm tra trên **file thật cục bộ** (không đưa vào Git): đặt thư mục ngoài repo chứa `.sty`/`.prs`:

```bash
R16_STYLE_DIR=/duong/dan/ngoai/repo R16_REPORT_OUT=/tmp/r16.json pnpm exec vitest run client/src/modules/arranger-studio/ai-style/ai-style-sff.test.ts
```

Chromium: `tools/check-r16-ai.mjs` (cần môi trường tích hợp như `check-r09-midi.mjs`).

## R16B — bộ soạn phiên bản 2 (`local-arranger`)

Bộ soạn ngẫu nhiên của R16 đã được thay bằng bộ soạn theo câu nhạc và vai nhạc cụ (xem mục 5 của [Audit R16B](audits/MT-05V2-R16B-AUDIT.md)). Giao diện, định dạng đề xuất (`thaikeyboard-style-variant` v1), `checkProposal` và `VariantProvider` **không đổi**; chỉ `generator.name` thành `local-arranger` (phiên bản 2) và `summary` liệt kê từng toán tử đã áp dụng. `ai-style/musical-checks.ts` là cổng chất lượng âm nhạc cho mọi nhà cung cấp (kể cả mô hình ngôn ngữ về sau).
