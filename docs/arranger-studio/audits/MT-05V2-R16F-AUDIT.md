# Audit MT-05V2.R16F — MIDI Style Editor

Nhánh `mt-05v2-arranger-studio`. Production giữ V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`. Không merge `main`, không deploy, không PR. Không AI, không API trả phí, không mở rộng Sound Library.

## 1. Phạm vi

Nâng Style Editor (R16D/R16E) từ công cụ quan sát thành công cụ **sửa dữ liệu MIDI trực tiếp** trong Admin Style Manager. Chỉ chạy khi mở một Style từ **Quản lý kho** rồi bấm **✎ Chỉnh sửa**; mặc định tắt, nên luồng Upload → Nghe thử → Xuất bản không đổi.

| Khu vực | Thao tác |
| --- | --- |
| Piano Roll | chọn một/nhiều nốt (click, Shift/Ctrl-click, khung chọn, Ctrl+A); kéo đổi vị trí và cao độ; kéo mép phải đổi độ dài; làn Velocity kéo trực tiếp; thêm nốt (nhấp đúp hoặc công cụ Vẽ); xóa; Copy / Cut / Paste (tại con trỏ) / Duplicate; Undo / Redo (nút và Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z); Snap to Grid (Tắt, 1/4, 1/8, 1/16, 1/32, 1/4T, 1/8T, 1/16T, 1/32T); Quantize cùng các độ chia, có triplet |
| Pattern (trống/gõ) | mỗi bước là một ô bật/tắt cho từng tiếng; Shift-click chọn hit; Velocity; thêm hàng tiếng từ bộ trống hiện có ("Thêm tiếng"); sao chép một ô (bar) sang ô khác; tên tiếng lấy từ Drum Mapping và Sound Library hiện có |
| Track | thêm, xóa, nhân bản, đổi tên; chọn âm sắc trong **126 preset** (110 giai điệu + 16 bộ trống, lọc theo loại track); không giới hạn số track |
| Section | sao chép pattern giữa các section tương thích (Intro chỉ nhận tiếng trống; Fill/Outro cắt còn 1 ô; mọi điều chỉnh được báo) |
| Khôi phục / kiểm tra | "Khôi phục bản gốc" (hai bước xác nhận) trả về bản đang lưu; "Kiểm tra" chạy `validateStyle` và dựng thử từng section |

## 2. Nguyên tắc thiết kế: sửa NGUỒN, không sửa nốt thực

Mọi thao tác ghi vào **pattern nguồn** của `StudioStyle` (`PatternEvent`). Nốt thực (sau hợp âm, tempo, transpose) vẫn do Engine dựng lại mỗi lần nghe (`compileDocumentSection`), nên Style **không bị biến thành clip MIDI cố định**:

- Nốt giai điệu mới là `casm-note` dùng quy tắc CASM sẵn có của track (hoặc quy tắc mặc định "giai điệu, theo gốc hợp âm"), nên chuyển hợp âm thì nốt thực đổi theo; `edit.test.ts` kiểm với C và G.
- Kéo nốt `casm-note` đổi `sourceMidi` (cao độ nguồn); kéo hit trống đổi tiếng. Bass, voicing, strum, degree chỉ đổi vị trí, độ dài, velocity (cao độ của chúng do Engine suy ra từ hợp âm).
- Piano Roll hiển thị riêng hai lớp (Nguồn / Thực tế); khi sửa, lớp Thực tế chỉ để xem và không kéo được.
- Bản lặp (`loop > 0`) chỉ là hiển thị; sửa nốt gốc của vòng 0.
- Trình tự: `edit.ts` (hàm thuần, trả Style mới, luôn qua `validateStyle`) → `history.ts` (ngăn xếp Undo/Redo toàn Style) → `SavedStyleEditor` (`working` → player, Mixer hiện có).

## 3. Phát, Mixer, lưu

- Dùng **đúng** player, transport và Mixer của Saved Style Editor: không có transport hay Mixer thứ hai. Track mới được đồng bộ vào bản đồ `instruments`/`mixer` hiện có (nhân bản sao chép âm sắc và mix; track mới mặc định −3 dB). Đổi âm sắc ở panel track và ở Mixer là cùng một lựa chọn. Thay đổi cấu trúc dừng phát.
- `buildDocument` chạy `validateEditedStyle` trước khi mở hộp thoại lưu. Lỗi chặn lưu: Style không hợp lệ hoặc section dựng không được / track không phát được. Cảnh báo âm vực của Engine (nội suy mẫu gần nhất, giữ quãng tám) chỉ **thông báo** — lỗi này có sẵn ở Style gốc và Style gốc vẫn xuất bản được. (Lần chạy đầu của kiểm tra Chromium đã bắt đúng việc ban đầu tôi coi chúng là lỗi chặn; đã sửa trong `validate.ts`.)
- Lưu dùng hộp thoại hiện có. Style đang xuất bản: hộp thoại ghi "Lưu sẽ mở bản nháp mới; bản đang xuất bản không bị thay đổi". Kiểm tra Chromium: sửa Style đã xuất bản → lưu → "Đã lưu bản nháp 2"; mở lại bản mới nhất có nốt đã sửa.

## 4. Giới hạn đã biết

- Chỉ sửa trong Saved Style Editor (Style đã lưu thành bản nháp). **Style Import Lab vẫn chỉ xem**, để luồng nhập không phức tạp thêm; muốn sửa thì lưu bản nháp rồi mở trong editor.
- Pattern view chỉ sửa track trống/gõ; track giai điệu sửa trong Piano Roll.
- Không có tiếng nghe thử từng nốt khi chấm/kéo; nghe thử bằng nút Phát của section.
- Undo/Redo giữ tối đa 200 bước, mất khi đóng editor hoặc lưu sang bản khác.
- Cao độ không kéo được với bass/voicing/strum/degree (xem mục 2); đổi cao độ bằng cách đổi hợp âm hoặc thay thành nốt CASM.
- Tôi không nghe được âm thanh: kiểm tra bằng dữ liệu (nốt, tick, vị trí cursor), không phải bằng tai.

## 5. Kiểm thử

| Bộ | Kết quả |
| --- | --- |
| `tsc --noEmit` | sạch |
| `style-editor` Vitest | 21 (12 `edit.test.ts` + 9 `model.test.ts`) đạt |
| Chromium `tools/check-r16f-midi-editor.mjs` (fixture `lab-original-sff2.sty`) | tất cả đạt: bật Chỉnh sửa; kéo nốt (vị trí + cao độ nguồn); đổi hợp âm vẫn đổi nốt thực, nguồn giữ nguyên; resize; Velocity (thanh + làn); nhấp đúp thêm nốt; Undo/Redo (phím + nút); chọn nhiều, Copy, Paste, Duplicate, Xóa, Cut; Snap 1/8T; Quantize 1/16T (bội của 160 tick); Pattern: bật/tắt bước, Shift-click, Velocity, thêm hàng tiếng, sao chép ô; track: thêm (có trong Mixer duy nhất), đổi tên, nhân bản, xóa, 110+16 = 126 preset; sao chép Section; Kiểm tra; phát qua dock hiện có; Khôi phục bản gốc; lưu bản nháp mới từ bản đã xuất bản; mở lại; 390×844 không tràn; không lỗi console |
| Cùng kiểm tra với `FunkPopRock.T108.prs` thật (chỉ nội bộ) | đạt (10 track) |
| R16D (12) và R16E (11) Chromium sau khi đổi view dùng chung | đạt |

Lỗi tìm được và sửa trong lúc kiểm: (1) cảnh báo âm vực bị coi là lỗi chặn lưu; (2) `guard` của panel track xóa thông báo thành công ngay sau khi sao chép Section.

Hồi quy đầy đủ: xem mục 6.

## 6. Hồi quy

Chạy lần đầu trên cây mới, **mọi bước đạt, không cần chạy lại**: tsc, Vitest Arranger 534 (+3 bỏ qua), Vitest đầy đủ 2131 (+3 bỏ qua), Python, build tĩnh/sites/lab, test-sites, và toàn bộ Chromium (gồm `check-r07-studio`, `check-r16d-editor`, `check-r16e-lab-editor`, `check-r16f-midi-editor`). Không sửa test cũ để đạt.

## 7. File chạm tới

Chỉ trong `client/src/modules/arranger-studio/` (`style-editor/*`, `style-manager/SavedStyleEditor.tsx`, `tools/check-r16f-midi-editor.mjs`) và `docs/arranger-studio/`, `PROJECT_STATUS.md`, `CLAUDE.md`. Không chạm Module 1–4, Piano Academy, Auth, XP, DB dùng chung, Shared Components, App Router, hosting.
