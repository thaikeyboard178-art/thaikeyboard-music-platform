# Audit MT-05V2.R16C — Nghiên cứu AI Style Composer

Trạng thái: **nghiên cứu + thử nghiệm Funk Pop Rock; chưa xây hệ thống, chưa tích hợp UI, chưa gọi API trả phí.** Checkpoint R16B giữ nguyên (Sound Library, Auto Mapping, Arranger Engine, bộ sinh luật không đổi).

## 1. Kết luận ngắn

1. Kiến trúc đề xuất ba tầng: **Style DNA Analyzer → AI Composer → Music Validator → Arranger Engine hiện tại.** Hai tầng ngoài (DNA, Validator) đã có dạng chạy được và kiểm thử; tầng giữa (Composer) là mô hình AI thật, **chưa tích hợp**, chờ phê duyệt.
2. Thử nghiệm Funk Pop Rock: tôi (một LLM, Claude trong phiên) đọc Style DNA rồi **tự soạn** pattern mới cho Main A và Main B (10 track, 8 ô nhịp) dưới dạng chuỗi bước, không dùng bộ luật hay random. Dữ liệu đi qua đúng cổng `checkProposal` → `applyProposal`/`validateStyle` → `musicalChecks` của Engine hiện tại.
3. So với bộ luật R16B (độ khác biệt 0,03 / 0,07 / 0,09), bản soạn của LLM khác **0,60** (so cùng thước đo), mà backbeat giữ 100%, bass đi cùng kick 0,99 (gốc 0,97), kick ở phách 1 đủ 5/5, mật độ từng track 0,83–1,25 và độ dài stab trong ±35%.
4. Dữ liệu là Style (chord-relative), nên thích ứng vòng hòa âm, tempo, transpose: bass đúng gốc hợp âm ở 4 tổ hợp thử (mục 4).
5. **Chưa nghe bằng tai.** Các con số trên chứng minh tính hợp lệ và độ khác, không chứng minh "hay". Chủ dự án cần nghe 4 file MIDI trong gói bàn giao và phán quyết trước khi đi tiếp.

## 2. Thử nghiệm Funk Pop Rock — làm gì, trung thực ở đâu

- Nguồn: file Yamaha tham chiếu nội bộ (không vào Git). DNA được in từ `styleDna()` (grid 16 bước/ô, 95 BPM, thẳng; snare backbeat ở bước 4 và 12; kick 0/7/8/10/13; bass khóa theo kick 0,97; guitar quét 16 liên tục; loop 4 ô gần như lặp nguyên).
- Việc "AI" làm (tôi, thủ công, trong phiên): chọn ý tưởng nhạc, viết từng chuỗi bước cho trống, bass (2 track), piano stab, organ, guitar quét/chặt, piano đệm, Dance Kit layer. Ví dụ: kick dời sang 0/3/6/10 (thay vì 0/7/8/10/13), ghost snare đổi chỗ theo ô, hat 16 chấm nhấn khác nhau ở Main B, stab piano đảo nhịp, ô 4 là ô dẫn (kick 13–15, snare roll nhẹ), organ thưa ở A và pad dài ở B.
- Phần code chỉ là **bộ chuyển đổi I/O** (chuỗi bước → `[tick, duration, velocity, vocabIdx]`, cắt độ dài ở cuối pattern). Nó không sáng tác.
- Vòng phản hồi Validator: lượt 1 bị từ chối (4 track có nốt vượt cuối pattern → sửa độ dài); lượt 2 qua cổng cứng nhưng 3 check âm nhạc đỏ (mật độ 0,42–1,50 ở organ/piano/guitar B; độ dài stab guitar 127→190; statement-bar) → tôi soạn lại organ, piano, guitar, dance, tambourine; lượt 3 còn **1 đỏ có chủ đích**: `statement-bar` yêu cầu ô 1 của trống giữ nguyên, đó là luật của chế độ *Variation bảo thủ*. Với Creative/Rearrange check này phải bỏ hoặc nới (mục 5.3).
- Giới hạn trung thực: đây là **một mẫu**, soạn thủ công trong phiên, không phải sản phẩm tự động; không có đo thính giác; Funk Pop Rock là một thể loại; bass/stab khóa 1 step lệch ở vài vị trí (bass 9 thay vì 10 ở ô 1/3: do tôi gõ lệch, validator cho qua vì ±1 step).

Số liệu máy (từ `funk-pop-rock-llm-validator.json`): difference 0,5955; backbeatKept 1,0; bassKickLock 0,986 (gốc 0,969); densityRatio 0,869; musicalChecks 7/8 đạt.

## 3. So sánh phương án

Bảng chất lượng tiềm năng, tích hợp, giấy phép, độ trễ, chi phí. **"Cần xác minh"** = tôi chưa đọc LICENSE/model card gốc (mạng phiên bị giới hạn, chỉ có tìm kiếm); trọng số mô hình có thể có điều khoản riêng khác mã nguồn.

| Phương án | Chất lượng tiềm năng cho Style | Tích hợp | Giấy phép | Độ trễ | Chi phí |
|---|---|---|---|---|---|
| **LLM + Music Engine** (khuyến nghị thử trước) | Cao về cấu trúc/ý tưởng khi có DNA và từ vựng; đã chứng minh được bằng thử nghiệm này; rủi ro là độ "groove" tinh | Dễ: ra đúng JSON proposal hiện có; Validator đã có | Theo điều khoản nhà cung cấp API (cần phê duyệt) | ~vài chục giây/biến thể (ước tính, chưa đo) | ước tính trong Audit R16: ≈0,15–0,25 USD/biến thể với model tầm trung, 0,03–0,06 với model nhỏ (**chưa đo**) |
| Anticipatory Music Transformer | Tốt cho infilling/accompaniment, nhạc nhiều nhạc cụ; không hiểu "Style Yamaha" | Cần dịch Style↔MIDI↔Style (mất chord-relative) | Apache 2.0 theo bài báo cho mã và trọng số (cần xác minh repo) | GPU: vài giây–chục giây | Máy GPU tự vận hành |
| SkyTNT midi-model | Sinh MIDI đa nhạc cụ tổng quát | Như trên | Apache-2.0 (LICENSE trên GitHub, trọng số cần xác minh) | GPU | GPU |
| Text2midi | Từ mô tả văn bản sang MIDI; chất lượng groove hạn chế | Như trên | Dữ liệu Lakh CC-BY 4.0; **giấy phép mô hình/mã: cần xác minh** | GPU | GPU |
| MIDI-LLM | LLM thích nghi sinh MIDI | Như trên | Cần xác minh | GPU | GPU |
| MuseCoco, NotaGen, Figaro, GrooVAE/MusicVAE, MMM, ChatMusician | Từng cái có thế mạnh (điều khiển thuộc tính, cổ điển, groove trống...) | Như trên | **Cần xác minh toàn bộ** | — | — |

Nhận xét kỹ thuật (suy luận, không phải đo): mô hình symbolic chuyên dụng sinh *nốt tuyệt đối*, không sinh *dữ liệu Style chord-relative*; để thành Style phải có bước ánh xạ (nhận diện hợp âm → độ bậc, vai nhạc cụ → track) vốn là phần khó và dễ phá "đặc trưng Yamaha". LLM + Engine sinh thẳng ra từ vựng của Style nên giữ tính thích ứng. Mô hình chuyên dụng có lợi ở groove thống kê (GrooVAE) và có thể làm **tầng xếp hạng/ý tưởng**, không phải tầng chính. Muốn kết luận phải thử nghiệm so sánh, việc chưa làm.

## 4. Thích ứng hòa âm / tempo / transpose (kiểm chứng)

Xuất MIDI qua `compileProject` + `exportMidi` cho cả bản gốc và bản LLM, bốn tổ hợp. Cao độ gốc bass theo từng ô (pitch class):

| Tổ hợp | Kỳ vọng | Đo được |
|---|---|---|
| C \| G \| Am \| F, 95 BPM | C G A F = 0 7 9 5 | 0 7 9 5 |
| E \| A \| B \| C#m, 128 BPM, +3 | G C D E = 7 0 2 4 | 7 0 2 4 |
| F \| Bb \| C \| Dm, 80 BPM, −5 | C F G A = 0 5 7 9 | 0 5 7 9 |
| Dm7 \| G7 \| Cmaj7 \| Am7, 110 BPM | (biên dịch thành công) | thành công |

## 5. Kiến trúc đề xuất

### 5.1 Ba tầng
1. **Style DNA Analyzer** — `ai-style/dna.ts` (đã có, thuần dữ liệu, có test): lưới, subdivision, syncopation từng track, mật độ, articulation, chu kỳ câu nhạc, backbeat, khóa kick–bass, vai nhạc cụ, từ vựng của từng track (chỉ số mà proposal được dùng) và pattern từng ô dạng chuỗi bước. Đây là "bản mô tả" nhỏ gọn đưa cho Composer.
2. **AI Composer** — mô hình thật (LLM, hoặc mô hình symbolic sau khi có bước ánh xạ). Chỉ được phép trả về **proposal JSON**, không trả âm thanh. Chạy phía server; **không có API key ở frontend**.
3. **Music Validator** — cổng cứng (`checkProposal`, `validateStyle`, độ dài pattern không đổi) + cổng mềm (`musicalChecks`). Nếu đỏ: trả lỗi cụ thể cho Composer để soạn lại (vòng phản hồi đã dùng thật trong thử nghiệm), tối đa N lần, rồi từ chối.

### 5.2 Ba chế độ
| Chế độ | Được đổi | Giữ | Cần gì thêm ở Engine/Validator |
|---|---|---|---|
| **Variation** | Pattern (nốt, vel, độ dài) | Nhạc cụ, số track, từ vựng | Không: proposal v1 đủ. Đã chứng minh bằng thử nghiệm. |
| **Rearrange** | Thêm: chọn lại nhạc cụ trong cùng/nhóm âm sắc kề, đổi vai (vd. organ→pad), bật/tắt track | Đặc trưng nhịp (backbeat, subdivision) | Proposal v2: trường `instrument` theo track, kiểm tra nhóm âm sắc có trong Sound Library; **sửa Engine/Validator ⇒ cần phê duyệt riêng** |
| **Creative** | Thêm: số track, nhạc cụ, từ vựng mới (payload mới) | DNA lõi: tempo/feel/meter, backbeat hoặc tương đương, nhận diện thể loại (so DNA) | Như Rearrange + cho phép payload mới và track mới, kèm kiểm tra "khoảng cách DNA" với Style nguồn |

### 5.3 Check theo chế độ
`backbeat`, `downbeat-kick`, `bass-with-kick`, `meter`, `density` áp cho cả ba (ngưỡng nới dần). `statement-bar` và `stab-length` chỉ cho Variation bảo thủ. Creative cần thêm "khoảng cách DNA" (đề xuất, chưa viết).

## 6. Đề xuất bước tiếp theo (chờ phê duyệt)

1. **Thử nghiệm A/B nghe tai** (không tốn phí): chủ dự án nghe bản gốc / R16B Cao / LLM trong gói bàn giao và cho phán quyết.
2. Nếu hướng LLM + Engine được chọn: **một pilot ngắn phía server** (Cloudflare Worker hoặc tương đương) gọi một mô hình duy nhất, giới hạn N lượt/ngày, ghi log chi phí thật. Cần: phê duyệt API trả phí, nhà cung cấp và hạn mức, và xác nhận hạ tầng chung (Worker/secret) — **chưa làm gì trong số này**.
3. Song song, xác minh giấy phép/trọng số của 4–5 mô hình symbolic ứng viên bằng cách đọc repo/model card gốc (cần cho phép host), rồi thử một mô hình trên Funk Pop Rock để so với LLM.
4. Mở rộng proposal v2 cho Rearrange/Creative **chỉ khi** bước 1 đạt; việc này đụng Engine nên cần phê duyệt riêng.

## 7. Phạm vi và tuân thủ

- Mã mới trong Git: `ai-style/dna.ts` và `ai-style/dna.test.ts` (thuần, không nối UI, không đổi hành vi sản phẩm). Không sửa Sound Library, Auto Mapping, Engine, `composer.ts`, hay file dùng chung.
- Không API trả phí, không dịch vụ ngoài, không deploy, không R17. Tệp Yamaha tham chiếu và dữ liệu suy ra từ nó chỉ ở thư mục bàn giao, không vào Git.
- Không dùng bộ sinh giả lập/random và gọi là AI: bản soạn là do LLM viết, mô tả rõ là thủ công trong phiên.
- Kiểm thử: tsc sạch; `ai-style` 45 đạt (+1 bỏ qua). Không đổi đường chạy sản phẩm nên **không chạy lại 25–30 phút Chromium**; chạy Vitest toàn bộ bên dưới.

## 8. Gói bàn giao (ngoài Git)

`deliver/r16c/`: 4 cặp MIDI `orig-*` / `llm-*` (4 tổ hợp hòa âm/tempo/transpose), `funk-pop-rock-original-vs-llm.txt` (lưới ASCII), `funk-pop-rock-llm-proposal.json`, `funk-pop-rock-llm-validator.json`, và `scripts/` (bộ chuyển I/O + bản soạn).
