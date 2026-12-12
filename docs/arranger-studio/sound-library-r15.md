# Sound Library R15 — mở rộng ngân hàng âm sắc

Core Sound Library tăng từ **24** lên **126** preset (24 gốc giữ nguyên + 87 thu âm thật + 15 do dự án tự tổng hợp). Mọi preset mới nằm trong hai manifest riêng; hai manifest 03D (`sampled.json`, `synthesized.json`) không bị sửa một byte.

## Cấu trúc

| Tệp | Nội dung |
|---|---|
| `style-authoring/core-sound-library/sampled.json`, `synthesized.json` | 24 preset 03D, 401 sample — không đổi |
| `style-authoring/core-sound-library/expansion.json` | 87 preset thu âm thật (MP3 44,1 kHz VBR q4, mono), 1808 sample, kèm nguồn, giấy phép, commit gốc, SHA-256 từng sample |
| `style-authoring/core-sound-library/expansion-synth.json` | 15 preset tổng hợp (FLAC 32 kHz có vòng lặp), 167 sample |
| `core-sound-library.ts` | gộp 4 manifest bằng `merge()` (ném lỗi nếu trùng id); bảng metadata cho 24 preset gốc |
| `style-library/instrument-calibration-r15.ts` | 102 dòng calibration ước lượng cho preset mới (24 dòng R05A giữ nguyên) |

Sample **không** nằm trong Git. Gói giao hàng gồm đúng 1975 tệp được manifest tham chiếu, kèm `SHA256SUMS`.

## Metadata cho mỗi preset (đầu vào cho AI Style Generator)

`group` (18 nhóm), `family` (họ thô cũ, giữ tương thích), `gmPrograms` (chương trình GM mà preset đại diện), `role` (comping / pad / lead / bass-line / rhythm / accent / texture), `character` (mô tả âm sắc), `keyRange` hoặc `drumKeys`, `sustain`, `velocityLayers`, `origin` (sampled / synthesized), `sources[]` (credit, url, revision, license, licenseUrl), `downloadBytes`, `decodedBytesAt44100`. Danh mục chạy qua `coreInstrumentCatalog`.

## Auto mapping theo chức năng âm nhạc

* `defaultInstrument` chấm điểm: trùng chương trình GM (1000) > cùng họ GM của chương trình (200) > cùng tên họ cũ (100); hòa thì giữ thứ tự gói, nên preset gốc vẫn thắng ở nơi chúng đã đúng. Ví dụ: chương trình 25 → `steel-guitar`, 60 → kèn Pháp, 38 → `synth-bass`, 52 → `choir-pad`.
* Chọn kit trống theo `functionalCoverage`: mỗi nốt được nhân trọng số chức năng (kick/snare 5, hi-hat/ride 4, crash/ride-bell/side-stick/clap 3, tom/china/splash/tambourine 2, còn lại 1); thay thế cùng chức năng chỉ tính 70%.
* Quyết định owner sau R14: ngưỡng 70% chỉ cảnh báo, chỉ chặn khi không có nốt nào phát được; không thay nhạc cụ khác chức năng (Ride không bao giờ rơi về Closed Hi-hat, side-stick/clap không rơi về snare).

## Tái tạo

`tools/expansion_recipes.py` (công thức), `expansion_build.py` (build, đo gain, hiệu chỉnh cao độ, ghi manifest), `prepare-expansion-synth.py` (preset tổng hợp), `expansion_check.py` (QA), `measure-expansion-gain.py` (calibration). Chạy bằng `python3 -I`. Cần bản clone của các repo nguồn ở đúng commit ghi trong manifest.
