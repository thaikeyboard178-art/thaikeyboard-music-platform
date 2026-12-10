# Core Sound Library — Báo cáo cung cấp mẫu âm (MT-05V2.R04, mục 12)

R04 **không đổi** Core Sound Library 03D (`core-sound-library.ts`, `style-authoring/`, `audio-assets/`: `git diff` so với checkpoint `0f5f552` rỗng).
Báo cáo này nói **mẫu âm đang ở đâu, phục dựng thế nào, và vì sao chúng chưa thể đi theo Worker lên production**. Đây là hạng mục độc lập với Style Library:
Style Library chỉ lưu **tham chiếu** (`style_sound_refs`: `pack_id/pack_revision/instrument_id/instrument_revision`), không lưu mẫu.

## 1. Hiện trạng đã kiểm chứng

| Hạng mục | Kết quả | Cách kiểm |
|---|---|---|
| Số mẫu | **401** = 269 MP3 + 73 FLAC + 59 WAV; 24 preset | `ls sound-assets` |
| Dung lượng | 24.458.247 byte (≈ 23,3 MiB) | `du -sb` |
| Manifest | `sample-pack.json` SHA-256 `ca33dbc8…fca3` | `SHA256SUMS.txt` |
| SHA-256 từng tệp | **410/410 OK** (401 mẫu + manifest, CREDITS, REPORT, audit…) | `sha256sum -c SHA256SUMS.txt` |
| ZIP đã giao | `MT-05V2.03D-Core-Sound-Library.zip`, 21.749.349 byte, SHA-256 `88e8b78799c6f6289697a5e9166a668718d27e2c9650ee97067bbb87500bc5d6` (**khớp** giá trị đã giao) | `sha256sum` |
| Phục dựng từ ZIP | Giải nén vào thư mục trống → `sha256sum -c` **410/410 OK**, 401 mẫu | đã chạy trong R04 |
| Trong Git | Bộ 401 mẫu **không** nằm trong Git. Lưu ý: 14 tệp WAV trong bộ này **giống từng byte** với 14 trong 50 tệp WAV nguyên mẫu đã được Git theo dõi từ commit `aa01ed0` (`audio-assets/`, 18,7 MB) từ trước R03. R04 không thêm hay đổi tệp âm thanh nào. | so băm SHA-256 |
| Trong D1 | Không. Không lưu WAV/MP3/FLAC/mẫu trong D1; không lưu tệp Yamaha gốc trên server | thiết kế + schema |

## 2. Phục dựng có thể lặp lại

```bash
# ZIP do chủ dự án giữ (SHA-256 phải là 88e8b787…bc5d6). Giải vào thư mục NGOÀI working tree hoặc thư mục đã bị .gitignore.
mkdir -p /thư-mục-ngoài-repo/core-sound && cd /thư-mục-ngoài-repo/core-sound
echo "88e8b78799c6f6289697a5e9166a668718d27e2c9650ee97067bbb87500bc5d6  MT-05V2.03D-Core-Sound-Library.zip" | sha256sum -c
unzip -q MT-05V2.03D-Core-Sound-Library.zip && sha256sum -c SHA256SUMS.txt     # phải báo 410 OK
# Lab/kiểm thử đọc mẫu từ đây:
ARRANGER_CORE_SOUND_ASSETS=/thư-mục-ngoài-repo/core-sound/sound-assets pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
```

Manifest ghi SHA-256 của từng mẫu nhưng bộ nạp mẫu hiện **chưa** kiểm băm khi tải (không có mã làm việc này trong `sound-bank.ts`/`sampler.ts`); bước `sha256sum -c` ở trên là cách kiểm hiện có. Mỗi revision ghi `instrument_revision` đã dùng trong `style_sound_refs` để biết cần mẫu nào, nhưng R04 không kiểm chứng việc phát lại theo đúng bản mẫu cũ khi Sound Library đổi.

## 3. Cách Sites đang phục vụ tài nguyên tĩnh — và giới hạn đo được

`scripts/build-sites.mjs` đóng **toàn bộ** `dist/client` vào Worker dưới dạng base64 (`sites:client-assets`); `hosting.json` có `r2: null`. Kích thước Worker đã đo bằng `pnpm build:sites`:

| | Thô | gzip -9 |
|---|---:|---:|
| Checkpoint `0f5f552` | 7.853.729 | 3.913.507 |
| R04 | 8.371.486 | 3.999.196 |
| **Chênh** | **+517.757 (+6,6%)** | **+85.689 (+2,2%)** |

Phần tăng là mã Style Library (kiểm tra tài liệu, kho D1, mã hóa gzip/base64, router). 401 mẫu là 24,5 MB thô (≈ 32,6 MB sau base64) và ZIP gần như không nén thêm (gzip còn 21,7 MB),
gấp nhiều lần Worker hiện tại. **Không thể và không nên nhúng mẫu vào Worker.**

Giới hạn Workers nêu trong tài liệu công khai (đọc qua kết quả tìm kiếm, **chưa đọc trực tiếp trang gốc** vì mạng phiên chặn): kích thước script 3 MB (Free) / 10 MB (Paid) sau nén. Bundle hiện tại (3,9 MB nén)
đã vượt mức Free, nên hoặc Sites chạy trên gói Paid hoặc áp giới hạn khác. **Chưa xác minh** giới hạn tài nguyên tĩnh và độ bền của Sites cho tệp lớn: cần chủ dự án / nền tảng trả lời.

## 4. Đề xuất (riêng, **chưa thực hiện**, cần chủ dự án duyệt vì chạm hạ tầng dùng chung)

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. R2 (khuyến nghị)** — bucket riêng, khóa theo nội dung (`<sha256>.<ext>`), Worker route `GET /api/sound/<hash>` có `Range`, `ETag`, `Cache-Control: public, max-age=31536000, immutable` | Bất biến + băm ⇒ cache an toàn, không cần vô hiệu hóa; khớp `instrument_revision`; sao lưu độc lập D1 | Cần thêm binding R2 vào `hosting.json` (`r2`), chi phí lưu trữ/egress, cần duyệt |
| B. Kho đối tượng/CDN bên ngoài | Không chạm binding | Thêm nhà cung cấp, CORS, xác thực, rủi ro tách rời với Worker |
| C. Chia gói theo nhu cầu | Chỉ tải instrument mà Style đã xuất bản dùng (`style_sound_refs` đã cho biết) | Cần công cụ dựng gói; vẫn phải có nơi lưu |
| D. Tài nguyên tĩnh của Sites | Không thêm hạ tầng | Giới hạn kích thước/độ bền chưa rõ; phải đo trước |

Sao lưu: ZIP là bản gốc cần giữ ở hai nơi (Drive của chủ dự án và kho đối tượng sau này). Khôi phục sự cố đầy đủ = bản sao lưu Style Library (JSON) + ZIP Sound Library; hai phần độc lập nhau.

## 5. Điều R04 đã và chưa chứng minh

- **Đã**: Admin A lưu → Worker → D1 → xuất bản; Member B ở trình duyệt khác thấy Style đúng danh mục và **phát được** với Core Sound Library (mẫu do Lab dev server phục vụ từ `ARRANGER_CORE_SOUND_ASSETS` trên đĩa).
- **Chưa**: phát trên production, vì production chưa có nơi phục vụ 401 mẫu. Việc này phụ thuộc quyết định ở §4.
