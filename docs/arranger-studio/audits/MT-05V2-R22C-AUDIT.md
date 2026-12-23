# MT-05V2-R22C · 23/12/2026

**Staging V29 đã triển khai.** Nguồn mt-05v2-arranger-studio từ 601cb44 đến 227ddbbce995723619bbbb48b9c15c09a2978a9b. Kho Sites riêng fast-forward từ 12dc9c7 tới f7a4ed0d3638e757f9263c027e10e43585b4beca. Deployment appgdep_6b2ba3c4b4d48191aafead439697fe17 succeeded, site active. Không merge main (8d960db), production vẫn V42.

## Giao diện và dữ liệu

- Lưu là nút chính. Chế độ và ngôn ngữ có gạch dưới, giữ chỉ báo chưa lưu. Hàng hai dùng chung độ rộng đầu track, nhóm Section có chấm màu và tên, giữ thao tác kéo. Simple có Độ dài và Zoom dùng chung với Studio. Ở 1024 px trở lên đo sai lệch cột 0 px trong ma trận. Bên dưới vẫn dùng chung cột, tới 900 px thu còn 150 px, rút nhãn nút track và chỉ giữ biểu tượng lặp. Hàng có thể cuộn nội bộ. Điều chỉnh khoảng đệm theo bề rộng thực còn lại khi mở Mixer.
- index.html có viewport-fit=cover. Chỉ CSS Module 5 cộng inset hai bên và đáy, lề ngang 4 px. Chuẩn hóa thanh cuộn, mũi tên select, thumb tua, ô Chord trống và nhãn Transport. Không đổi engine hay quyền Simple. Hướng dẫn trong app và user-studio-r07.md đã cập nhật.
- C1. Biên nhận !r22b/ không được tính vào slot, integrity hay fingerprint nghiệp vụ. Factory không chứa style_limits. Khi thành viên ghi, dọn tối đa 60 biên nhận hết hạn toàn cục rồi dọn cửa sổ riêng. Đã kiểm grant 8 slot, fingerprint và dọn biên nhận tài khoản khác. Ops giữ nguyên dữ liệu thô, xem OPS-D1-BACKUP.md. Nợ kỹ thuật trước production là tách bảng bằng migration add-only cần chủ dự án duyệt.
- C2. Chỉ cập nhật tham chiếu Personal bị not-found nếu có phiên bản mới hơn cùng ID, thông báo EN/VI, giữ các trường dự án. Nếu Style đã xóa không có bản thay thế, giữ luồng thông báo/chọn Style khác. Vitest kiểm hàm quyết định, không thử dọn lịch sử của học viên trên staging.

## Kiểm thử

Node 24, V8 1024 MiB, Miniflare 3. SHA-256 khớp 2.448/2.448 file âm thanh theo manifest staging. pnpm exec tsc --noEmit đạt. Vitest run một worker, timeout 30 giây, Module 5 đạt 759 và bỏ qua 3, toàn dự án đạt 2.356 và bỏ qua 3. Bốn bộ Python đạt. pnpm build:sites và pnpm test:sites đạt cả ở nguồn và gói Sites cuối, smoke 5/5.

Chromium và Playwright WebKit mỗi engine 24/24 ca EN/VI × Simple/Studio × 667×375, 844×390, 922×412, 1024×768, 1280×800, 1920×1080. Không thay cho iPhone Safari thật. Ảnh ngoài Git trong gói bàn giao Before-After.zip và WebKit-{simple,studio}-844.png, Chromium-{simple,studio}-922.png. Ảnh trước chụp Chromium. Thumb kiểm quy tắc CSS và ảnh. R20N1 đo chữ select theo font và padding thực, tránh tính mũi tên hai lần.

| Bài (Chromium dùng tiền tố check-) | Exit đầu | Các lượt sau |
|---|---:|---|
| Chromium ảnh trước | 0 | — |
| old1 | 0 | — |
| old2 | 0 | — |
| WebKit khởi động | 1 | 0 |
| r20n-ui | 1 | 0 |
| build | 0 | — |
| sites | 0 | — |
| type | 0 | — |
| test_compound_meter_fixture.py | 0 | — |
| test_core_sound_lab_fixture.py | 0 | — |
| test_sff_lab_source.py | 0 | — |
| test_style_pipeline.py | 0 | — |
| r20o-toolbar | 0 | 0 |
| r22c-layout Chromium | 1 | 0 |
| mod | 0 | — |
| r22c-layout WebKit | 0 | 0 |
| r22b-simple | 0 | — |
| r20n1-transport | 0 | 0 |
| r20m-harmony | 1 | 0 |
| r20m1-long | 0 | — |
| r17b-ux 1 | 1 | 0 |
| r17b-ux 2 | 1 | 0 |
| full | 0 | — |
| r17b-ux 3 | 1 | 0 |
| r07-studio | 1 | 0 |
| r08-integration | 0 | — |
| r13-simple | 0 | — |
| r17-ui | 0 | — |
| r17c-defaults | 0 | — |
| r17d-ux | 0 | — |
| r18b-workflow | 1 | 0 |
| r16-ai | 0 | — |
| r18-multitrack | 0 | — |
| r18-multitrack Personal | 0 | — |
| r20b-storage | 0 | — |
| r20b-studio | 0 | — |
| r06b-admin | 1 | 1, 0 |
| config-restore | 0 | — |
| style-manager | 0 | — |
| live24 | 1 | 0 |
| core-sound | 0 | 0 |
| audition-lab | 0 | — |
| style-isolation | 0 | — |
| style-server | 0 | — |
| style-recovery | 0 | — |
| r06-workflow | 0 | — |
| r16d-editor | 0 | — |
| r16e-lab-editor | 0 | — |
| r16f-midi-editor | 0 | — |
| render-r05a-mix | 1 | 0 |
| r05a-mix | 1 | 1, 0 |

- WebKit cần thư viện Linux bổ sung ngoài repo. Lần đo đầu phát hiện Time/Export vượt khung, nhãn compact lệch, Inspector thiếu chỗ khi mở Mixer. R20M phát hiện Export cao 30 px, đã đồng bộ về 32 px. R07 và R18B kiểm hai lề 4 px thay cho sát viewport. R17B kiểm dấu — và aria-label No chord thay No project. Ba lượt cuối liên tiếp đều 14/14, từng lượt xác nhận Draft ẩn với Member.
- R06B hai lần lấy CSS trước khi trang lazy hiện h1. Chờ h1 và font ở cả hai lần mở trong test Module 5, giữ phép so sánh, đạt 27/27. Không sửa Piano Academy. Thu MIDI/micro giả lập, multitrack 38/38 và Personal 39/39.
- Live24 dùng script ngoài Git, mở Thiết lập nâng cao trước khi bấm 130/130 nút và kiểm nguồn có buffer. R05A lần đầu Lab đã dừng và file:// bị chặn. Render lại khi Lab chạy, chuyển trang nghe thử sang HTTP loopback ngoài Git. HTTP 200 không hỗ trợ seek làm lùi 0,42 về 0,31 giây, chạy lại với Range 206 đạt 6 lần khôi phục và 3 phép kiểm, 0,42 → 0,80 giây. Không đổi assertion. Exit 143 của shell dọn Vite là SIGTERM sau khi ghi riêng exit của từng bài.

## Backup và smoke V29

Factory v1 dùng bản (1) lúc 05:45:46.773Z, digest khớp, restore SQLite trống sau migration, kiểm hash revision không lỗi. D1 có đủ 27 ID audit và đúng một backup.export success cùng mili giây của Admin. Snapshot riêng ngoài Git, không bật ops. Trước và sau triển khai các số dòng giống nhau.

| Bảng | Dòng |
|---|---:|
|admin_audit|1|
|data_updates|1|
|leaderboard_cache|1|
|member_profiles|2|
|practice_sessions|0|
|scored_sessions|0|
|style_audit|28|
|style_catalog_meta|1|
|style_categories|9|
|style_guard|0|
|style_limits|0|
|style_personal|6|
|style_revisions|6|
|style_sound_refs|33|
|style_stars|0|
|style_submissions|1|
|style_versions|8|
|styles|4|

12 bảng ngoài Factory khớp dữ liệu snapshot, riêng style_versions đối chiếu mọi cột trừ payload bị Sites cắt. Bốn bảng R20 khác khớp toàn bộ. Đây không phải diễn tập restore toàn D1.

Khách nhận 401 ở /arranger-studio, /admin/styles, /api/styles/personal và /api/styles/submissions. Qua cổng kiểm thử Sites, Studio 200, chunk ArrangerStudioPage-BBvxWTIM có as-column-one, length-label và No chord. Range 0–1023 MP3 piano và WAV bass đều 206 và khớp byte. Không thay R2, DB, migration hoặc auth. Không có phiên Admin thật trong trình duyệt kiểm thử. Simple/Studio, phát âm, Personal, gửi duyệt và Admin được kiểm trong môi trường cục bộ, chưa xác nhận thao tác bằng tài khoản thật trên V29. Không tạo dữ liệu học viên trên staging.
