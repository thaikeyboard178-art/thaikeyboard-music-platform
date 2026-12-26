# MT-05V2-R24-VERIFY — Kiểm chứng sửa nốt Personal Style

**BLOCKED · chưa phát hành V30.** Kiểm tại cb50408b823c184a478211966d81300441593d04 trên mt-05v2-arranger-studio. Kết quả chức năng bên dưới chỉ có giá trị trong môi trường cục bộ. Chưa đủ bằng chứng độc lập cho toàn bộ B và C để kết luận an toàn phát hành.

## A · Chạy lại

Node 24.22.3, pnpm 10.18.0 frozen lockfile, Miniflare 3, old-space 1024 MiB. Đối chiếu SHA-256 330 + 73 + 1872 + 167 = 2442 mục provenance. Chạy build:sites trước Chromium. Máy bị ngắt sau core-sound, phục hồi đúng SHA từ GitHub. Với các lệnh trước ngắt, bảng dùng exit code đã đọc trực tiếp, không suy số bước từ kỳ vọng. Các lượt sau ngắt dùng clone mới và D1 thử riêng. Log tạm chưa đọc không tính đạt.

| Lệnh | Đầu | Chạy lại |
|---|---|---|
| pnpm build:sites | 0 | 0 |
| pnpm test:sites | 0, 5/5 | — |
| pnpm exec tsc --noEmit | 0 | — |
| python3 test_compound_meter_fixture.py, test_core_sound_lab_fixture.py, test_sff_lab_source.py, test_style_pipeline.py | 0 từng lệnh, 1+2+4+5 | — |
| pnpm exec vitest run client/src/modules/arranger-studio | 0, 777 đạt + 3 bỏ qua | — |
| pnpm exec vitest run | 1, 2371 đạt + 3 lỗi + 3 bỏ qua | 0, 2374 đạt + 3 bỏ qua, 318,45 s |

Vitest dùng --maxWorkers=1 --minWorkers=1 --testTimeout=30000. Lượt đầu chạy cùng trình duyệt. client/src/app/RhythmRouter.test.tsx:33 không tìm thấy heading Luyện tiết tấu. client/src/modules/piano-academy/piano-reading-lesson.test.tsx:274,403 chưa nhận nốt. Chạy riêng hai file khi Chromium còn chạy cho 17 đạt, 1 lỗi heading, exit 1. Chạy toàn bộ khi không chạy trình duyệt cho kết quả trùng Audit. Có dấu hiệu nhạy thời gian, chưa xác định nguyên nhân.

### Trình duyệt và Lab

Lệnh node client/src/modules/arranger-studio/tools/check-<tên>.mjs, output ngoài repo, từng server riêng tuần tự. WebKit dùng R22C_WEBKIT=1. Thiết bị thu giả lập. R20M dùng dữ liệu trước chuyển đổi đã lưu. style-recovery qua pnpm exec tsx. Cột đầu là lượt đầu có kết quả hoàn chỉnh.

| Bài | Exit | Ghi chú |
|---|---:|---|
| r24-personal-edit Chromium | 0 | 22/22 |
| r24-personal-edit WebKit | 0 | 22/22 |
| r22c-layout Chromium | 0 | |
| r22c-layout WebKit | 0 | |
| r20o-toolbar | 0 | |
| r22b-simple | 0 | |
| r20n1-transport | 0 | |
| r20n-ui | 0 | |
| r20m-harmony | 0 | |
| r20m1-long | 0 | |
| r17b-ux/1 | 0 | |
| r17b-ux/2 | 0 | |
| r17b-ux/3 | 0 | |
| r07-studio | 0 | |
| r08-integration | 0 | |
| r13-simple | 0 | |
| r17-ui | 0 | |
| r17c-defaults | 0 | |
| r17d-ux | 0 | |
| r18b-workflow | 0 | |
| r16-ai | 0 | |
| r18-multitrack | 0 | |
| r18-multitrack Personal | 0 | |
| r20b-storage | 0 | |
| r20b-studio | 0 | |
| r06b-admin | 0 | |
| config-restore | 0 | |
| style-manager | 0 | |
| live24 | 0 | |
| core-sound | 0 | |
| audition-lab | 0 | |
| style-isolation | 0 | |
| style-server | 0 | |
| style-recovery | 0 | |
| r06-workflow | 0 | |
| r16d-editor | 0 | |
| r16e-lab-editor | 0 | |
| r16f-midi-editor | 0 | |
| r05a-mix | 0 | |

Multitrack chạy riêng mặc định và ARRANGER_TEST_PERSONAL=1, đều exit 0. Audit tác giả ghi 38/39 bước. Log chi tiết của hai lượt mất khi reset nên không xác nhận độc lập số bước từ exit code. Không chỉnh script trong Git. Riêng R05A dùng bản sao tạm ngoài repo, dòng 19 trỏ lại thư mục profile và dòng 67 mở trang bằng HTTP loopback có Range thay file:// vì môi trường chặn đọc file. Giữ các assertion. Render kiểm chứng từ tệp do chủ dự án cung cấp chỉ trong bộ nhớ tạm.

## B · Hợp đồng API

Phân biệt Vitest gọi Worker trên TestD1, Chromium tích hợp Miniflare 3 và đọc mã. Không thực hiện chiến dịch tấn công API trực tiếp. Các kết quả này không xác nhận đầy đủ toàn bộ ma trận yêu cầu. Đường dẫn dưới đây tính từ client/src/modules/arranger-studio. T = style-library/server/r24-personal-edit.test.ts.

| Mục | Kết quả và bằng chứng |
|---|---|
| B1 PARTIAL | T:69–97,115–137,158–163. Hàm từ chối các thay đổi track, instrument, pattern, Section, meter, tempo. Nhóm HTTP POST /api/styles/personal/edit trả 422 và đếm còn một revision. Không đo riêng từng trường bổ sung, thứ tự và metadata qua Miniflare. |
| B2 PARTIAL | T:87–96,138–157. Kiểm velocity, duration 0, vị trí, sourceMidi 128, track lạ, 2001 event ở validator. Chưa chứng minh mọi biên âm và kind lạ bằng HTTP. |
| B3 PARTIAL | T:164–183. Cùng dữ liệu hợp lệ trên 256 KiB, /edit 200, /personal 413. /personal có edited nhỏ 422, /edit action create 422. Chưa đo sát 6 MiB. |
| B4 PARTIAL | T:184–192 và check-r24-personal-edit.mjs:242–255. Tài khoản khác GET và POST 404, Admin GET 404 ngoài duyệt, Vitest Admin sửa Style người khác 404. Test đăng xuất chung style-api.test.ts:66–69 không đủ xác nhận POST /edit 401. Chưa kiểm độc lập toàn bộ vòng đời quyền Admin. |
| B5 PASS | Hai lần lưu hợp lệ đồng thời của cùng chủ, cùng cha r2, velocity khác nhau. Miniflare trả 200 và 409, GET sau đó là r3 khớp nguyên Style bên thắng. Xem personal.ts:394–462 trong style-library/server. |
| B6 PARTIAL | T:101–114,193–225 trở đi. Test giữ 50, thay bản cũ, giới hạn 60/10 phút trả 429, vượt 20 MiB trả 413. personal.ts:400–405 loại bản có phiếu hoặc được ghim khỏi danh sách dọn. Chưa kiểm riêng đồng thời các giới hạn với phiếu và ghim trên Miniflare. |
| B7 PASS nội dung | GET /api/styles/{id} sau lưu. Phép so sâu JSON không phụ thuộc thứ tự khóa. Lượt đầu exit 1 vì style.revision tự tăng từ chuỗi 1 lên 2, đúng align tại personal.ts:355–366. Lượt hai exit 0 sau khi kỳ vọng chính xác revision mới. So tất cả trường ngoài events với cha, rồi toàn bộ style với nội dung gửi kèm revision kế tiếp. Không bỏ trường revision. Không so metadata thời gian bên ngoài Style. |
| B8 Đọc mã | personal.ts:315–316 từ chối variant kèm edited. Chưa có kết quả HTTP độc lập. |

## C · UI

Hai engine cùng đạt 22/22, gồm Factory chỉ xem và tạo bản cá nhân, công tắc sửa, Simple ẩn, Discard, Undo/Redo, cảnh báo đóng project và chuyển Simple, sự kiện beforeunload mô phỏng, lưu và mở lại r2. MIDI xuất trong lượt Chromium bổ sung từ 375 thành 377 nốt, giữ velocity 37. Kiểm bố cục EN/VI tại 667×375, 1024×768 và 1920×1080 theo check-r24-personal-edit.mjs:299–329. Tám ảnh hai cỡ yêu cầu lưu ngoài Git. Không phát hiện chồng/cắt trong phạm vi assertion. Không suy rằng mọi thao tác được lặp ở từng tổ hợp, hoặc đã kiểm Safari vật lý.

Chromium bổ sung với D1 local: gửi r1 trả 200, sửa và lưu r2, personal-edit-pending vẫn nhắc r1 (studio/personal-edit.tsx:177). T:193–205 xác nhận nội dung phiên bản trong phiếu vẫn là bản đã gửi. Check bổ sung không chạy trên mọi kích thước WebKit.

Chromium đổi từ Personal đang sửa sang Factory bằng Load Style, hộp thoại hỏi, Cancel giữ Unsaved changes (studio/ArrangerStudio.tsx:950, exit 0).

## D · Nốt vẽ mới và sự kiện Thực tế

Bản sao Factory cục bộ có hai Style đang phát hành BossaNova 1 và Mambo. Dùng thêm Funk Pop r3 đã rút, không phát hành lại. Không tải dữ liệu production. Đo bằng addNote và buildStyleView, không thao tác chuột cho từng nốt. Main A, C trưởng, tick 137, dài 120 tick, velocity 89. Track có cao độ kiểm thêm 128 giá trị 0–127 tách tick, velocity 91. Cột miền là số sự kiện và min–max đầu ra quan sát được, không đảm bảo mọi nốt trong khoảng đều có sample. Trống dùng ba hit hợp lệ từ describeDrumSounds thay cho ba cao độ. ∅ là không có sự kiện. Đây không phải phép đo âm lượng.

| Style | Track / role / preset | Miền | Tick | Nguồn → Thực tế |
|---|---|---|---:|---|
| BossaNova 1 | 0:10 Drs unruly-sticks | hit | 137 | crash→crash · kick→kick · snare→snare |
| BossaNova 1 | 0:3 NGt Bass nylon-guitar | 128/128 → 40–127 | 137 | 36→48 · 60→60 · 84→84 |
| BossaNova 1 | 0:4 Pno Root piano | 0/128 | 137 | 36→∅ · 60→∅ · 84→∅ |
| BossaNova 1 | 0:9 Perc shakers-and-rubs | hit | 137 | cabasa→cabasa · maracas→maracas · tambourine→tambourine |
| BossaNova 1 | 0:11 Bass fm-bass | 128/128 → 28–127 | 137 | 36→36 · 60→60 · 84→84 |
| BossaNova 1 | 0:12 NGt nylon-guitar | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |
| BossaNova 1 | 0:13 Pno piano | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |
| BossaNova 1 | 0:14 Str violin-section-vib | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |
| Funk Pop | 0:10 MainDrum standard | hit | 137 | crash→crash · kick→kick · tambourine→tambourine |
| Funk Pop | 0:4 E.P rt rhodes | 0/128 | 137 | 36→∅ · 60→∅ · 84→∅ |
| Funk Pop | 0:9 AddDrum standard-percussion | hit | 137 | cabasa→cabasa · shaker→shaker · tambourine→tambourine |
| Funk Pop | 0:11 Bass bass | 128/128 → 28–51 | 137 | 36→36 · 60→48 · 84→48 |
| Funk Pop | 0:12 SolidGtr piano | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |
| Funk Pop | 0:13 E.Piano rhodes | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |
| Funk Pop | 0:14 Strings viola-ensemble | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |
| Mambo | 0:10 Drums standard | hit | 137 | crash→crash · kick→kick · tambourine→tambourine |
| Mambo | 0:3 Gtr Root guitar | 0/128 | 137 | 36→∅ · 60→∅ · 84→∅ |
| Mambo | 0:5 Str Root violin-section-vib | 0/128 | 137 | 36→∅ · 60→∅ · 84→∅ |
| Mambo | 0:9 Perc standard | hit | 137 | crash→crash · kick→kick · tambourine→tambourine |
| Mambo | 0:11 Bass bass | 128/128 → 28–127 | 137 | 36→36 · 60→60 · 84→84 |
| Mambo | 0:12 Gtr guitar | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |
| Mambo | 0:13 Pno piano | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |
| Mambo | 0:14 Str violin-section-vib | 128/128 → 0–127 | 137 | 36→36 · 60→60 · 84→84 |

Bốn track Root đều cho 0/128 với C, Cm và F, nhưng 128/128 với C7. Pno Root của BossaNova 1 trên C7 có đầu ra 0–70, ba track còn lại 0–127. style-editor/edit.ts:57–58,137–145 lấy rule CASM đầu tiên của track. casm-events.ts:23–29 bỏ qua khi isCasmEnabled không thỏa (casm.ts:30–32). Với C, root được phép nhưng loại hợp âm không khớp. casm.ts:97–126 còn gấp cao độ theo giới hạn, ví dụ Funk Pop Bass 84 thành 48. Không kết luận mất nốt trong lưu trữ. Đề nghị hiển thị lý do track im theo hợp âm và kiểm rule của đúng Section trước khi thay đổi cách phát.

## E · Quyết định

- BLOCKER phát hành về bằng chứng: ma trận B chưa được xác nhận độc lập trọn vẹn. Không ghi nhận lỗi ứng dụng mức BLOCKER hay HIGH đã chứng minh trong các ca chạy được. C còn thiếu lặp đầy đủ từng tương tác ở cả hai engine cho từng tổ hợp EN/VI và kích thước.
- MEDIUM: bốn track có điều kiện dễ gây hiểu nhầm khi nhập nốt, xem D. Cần phân biệt rule hòa âm và lỗi dữ liệu.
- LOW: log EN còn tên hi-hat tiếng Việt, ảnh WebKit VI 667×375 giữ thông báo xuất MIDI tiếng Anh sau đổi ngôn ngữ. Kiểm lại bản dịch và thời điểm tạo thông báo. Ba lỗi Vitest đầu không tái diễn khi chạy riêng toàn bộ suite.

Chưa mở giai đoạn backup, deploy và smoke V30. Không bật ops, không ghi D1/R2 staging, không so D1 trước/sau khi chưa phát hành. Sites get_site metadata trả staging V29 và production V42. git ls-remote main vẫn 8d960db691aee07c9efff226f468ee6bff9ceb9b. Không đọc dữ liệu hay log production. Chỉ commit tài liệu.
