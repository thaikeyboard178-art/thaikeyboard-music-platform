# Cấp Admin đầu tiên

1. Người nhận đăng nhập THAIKEYBOARD bằng ChatGPT, mở **Hồ sơ của tôi** và sao chép **ID thành viên**.
2. Chủ sở hữu xác nhận người nhận qua kênh liên hệ đã biết. Trong phần cấu hình runtime phía máy chủ của dự án ChatGPT Sites, đặt `ADMIN_BOOTSTRAP_USER_ID` bằng đúng ID này. Giá trị chỉ dùng cho Worker. Áp dụng cấu hình lên phiên bản đang phục vụ theo quy trình Sites.
3. Người nhận tải lại hồ sơ, chọn **Nhận quyền Admin được cấp** và xác nhận. Server kiểm tra danh tính hiện tại, đối chiếu ID do chủ sở hữu chỉ định và kiểm tra vai trò trong cơ sở dữ liệu. Lệnh chỉ thành công cho Student khi chưa có Admin và chưa từng có lần khởi tạo thành công.
4. Chủ sở hữu gỡ biến runtime sau khi thấy nhật ký **bootstrap-admin** thành công. Quyền đã cấp được lưu trong bảng thành viên. Đường dẫn quản trị là `/admin`.

Biến runtime không nên đặt tiền tố `VITE_` hay đưa vào mã frontend. Chỉ chủ sở hữu Site hoặc người có quyền quản lý cấu hình máy chủ mới có thể chỉ định người nhận. ID do học viên gửi từ trình duyệt không thể tự cấp quyền. Không có nút cấp thêm Admin, hạ quyền Admin hoặc xóa tài khoản trong giao diện.

Admin được chuyển vai trò Student và Teacher cho từng tài khoản sau bước xác nhận. Phiên bản hiện tại chưa hỗ trợ thu hồi phiên xác thực ChatGPT hoặc vô hiệu hóa tài khoản. Email của thành viên cũ sẽ có trong danh sách quản trị sau lần ứng dụng nhận lại danh tính từ ChatGPT Sites.
