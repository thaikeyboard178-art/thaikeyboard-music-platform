# MT-05 V2 — Arranger Studio

**Trạng thái ngày 10/12/2026 (UTC+7)** — MT-05V2.03D bàn giao Core Sound Library và ánh xạ âm sắc để thẩm âm trong Style Import Lab trên nhánh `mt-05v2-arranger-studio`. Acoustic Pop sáu section là bản đối chứng. [Bàn giao prototype .02](prototype-handoff.md) · [Checkpoint và trạng thái](../../PROJECT_STATUS.md)

| Tài liệu | Nội dung |
| --- | --- |
| [Product Specification](product-specification.md) | Hai chế độ hòa âm, sáu section, Master Style Acoustic Pop 4/4 và định hướng workspace |
| [System Architecture](technical-architecture.md) | Các thành phần, luồng biên dịch, đồng hồ audio, playback, mixer, lưu, thu và xuất |
| [Style & Project Data Format](data-formats.md) | Hợp đồng JSON, ví dụ Global và Section Mode, cú pháp hợp âm và vector timeline |
| [Technical Research & Decisions](technical-research.md) | Đối chiếu Yamaha, Korg, Roland, MIDI, các engine và giới hạn trình duyệt |
| [Roadmap & Validation](validation-plan.md) | Nguyên mẫu tối thiểu, thứ tự các mốc, tiêu chí đo và rủi ro |
| [Asset Manifest & Recovery](asset-manifest.md) | Xuất xứ, checksum bộ sample và cách khôi phục |
| [Prototype Handoff](prototype-handoff.md) | Kết quả kiểm thử, cách tạo lại prototype và bản nghe thử |
| [Master Style Handoff](master-style-handoff.md) | Bản nghe, checkpoint, kiểm thử và cách tái tạo MT-05V2.03 |
| [Musical Arrangement Rework](musical-rework.md) | Bản biên soạn nguyên bản dùng làm mốc đối chiếu |
| [Reference Style & Voice Matching](reference-voice-matching.md) | Bốn section Yamaha, mapping CASM, nguồn sample và sáu sound check |
| [Style Import Pipeline Stage 2](reference-import-stage2.md) | Importer dùng lại được, giới hạn CASM và bản nghe thử từ MIDI nguyên bản |
| [SFF Playback Stage 2B](sff-playback-stage2b.md) | Style Import Lab, CASM Runtime và bàn giao fixture SFF1/SFF2 |
| [Core Sound Library](core-sound-library-stage03d.md) | 24 preset, ánh xạ âm sắc và drum key, registry và kết quả kiểm thử |
| [Style Data Model](style-data-model.md) | Style ID, Revision, trạng thái, danh mục theo revision, token phiên bản, thu hồi cứng |
| [Style Library Architecture](style-library-architecture.md) | Kiến trúc lưu trữ Worker + D1 (R03 đề xuất, §14 là điều R04 đã làm) |
| [Style Library API](style-library-api.md) | Đặc tả HTTP, mã lỗi, đồng thời, giới hạn đã đo, sao lưu/khôi phục, cách chạy kiểm thử |
| [Sound Library Delivery](sound-library-delivery.md) | Vị trí 401 mẫu, phục dựng, giới hạn Sites và đề xuất R2 (riêng) |
| [User Arranger Studio (R07)](user-studio-r07.md) | Studio của học viên: thư viện Style, hợp âm, cấu trúc bài, mixer, dự án, xuất WAV/MIDI |
| [Tích hợp ứng dụng chính (R08)](main-app-integration-r08.md) | Route `/arranger-studio`, banner Trang chủ, đăng nhập, deep link, kiểm thử Chromium |
| [Ghi phần biểu diễn MIDI (R09)](midi-performance-r09.md) | Đàn MIDI qua Web MIDI, track "Biểu diễn" riêng không điều khiển hợp âm, punch-in, bù trễ, xuất WAV/MIDI tách bạch |
| [Thu âm micro / audio interface (R10)](audio-recording-r10.md) | Thu qua micro hoặc audio interface cùng nhạc đệm, track "Bản thu" riêng, bù trễ, âm thanh lưu trên thiết bị (IndexedDB), xuất WAV toàn bộ / chỉ bản thu |
| [Xuất MP3 (R11)](export-mp3-r11.md) | Chọn WAV hoặc MP3 192 kbps cho mọi nút âm thanh trong hộp Xuất, bộ mã hóa LAME (lamejs, LGPL) chỉ tải khi cần, giấy phép và giới hạn |

Khi tiếp quản, lấy nhánh phát triển và đối chiếu `git rev-parse HEAD` với commit đã bàn giao. [Checkpoint và trạng thái](../../PROJECT_STATUS.md)
