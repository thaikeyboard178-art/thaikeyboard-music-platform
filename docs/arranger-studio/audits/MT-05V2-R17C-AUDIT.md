# MT-05V2-R17C — Cấu hình mặc định Simple / Studio

Nền: R17B đã nghiệm thu trên staging Sites V10 (checkpoint `3fd249b`). Chỉ đổi giá trị khởi tạo; không đổi Engine, Sound Library, AI, dữ liệu.

## 1. Đã làm
| Chế độ | Count-in | Loop | Timeline | Tổng |
|---|---|---|---|---|
| Simple | ON, 1 ô | ON (cả bài) | Main A 3 · Fill A 1 · Main B 3 · Fill B 1 (không Intro/Outro) | 8 ô |
| Studio | OFF | OFF | Intro 1 · Main A 3 · Fill A 1 · Main A 3 · Fill B 1 · Main B 4 · Outro 1 | 14 ô, tự dừng sau Outro |

- `studio/project.ts`: `defaultSections(style, n, kind)`, `startSettings(kind)`, `isStartOf`, `applyStart`; `createProject(..., kind)` (mặc định `studio`).
- `studio/ArrangerStudio.tsx`: dự án mới (lần chọn Style đầu và File ▸ New Project) lấy mặc định theo chế độ đang dùng.
- Chỉ là giá trị khởi tạo: mọi con số vẫn sửa được.
- Count-in chỉ chạy khi bấm Play; vòng Loop quay lại ô 1 không đếm lại (Player không đổi, đã kiểm chứng trong trình duyệt).

## 2. Không ghi đè dữ liệu
- Dự án đã lưu / mở / nhập: không đổi (không có đường nào gọi mặc định cho chúng). Kiểm chứng: lưu dự án rồi tải lại trang, mở ở chế độ khác — Loop, Count-in, Timeline giữ nguyên.
- Đổi chế độ: chỉ một dự án **vừa tạo và chưa sửa gì** (đúng bằng mặc định của chế độ cũ) chuyển sang mặc định của chế độ mới. Chỉ sửa một lần (đổi Loop, Count-in, tempo, ô…) là mọi chỉnh sửa được giữ ở cả hai chế độ.

## 3. Giới hạn cần biết
- Style không có Section nào (ví dụ không có Intro/Outro) thì Section đó bị bỏ như trước. Style thử nghiệm Pop trong trình duyệt chỉ có Main A/B và Fill A/B, nên bản Studio ở đó là 12 ô; bản 14 ô đầy đủ được kiểm bằng Vitest trên Style có đủ Section.
- Độ dài Fill/Intro/Outro do Pattern của Style quyết định (Studio chỉ cho chỉnh số ô của Main). Trong Style thử nghiệm các phần này dài 1 ô.
- Đây là cấu trúc bài hát; hòa âm (Global Chords, vòng chuỗi hợp âm) không đổi.

## 4. Test cũ đổi theo thiết kế mới
- `check-r07-studio`: xem mục 5 (kịch bản dựng lại hình dạng timeline cũ bằng các nút của người dùng).
- `project.test.ts` "starts from the Style": kỳ vọng cũ là `main-a, main-b, main-a`, mỗi đoạn 4 ô (mặc định cũ). Nay là `main-a 3, main-a 3, main-b 4` (Studio mặc định mới). Không sửa test nào khác chỉ để đạt.

## 5. Kiểm thử
- Vitest mới (`R17C starting points`, 5 test): hai cấu hình, đổi chế độ chỉ theo dự án chưa sửa, dự án đã lưu giữ nguyên khi đọc lại, tổng 8 và 14 ô.
- Chromium `tools/check-r17c-defaults.mjs`: 9 kiểm tra (Studio mặc định, chuyển Simple, Count-in một lần rồi Loop quay vòng 8→1 không đếm lại, Studio tự dừng cuối bài, chỉnh sửa được giữ khi đổi chế độ, dự án đã lưu mở nguyên vẹn, New Project theo chế độ).
- Hồi quy: Lần chạy đầu (32 bước): 31 đạt, 1 lỗi. Arranger Vitest 543 (+3 bỏ qua), full Vitest 2140 (+3 bỏ qua), `check-r17c-defaults` 9/9, `check-r17b-ux` 13/13, các test thu âm r09–r12 đạt.
- Lỗi: `check-r07-studio` — kịch bản cũ giả định mặc định cũ (Main A · Fill A · Main B · Fill B · Main A, mỗi đoạn 4 ô, Main B là đoạn 3). Đây là kỳ vọng của thiết kế cũ, không phải lỗi sản phẩm. Tôi sửa test: sau khi chọn Style, test dùng chính các nút ↑ và ô số ô của sinh viên để đưa timeline về hình dạng cũ rồi chạy tiếp các bước như trước (không đổi các kiểm tra phía sau).
- Chạy lại `check-r07-studio`: lần sửa đầu (chỉ đổi số thứ tự đoạn) vẫn lỗi vì Main B nằm quá xa để nghe trong 9 giây; lần sửa thứ hai (sắp lại đoạn): 30/30 đạt, 0 lỗi console.
- Chưa chạy lại cả 32 bước sau sửa test này; mã sản phẩm không đổi sau lần chạy đầu.

## 6. Kiểm tra trước khi cập nhật staging

- Sau khi Save thành công, dự án giữ bố cục và thiết lập hiện tại khi chuyển Simple/Studio, kể cả khi học viên chưa chỉnh gì trước khi lưu. Chỉ dự án mới, chưa lưu và chưa chỉnh sửa mới đổi theo bộ mặc định.
- Chromium chạy lại `check-r17c-defaults` với fixture SFF2 nguyên bản đủ sáu Section trên D1 thử nghiệm. Kết quả 9/9, 0 lỗi console. Simple chạy Count-in một ô, lặp 8 → 1 mà không đếm lại. Studio phát tới Outro ở ô 14 rồi tự dừng. Đổi chế độ và mở lại đều giữ cấu hình dự án.
- `check-r07-studio` chạy lại đạt 30/30, 0 lỗi console. TypeScript và build Sites đạt, smoke 5/5. Arranger Vitest đạt 543, bỏ qua 3. Chưa chạy lại toàn bộ 32 bước của Audit sau bản sửa lưu dự án.
