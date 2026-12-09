# THAIKEYBOARD Music Platform

GitHub `thaikeyboard178-art/thaikeyboard-music-platform` lưu mã nguồn chính thức. Bản phát hành production được build từ một commit đã kiểm chứng trên `main`.

## Phạm vi phát hành hợp nhất

- Music Training gồm Note Reading, Rhythm Training (Tap Rhythm và Rhythm Quiz), Chord Recognition (Visual và Ear) và Pitch & Interval Training (Interval Visual, Interval Ear và Absolute Pitch). Mã của bốn module lấy từ production V41 tại `b69e633172787488391ec70fd8a1f5a21161cc15`.
- Piano Academy Book 1 gồm Bài 01 — Khám phá đàn Piano (Trang 01–08) và Bài 02 — Đọc nốt nhạc trên khuông nhạc (Trang 09–16) theo bản PA-13E đã nghiệm thu tại `b039b0e37b50e7683f3720a0b05768a5e182a0c9`.
- Bài 03 PA-14.1 còn thiếu Trang 21. Mã đang phát triển được lưu tại `03a6e4e833d3d60a3d72c0d6c20415700abebf0c`. Tích hợp Cloud Exercise Storage PA-12B đang chờ xử lý riêng. Tiến độ Academy và các bài Random hiện lưu trong trình duyệt theo cơ chế của từng tính năng.
- Chủ dự án đã hủy MT-05 (Backing Track Studio). Nhánh phát hành chỉ gồm các module đã nghiệm thu.

## Arranger Studio V2 — MT-05V2.01

- **Nhánh phát triển** `mt-05v2-arranger-studio`, từ GitHub `main` và production V42 đã đối chiếu cùng commit `8d960db691aee07c9efff226f468ee6bff9ceb9b`.
- **Đã bàn giao** đặc tả sản phẩm, kiến trúc, định dạng style/project, so sánh kỹ thuật, sound engine, Master Style và lộ trình. Tài nguyên tham chiếu V42 có checksum và hướng dẫn khôi phục. [Tài liệu bàn giao](docs/arranger-studio/README.md)
- **Tiếp theo sau khi phê duyệt** MT-05V2.02, prototype local một style 4/4, hai cách nhập hòa âm, audio sample tối thiểu và đo timing trên desktop/Safari iPhone. Chờ chủ dự án duyệt đề xuất MT-05V2.01 trước khi bắt đầu.

## Arranger Studio V2 — MT-05V2.02

Đặc tả `866b53d1272f334c7284e963d6b12eb36a9aa681` đã được chủ dự án phê duyệt. Prototype nằm trên `mt-05v2-arranger-studio`, từ production V42.

- **Checkpoint Compiler** đã có hợp đồng style/project, lưới 960 PPQ và kiểm tra section, track, trường độ. Tiếp theo triển khai phân tích hợp âm và phối giọng.
- **Checkpoint Harmony Engine** đã có bộ phân tích ký hiệu, slash bass, transpose và voicing giữ bậc đặc trưng. Tiếp theo nối hai chế độ hòa âm vào timeline chung và biên soạn Acoustic Pop.
- **Checkpoint Timeline Engine** đã ghép Global/Section vào cùng compiler, có Acoustic Pop 84 BPM đủ năm section, năm ca hòa âm và event trace. Tiếp theo nối sample và transport Web Audio.
- **Checkpoint Sound Engine** đã có scheduler look-ahead, mixer và 29 bản thu. Manifest có revision, checksum và script khôi phục. Tiếp theo triển khai trang thử độc lập và dựng WAV kiểm chứng. [Manifest sample](docs/arranger-studio/asset-manifest.md)
- **Checkpoint Prototype UI** đã có trang Arranger Studio độc lập, sửa hòa âm/cấu trúc, transport, loop và mixer. Tiếp theo đo playback trên Chromium và dựng WAV từ cùng compiler.

## Điểm khôi phục

GitHub `main` trước hợp nhất ở `591995a9dc326d18ee76f64f6af11b9e5e247475`. Bản sao Git trước hợp nhất có cả hai lịch sử, bản production V41 và các mốc staging của Piano Academy. [Bản sao và hướng dẫn khôi phục trên Drive riêng](https://drive.google.com/drive/folders/1gciaj1ZJP80Ut6culGei4k8wF4o9KA-4)

Để khôi phục production, chọn bản V41 đã lưu trong project Sites production tại `appgprj_6b022207e2108191a3d01569dff33240~appgver_9bc3c3fa98cc81918ce35ec6baafccc3`. Bản phát hành hợp nhất sử dụng binding `DB` và giữ các migration của V41.

## Quy trình phát hành

1. Phát triển trên nhánh riêng. Ghi baseline, cập nhật tệp này và push các commit checkpoint lên GitHub.
2. Chạy kiểm tra TypeScript, toàn bộ regression, build ứng dụng, build Sites và smoke. Xác minh route, phân quyền, XP, audio và bố cục desktop/mobile trên bản build.
3. Merge sau nghiệm thu. Xác minh commit thực tế trên `main` trước khi build và phát hành từ commit đó. Ghi lại commit và version đã chạy, kiểm tra production sau triển khai.
