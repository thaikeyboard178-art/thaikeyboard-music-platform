# MT-05V2.R11 — Xuất MP3 trong Arranger Studio

Học viên xuất bài đệm, phần biểu diễn MIDI hay bản thu âm thành **MP3**, bên cạnh WAV như trước. MP3 nhỏ hơn WAV khoảng 7 lần, tiện gửi qua tin nhắn hay nghe trên điện thoại.

## 1. Người dùng thấy gì

Hộp **"Xuất…"** có thêm phần **"Định dạng âm thanh"**:

| Lựa chọn | Nội dung |
|---|---|
| **WAV** (mặc định) | Không nén, 16-bit, 44,1 kHz stereo, như R07 |
| **MP3** | 192 kbps CBR, 44,1 kHz stereo, khoảng 1,4 MB mỗi phút |

- Lựa chọn áp dụng cho **mọi nút âm thanh** trong hộp. Tên nút đổi theo, ví dụ "Âm thanh MP3 (nhạc đệm)", "MP3 nhạc đệm + bản thu":
  - nhạc đệm (như R07);
  - nhạc đệm + biểu diễn, chỉ phần biểu diễn (R09, khi có phần biểu diễn MIDI);
  - toàn bộ / nhạc đệm + bản thu, chỉ bản thu (R10, khi bản thu có trên thiết bị và đúng tempo).
- **MIDI và tệp dự án không đổi.**
- Lựa chọn giữ nguyên trong lúc Studio mở. Lần mở Studio sau bắt đầu lại ở WAV.
- Trong lúc mã hóa, nút hiện **"Đang mã hóa MP3… N%"**. Xong thì Studio báo thời lượng, bit rate và dung lượng tệp.
- Tên tệp giống WAV, đuôi `.mp3` (có hậu tố `-kem-bieu-dien`, `-bieu-dien`, `-toan-bo`, `-ban-thu` như trước).
- Cuối hộp có dòng ghi công: "MP3 được mã hóa bằng LAME (thư viện lamejs, giấy phép LGPL-3.0)", kèm liên kết lame.sourceforge.net.

## 2. Cách làm

- **Cùng một bản dựng âm thanh:** MP3 dùng đúng bản render của WAV (cùng `Sampler`, cùng scheduler, cùng mixer, cùng phần trộn bản thu). Chỉ bước cuối khác: mẫu 16-bit được mã hóa bằng LAME thay vì ghi thành WAV.
- **Bộ mã hóa:** `@breezystack/lamejs` 1.2.7.
  - JavaScript thuần, chạy trong trình duyệt, không gửi gì ra mạng, không phụ thuộc gói khác.
  - Được chủ dự án đồng ý dùng.
- **Chỉ tải khi cần:** bộ mã hóa là một tệp JavaScript riêng (khoảng 169 KB, 58 KB nén gzip), chỉ được tải lần đầu học viên xuất MP3.
  - Trang chủ, các module khác và Studio không tải tệp này khi chưa xuất MP3.
- **Không treo trang:** bài dài được mã hóa từng phần, nhường cho trang vẽ lại giữa các phần.

## 3. File

| File | Thay đổi |
|---|---|
| `$M/studio/mp3.ts` (mới) | `encodeMp3` (16-bit, khung 1152 mẫu, từng phần, báo tiến độ), nạp LAME bằng dynamic import, đọc khung MP3 đầu tiên (cho kiểm thử), dòng ghi công |
| `$M/studio/exporters.ts` | Tách bước render chung `renderMix`; `renderWav` giữ nguyên kết quả; thêm `renderMp3` |
| `$M/studio/ArrangerStudio.tsx` | Chọn định dạng trong hộp Xuất, tên nút theo định dạng, tiến độ mã hóa, thông báo, dòng ghi công |
| `$M/studio/studio.css` | Kiểu của phần chọn định dạng và dòng ghi công |
| `$M/studio/mp3.test.ts` (mới) | Vitest |
| `$M/tools/check-r11-mp3.mjs` (mới) | Kiểm thử Chromium |
| `package.json`, `pnpm-lock.yaml` | Thêm dependency `@breezystack/lamejs` `^1.2.7` (đã được duyệt) |

`$M` = `client/src/modules/arranger-studio`.

## 4. Giấy phép (LGPL-3.0)

- LAME / lamejs theo giấy phép LGPL-3.0. Studio dùng thư viện **nguyên bản, không sửa**, như một tệp JavaScript riêng nạp động. Đây đúng cách LAME khuyên dùng trong tệp `LICENSE` của gói ("Link to LAME as separate jar").
- Studio ghi công LAME và có liên kết tới trang của LAME, như giấy phép yêu cầu.
- Mã nguồn thư viện công khai trên npm (`@breezystack/lamejs`) và GitHub (`shijinyu/lamejs`).
- Tính toàn vẹn của gói được khóa trong `pnpm-lock.yaml` (sha512), trùng với gói đã được kiểm tra trước khi thêm.
- Không có mã nào của LAME được chép vào mã nguồn của dự án.
- Mã hóa MP3: các bằng sáng chế MP3 đã hết hạn (2017); không cần giấy phép riêng để xuất MP3.

## 5. Giới hạn

- **Độ trễ của bộ mã hóa:** MP3 bắt đầu bằng khoảng 25 ms im lặng (1105 mẫu, đặc điểm chung của bộ mã hóa MP3). Tệp không có thẻ "gapless", nên trình phát hiện phần im lặng này. Toàn bộ bài lệch đều nhau, các track bên trong không lệch nhau. Cần chính xác tới mẫu thì dùng WAV.
- Chỉ một mức chất lượng (192 kbps CBR). Không có lựa chọn bit rate hay VBR: ngoài phạm vi đã thống nhất.
- Không có thẻ ID3 (tên bài, tác giả).
- Mã hóa chạy trên luồng chính của trang. Bài vài phút mất vài giây; trang vẫn phản hồi nhờ mã hóa từng phần.
