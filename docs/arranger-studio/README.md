# MT-05V2.01 — Arranger Studio Handoff

**Trạng thái ngày 09/12/2026 (UTC+7)** — Đặc tả và kiến trúc đã bàn giao, chờ chủ dự án phê duyệt trước khi làm prototype. Nhánh phát triển `mt-05v2-arranger-studio` bắt đầu từ GitHub `main` và production V42 tại `8d960db691aee07c9efff226f468ee6bff9ceb9b`. Bản nền có bốn module Music Training và Piano Academy Book 1 Bài 01–02. Backing Track Studio V1 đã kết thúc theo quyết định hợp nhất hệ thống. [Commit nền](https://github.com/thaikeyboard178-art/thaikeyboard-music-platform/commit/8d960db691aee07c9efff226f468ee6bff9ceb9b) · [Production](https://thaikeyboard-music-platform.glassypigeon4.chatgpt.site/)

| Tài liệu | Nội dung |
| --- | --- |
| [Product Specification](product-specification.md) | Trải nghiệm, hai chế độ nhập hòa âm, năm section và Master Style Acoustic Pop 4/4 đề xuất |
| [System Architecture](technical-architecture.md) | Các thành phần, luồng biên dịch, đồng hồ audio, playback, mixer, lưu, thu và xuất |
| [Style & Project Data Format](data-formats.md) | Hợp đồng JSON, ví dụ Global và Section Mode, cú pháp hợp âm và vector timeline |
| [Technical Research & Decisions](technical-research.md) | Đối chiếu Yamaha, Korg, Roland, MIDI, các engine và giới hạn trình duyệt |
| [Roadmap & Validation](validation-plan.md) | Nguyên mẫu tối thiểu, thứ tự các mốc, tiêu chí đo và rủi ro |
| [Asset Manifest & Recovery](asset-manifest.md) | Xuất xứ, checksum tài nguyên tham chiếu V42 và hợp đồng cho bộ sample ngoài Git |

Đã đối chiếu ba ví dụ JSON, số tick và hợp âm ở các điểm nối, các liên kết nội bộ và checksum tài nguyên V42. Lõi playback và số liệu trên thiết bị thuộc mốc prototype.

## Điểm cần duyệt cho MT-05V2.02

- Hai chế độ dùng chung compiler, theo mô hình tick 960 PPQ. Mode Global giữ pha hợp âm qua mọi section. Section Mode đọc hòa âm từ mỗi lần xuất hiện của section.
- Nguyên mẫu local dùng Web Audio với lớp sampler mỏng, 4/4 và một kit nhỏ. Master Style đầu tiên đề xuất Acoustic Pop 84 BPM, đủ Intro, Main A, Main B, Fill và Outro. Thu âm, số chỉ nhịp khác và export tiến hành theo roadmap.
- Chọn nguồn trống/bass có quyền phân phối phù hợp trước khi thu nhận. Kiểm tra hòa âm, clock và audio trên Safari iPhone thật. Bàn giao log đo và bản nghe để duyệt trước khi mở rộng thư viện hoặc triển khai giao diện.

Checkpoint được ghi trong GitHub ở đầu nhánh phát triển. Tệp này và [PROJECT_STATUS.md](../../PROJECT_STATUS.md) ghi nền và việc tiếp theo. Khi tiếp quản, lấy nhánh và đối chiếu `git rev-parse HEAD` với commit đã bàn giao. Các bài thực hành V42 và bản triển khai production tiếp tục dùng nguồn đã phát hành. Trong mốc hiện tại, các kết quả về âm thanh và hiệu năng là tiêu chí cần đo ở prototype.
