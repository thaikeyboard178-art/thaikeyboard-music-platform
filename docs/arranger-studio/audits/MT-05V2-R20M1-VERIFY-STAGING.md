# MT-05V2 · R20M + R20M1 · Kiểm chứng độc lập và staging V25

Nguồn cố định f41d9f3927534178ffcfaed8551857798211ff0e. Kiểm tra trên e8fe149841bace6c2d68b13638c01dc556b38c70, chỉ thêm thay đổi check-r17-ui.mjs. Không lấy code R20N. Bản đối chứng 20d6244. Đã đọc hai Audit M, M1 và báo cáo chặn a449e67.

## 0. R20L tab Mixer

Trên f41d9f3, Simple hiện tab vertical-rl, aria-expanded=false. Mở tab bằng chuột thấy 8 track Style, 1 Arranger Bus và 1 Master. Bài cũ kiểm số panel trước khi React gắn panel vào DOM. Lỗi công cụ (b), không sửa ứng dụng. Chuyển kiểm tra số panel và Project Mixer tới sau khi mở, bổ sung kiểm tra hướng tab, trạng thái, Bus và fader Master. Giữ kiểm tra track và timeout. Commit riêng e8fe149, chạy đến cuối 14/14.

## A. Hòa âm và bản thu

Sau khi máy thử khởi động lại, D1 mô phỏng và profile cũ không còn. Đã lấy lại 7 Project V24 từ R20M-evidence.zip (SHA-256 8875bb7e5d67f714c682d366398906c90761406b8b5b4f3f10db3dc15be7ab10). Admin thử nghiệm nhập lại Fixture Pop Two R17D, 4/4, 95 BPM, 8 track, đủ Intro, Main A/B, Fill A/B, Outro. Bản sao JSON chỉ thay styleId và contentHash của Style đích vì lần xuất bản thử mới có ID và hash khác. Giữ nguyên tệp gốc. Đối chiếu bằng cách mở trên UI V24 và xuất MIDI toàn bài trước khi thử bản mới. Cả 7 khớp từng byte với file cũ. Đây là đối chứng đầu ra âm nhạc, không khẳng định hai bản ghi D1 đồng nhất.

Tạo riêng QA-tail trong UI Studio V24. Intro 1 ô, Main A 64 × 16 với Am F Em Dm, Fill A B7, Main A Em C/E G7, Fill B F7, Main B Bb C7 F/A rồi Eb và G7 phách 3, Outro Dbmaj7. Lưu từ UI cũ vào localStorage, cùng profile và origin mở trên M1. Thử riêng đường Import JSON. Không dùng Project mẫu của tác giả trong nhóm này.

| Project | Ô | Khối | MIDI byte | SHA-256 đầu | Mở local / JSON | Sửa, Undo, Redo, Save, mở lại |
|---|---:|---:|---:|---|---|---|
| a · Main A lặp khác hợp âm, Main B riêng | 14 | 13 | 3974 | 5b9242be8ea902b0 | Khớp / khớp | Ô 7 Em → Ab7 |
| b · nhiều phách, slash | 14 | 23 | 3258 | 672fba74a0ad3270 | Khớp / khớp | Ô 7 E/G# → Ab7 |
| c · vòng dài và ngắn | 14 | 13 | 3152 | 942f9a3fb90207e4 | Khớp / khớp | Ô 7 E7 → Ab7 |
| d · transpose +1, loop Song | 14 | 13 | 2952 | 775c0e9644acdf69 | Khớp / khớp | Ô 7 B → A7 nghe được khi nhập Ab7 |
| e · thu MIDI và micro giả lập | 14 | 13 | 4551 | 96869a47f642ec05 | Khớp / khớp | Ô 7 C → Ab7 |
| g · Global | 14 | 16 | 4070 | 81a0a5675328824f | Khớp / khớp | Ô 7 F → Ab7 |
| long · ca chặn V24 | 1035 | 1034 | 266605 | ece227d19fee0071 | Khớp / khớp | Ô 518 F → Ab7 |
| tail · kết khác chu kỳ | 1035 | 1035 | 206133 | 29433b506062a7aa | Khớp / khớp | Ô 518 Am → Ab7 |

Mỗi đường mở đều so toàn bộ khối (đầu, cuối, ô, phách, ký hiệu) và MIDI toàn bài. Dùng thước nhịp kiểm Transport tại mọi điểm đổi hợp âm bài ngắn, 18 và 19 điểm của hai bài dài gồm ô 2, 3, 65, 66, 518, 519 và 1024–1035. Thử Play ở đầu phần có hòa âm, giữa và cuối, đọc đồng thời khối is-playing và Transport. Long ở 2/518/1035 ra F/F/C, tail ra Am/Am/Dbmaj7. So dữ liệu phát bằng MIDI, không thẩm âm phần cứng. Đóng qua reload không đổi chuỗi Project đã lưu. Sửa trên bản local, kiểm lại toàn bộ khối và Transport sau khi lưu. Cả hai đường mở của e khớp clip, track và PCM16 sau khi giải tham chiếu ID asset mới. Không thử thiết bị vật lý.

Lượt dựng ngoài Git đầu tiên chọn nhầm Simple đang được ghi nhớ (exit 1), chọn Studio và tạo lại (0). Lượt đo thử khi chuyển server V24 bị loại vì server cũ chưa dừng (1). Sau khi xác nhận đúng build M1, 7 Project local đạt, chọn bản tail bằng tên gặp hai bản trùng tên (1). Dùng ID của bản đã lưu để tiếp tục tail, toàn bộ JSON và lượt sửa (0). Các lỗi này thuộc môi trường và kịch bản ngoài Git (d/b). Không nới bài test trong repo.

### Rà mã

- studio/harmony-upgrade.ts dòng 44–47 và 71–74 đọc Section cũ theo từng lượt, trả global và xóa progression riêng khỏi bản đã chuyển. Không còn nhánh giữ Section khi quá 1.024 ô. studio/project.ts dòng 32–39 dùng giới hạn 262.144, dòng 479 từ chối biên dịch Section, dòng 591–603 vẫn đọc định dạng cũ.
- studio/ArrangerStudio.tsx dòng 1535–1538 còn hiển thị dữ liệu cũ khi không có Style. TimelineEditor.tsx dòng 61 sao chép đoạn. copyLegacy ở ArrangerStudio.tsx dòng 1008 có thể lưu bản sao định dạng cũ trước khi mở. Đây là đường tương thích, không có nút tạo chế độ Section mới. Loop Section chỉ là phạm vi lặp.
- Dòng 265–270 chặn historyTooLong và đặt Style bị khóa. baseDocument chỉ có khi ready. Save và Save As bị vô hiệu khi thiếu document (1476–1477, 1584), phím Save không được đăng ký (1404). Hàm save nội bộ dòng 968 chỉ tự kiểm project. Giới hạn được thực thi qua UI và trình đọc, không có chốt độc lập ở hàm này. Tệp 257 đoạn bị từ chối ngay khi đọc. Test bộ nhớ kiểm cờ vượt ngưỡng, không tuyên bố đã bấm Save trong trạng thái vượt ngưỡng vốn không tạo được bằng UI hợp lệ.

## B. Kiểm chứng chung

Node 24.22.3, pnpm 10.18.0, Chromium 156.0.8078.79, Miniflare 3.20250718.3, V8 1024 MiB. So SHA-256 đủ 2.442 tệp từ provenance của các manifest. Dùng bản sao runtime ngoài Git. Chạy pnpm build:sites trước Chromium, cả V24, f41d9f3 và e8fe149 exit 0. pnpm exec tsc --noEmit exit 0. pnpm test:sites 5/5 exit 0. Vitest dùng --maxWorkers=1 --minWorkers=1 --testTimeout=30000. Module 5 đạt 715, bỏ qua 3, exit 0. Không bật tùy chọn biên dịch nặng R20M1_FULL=1.

Full lần đầu exit 1, 2.311 đạt, 3 bỏ qua. Duy nhất piano-reading-lesson.test.tsx:410 chờ MIDI 60 sau advanceTimersByTimeAsync(0) nhưng mảng rỗng. Chạy riêng ca switching exercises cancels playback before the next note and starts the new score independently đạt exit 0. Full lần hai 2.312 đạt, 3 bỏ qua, exit 0. Phân loại (c) có dấu hiệu phụ thuộc thời điểm, chưa xác định nguyên nhân gốc. Không sửa Piano Academy.

### Chromium tuần tự, Playwright Core 1.66.1

Lệnh node client/src/modules/arranger-studio/tools/check-<tên>.mjs với đầu ra ngoài Git, mỗi lượt một cặp port riêng. R20M và R20M1 chạy script không sửa, before trên 20d6244 rồi after trên e8fe149 với R20M_BEFORE trỏ bản xuất cũ. R17D chạy trên f41d9f3 để tạo Style, sau đó chỉ check-r17-ui.mjs thay đổi. Bảng ghi theo log và exit thực tế.

| Bài | Kết quả | Exit đầu | Exit retry |
|---|---|---:|---:|
| check-r07-studio | 30/30 | 0 | — |
| check-r08-integration | 10/10 | 0 | — |
| check-r13-simple | 17/17 | 0 | — |
| check-r17-ui | 14/14 sau sửa test | 0 | — |
| check-r17b-ux lần 1 | 14/14 | 0 | — |
| check-r17b-ux lần 2 | 14/14 | 0 | — |
| check-r17b-ux lần 3 | 14/14 | 0 | — |
| check-r17c-defaults | 9/9 | 0 | — |
| check-r17d-ux | 25/25 | 0 | — |
| check-r18b-workflow | 22/22 | 0 | — |
| check-r18-multitrack | 38/38 | 0 | — |
| check-r18-multitrack ARRANGER_TEST_PERSONAL=1 | 39/39 | 0 | — |
| check-r20b-storage | 5/5 | 0 | — |
| check-r20b-studio | 7/7 | 0 | — |
| check-r20m-harmony before | MIDI gốc | 0 | — |
| check-r20m-harmony after | 11/11 | 0 | — |
| check-r20m1-long before | MIDI gốc 296.840 byte | 0 | — |
| check-r20m1-long after | 5/5 | 0 | — |
| check-r16-ai | 10/10 | 0 | — |
| check-r16d-editor | 12/12 | 0 | — |
| check-r16e-lab-editor | 11/11 | 0 | — |
| check-r16f-midi-editor | 29/29 | 0 | — |
| check-style-manager | 32/32 | 0 | — |
| check-config-restore | 12/12 | 0 | — |
| check-r06-workflow | 26/26 | 0 | — |
| check-r06b-admin | 27/27 | 0 | — |
| check-style-server | 23/23 | 0 | — |
| check-style-recovery | 14/14, pnpm exec tsx, D1 thử | 0 | — |
| check-style-isolation | 1/1 | 0 | — |
| check-audition-lab | 7/7 | 0 | — |
| check-core-sound | render 130 preset | 0 | — |
| live24 tương đương ngoài Git | 130 nút Nghe tạo nguồn có buffer trên Lab | 0 | — |
| render-r05a-mix | đối chứng ngoài Git | 0 | — |
| check-r05a-mix | 6 khôi phục, 3 ca trang nghe | 1 | 0 |

R05A lỗi môi trường (d), Chromium 156 chặn file:// tại check-r05a-mix.mjs:67 với ERR_BLOCKED_BY_ADMINISTRATOR. Chạy lại nguyên bài bằng Playwright Chrome Headless Shell 161 đạt. Không tính lượt dở là đạt. Không sửa assertion hoặc timeout để chạy lại.

### Giao diện và phím

Ảnh ngoài Git cho cả Simple và Studio ở 1920×1080, 1440×900, 1024×768 và 667×375. Không còn hai nút Global/Section. Ba khung cùng đỉnh, cách nhau 12 px, tâm lệch dưới 0,01 px, không tràn trang. Studio Record tròn 38 px, chấm 14 px đồng tâm, Simple không thu âm. Export có nhãn, hàng nút cùng tọa độ y và chiều cao với Loop, Metronome, Count-in. Tab Mixer dọc mở được cả hai chế độ. Space bắt đầu, tạm dừng, tiếp tục và Shift+Space về đầu. Phép đo bổ sung ngoài Git lúc 0,88 giây sau Resume trong Simple chưa thấy vị trí đổi (exit 1). Theo dõi tiếp toàn bộ chu kỳ cho thấy Simple đếm vào một ô trước khi tiếp tục từ ô 2 phách 1. Studio tiếp tục trực tiếp, cả hai về ô 1 phách 1 với Shift+Space (exit 0). Đây là hành vi Count-in hiện có của player.ts dòng 235, giữ nguyên từ V24. Widget chat Sites không có trong testbed cục bộ, không xác nhận trực tiếp vùng giao widget. Reviewer chấp nhận tiếp xúc ở 667×375.

## C. Cổng phát hành

Diff 20d6244..e8fe149 rỗng ở worker, db, drizzle, client/src/modules/arranger-studio/style-library/server và style-library/api.ts, exit 0. GitHub main 8d960db. Sites xác nhận staging V24 1c109cb13ac5992d38d451f8d998fcb1b390d43c.

### Bước 8 · Sao lưu và thử khôi phục

Factory v1 tải ngày 19/12/2026, 96.994 byte, SHA-256 e60e613ffd984dbae10657c1ecdf991f23d2985e260529249cd3b23c30e7fcbe. restoreBackup trên SQLite trống đã áp dụng migration cục bộ xác nhận định dạng, digest 8359bad89fc81a128a73be3e22f20c94da1f4a258e5443c3694084148c7a1ab5, counts và hash các revision đã xuất bản, 0 vấn đề. Không chạy migration trên Sites.

Đối chiếu SQL có 23 ID audit duy nhất trên staging, 22 ID trong file, giao đúng 22. Dòng duy nhất còn lại do Admin chủ dự án tạo, action backup.export, outcome success, occurred_at = exportedAt = 1797699461202 ms. Đã lưu dòng đó cùng bản chụp 12 bảng. Backup Factory không bao gồm dòng audit backup.export của chính lần tải đó (http.ts:248–249 ghi audit sau khi tạo file). Đây là hành vi thiết kế, không phải mất dữ liệu; đối chiếu backup với D1 luôn trừ đúng dòng này.

Lưu tạm bản Factory, snapshot và kết quả đối chiếu trong thư mục riêng của executor, ngoài Git và thư mục chia sẻ, quyền thư mục 0700, file 0600. SHA-256 snapshot 74d94d526e33aec2b10f76158a11bdfe59dd3ab73bc80669d4fae735a48ad2ca. Đây không phải kho lưu trữ lâu dài.

| Bảng D1 | Trước | Sau |
|---|---:|---:|
| style_catalog_meta | 1 | 1 |
| style_categories | 9 | 9 |
| styles | 4 | 4 |
| style_revisions | 6 | 6 |
| style_sound_refs | 33 | 33 |
| style_audit | 23 | 23 |
| style_versions | 8 | 8 |
| style_personal | 6 | 6 |
| style_limits | 0 | 0 |
| style_stars | 0 | 0 |
| style_submissions | 1 | 1 |
| admin_audit | 1 | 1 |
| data_updates | 1 | 1 |
| leaderboard_cache | 1 | 1 |
| member_profiles | 2 | 2 |
| practice_sessions | 0 | 0 |
| scored_sessions | 0 | 0 |
| style_guard | 0 | 0 |

### Bước 9–10 · Phát hành và kiểm live

- Repo Sites staging fast-forward 1c109cb → 8613b7bd573d6e8b42972dba9bde342c8b8004b7. Git tree client trùng e8fe149. Không mang commit mới khác vào bản phát hành. Giữ nguyên hosting, binding DB và ARRANGER_ASSETS. Build Sites, TypeScript và smoke 5/5 tại repo staging đều exit 0.
- Sites V25, deployment appgdep_6b28fa303dc081918b4d70f3b87747a2, succeeded. Không force push hoặc rollback. [Arranger Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio).
- GET ẩn danh /arranger-studio, /api/styles/personal, /api/styles/submissions đều 401. Với quyền kiểm tra Sites, trang và index-D8O-QCYZ.js trả 200, dẫn tới ArrangerStudioPage-K6olrGlP.js trả 200, SHA-256 44fdeaaa16f7cb5d609cdb556401c7a5ad1544e96d3760c837ee7ab8b805803f. Có too-long và frame-right. Không còn mode-section, mode-global, Global Chords hoặc Section Chords.
- Đối chiếu 18 số dòng, toàn bộ cột/dòng style_personal, style_limits, style_stars, style_submissions và bảy cột id, rev, origin_id, origin_rev, category, summary, created của từng style_versions. Hai bản chuẩn hóa trùng byte, SHA-256 da6ad33fa3861781bb3b643598457ce125605f295b7c4c7bef94f1de9c48b5d1.
- Xác nhận GitHub main và production V42 cùng 8d960db691aee07c9efff226f468ee6bff9ceb9b. Không thay đổi quyền, tài khoản, R2 hay production.

### Rủi ro đã chấp nhận

Sites cắt cột dài ở style_revisions (đã có Factory JSON khôi phục được) và payload của 8 dòng style_versions. Bản chụp 11 bảng khác không ghi nhận cắt dữ liệu. style_versions chỉ có đối chứng ngoài payload, chưa thể khôi phục đầy đủ hoặc xác nhận nội dung payload từ Sites. Reviewer chấp nhận trên staging có dữ liệu thử và không đổi đường ghi D1. Chủ dự án kiểm tra bằng tài khoản thật khi mở Personal Style. Trước R22/production bắt buộc sao lưu và thử khôi phục thành công toàn bộ D1 bằng export, Time Travel hoặc quyền tương đương. Thiếu điều kiện này thì không phát hành production.
