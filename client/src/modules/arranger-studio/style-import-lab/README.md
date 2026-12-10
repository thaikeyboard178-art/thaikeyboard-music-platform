# Style Import Lab · Core Sound Library

Lab phân tích SFF, phát các fixture gốc và file do người dùng xác nhận quyền phát. Các voice, drum key và mixer có thể được lưu cục bộ và xuất JSON. Bộ mẫu `core-sound-library@1` được chuẩn bị riêng với checksum và điều khoản nguồn. Giải nén `sound-assets` từ gói bàn giao MT-05V2.03D để khôi phục đủ mẫu.

## Bản tĩnh xử lý file trong trình duyệt

Chạy tại thư mục gốc repository sau khi cài dependencies. Lệnh đóng gói xác minh nguồn Pyodide 0.27.7 và tất cả checksum của Core Sound Library. Trên bản tĩnh, file người dùng nằm trong bộ nhớ trình duyệt và được gửi sang Web Worker nội bộ.

```sh
module=client/src/modules/arranger-studio
npm exec -- vite build --config "$module/style-import-lab/vite.config.ts" --outDir /tmp/core-style-lab
python3 -B "$module/tools/package-sff-lab-preview.py" /tmp/core-style-lab /path/to/sound-assets
python3 -m http.server 4186 --bind 127.0.0.1 --directory /tmp/core-style-lab
```

## Trình thử Python cục bộ

Chạy tại thư mục gốc repository với Python 3.10+ và Node. Mở `http://127.0.0.1:4186/` trên máy chạy lệnh.

```sh
ARRANGER_CORE_SOUND_ASSETS=/path/to/sound-assets npm exec -- vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
```

Chế độ này gửi tối đa 4 MiB đến tiến trình phân tích trên cùng máy. File nằm trong bộ nhớ trong lúc đọc. Danh sách file được phục vụ kiểm tra theo manifest và checksum mẫu. Server mặc định chỉ lắng nghe ở `127.0.0.1`.

Có thể kiểm tra tất cả preset qua Chromium và tính thời gian tải, cache, sustain và release mà không tạo hàng loạt WAV:

```sh
node client/src/modules/arranger-studio/tools/check-core-sound.mjs /tmp/core-sound-qa
```
