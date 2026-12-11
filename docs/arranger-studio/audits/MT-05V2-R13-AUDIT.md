# MT-05V2.R13 — Audit: đơn giản hóa Admin Style Manager

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ checkpoint `050e855` (kiểm tra GitHub trước khi sửa: nhánh chưa có commit staging nào của Codex; không có gì bị ghi đè).
- **Không đổi:** production V42, `main`, Modules 1–4, Piano Academy, `AdminPage.tsx`, Basic Mix, Calibration, Core Sound Library 03D (24 preset, 401 mẫu), `package.json`, hosting/build/deploy, Database.
- **Không làm:** merge, deploy, migration, PR, Preview Artifact.

## 1. Kết quả

Quy trình **Tải Style → tự xử lý → nghe thử → tinh chỉnh nếu muốn → Lưu / Xuất bản** chạy trọn vẹn cho SFF2 và SFF1 mà **không mở "Nâng cao"** (bài mới `check-r13-simple.mjs`, 17/17).

## 2. Đã thay đổi

- **Xử lý tự động** (`style-import-lab/auto-style.ts`, thuần, 7 test): tự gán section nguồn, mapping giọng/trống, tempo, nhịp, thể loại, Basic Mix (bảng hiệu chuẩn có sẵn, không đo), tham số phát. Chỉ bật section có dữ liệu thật (biên dịch thử từng section); không bịa dữ liệu.
- **Âm vực:** nốt ngoài dải mẫu được phát bằng mẫu gần nhất, chuyển cao độ (nội suy mẫu có sẵn), **giữ nguyên quãng tám**, không bỏ nốt, không tắt tiếng track. Chỉ đổi giọng khi lệch > 12 bán cung và có ứng viên rõ ràng tốt hơn. Cảnh báo không nặng chỉ là ghi chú, không chặn Phát/Lưu/Xuất bản. Mặc định `allowOutOfRange`/`allowArticulationFallback` = true ở lớp UI (`withAutoDefaults`); engine `compileSffStyle` giữ nguyên.
- **Giao diện ba vùng:** A thông tin Style (`StyleHeader`, có Lưu bản nháp / Xuất file / Xuất bản nổi bật); B nghe thử (sáu nút section, chuỗi hợp âm mặc định, nghe liên tục gộp vào, không panel trùng); C bảng Nhạc cụ & Mixer gọn, không giới hạn số track. Một vùng **Nâng cao** đóng sẵn chứa mapping, track chi tiết, Source Mix, Basic Mix, hiệu chuẩn, nghe mẫu, cấu hình, báo cáo tương thích.
- **Fixture chỉ trong dev** (`import.meta.env.DEV`); production mở ra trang trống.
- Giữ nguyên kho, revision, unpublish, revoke, xuất JSON. **Không xóa chức năng nào**; chỉ chuyển vào Nâng cao hoặc giá trị mặc định.
- Sửa một câu chữ ở `sff-style.ts` (`describePlaybackRegister`): "Dùng nội suy mẫu gần nhất, giữ nguyên quãng tám." (trước: "theo lựa chọn"). Test cũ dùng regex `/nội suy/` nên không đổi.

## 3. Quyết định cần chủ dự án biết

1. Ô "Tôi có quyền dựng và phát thử file này." **tick sẵn khi tải lên** để nghe thử không cần thao tác; bản đầy đủ tuyên bố quyền vẫn bắt buộc ở hộp thoại Lưu.
2. `TransportDock` giữ làm điều khiển Play/Stop duy nhất (không nhân đôi trong panel).
3. Basic Mix tự động dùng bảng hiệu chuẩn; đo thực tế vẫn có trong Nâng cao.

## 4. Kiểm thử

**Lượt chạy đầu (`run-all.sh a`):** tsc, Vitest Arranger **401/401** (394 + 7), Vitest toàn bộ **1998/1998**, Python 12, build static/sites/lab, test-sites đều exit 0. Mọi bài Chromium exit 0 **trừ `check-style-manager` (exit 1)**; r13-simple 17/17.

**Thử lại (ghi riêng):**
- `check-style-manager` lần 1: lỗi móc "Mở Style" (menu toolbar Lab cũ không còn). Chỉnh móc: bỏ qua menu khi Lab đã hiện.
- Lần 2: lỗi móc: danh sách section nằm trong Nâng cao (đóng). Chỉnh móc: mở "Nâng cao" trước khi đọc.
- Lần 3: **32/32 PASS**.
Chỉ test của chính `check-style-manager` được chạy lại, vì mã sản phẩm không đổi giữa các lượt.

## 5. Bài kiểm thử cũ được chỉnh — chỉ móc giao diện, **không đổi khẳng định**

Các bài mã hóa bố cục cũ (phải ghi rõ):
- `check-r06-workflow`, `r06b-admin`, `r07-studio`, `r08-integration`, `r09-midi`, `r10-audio`, `r11-mp3`, `r12-journey`, `check-style-server`, `check-style-manager`: nút "Lưu Style…" → `Lưu Style…|Lưu bản nháp`; bỏ thao tác tick "Ngoài âm vực" (nay tự động); mở "Nâng cao" sau khi tick quyền.
- `check-style-manager`: "Dừng" → "Dừng phát nhanh"; click "Nâng cao" không tính vào sổ thao tác; menu "Mở Style" tùy chọn; mở Nâng cao trước khi đọc section.
- `check-config-restore`: "Dừng" → "Dừng phát nhanh".
- `check-audition-lab`: mở "Tùy chọn nghe liên tục" và "Nâng cao" trước khi đọc.
- `check-r06-workflow`: mở "Tùy chọn nghe liên tục" trước khi chọn "Chuỗi section".
- **Kỳ vọng cũ mã hóa thiết kế cũ:** `check-r05a-mix` ("thanh trượt bắt đầu ở Source Mix" — nay Basic Mix tự động, bài bấm "Giữ nguyên Source Mix" trước khi đọc); `check-r07-studio` (trạng thái "không cho phép ngoài âm vực" được dựng lại bằng cách bỏ tick trong Nâng cao để Studio học viên vẫn được kiểm phần xử lý nốt ngoài âm vực).

## 6. Bằng chứng

Ảnh trong `evidence/r13/` (khởi đầu dev, SFF1/SFF2 sau xử lý, ghi chú âm vực, Nâng cao mở). Tài liệu: [`admin-style-manager-r13.md`](../admin-style-manager-r13.md).

## 7. Giới hạn

- Kiểm tra nghe bằng đo đỉnh mixer, chưa có tai người.
- Fixture chỉ dùng được ở dev; muốn thử trên staging cần tải file thật.
