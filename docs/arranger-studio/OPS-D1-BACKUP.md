# R22B · Sao lưu D1 dành cho người vận hành

Đây là bản sao riêng của toàn bộ dữ liệu ứng dụng, kể cả Personal Style. Admin web vẫn chỉ sao lưu Factory. Không gửi tệp qua chat, Git, thư mục chia sẻ hoặc dịch vụ ghi log. Dùng máy tin cậy với ổ đĩa mã hóa, thư mục riêng 0700, tệp 0600, quyền tối thiểu. Đề xuất giữ tối đa 30 ngày cho bản vận hành theo chính sách đã duyệt, xóa bản diễn tập ngay khi đối chiếu xong. Lưu checksum riêng trong kho tin cậy. SHA kiểm tính toàn vẹn, không xác thực tác giả của SQL. Chỉ restore bản do chính người vận hành tạo.

## Chạy thử

1. Xác minh project, URL, binding DB và phiên bản. Chọn thời điểm ít truy cập, tạm ngừng ghi nếu có thể. Trên đúng site, tạo bí mật OPS_BACKUP_TOKEN bằng 32 byte ngẫu nhiên trở lên (hex từ CSPRNG, mỗi đợt một giá trị mới). Đặt OPS_BACKUP_ENABLED bằng chuỗi 1. Trên Sites áp dụng cấu hình bằng phát hành lại **cùng phiên bản đã duyệt**. Không đổi auth. Không dùng cookie, token thành viên, tham số URL hay shell history. Tắt shell tracing. Chỉ truyền token cho tiến trình export qua môi trường bảo mật. Site riêng có thể cần thêm SITES_GATEWAY_TOKEN của Sites trong môi trường.
2. POST /__ops/d1-export không token và sai token phải trả 404, có Origin trả 403 khi bật. Nếu sai thì ngừng và tắt ngay. Chỉ gọi HTTPS tới origin do chủ dự án kiểm soát. Không gửi qua chuyển hướng.
3. Dùng Node 24, chạy từ gốc repo, PRIVATE là thư mục bảo mật ngoài repo. Hai đích phải chưa tồn tại.

```sh
umask 077
T=client/src/modules/arranger-studio/tools
node "$T/ops-d1-export.mjs" "$SITE_ORIGIN" "$PRIVATE/archive"
unset OPS_BACKUP_TOKEN SITES_GATEWAY_TOKEN
(cd "$PRIVATE/archive" && sha256sum -c SHA256SUMS)
node "$T/ops-d1-restore.mjs" "$PRIVATE/archive" "$PRIVATE/blank.sqlite"
```

4. Luôn gỡ cả hai biến trên Sites, kể cả khi lỗi. Áp dụng lại cùng phiên bản và xác minh 404. Hủy bí mật cũ. Mỗi lần xoay token phải kiểm lại âm tính. Không dùng bản thiếu SHA256SUMS, bị báo inconsistent hay restore dở. Hủy đích lỗi và chạy lại vào đích mới.
5. Manifest liệt kê cả bảng hệ thống bị loại. Các bảng ứng dụng hiện dùng rowid, không có cột trùng tên rowid. Mỗi bảng lấy theo rowid tăng dần, số nguyên dạng chuỗi, blob hex, các giá trị còn lại giữ kiểu. SHA-256 nối chuỗi từ table_info rồi từng cặp [hash trước, hàng]. So schema, số hàng, max rowid, SHA, từng độ dài payload theo rowid, integrity_check và foreign_key_check. So inventory lúc đầu và cuối bắt được thay đổi số hàng/max rowid, không đảm bảo snapshot giao dịch khi sửa tại chỗ. Nếu có lưu lượng ghi cùng lúc phải làm lại trong cửa sổ ngừng ghi. Nếu schema tương lai dùng WITHOUT ROWID, cột sinh tự động hoặc kiểu mới, kiểm lại công cụ trước khi dùng.
6. Dùng bản sao blank.sqlite làm tệp persist của binding DB trong Miniflare 3 cách ly, đóng Miniflare trước khi chép, không giữ WAL cũ. Chạy đúng Worker đã build. Trên bản sao mới thử GET /api/styles/{id} bằng danh tính giả lập của chủ bản có payload dài và GET /api/admin/styles bằng Admin cục bộ. Kiểm trả 200 và nội dung giải mã được. Không đưa dữ liệu định danh vào log. Đóng Worker và xóa bản thử cùng WAL, SHM, archive và các bản sao tạm.

## B4 · Cổng production chưa được phép chạy

Cần chủ dự án phê duyệt riêng cả quyền đọc để backup và thao tác khôi phục D1 production. Ghi mã bản đang chạy, binding, schema và checkpoint. Dừng ghi, xuất và phục hồi cách ly, đối chiếu tất cả bảng, thử quyền và playback. Chỉ cho phát hành sau khi có đường nạp lại D1 thật đã được duyệt, có phương án R2 riêng và bản sao an toàn. Đối chiếu lại dữ liệu và quyền trước khi cho ghi. Nếu lỗi, dừng ghi, giữ bằng chứng và bản sao mới, báo chủ dự án. Không tự lùi phiên bản vì IndexedDB bản thu đã lên v2. Ưu tiên sửa tiến. Nếu phải phục hồi, cần duyệt điểm phục hồi, đối soát các thay đổi sau điểm đó, khôi phục vào DB riêng, kiểm lại như trên rồi mới chuyển binding có kiểm soát với client tương thích v2. Công cụ này chỉ ghi SQLite cục bộ.

## R22C · Dữ liệu đếm tạm

Trong style_limits, các dòng có owner bắt đầu bằng `!r22b/` là biên nhận giới hạn tần suất ghi trong 10 phút. Công cụ ops sao lưu nguyên bảng. Phục hồi và so khớp nguyên trạng trước. Sau khi xác minh, có thể bỏ riêng các dòng tạm này nếu chấp nhận đặt lại cửa sổ giới hạn. Giữ nguyên mọi dòng cấp slot của chủ sở hữu thật. Fingerprint nghiệp vụ bỏ qua biên nhận tạm.
