# MT-05V2-R22B · Gate 1, Simple live và sao lưu vận hành

Nguồn 142aecb trên mt-05v2-arranger-studio. Tham chiếu [Gate 1](./MT-05V2-R22-GATE1.md) và [quy trình vận hành](../OPS-D1-BACKUP.md). Không cấp phép phát hành production qua báo cáo này.

## 0 · Quyền theo chế độ

|Chức năng|Simple|Studio|Cách khóa|
|---|---|---|---|
|Chọn Factory Style, phát, tạm dừng, về đầu, đếm vào, tempo, transpose, metronome, loop|Có|Có|Giữ Transport và Space / Shift+Space|
|Hợp âm Global, thứ tự Section|Có|Có|Giữ vòng luyện tập riêng của Simple|
|Volume, mute, solo đệm, Master|Có|Có|Mixer đệm, không dựng các strip thu|
|Pan, reset toàn mix, Project Mixer|Không|Có|Ẩn điều khiển và lệnh reset để tránh đổi cả Pan|
|Tạo, đặt tên, lưu, lưu bản sao và mở cục bộ|Có|Có|Danh sách cho phép trong File|
|Xóa Project, chép dữ liệu chưa gắn tài khoản|Không|Có|Ẩn thao tác trong hộp mở|
|Thu MIDI/audio, thiết lập thiết bị, track thu|Không|Có|Không dựng Record, không chuyển lane thu vào Simple, chặn đổi chế độ khi đang thu|
|Clip, Piano Roll, Quantize, Inspector, Undo/Redo chỉnh sửa|Không|Có|Không render editor, không đăng ký phím lệnh|
|Xem Pattern, chỉnh Style, AI Style|Không|Có theo quyền hiện hành|Ẩn menu, trả về Timeline, đóng đề xuất khi chuyển|
|Personal, gửi/rút duyệt, dung lượng, Favorites|Không|Có|Không cấp store quản lý cho trình chọn Simple|
|Nhập/xuất Project và xuất MP3, WAV, MIDI|Không|Có|Không dựng input, menu, callback Transport hoặc hộp xuất|
|Key Commands, Preferences|Không|Có|Ẩn các mục chưa được cho phép, giữ phím chơi live|
|Ngôn ngữ, sáng/tối, hướng dẫn|Có|Có|Không thay dữ liệu âm nhạc|

Quyết định 22/12 áp dụng cho giao diện. Phân quyền gói phía server chờ hệ thống thanh toán. Chưa có gói Studio. Khi chuyển sang Simple, bản thu chỉ bị ẩn và loại khỏi playback. Nếu có clip đang trong bản phối thì dừng lượt phát cũ để tránh phát tiếp bản thu. Nhạc đệm thuần vẫn tiếp tục khi chuyển chế độ trong cùng vòng hợp lệ. Các mục chưa rõ được khóa gồm Pan/reset, Favorites, xóa/chép dữ liệu cũ và thiết lập nâng cao.

## 1–5 · Kiểm soát dữ liệu

- Route vận hành mặc định tắt. Kiểm cả biến bật và bí mật, so digest đủ 32 byte, chặn Origin, không dùng danh tính thành viên hay cookie. Test quét lệnh ghi, page 8+2, số nguyên 64 bit, real, text, null, blob, trùng dòng, SHA và phát hiện thay đổi inventory. Mỗi trang của hai bảng lớn chỉ lấy một dòng. Không bảo đảm phát hiện sửa tại chỗ giữ nguyên số dòng và max rowid.
- Miniflare 3 cục bộ, Worker build Sites và SQLite mới. 19/19 SHA khớp gồm 18 bảng ứng dụng và _r04_applied của bộ thử. Độ dài 3 payload và 1 revision khớp. Schema, FK, integrity đạt. Dùng bản khôi phục trên Miniflare, học viên giả lập mở nội dung Personal và Admin mở Factory đều 200. Tắt trả 404.
- R2 giữ mã V27, thiếu binding trả 404. Kiểm HEAD, ETag 304, GET Range 206/416 và If-Range. Gắn R2 production và kiểm 2.442 file thuộc đợt khác cần duyệt riêng. Không đọc tài nguyên production.
- C2 chỉ mở revision theo ticket đang chờ, kiểm lại trong truy vấn lấy payload. Rút, xóa mềm và từ chối đóng quyền. Duyệt tạo Draft Factory. Thử sửa sau gửi, đọc chéo, đọc bản chưa gửi, rút, từ chối và backup Factory. Không mở luồng tải Personal trong Admin. Nội dung đã nhận trước khi rút không thể thu hồi khỏi trình duyệt người duyệt.
- C5 giữ 50 revision. Lưu bản 51 loại bản cũ nhất đủ điều kiện trong cùng transaction, giữ head, mọi ticket và các pin do máy hiện tại báo. Không có kho Project server nên không biết pin chỉ có trên thiết bị khác hoặc file ngoại tuyến. Cần cơ chế đồng bộ pin riêng để bảo vệ được cả các trường hợp này. Nếu không còn ứng viên, guard từ chối ghi. Giới hạn 20 MiB tính gzip thực sau trừ padding base64, kể cả xóa mềm. Xóa mềm không giải phóng byte. Kiểm đúng biên và vượt 1 byte trả 413. Đếm tối đa 60 yêu cầu ghi Personal/600 giây, kể cả yêu cầu không hợp lệ sau kiểm tra ngữ cảnh. Dùng namespace !r22b/ theo hash tài khoản trong style_limits, slots chứa thời điểm, không đổi suất thật. Dọn lượt hết hạn khi ghi tiếp. Lần thứ 61 trả 429, tài khoản khác vẫn ghi được.
- C4 chặn file trên 200.000.000 byte trước khi đọc. Tổng PCM16 ước tính từ base64 tối đa 96 MiB trước atob, tránh nhiều bản sao PCM song song trong bộ nhớ. C6 log lỗi bất ngờ chỉ có mã và UUID. Tách clip viết hoa, có dấu chấm. Cắt vẫn là Cut.
- Ngoại lệ ngoài thư mục Module 5 chỉ có worker/ops-backup.js, worker/index.js (2 dòng cho ops và 3 dòng hook âm thanh), worker/arranger-staging-assets.js và .json theo V27, cùng tài liệu dự án. Không đổi cấu hình hosting GitHub, auth, migration, quyền hay module khác.

## 6 · Kiểm thử

Node 24, Miniflare 3, Chromium tuần tự trên test bed riêng, V8 old-space 1024 MiB. pnpm exec tsc --noEmit ban đầu exit 2 vì results có thể undefined, đã sửa và chạy lại. Vitest dùng --maxWorkers=1 --minWorkers=1 --testTimeout=30000. Lượt Module 5 đầu 746 đạt, 1 lỗi do kỳ vọng một dòng style_limits. Test hiện kiểm đúng 1 suất và 6 lượt ghi, vẫn so fingerprint khôi phục. Python chạy từng test_*.py, 12/12. pnpm build:sites và pnpm test:sites exit 0, smoke 5/5. MIDI và microphone giả lập.

TypeScript cuối exit 0. Vitest Module 5 đạt 756, bỏ qua 3. Toàn bộ đạt 2.353, bỏ qua 3. Hai lượt toàn bộ đều exit 0. R17B chạy liền ba lượt 14/14. R20O đạt 8 cặp ngôn ngữ và viewport. Config restore chạy lại nguyên bản đạt 12/12.

|Chromium, tiền tố check-|Exit đầu|Chạy lại|
|---|---:|---:|
|r17b-ux-1|0|—|
|r17b-ux-2|0|—|
|r17b-ux-3|0|—|
|r07-studio|0|—|
|r17-ui|1|0|
|r17d-ux|1|0|
|r08-integration|0|—|
|r13-simple|0|—|
|r17c-defaults|1|0|
|r18b-workflow|0|—|
|r16-ai|0|—|
|r18-multitrack|0|—|
|r18-multitrack-Personal|0|—|
|r20b-storage|0|—|
|r20b-studio|0|—|
|r06b-admin|0|—|
|config-restore|1|0|
|style-manager|0|—|
|core-sound|0|—|
|audition-lab|0|—|
|style-isolation|0|—|
|live24|0|—|
|style-server|0|—|
|style-recovery|0|—|
|r06-workflow|0|—|
|r16d-editor|0|—|
|r16e-lab-editor|0|—|
|r16f-midi-editor|0|—|
|r05a-mix|0|—|
|r20m-harmony|0|—|
|r20m1-long|0|—|
|r20n-ui|0|—|
|r20n1-transport|0|—|
|r20o-toolbar|1|0|
|r22b-simple|1|0|

R17 ban đầu dừng nhạc nền khi chuyển chế độ, đã giới hạn việc dừng cho bản có clip. R17D kiểm Tools vắng trong Simple và vẫn kiểm toàn bộ menu hiển thị. R17C dùng lưu cục bộ trên dự án song song để không đánh dấu dự án gốc là đã sửa khi kiểm mặc định. R20O cập nhật chuỗi tooltip. R22B kiểm bằng nút đóng trình chọn sau khi Escape không đóng. Config restore lần đầu chờ nút Dừng phát nhanh đã vô hiệu, không sửa test. R22B đã kiểm EN/VI ở 667×375 và 1920×1080, ẩn cả menu lẫn phím tắt, Quick Entry, thêm Section, Mixer mute, Space và Shift+Space, đối chiếu track và clip đã lưu. R18 multitrack thường và Personal đạt 38/39 bước tương ứng.

## 7 · Phát hành

Factory ngày 22/12 đã kiểm digest, restore SQLite mới, 0 vấn đề. Meta 1, categories 9, styles 4, revisions 6, soundRefs 33, audit 25. D1 có đủ 25 ID và đúng 1 dòng backup.export thành công bổ sung đúng Admin và cùng mili giây. Snapshot 12 bảng và dòng bổ sung đặt ngoài Git. Snapshot gốc Sites không phục hồi đầy đủ payload, cần phép thử ops riêng.

### Danh sách file ứng dụng và test

- studio/ArrangerStudio.tsx
- studio/PersonalForm.tsx
- studio/RecordingEditor.tsx
- studio/StudioLibrary.tsx
- studio/StudioMixer.tsx
- studio/TransportBar.tsx
- studio/i18n-guide.ts
- studio/live-mode.test.ts
- studio/live-mode.ts
- studio/project-storage.ts
- studio/r20o.test.tsx
- style-library/api.ts
- style-library/model.ts
- style-library/server/http.ts
- style-library/server/personal.ts
- style-library/server/r20b-backup.test.ts
- style-library/server/r22b-ops.test.ts
- style-library/server/style-api.test.ts
- tools/check-r17-ui.mjs
- tools/check-r17c-defaults.mjs
- tools/check-r17d-ux.mjs
- tools/check-r20o-toolbar.mjs
- tools/check-r22b-simple.mjs
- tools/ops-d1-export.mjs
- tools/ops-d1-restore.mjs
- worker/arranger-staging-assets.js
- worker/arranger-staging-assets.json
- worker/index.js
- worker/ops-backup.js
