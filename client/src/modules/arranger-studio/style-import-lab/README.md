# Style Import Lab

Chạy từ thư mục gốc của repository sau khi cài dependencies. Cả hai cách chạy dùng bộ `sound-assets` từ gói Stage 1. Lab đối chiếu checksum của từng mẫu theo manifest Stage 1.

## Bản preview xử lý tệp trong trình duyệt

Build Lab và chuẩn bị thư mục preview tĩnh. Trình đóng gói ghim Pyodide 0.27.7 cùng mã phân tích Python, mẫu Stage 1 và hai fixture nguyên bản.

```sh
lab=client/src/modules/arranger-studio/style-import-lab
out=/path/to/stage-2b-preview
npm exec -- vite build --config "$lab/vite.config.ts" --outDir "$out"
python3 -B "$lab/../tools/package-sff-lab-preview.py" "$out" /path/to/sound-assets
```

Phục vụ thư mục preview qua HTTP. Web Worker tải bộ phân tích từ cùng origin và đọc file do người dùng chọn ngay trong trình duyệt. Phần nghe thử lấy dữ liệu nốt và controller khi người dùng xác nhận quyền sử dụng.

## Server thử nghiệm localhost

Cách này dùng Python 3.10+ trên máy chạy Vite.

```sh
ARRANGER_VOICE_ASSETS=/path/to/sound-assets npm exec -- vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
```

Mở [Style Import Lab trên localhost](http://127.0.0.1:4186/). Hai fixture nguyên bản đều có sẵn để phân tích và nghe thử. Với file tải lên, Lab mở phân tích trước rồi yêu cầu xác nhận quyền sử dụng để gửi dữ liệu nốt và controller cho phần phát.

Trình duyệt gửi tối đa 4 MiB mỗi lần lên server Lab khi dùng cách chạy localhost. Tiến trình Python phân tích bản sao trong bộ nhớ của máy chạy Vite và trả kết quả ngay. Các route phụ trợ thuộc riêng server Lab.

Mặc định Lab chỉ lắng nghe trên `127.0.0.1`. Với preview cá nhân được quản lý, đặt `ARRANGER_LAB_HOST=0.0.0.0` và đặt `ARRANGER_LAB_ALLOWED_HOST` thành hostname chính xác của preview. Dùng một phiên preview đã xác thực nếu cần truy cập từ xa.
