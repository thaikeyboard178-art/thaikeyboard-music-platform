# MT-05 V2 — Arranger Studio

**Trạng thái ngày 11/12/2026 (UTC+7)** — Module 5 đã đủ chức năng theo phạm vi đã thống nhất và được bàn giao để chủ dự án nghiệm thu một lần (MT-05V2.R12), trên nhánh `mt-05v2-arranger-studio`; chưa merge `main`, chưa lên production. **Bắt đầu từ [Bàn giao Module 5 để nghiệm thu](module5-handover-r12.md).** [Checkpoint và trạng thái](../../PROJECT_STATUS.md)

| Tài liệu | Nội dung |
| --- | --- |
| **[Bàn giao Module 5 để nghiệm thu (R12)](module5-handover-r12.md)** | Module 5 có gì, cách tự chạy và thử, bằng chứng kiểm thử, giới hạn, quyết định cần trước khi merge / lên production |
| [Admin Style Manager đơn giản hóa (R13)](admin-style-manager-r13.md) | Quy trình tự xử lý, ba vùng giao diện, vùng Nâng cao, xử lý âm vực, fixture chỉ ở dev |
| [Audit R16B — sửa chất lượng âm nhạc](audits/MT-05V2-R16B-AUDIT.md) | Auto Voice Mapping không rời nhóm âm sắc (hết "nhiều track Piano"), chọn mẫu theo lớp velocity gần nhất cho cả 126 preset, Intro/Outro tự chọn ô nhịp có nhạc của section dài, bộ sinh Style soạn theo câu nhạc và vai nhạc cụ + kiểm tra âm nhạc (không đo tỷ lệ nốt đổi) |
| [Audit R16D — Visual Style Editor](audits/MT-05V2-R16D-AUDIT.md) | Style Editor chỉ xem trong Admin Style Manager: Pattern (Channel Rack), Piano Roll, Arrangement; chọn Intro/Main/Fill/Outro, tên âm trống, lớp Nguồn so với Thực tế sau hợp âm, zoom/cuộn, con trỏ phát đồng bộ; kiến trúc sẵn cho chỉnh MIDI và AI theo track/section; R16E: tích hợp vào Style Import Lab (một bộ phát, đồng bộ section/track/hợp âm/con trỏ, thu gọn được) |
| [Audit R16F — MIDI Style Editor](audits/MT-05V2-R16F-AUDIT.md) | Sửa MIDI trực tiếp trong Style Editor: Piano Roll, Pattern trống, track/section, Undo/Redo, Snap/Quantize; sửa pattern nguồn, giữ khả năng theo hợp âm; lưu bản nháp mới, không ghi đè bản xuất bản. |
| [Audit R20E — chữ thay biểu tượng, bỏ title gốc, đàn tự nhận](audits/MT-05V2-R20E-AUDIT.md) | Nút chỉ-biểu-tượng có chữ hiện sẵn, danh sách ngoại lệ, bỏ `title` gốc, đàn MIDI tự nhận khi cắm/rút, thanh công cụ không tràn ở 390 px. |
| [Audit R20D — ghi âm dùng được ngay, tooltip chỉ khi cần](audits/MT-05V2-R20D-AUDIT.md) | Arm là cú bấm xin quyền đàn MIDI / micro, câu hướng dẫn ngay tại track cho từng trường hợp thiếu đàn / bị chặn / trình duyệt không hỗ trợ; tooltip chỉ còn lý do bị khóa và thuật ngữ trong danh sách duyệt. |
| [Audit R17 — UI Workstation](audits/MT-05V2-R17-AUDIT.md) | Giao diện Studio Mode ba cột và Simple Mode, Light/Dark, transport cố định, Mixer gọn, responsive; dùng chung một Engine và state. |
| [Audit R17B — Workstation UX](audits/MT-05V2-R17B-AUDIT.md) | Thanh menu, Transport nhóm, REC MIDI/AUDIO, Global/Section Chords, Tooltip dùng chung cho Studio và Admin. |
| [Audit R17C — Cấu hình mặc định](audits/MT-05V2-R17C-AUDIT.md) | Mặc định Simple (8 ô, Loop, Count-in) và Studio (14 ô, tự dừng); không đổi dự án đã lưu. |
| [Audit R17D — Timeline kéo thả, Load Style, header](audits/MT-05V2-R17D-AUDIT.md) | Timeline dùng chung Simple/Studio có kéo thả (chuột + cảm ứng); bỏ cột Style (File ▸ Load Style); header và menu Portal; giao diện tiếng Anh; test cũ đổi theo thiết kế mới. |
| [Audit R18 — Thu âm nhiều track & Studio Workspace](audits/MT-05V2-R18-AUDIT.md) | MIDI/Audio Track, một nút Record, Overdub, Clip, Mixer nhiều track, xuất WAV/MP3/MIDI, phím tắt, English/Tiếng Việt, User Guide; test bằng thiết bị giả lập (chưa thử phần cứng thật). |
| [Audit R18B — Tinh chỉnh Workspace & quy trình](audits/MT-05V2-R18B-AUDIT.md) | Header/Dark/EN-VI, popup hợp âm và Section, Sound Selector, MIDI Settings, Simple Loop Length, Mixer hai tab + Arranger Bus |
| [Audit R16C — nghiên cứu AI Style Composer](audits/MT-05V2-R16C-AUDIT.md) | Kiến trúc Style DNA → AI Composer → Music Validator, ba chế độ Variation/Rearrange/Creative, thử nghiệm Funk Pop Rock do LLM soạn (khác 0,60, backbeat 100%), so sánh mô hình symbolic và LLM + Engine; chưa tích hợp, chờ phê duyệt |
| [Audit R16 — AI Style Generator](audits/MT-05V2-R16-AUDIT.md) | Nút AI tạo biến thể của chính Style (Nhẹ/Vừa/Cao), nghe thử không ngắt nhạc, lưu trong dự án; bộ soạn cục bộ theo luật (không phải LLM), phương án và chi phí LLM chờ phê duyệt; [thiết kế](ai-style-generator-r16.md) |
| [Audit R15 — mở rộng Core Sound Library](audits/MT-05V2-R15-AUDIT.md) | 24 → 126 preset, nguồn và giấy phép, metadata, mapping theo chức năng, chỗ chưa đạt, gói tài nguyên; [tài liệu thư viện](sound-library-r15.md) |
| [Audit R14 — độ phủ Style (kit, phím trống, voice)](audits/MT-05V2-R14-AUDIT.md) | Sửa tận gốc lỗi thiếu drum mapping: nhận diện kit, bảng phím GM chung, thay thế cùng họ, preflight gộp, họ nhạc cụ theo chương trình; 4 quyết định chờ owner |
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
| [Voice Matching R05](voice-matching-r05.md) | Nghe liên tục, so sánh âm sắc với bản tham chiếu, danh sách lỗi và đề xuất |
| [Basic Mix (R06)](basic-mix-r06.md) | Đặc tả cân mix cơ bản của Style: đo mức, áp dụng, mixer |
| [Instrument Calibration (R06)](instrument-calibration-r06.md) | Hiệu chỉnh mức của từng âm sắc Core Sound Library |
| [Admin Style Manager (R06)](admin-style-manager-r06.md) | Quy trình làm việc của Admin: nhập, ánh xạ, nghe, mix, lưu, xuất bản |
| [Style Manager trong Admin Dashboard (R06B)](admin-integration-r06b.md) | Tích hợp vào Admin, môi trường dev tích hợp (Worker + D1), giới hạn |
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
