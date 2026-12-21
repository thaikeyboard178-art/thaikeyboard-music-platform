# MT-05V2-R20N2 — Audit: Quantize kéo đầu clip lùi khi cần (sửa lỗi chặn V26, A3)

Nhánh `mt-05v2-arranger-studio`, nền 391753e (báo cáo Codex lượt 3). Chưa deploy. Chỉ sửa Module 5.

## 1. Nguyên nhân
`quantized()` (studio/editing.ts) chặn tick tương đối của nốt bằng `Math.max(0, …)`. Clip bắt đầu tick 987, nốt 0/441/858 → đích tuyệt đối 960/1440/1920, nhưng nốt đầu có tương đối −27 bị chặn về 0, ra 987. Lỗi có từ R19. `check-r20n-ui.mjs` chỉ dùng clip bắt đầu tick 0 nên bỏ sót biên này.

## 2. Cách sửa (đúng phương án reviewer duyệt)
- `quantized()` không còn chặn; đích tính theo vị trí tuyệt đối (lưới theo bài, không theo đầu clip).
- Hàm mới `quantizeClip(clip, nốt đã chọn | tất cả, lưới, %)`: đích sớm nhất < đầu clip → đầu clip lùi về đó (không dưới tick 0 của bài), đổi lại tick tương đối của mọi nốt; nốt không chọn giữ vị trí tuyệt đối; độ dài/velocity/cao độ không đổi; mép phải tuyệt đối giữ nguyên (chỉ lớn lên nếu nốt cuối dài ra như cơ chế cũ). Đích < 0 → nốt ở 0.
- Hai đường cùng dùng hàm này (`RecordingEditor.tsx`): chọn nốt trong Piano Roll, và chọn một hoặc nhiều clip MIDI ngoài track. Mỗi thao tác là một lần `replace` → một bước Undo.
- **Clip chồng (mục 4 của yêu cầu):** đã kiểm mô hình thật. Move (`RecordingEditor.move`), Duplicate, Paste và `moveClip` không chặn chồng clip; không có quy tắc chống chồng trong tracks.ts/project. Kết luận: mô hình CHO PHÉP chồng, nên đầu clip lùi qua clip trước vẫn được; không thêm logic dừng ở mép clip trước. Một test ghi lại điều này.

## 3. Test và log (ngoài Git: `scratchpad/r17b`)
**Vitest mới** `studio/quantize-clip.test.ts` (10 test): ca Codex 987/1428/1845 → 960/1440/1920; strength 0/50/100%; nốt trước và sau điểm lưới; chỉ chọn nốt đầu (nốt khác giữ tuyệt đối) và chọn nốt sau (đầu clip không đổi); clip bắt đầu tick 10 → 0; lưới 1/8, 1/16, 1/8T; clip sát clip trước; Undo/Redo một bước; Save → mở lại (`readTrackSet`) và sự kiện MIDI ở tick tuyệt đối 960/1440/1920 (`withRecTracks`, nguồn của Export MIDI).

**Đối chứng âm:** khôi phục `Math.max(0, …)` cũ trong `quantized()` → `r20n2-neg-vitest.log`, exit 1, **8/10 test FAIL** (gồm ca 987); đã trả lại mã đúng, 10/10 đạt.

**Chromium** (`check-r20n-ui.mjs`, thêm check "R20N2", 12 check): clip bắt đầu tick 987 (project dựng sẵn nốt 0/441/858, không tạo nốt bằng mã trong app) → (1) chọn clip, Quantize 1/16 100%, Save, đọc dự án đã lưu: tuyệt đối **960/1440/1920**, đầu clip 960, độ dài 367/366/379; một Undo về 987/987/1428/1845; Redo về 960/1440/1920. (2) Piano Roll, chỉ chọn nốt đầu: **960/1428/1845**, Undo khôi phục cả đầu clip. Đối chứng âm trên mã cũ (`n2-r20n-neg.log`, exit 1): "clip selected: absolute ticks 987,1440,1920" — đúng số của Codex.

| Lệnh | Log | Exit |
|---|---|---|
| tsc --noEmit | regress-n2/tsc.log | 0 |
| Vitest Module 5 | regress-n2/vitest-arranger.log | 0 (745 đạt, 3 skip) |
| Vitest toàn bộ | regress-n2/vitest-full.log | 0 (209 file, 2342 đạt, 3 skip) |
| build:sites / test:sites | regress-n2/build-sites.log, test-sites.log | 0 / 0 |
| check-r20n-ui (12 check) | n2-r20n-final.log | 0 |
| check-r17b-ux ×3 | n2-ux1/2/3.log | 0 / 0 / 0 |
| check-r18-multitrack | regress-n2/check-r18-multitrack.log | 0 |
| check-r18-multitrack Personal | regress-n2/check-r18-multitrack-personal.log | 0 |
| check-r18b-workflow | regress-n2/check-r18b-workflow.log | 0 |

## 4. Lần chạy không tính
- `check-r18-multitrack` Personal lần 1 bị lệnh bọc `timeout 300` do tôi đặt cắt (exit 124, `…attempt1-wrapper-timeout300.log`); chạy lại với giới hạn 570 s, đạt. Không đổi test hay thời gian chờ của test.
- Lần chạy `check-r20n-ui` đầu (n2-r20n) trước khi chạy đối chứng; kết quả cuối lấy từ `n2-r20n-final` trên mã đã đóng băng.

## 5. Kỳ vọng đã đổi
Không có kỳ vọng cũ nào bị nới. `check-r20n-ui` chỉ thêm check mới; quy tắc "Math.max(0, …)" không có test cũ nào dựa vào (các test quantize cũ đều đạt không sửa).

## 6. Giới hạn trung thực
- Clip trong check Chromium là project dựng sẵn bằng dữ liệu (nốt MIDI giả lập), không phải bản import oldQA-e của Codex; hình dạng dữ liệu giống (đầu 987, nốt 0/441/858).
- Nốt ở % phân số (50%) cho tick lẻ (973,5…) như hành vi cũ; đầu clip được làm tròn xuống số nguyên.
- Check nhóm Lab, và các check ngoài danh sách yêu cầu, không chạy lại. Không nghe âm thanh; không deploy.
