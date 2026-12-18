# MT-05V2-R20H · Kiểm chứng trước phát hành V22 · 18/12/2026

**BLOCKED tại A.3. V22 chưa phát hành.** Đã dừng khi xác nhận lỗi ứng dụng loại (a). Nguồn cố định `135c8350f0b6e0d6d31c252d67154ec3edf79f7b` trên mt-05v2-arranger-studio. Đối chiếu Audit F/G/H, R20DE-VERIFY, R20B-STAGING và CLAUDE.md. Không sửa mã hoặc test.

## Lỗi chặn · Tooltip che các mục Edit

1. Chromium desktop 1440 × 940, tiếng Anh, tài khoản Member mô phỏng. Mở /arranger-studio, nạp Fixture Pop R18, chuyển Studio. Thêm MIDI track và Arm với MIDI mô phỏng. Giữ Transpose ở 0.
2. Mở Edit. Rê lên Reset Transpose đang khóa trong 900 ms.
3. Kỳ vọng theo yêu cầu V22 là không có tooltip che menu. Thực tế bóng “Reset Transpose / Not available: Transpose is already 0.” phủ lên Copy Global Chords to Section và Reset Mixer. Ảnh edit-1.png. Không có title native. Trường covered trong log chỉ đo tâm của chính mục đang rê, không đo các mục bên dưới.
4. Qua 32 mục của File, Edit, View, Tools, Help với dự án đang mở, 8 mục Edit bị khóa có tooltip gồm Reset Transpose, Copy Global Chords to Section, Reset Mixer, Copy, Cut, Paste, Duplicate, Delete. Không ghi nhận tooltip ở năm nút mở menu hoặc các mục khả dụng.

Trong client/src/modules/arranger-studio, studio/ArrangerStudio.tsx:1472 khai báo lý do khóa, studio/MenuBar.tsx:92–94 gắn data-tip-off, ui/tips.ts:135–142 cho phép lý do khi khóa, ui/Tooltip.tsx:76,210 dựng bóng. Quy tắc chung R20F chưa xử lý riêng menu. Đề nghị loại trừ bong bóng trên mục menu và thể hiện lý do cần thiết theo cách không che mục khác, nhất là AI Style khi chưa có Style. Nên kiểm tra vùng giao giữa bóng và toàn bộ danh sách. Không thay đổi trong lượt này.

Bằng chứng ngoài Git gồm ảnh và log trong R20H-135c835-Evidence.zip, SHA-256 `9a0e9bdb8227256a34cd39d26e938e13e7eda750fa8b0c2b8783a5ddbb1bcd53`.

## Kết quả thực chạy

Node 24, Miniflare 3.20250718.3, Chromium headless qua Playwright, V8 old-space 1024 MiB. Worker và D1 thử cục bộ. Tính lại SHA-256 2.442/2.442 tệp đạt (330 sampled, 73 synthesized, 1.872 expansion, 167 expansion-synth). Build Sites trước Chromium. Vitest 1 worker, timeout 30 giây.

| Hạng mục | Lượt đầu | Chạy lại |
|---|---|---|
| pnpm build:sites | PASS, cảnh báo kích thước chunk | — |
| pnpm test:sites | 5/5 | — |
| tsc --noEmit | PASS | — |
| Vitest Module 5 | 675 đạt, 3 bỏ qua | — |
| Vitest toàn bộ | 2.271 đạt, 3 bỏ qua, 1 lỗi | Chưa chạy lại toàn bộ |
| Piano Academy, piano-reading-lesson.test.tsx | Bài tập 01 không tìm thấy nốt đầu | Riêng tệp 16/16 đạt |
| Rê chuột và kiểm tra DOM, ảnh | FAIL (a), dừng sau menu | — |

Lỗi tại client/src/modules/piano-academy/piano-reading-lesson.test.tsx:229 nhận undefined thay vì "0-0" sau khi tiến đồng hồ giả 0 ms. Tạm xếp (c), không tái hiện khi chạy riêng. Chưa kết luận nguyên nhân hoặc ghi nhận full PASS. Ba ca bỏ qua thuộc ai-style-sff, r16b-real-style và style-coverage-local.

Đã xác minh Save, Play, Export, Tempo và Record khả dụng không hiện tooltip. Record và Export hiển thị ● và ⤓. Play khi chưa có dự án và AI Style… trong Tools khi chưa có Style đều khóa và có lý do. Count-in và Snap có giải thích. Trình thu ảnh ngoài repo đã dừng với exit 1 khi đóng trình duyệt sau phát hiện lỗi, không tính PASS toàn luồng.

## Chưa kiểm do điều kiện dừng

Chưa chạy bộ Chromium baseline trên SHA này, gồm các luồng Admin, R18 thường/Personal và ba lượt R17B. Chưa hoàn thành phép đo playhead, bố cục Style và Transport, nhãn chữ, kích thước nút và tràn ngang ở các viewport. Chưa thử phần cứng thật. Không dùng kết quả phiên cũ thay thế.

Không vào phần B. Không dùng backup cũ, không ghi staging, không deploy, không rollback, không chạm production hoặc GitHub main. Mốc staging bàn giao vẫn là V21, chưa đối chiếu live lại.
