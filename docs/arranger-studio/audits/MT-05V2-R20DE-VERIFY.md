# MT-05V2-R20DE · Kiểm chứng phần A · 17/12/2026

**Chưa đạt.** Có lỗi ứng dụng (a) khi rê chuột lên Save và Play đang khả dụng. Dừng tại phần A. Chỉ ghi biên bản, không sửa ứng dụng hoặc test. Có công cụ deploy Sites trong phiên này. Không chạy phần B, không truy cập dữ liệu thật, không phát hành.

## Phiên bản và phương pháp

- mt-05v2-arranger-studio, worktree cố định `89a51b871fe6de1626d7567c951c40fa7ade7809` (R20E), cha `612525b` (R20D). Không bao gồm R20F. Đối chiếu CLAUDE.md, Audit R20D, R20E và biên bản staging R20B.
- Linux x86_64, Node 24.22.3, pnpm 10.18.0, Miniflare 3.20250718.3, Chromium 156.0.8078.79, playwright-core 1.66.0. Chromium headless với V8 old-space 1024 MiB, optimize-for-size, disable-gpu. Worker, D1 và tài khoản thử cục bộ. Web MIDI mô phỏng, microphone giả. Chưa kiểm phần cứng thật hoặc phiên đăng nhập thật.
- Tính lại SHA-256 từng sample từ provenance của sampled (330), synthesized (73), expansion (1.872), expansion-synth (167). Đủ 2.442 tệp riêng biệt, không thiếu và không sai hash.
- Chạy build:sites trước Chromium. Vitest một worker, timeout 30 giây. Mỗi bài Chromium chạy tuần tự trên cổng riêng, cache Vite mới. Không thay đổi mã, assertion hay cấu hình giữa ba lượt R17B.

## Kết quả tự động

| Lệnh hoặc script | Cổng Vite / testbed | Lượt đầu |
|---|---|---|
| pnpm build:sites | — | PASS, cảnh báo script config và kích thước chunk |
| pnpm test:sites | — | 5/5 |
| pnpm exec tsc --noEmit | — | PASS |
| Vitest client/src/modules/arranger-studio | — | 665 đạt, 3 bỏ qua, 0 lỗi |
| Vitest toàn dự án | — | 2.262 đạt, 3 bỏ qua, 0 lỗi |
| check-r18-multitrack | 4720/4721 | 34/34 |
| check-r18-multitrack với ARRANGER_TEST_PERSONAL=1 | 4722/4723 | 35/35 |
| check-r18b-workflow | 4724/4725 | 22/22 |
| check-r20b-studio | 4726/4727 | 7/7 |
| check-r20b-storage | origin mô phỏng | 5/5 |
| check-r17c-defaults | 4730/4731 | 9/9 |
| check-r17d-ux | 4732/4733 | 25/25 |
| check-r17b-ux lần 1 | 4734/4735 | 13/13 |
| check-r17b-ux lần 2 | 4736/4737 | 13/13 |
| check-r17b-ux lần 3 | 4738/4739 | 13/13 |

Không retry. Ba lượt R17B kết thúc mã 0. Không thấy dấu hiệu chập chờn (c) trong ba lượt. Ba ca Vitest bỏ qua nằm trong ai-style-sff, r16b-real-style và style-coverage-local. Hai bộ Piano Academy progress-integrity và treble-notes-lesson đều đạt. R18 xác minh cắm/rút MIDI sau Arm và thông báo trên track. R17C/D qua luồng bản luyện tập riêng và lưu/mở Studio đủ sáu section.

## Kiểm tra trực quan bổ sung · Chromium 1600×940

Dùng Playwright điều khiển chuột trong Chromium, đọc DOM và xem ảnh chụp trực tiếp, không thao tác trên máy vật lý. Cổng 4750/4751, bản sao DB thử R18. Rê từng nút 1.350 ms sau khi rời nút trước. Script thu bằng chứng kết thúc mã 0, kết luận dưới đây dựa vào ảnh và nội dung tooltip.

| Trạng thái | Quan sát | Kết quả |
|---|---|---|
| Chưa tạo dự án, Play khóa | “Not available: Choose a Style to begin.” | PASS |
| Đã nạp Fixture Pop R18, Studio, File / Home / Simple / Studio | Không có tooltip | PASS |
| Save khả dụng | Hiện bong bóng “Save” | FAIL (a) |
| Play khả dụng | Hiện bong bóng “Play” | FAIL (a) |
| Count-in | Giải thích số ô đếm trước khi phát hoặc thu | PASS |
| Snap | Snap to Grid, phím G và giải thích căn clip | PASS |
| Nhãn công cụ | Select, Range, Split, Glue, Erase, Draw, Undo, Redo có chữ. R18 kiểm thêm 1440, 1024, 390 px | PASS |

Không có thuộc tính title trong Studio hoặc trên chuỗi phần tử của các nút đã rê. Không thấy tooltip native. Hai bong bóng lỗi là phần tử role=tooltip của ứng dụng.

### Phân loại và đề xuất

- **(a) Lỗi ứng dụng.** Mở /arranger-studio, File → Load Style → Fixture Pop R18, chọn Studio, giữ chuột trên Save rồi Play khi cả hai có disabled=false. Log lần lượt ghi tip=["Save"] và tip=["Play"]. Trong client/src/modules/arranger-studio, xem studio/ArrangerStudio.tsx:1568, studio/TransportBar.tsx:75, ui/tips.ts:27,34,89–93,119–128. applyTipPolicy giữ title nếu có off dù nút đang bật. ui/Tooltip.tsx:71–76,206–210 vẫn dựng tiêu đề, chỉ ẩn phần lý do khi nút bật. Đề xuất kiểm tra trạng thái khóa trước khi mở tooltip chỉ có lý do khóa, giữ giải thích thuật ngữ và lý do Play khi chưa có dự án.
- **(b) Khoảng trống kiểm thử.** tools/check-r17b-ux.mjs:603 dùng biến saveTip để hover Snap to Grid. Kiểm tra title và nhãn ở dòng 673–688 không phát hiện tooltip tùy chỉnh của nút đang bật. Đề xuất thêm assertion không có role=tooltip sau hover Save/Play khả dụng và giữ ca Play bị khóa.
- **(d) Môi trường.** Overlay hết dung lượng lúc chuẩn bị Git. Đã dùng worktree riêng trên vùng tạm. Các script có bỏ qua cảnh báo mạng như chứng chỉ Google Fonts, favicon 404 và WebSocket dev timeout. Không dùng cảnh báo này để giải thích lỗi Save/Play.

Ảnh ngoài Git trong R20DE-89a51b8-Chromium.zip, gồm visual/save-project.png, visual/play.png, visual/empty-play.png, các ảnh đối chứng, visual.log và ảnh Studio R18. SHA-256 `7efef6de8391f578614c42efdfb3b8c6db2d61889b9f325d764cae33e9140f0b`.
