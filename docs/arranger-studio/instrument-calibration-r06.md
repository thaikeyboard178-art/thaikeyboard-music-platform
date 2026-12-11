# Instrument Calibration — đề xuất (MT-05V2.R06)

**Trạng thái: ĐỀ XUẤT, CHƯA ÁP DỤNG.** R06 không sửa manifest, mẫu, SHA-256, ID, preset hay phiên bản âm sắc Core nào (Core Sound Library 03D giữ nguyên: 24 preset, 401 mẫu). Không áp dụng guitar −11 dB / organ −9 dB.

## Dữ liệu hiện có

`client/src/modules/arranger-studio/style-library/instrument-calibration.ts` chứa 24 hàng (id, họ âm sắc, loại, `referenceLufs`, `referencePeakDb`, `velocityRangeDb`, `registerSpreadDb`) lấy từ báo cáo R05A (`docs/arranger-studio/audits/evidence/r05a/instrument-gain.json`, công cụ `tools/measure-instrument-gain.mjs`): một nốt velocity 90, mixer 0 dB, K-weighted, khối 400 ms to nhất. Đây là thang so sánh giữa các âm sắc, **không** phải độ to phát sóng.

Basic Mix chỉ **đọc** bảng này để ước lượng khi chưa có số đo. Không có đường nào từ Basic Mix ghi ngược vào bảng hay manifest.

## Vấn đề R05A đã thấy

Cùng velocity, `guitar` (−10.35 LUFS) to hơn `bass` (−21.73) khoảng 11 dB và `organ` (−12.17) to hơn `piano` (−23.89) khoảng 12 dB. Bản đề xuất của R05A: guitar −11 dB, organ −9 dB so với mức hiện tại.

## Phương án đề xuất (cần chủ dự án duyệt riêng)

- Không chuẩn hóa máy móc cùng Peak/RMS/LUFS: giữ chênh lệch tự nhiên theo âm sắc, giữ transient, sustain và đáp ứng velocity (`velocityRangeDb` của từng âm sắc không đổi vì chỉ cộng một offset hằng số cho cả âm sắc).
- Offset là **một số dB cho từng âm sắc** (cộng vào `gainDb` của mọi mẫu của âm sắc đó trong manifest), không phải EQ/nén.
- Ví dụ để xem xét: `guitar −11`, `organ −9` (đang nằm trong `proposedInstrumentOffsetsDb`, `proposedOffsetsApplied = false`).

## Tác động nếu áp dụng

1. Sửa `gainDb` trong manifest Core → **đổi hash manifest** và có thể đổi phiên bản âm sắc.
2. Mọi Style Revision đã chấp nhận dùng guitar/organ sẽ **đổi âm thanh** trừ khi các Revision đó được ghim vào phiên bản âm sắc cũ. R06 cấm làm đổi âm thanh của Revision đã chấp nhận.
3. Style đã xuất bản có Admin Style Mix cân theo mức hiện tại sẽ lệch.

Vì vậy cần chủ dự án quyết định riêng: (a) không đổi; (b) tạo **phiên bản âm sắc mới** (revision mới) cho guitar/organ, Style cũ giữ phiên bản cũ, Style mới dùng phiên bản mới; (c) áp offset toàn cục (không khuyến nghị). Chưa có quyết định, chưa có thay đổi nào.
