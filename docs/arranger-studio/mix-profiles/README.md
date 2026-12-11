# Style Mixer profiles — FunkPopRock (MT-05V2.R05A)

Ba cấu hình Style (`StyleConfiguration`, schemaVersion 2) cho file `FunkPopRock.T108.prs` (SHA-256 `00272bcdb14d8c44b0de6f393465079947ba1d7536ddad23fe065b3d0797f6db`). Chúng chỉ khác nhau ở `tracks.<id>.mix.gainDb`; ánh xạ section, `allowOutOfRange`, pan, master (−9 dB) và mọi event nhạc giữ nguyên.

| Tệp | Phương án |
| --- | --- |
| `funkpoprock-A-original.json` | A — Original R05 Mix: không ghi đè mixer, dùng gain suy ra từ CC7 × CC11 của Yamaha (không đổi so với R05) |
| `funkpoprock-B-balanced.json` | B — Balanced Mix: cân theo vai trò, guitar/organ/piano lùi sau trống và bass |
| `funkpoprock-C-groove-focused.json` | C — Groove-focused Mix: trống + bass ưu tiên, hòa âm và trang trí lùi sâu hơn B |

Cách dùng: trong Style Import Lab, nạp file `.prs` rồi chọn **Nhập cấu hình Style** (Nâng cao). Muốn kết xuất lại: `tools/render-r05a-mix.mjs`. Muốn suy ra lại B/C từ số đo stem: `tools/derive-r05a-profiles.mjs`.

Đây là **Style Mixer** (cân bằng các track trong một Style), không phải Instrument Gain (mức nền của âm sắc Core) và không phải User Mixer (chỉnh của người dùng). Không phương án nào là mặc định cho Style Library cho tới khi chủ dự án chọn.
