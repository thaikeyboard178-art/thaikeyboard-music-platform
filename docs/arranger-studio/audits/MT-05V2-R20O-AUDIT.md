# MT-05V2-R20O · Recording Editor

Nguồn `mt-05v2-arranger-studio` tại `5df8ef1`, sau V26. Chỉ đổi cách trình bày hàng công cụ đầu tiên trong Studio, các bản dịch, hướng dẫn và kiểm thử. Không sửa hành vi chỉnh clip, engine, phím tắt, schema, Worker, quyền truy cập hoặc thư viện âm thanh.

## Nhãn và thao tác

| Trước EN | Sau EN | Trước VI | Sau VI |
|---|---|---|---|
| Select | Select | Chọn | Chọn |
| Range | Range | Vùng | Vùng |
| Split clip | Split | Cắt clip | Tách |
| Glue clip | Glue | Nối clip | Nối |
| Erase clip | Erase | Xóa clip | Tẩy |
| Draw clip | Draw | Vẽ clip | Vẽ |
| Snap On/Off | Magnet + LED | Snap On/Off | Nam châm + đèn |
| Quantize | Quantize | Quantize | Quantize |
| Undo / Redo | Undo / Redo | Hoàn tác / Làm lại | Hoàn tác / Làm lại |
| Zoom − / Fit / Zoom + | Magnifiers + Fit | Thu nhỏ / Vừa / Phóng to | Kính lúp và Vừa |
| Inspector | Inspector | Inspector | Inspector |

“Tách — tách clip tại vị trí bấm” phân biệt với Cắt trong menu Edit. Tẩy phân biệt với Xóa. Hai ngôn ngữ kiểm riêng sáu tên công cụ và hai lệnh Cut/Delete. Các thao tác chung như Undo/Redo giữ cùng tên ở hai nơi.

Sáu nhóm cách nhau 8 px. Nút cao 28 px, trạng thái bật có gạch dưới, icon dùng thư viện sẵn có. Ở 667×375, hàng đầu cuộn ngang bên trong và giữ nguyên chữ. Có thể tới cả Chọn và Inspector. Hàng hai và Transport độc lập. Lưới Snap và Quantize riêng. Bộ kiểm tra R20O dùng EN/VI × 1920×1080, 1280×800, 1024×768, 667×375. Ảnh kiểm tra trong toolbar.zip ngoài Git. Ảnh hướng dẫn đóng gói trong app là tài nguyên sản phẩm.

## Kiểm thử và thay đổi selector

- ui/tips.test.ts đọc RecordingEditor.tsx cùng ToolbarControls.tsx vì đã tách phần render Snap, Zoom và Inspector. Tổng 9 dấu data-tip-always, vẫn yêu cầu tối thiểu 5. Quantize giữ data-tip-none.
- check-r17b-ux tìm Snap bằng snap-toggle thay cho data-tip cũ. Chỉ chấp nhận thêm ba nút SVG của hàng này có tên truy cập. Ba lượt cuối liên tiếp có bước Admin lưu Draft ẩn với Member.
- check-r18-multitrack kiểm 14 nút, đúng ba nút SVG không chữ có tên truy cập, các nút khác có chữ. Kiểm hai đầu của hàng bằng cuộn nội bộ thay cho giả định mọi nút luôn nằm cùng lúc trong khung. Giữ kiểm tràn trang và Transport.
- check-r20n-ui kiểm đúng sáu nhóm, tên truy cập Clip, bỏ vạch ngăn ngoài và nhãn nhóm, một hàng và không tràn trang. Tách hàm chạy dùng lại trong check-r20o-toolbar. Bài mới kiểm hình học, nhãn, phím 1–5 và 8, Snap, Quantize và Space. Không tăng timeout.
- Node 24.22.3, pnpm 10.18.0, Chromium, Miniflare 3.20250718.3, V8 old space 1024 MiB. Khớp SHA-256 của 2.442 mục provenance. MIDI và micro giả lập.
- TypeScript exit 0. Python 12/12. Build Sites và smoke 5/5 exit 0, kể cả sau cập nhật ảnh hướng dẫn.
- Vitest Module 5 lượt WIP 745 đạt, 2 lỗi tips, 3 bỏ qua (exit 1). Sau sửa 747 đạt, 3 bỏ qua (exit 0). Toàn bộ lượt WIP 2.340 đạt, 4 lỗi, 3 bỏ qua (exit 1). Ngoài tips có progress-integrity và RhythmRouter. Chạy lại toàn bộ 2.344 đạt, 3 bỏ qua (exit 0). Lượt phụ khi Chromium đang chạy, progress-integrity đạt 12/12 nhưng RhythmRouter không tìm được tiêu đề Luyện tiết tấu ở cả hai ca (exit 1).
- Admin R06B lượt đầu khác kết quả lấy mẫu CSS trên /piano-academy lúc tải nguội và tải lại trong ứng dụng. Chạy lại không đổi mã đạt 27/27. Không sửa Piano Academy hay Rhythm.


## Chromium · mã thoát

Mỗi hàng ghi lượt đầu, rồi các lần chạy lại theo thứ tự. R17B lỗi tìm Snap rồi lỗi danh sách nút chỉ có biểu tượng. Sau hai thay đổi selector nêu trên, cả ba lượt đều qua bước kiểm Draft. Hai bài R20M dùng dữ liệu before của V24, chạy lại pha after. R05A dùng bản render đối chiếu nội bộ sẵn có. Live24 kiểm 130 nút nghe thử bằng sự kiện phát mẫu.

| Bài | Lần đầu | Chạy lại |
|---|---:|---|
| check-r17b-ux | 1 | 1, 0, 0, 0 |
| check-r07-studio | 0 | — |
| check-r17-ui | 0 | — |
| check-r17d-ux | 0 | — |
| check-r08-integration | 0 | — |
| check-r13-simple | 0 | — |
| check-r17c-defaults | 0 | — |
| check-r18b-workflow | 0 | — |
| check-r16-ai | 0 | — |
| check-r18-multitrack | 0 | — |
| check-r18-multitrack (Personal) | 0 | — |
| check-r20b-storage | 0 | — |
| check-r20b-studio | 0 | — |
| check-r06b-admin | 1 | 0 |
| check-r20n-ui | 0 | 0 |
| check-r20n1-transport | 0 | 0 |
| check-r20o-toolbar | 0 | — |
| check-config-restore | 0 | — |
| check-style-manager | 0 | — |
| check-core-sound | 0 | — |
| check-audition-lab | 0 | — |
| check-style-isolation | 0 | — |
| live24 | 0 | — |
| check-style-server | 0 | — |
| check-style-recovery | 0 | — |
| check-r06-workflow | 0 | — |
| check-r16d-editor | 0 | — |
| check-r16e-lab-editor | 0 | — |
| check-r16f-midi-editor | 0 | — |
| check-r05a-mix | 0 | — |
| check-r20m-harmony | 0 | — |
| check-r20m1-long | 0 | — |

## Phạm vi file

Trong client/src/modules/arranger-studio gồm studio/{RecordingEditor.tsx,ToolbarControls.tsx,TrackArea.tsx,studio.css,keys.ts,i18n-dictionary.ts,i18n-guide.ts,r20o.test.tsx}, studio/guide-images/{keys,modes,overdub,tracks}-{en,vi}.png, ui/tips.test.ts, tools/check-{r17b-ux,r18-multitrack,r20n-ui,r20o-toolbar}.mjs. Tài liệu gồm docs/arranger-studio/user-studio-r07.md, báo cáo này, CLAUDE.md và PROJECT_STATUS.md.

## Chuẩn bị V27

- Khôi phục thử Factory v1 vào SQLite sạch qua restoreBackup, kiểm digest và revision, 0 lỗi. 1 meta, 9 categories, 4 styles, 6 revisions, 33 soundRefs, 24 audit. SHA-256 file d1ef9d8752374c13d48a6602326b26fbc5d49a2daa04d379e3e689d0ca076eea. Digest d4c1cfed53bfdd18080620e4bd0b972ff3a10006528dfc55dbcf0ae0a05a96fc.
- D1 trùng 24 ID, thừa duy nhất backup.export thành công của Admin chủ dự án lúc 2026-12-21T20:33:06.364Z, đúng mili giây. Snapshot ngoài Git gồm 12 bảng và dòng thừa. SHA-256 8f34c47d1795b4f7a243af3106799c9f5bdcb72ce9020f718beb9731dd3f8b87.
- Sites cắt 6 revision (có trong Factory) và payload của 8 style_versions. Chỉ so các cột còn lại của style_versions theo quy trình V26. Snapshot tạm thời này không đủ phục hồi toàn D1. Trước production vẫn cần backup toàn bộ và thử khôi phục thành công.

## Đối chứng ngoài phạm vi

Chạy riêng RhythmRouter.test.tsx sau khi Chromium dừng cũng lỗi 2/2 (exit 1), tương tự khi chạy client/src/app (17 đạt, 2 lỗi). Đối chứng worktree sạch 5df8ef1 với cùng lệnh riêng cũng lỗi 2/2 ở tiêu đề Luyện tiết tấu. Trong full regression lượt 2 file này đạt 2/2. Không kết luận lỗi đã hết hoặc quy lỗi cho thanh công cụ. R20M đạt 11 bước và R20M1 đạt 5 bước, gồm mở lại 1.035 ô với cùng hợp âm và MIDI trùng byte.

## Sites V27 · 22/12/2026 UTC

- GitHub d7b51a7972b88b4212e0216308ebd380147ea09b. Diff worker, db, drizzle, style-library/server và style-library/api.ts từ 5df8ef1 rỗng. Không chạy migration, không sửa R2, Auth hay quyền.
- Repo Sites staging fast-forward b24b12d → a22204986393560aeb5cc3793a14bb42d0a5a875, cây client trùng GitHub. Build Sites, smoke 5/5 và TypeScript trên checkout triển khai đều exit 0. Gói gửi đi SHA-256 256da636487c9efc84e355656e54d085434c05a008ed0f6dcb8a54ad76f728d7.
- Sites xác nhận V27, appgdep_6b29ebe257a08191a79759c29cbbce34 succeeded. [Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio) và [Style Manager](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/admin/styles).
- Khách nhận 401 trên hai trang và /api/styles/personal, /api/styles/submissions. Kiểm tài nguyên tĩnh qua Sites trả 200 cho index-Bfc35FtA.js, ArrangerStudioPage-BISqFni9.js và StyleManager-lSJmUcUb.js. Entry tham chiếu đúng chunk Studio. SHA-256 chunk Studio 1ba2846ab5c33dde07d75386210b2b0aa3dc525b4b41be73df096fdfc876daa2, có re-lamp, Tách, Tẩy, tách clip tại vị trí bấm và Snap — bám lưới.
- **Chưa xác minh bằng tài khoản thật.** Duyệt tự động chặn chuyển sang auth.openai.com khi chuẩn bị kiểm Admin. Không thực hiện đăng nhập. Kiểm tra giao diện 667×375 VI, 1920×1080 EN, Space và Admin đã đạt trên Chromium với test bed, chưa xác nhận tương tác sau đăng nhập trên V27. Ảnh là ảnh test bed.
- 18 bảng D1 có số dòng trước và sau giống nhau. admin_audit 1, data_updates 1, leaderboard_cache 1, member_profiles 2, practice_sessions 0, scored_sessions 0, style_audit 25, style_catalog_meta 1, style_categories 9, style_guard 0, style_limits 0, style_personal 6, style_revisions 6, style_sound_refs 33, style_stars 0, style_submissions 1, style_versions 8, styles 4.
- So khớp mọi cột style_personal, style_limits, style_stars, style_submissions cùng id, rev, origin_id, origin_rev, category, summary, created của style_versions. Hai bản đối chiếu cùng SHA-256 990996ef87d32ea5ffce4bb95a2d7bb10236719c439f67775359fea8709f8dbf.
- GitHub main và production V42 trước và sau đều 8d960db691aee07c9efff226f468ee6bff9ceb9b. Chờ chủ dự án nghiệm thu.
