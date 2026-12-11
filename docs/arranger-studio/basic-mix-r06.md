# Basic Mix — đặc tả (MT-05V2.R06)

Basic Mix là **tầng 2** trong bốn tầng mixing của Arranger Studio. Nó tạo ra một bản mix **khởi điểm** cho một Style để quản trị viên nghe, chỉnh tay, rồi lưu thành Admin Style Mix. Nó không phải mixer mặc định chung, không phải hồ sơ C của FunkPopRock, và **không có AI**.

## Bốn tầng mixing

| Tầng | Là gì | Ai sở hữu / lưu ở đâu | Ai đổi được |
| --- | --- | --- | --- |
| 1. Instrument Calibration | Mô tả độ lớn nền của từng âm sắc Core (24 âm sắc, số đo R05A) | Thuộc Sound Library. `style-library/instrument-calibration.ts` (chỉ đọc) | Chỉ khi chủ dự án duyệt đổi manifest/phiên bản âm sắc (xem `instrument-calibration-r06.md`) |
| 2. Basic Style Mix | Bản mix khởi điểm do bộ tạo sinh ra | Tính tại chỗ, chưa lưu cho tới khi quản trị viên bấm Áp dụng | Quản trị viên (Áp dụng / Giữ Source Mix / Reset) |
| 3. Admin Style Mix | Bản mix chính thức của Style | Lưu trong Style Revision (`document.mixer` + `style.tracks[].defaultMix`), xuất bản cùng Revision | Quản trị viên, mỗi lần lưu tạo/ghi Revision |
| 4. User Mixer | Chỉnh của người học trong phiên | Chỉ trong phiên người học; không ghi ngược vào Style | Người học |

Quy tắc xuyên suốt: **Solo không bao giờ được lưu** (chỉ để nghe). **Mute được lưu** như trước R06 (bản nghiệm thu cũ yêu cầu), kèm cảnh báo rõ ràng trong editor ("N track đang Mute và sẽ được lưu ở trạng thái tắt").

## Đầu vào

- **Thể loại (genre group)**: `generic, pop, rock, ballad, latin, jazz, dance, country, waltz, traditional`. Tên Category của Style được đổi sang nhóm bằng từ khóa (không phân biệt dấu); tên không nhận ra → `generic`. Quản trị viên đổi nhóm bằng ô "Thể loại cho Basic Mix".
- **Vai trò track** (`rhythm, sub-rhythm, bass, chord, chord-2, pad, phrase`): lấy từ kênh đích SFF khi có (9 → bộ gõ phụ, 10 → nhịp chính, 11 → bass, 12 → hòa âm 1, 13 → hòa âm 2, 14 → pad, 15/16 → phrase); nếu không có thì suy từ nhãn, họ âm sắc và âm vực. Quản trị viên ghi đè vai trò từng track ngay trong bảng xem trước (chỉ trong phiên; vai trò không lưu vào schema).
- **Instrument Calibration** của âm sắc đang chọn.
- **Source Mix**: Volume gốc (Yamaha CC7 × CC11 cho file nhập; mix đã lưu trong Revision đang mở cho Style từ thư viện).
- **Mức đo khi nghe thử** (tùy chọn): mỗi track được render **riêng một mình** qua đúng engine và đúng đoạn nghe (Main/Fill đã gán, hợp âm hiện tại), gain 0 dB, đo theo ITU-R BS.1770 (K-weighting + gating) bằng `tools/loudness.mjs`. Track không phát trong đoạn đo (ví dụ nhánh CASM vắng) dùng số của track cùng âm sắc, hoặc bảng hiệu chuẩn, và được đánh dấu `*`.

## Thuật toán (`style-library/basic-mix.ts`, hàm thuần, xác định)

1. `L_i` = độ lớn track i khi gain 0 dB: đo được, hoặc anh em cùng âm sắc, hoặc `referenceLufs − 10 dB` (mật độ nốt).
2. Track mốc = track nhịp chính (không có thì bass, rồi track đầu).
3. Độ lớn mong muốn so với mốc: `D_i = (1 − w)·(target[genre][role_i] − target[genre][role_ref]) + w·(sourceGain_i − sourceGain_ref)`, với `w` = "Giữ ý đồ Source Mix" (mặc định 25%).
4. Gain thô `g_i = D_i − L_i`.
5. Giữ **tổng độ lớn** của các track đo được như cũ: một độ dịch chung `s` sao cho tổng công suất `Σ10^((g_i+s+L_i)/10)` bằng tổng công suất trước khi áp dụng.
6. Nếu có track vượt +6 dB: hạ toàn bộ vừa đủ ("headroom"). Gain bị kẹp trong −60…+6 dB và được ghi chú.
7. Pan, Mute và mọi nốt/CASM/hòa âm/mẫu giữ nguyên. Track đang Mute không bị đụng.

Bảng mục tiêu theo nhóm (dB so với nhịp chính, **giá trị khởi điểm theo thực hành mixing thông thường, chưa ai nghe đánh giá; không lấy từ hồ sơ C**):

| Nhóm | sub-rhythm | bass | chord | chord-2 | pad | phrase |
| --- | --- | --- | --- | --- | --- | --- |
| generic | −4 | −1 | −5 | −7 | −9 | −5 |
| pop | −4 | −1 | −5 | −7 | −9 | −4 |
| rock | −5 | −1 | −4 | −6 | −11 | −5 |
| ballad | −6 | −2 | −2 | −4 | −5 | −1 |
| latin | −1 | −2 | −4 | −6 | −10 | −5 |
| jazz | −6 | +1 | −3 | −5 | −9 | −3 |
| dance | −2 | +1 | −6 | −8 | −9 | −6 |
| country | −5 | −2 | −3 | −5 | −10 | −4 |
| waltz | −5 | −2 | −2 | −4 | −7 | −3 |
| traditional | −6 | −2 | −2 | −4 | −6 | −2 |

## Quy trình của quản trị viên

1. Chọn thể loại, (tùy chọn) chỉnh "Giữ ý đồ Source Mix".
2. **Đo mức khi nghe thử** → hệ thống render từng track và hiện bảng xem trước (Trước / Sau / Đổi, `*` = ước lượng). Không có số đo vẫn bấm được **Tạo Basic Mix** (ước lượng từ bảng hiệu chuẩn, ghi rõ "ước lượng").
3. **Áp dụng Basic Mix** (chưa lưu gì), hoặc **Bỏ xem trước**.
4. **Nghe TRƯỚC / Nghe SAU** để so sánh; mixer trên màn hình luôn là bản đang chỉnh, chỉ âm thanh đổi.
5. Chỉnh tay (Volume, Pan, Mute, Solo, Master), nghe bằng "Nghe liên tục".
6. **Giữ nguyên Source Mix** hoặc **Reset về mixer trước khi chỉnh** bất cứ lúc nào.
7. **Lưu bản nháp** → lưu Admin Style Mix cùng Revision; **Xuất bản** khi sẵn sàng.

## Giới hạn đã biết (trung thực)

- Bảng mục tiêu theo nhóm là giả thuyết khởi điểm. Chưa có ai nghe đánh giá âm nhạc; **chỉ tai chủ dự án quyết định**.
- Cân theo độ lớn tích hợp làm trống/bộ gõ thưa (ít nốt, ngắn) bị đẩy lên mạnh (đến +6 dB, kẹp ở đầu thanh trượt) trên fixture đã thử; quản trị viên cần nghe và chỉnh. Đây là điểm cần đánh giá bằng tai.
- Mức đo là K-weighted LUFS của đoạn nghe, không phải độ to cảm nhận tuyệt đối; không có EQ/nén/limiter; không thay đổi Sound Library.
- Vai trò ghi đè chỉ trong phiên; không có trường vai trò trong schema Style.
