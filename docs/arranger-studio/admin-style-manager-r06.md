# Admin Style Manager — quy trình làm việc (MT-05V2.R06)

Quản trị viên làm trọn quy trình **Import → Mapping → Basic Mix → Audition → Manual Edit → Save Draft → Publish** trong giao diện, không sửa JSON, không commit GitHub, không build lại cho từng Style.

## Màn hình

| Khu vực | Nơi | Việc |
| --- | --- | --- |
| Style Editor (nhập) | tab "Style Editor", chưa mở Style từ kho | Mở file `.sty/.prs`, tên/tempo/số chỉ nhịp, ánh xạ Section, ánh xạ Voice/âm sắc, ánh xạ phím trống, kiểm tra tương thích, **Basic Mix**, **Nghe liên tục**, Mixer, Lưu |
| Style Editor (đã lưu) | mở từ kho ("Mở … trong editor") | Cùng cột nghe thử + mixer; sửa Revision, không cần file nguồn |
| Quản lý kho | tab "Quản lý kho" | Danh sách Style, tìm kiếm, Category, Draft/Published, Lịch sử Revision, Nhân bản (Save As New), Gỡ xuất bản, Hard Revoke |
| Thư viện người dùng | tab "Thư viện người dùng" | Xem đúng như thành viên thấy |

Bố cục desktop (≥1181 px): hai cột. **Trái**: nguồn + ánh xạ Section + thiết lập nâng cao + cảnh báo. **Phải (cột studio, dính khi cuộn)**: Phát/Dừng, Nghe liên tục, Basic Mix, Mixer — nên Mixer và Playback luôn trong tầm tay, không phải kéo hết trang. Thanh Phát/Dừng ở đáy màn hình vẫn giữ. Dưới 1181 px (tablet/điện thoại) xếp một cột như cũ. Màu nhấn thương hiệu `#FF583B` cho nút chính, thanh trượt, trạng thái đang chọn; chữ/link dùng sắc đậm hơn (`--brand-ink`) vì chữ trắng trên `#FF583B` chỉ đạt tương phản ~3.2:1.

## Manual Mixer

Mỗi track: tên, vai trò (nhãn), âm sắc hiện tại (đổi được), Volume, Pan, Mute, Solo, **đồng hồ mức** khi đang phát (cảnh báo clip dính cho tới khi xóa), ghi chú "Thay thế theo CASM với kênh …" cho nhánh CASM; Master Volume + **Master Meter** + nút "Clip! Xóa cảnh báo". Đổi tham số lúc đang phát giữ nguyên vị trí (engine đã hỗ trợ `setMix` làm mượt 12 ms; R06 chỉ thêm đồng hồ — nhánh `AnalyserNode`, không đổi đường tín hiệu).

- **Solo không bao giờ được lưu** vào Draft/Published (`persistentMixer`), bật/tắt Solo không làm Style "chưa lưu".
- **Mute được lưu** (giữ hành vi cũ đã nghiệm thu) và editor ghi rõ những track sẽ lưu ở trạng thái tắt.
- Mixer lưu cùng Draft; mở lại khôi phục đúng Volume/Pan/Mute/Master (kiểm bằng Chromium).

## Publish

Dùng hệ thống R04: Draft không hiện với người dùng; sửa Draft không đổi bản đang xuất bản; Revision mới giữ Revision cũ; người dùng nhận Style, Category, tempo mặc định, Section, Sound Mapping và Admin Style Mix; không xuất bản khi chưa xác nhận quyền phân phối.

## Tích hợp Admin Dashboard — CHƯA áp dụng

Dashboard hiện tại (`client/src/features/admin/AdminPage.tsx`) là thành phần dùng chung. Theo mục 12 của R06, **chưa sửa file nào ngoài Module 5**; xem đề xuất, tác động và câu hỏi duyệt trong Audit R06 và bản vá nháp `r06-shared-infra/proposed-admin-nav.patch` (trong gói bàn giao, không nằm trong cây mã nguồn).
