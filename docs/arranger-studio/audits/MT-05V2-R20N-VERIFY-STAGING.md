# MT-05V2-R20N · Kiểm chứng độc lập · Lượt 1 bị chặn · Xem lượt 5 đã phát hành V26

Nguồn cố định 3e8ed7b907ea5fb693e67a90c413178a476de231, mt-05v2-arranger-studio. Đã đối chiếu đặc tả R20N, Audit R20N và biên bản V25. Không sửa ứng dụng hoặc test.

## A6 · FAIL loại (a) · Transport chồng ô và cắt nút ở 667×375

1. Chromium 156.0.8078.79, Studio, mở bản xuất V24 oldQA-tail.tkarranger.json từ bộ đối chứng V25. Dùng Fixture Pop Two R17D đã publish trên D1 thử cục bộ. Trên bản sao chỉ đối chiếu và thay styleId, contentHash tương ứng lần import mới, cùng tên và revision. Không sửa timeline hay DOM.
2. Chọn VI, đưa thanh vị trí bài hát tới cuối bằng End, đặt viewport 667×375. Ô nhịp 1035, phách 4, Outro Dbmaj7, thời gian 43:34.
3. Đọc offsetLeft, offsetWidth, scrollWidth và xem ảnh. Khung trái x=6 rộng 323, scrollWidth 344. Ô Thời gian x=300 rộng 50 kết thúc ở 350, trong khi khung giữa bắt đầu ở 341. Chồng 9 px. Nút Xuất x=638 rộng 32 kết thúc ở 670, mất 3 px bên phải. Nhãn Thời gian vượt đường viền. Trong EN ô Time kết thúc tại 328, khung giữa bắt đầu 331. Cả hai có documentElement.scrollWidth=667. Không có widget Sites trong testbed. Khoảng cách 3 px trong khung và việc chạm widget đã được chấp nhận, không phải nguyên nhân chặn.

Trong client/src/modules/arranger-studio/studio/, TransportBar.tsx:115–117 hiển thị vị trí và thời gian. studio.css:964–967 cho ba khung co lại nhưng :999 và :1044 giữ các nhóm con flex:none. :1096 đặt min-width và cho xuống dòng mà không giới hạn bề rộng Position. Giá trị VI chiếm 118 px so với EN 96 px. Đề xuất giới hạn chiều rộng Position trên điện thoại, cho ngắt giữa ô và phách thành hai dòng, dành đủ chỗ cho Time và cụm nút. Kiểm thử hình chữ nhật từng ô so với khung và viewport ở cuối bài dài, cả hai ngôn ngữ. tools/check-r20n-ui.mjs:339–346 thử chuỗi dài ở 1440 EN, chưa bao phủ tổ hợp này.

Ảnh gốc ngoài Git R20N-VI-667.png (SHA-256 d8b2beb1b0c47874737564fb674edfff5e184217fe76b0605b554244cf2d6fe5). R20N-evidence.zip (SHA-256 2accce97513759eb7352900a78c7ef787730831b8db519f58540f9b7b8144451) chứa 24 ảnh thu nhỏ và số đo. Tên ảnh gồm tiền tố bên dưới, en/vi, chiều rộng 1920/1440/1024/667 tương ứng chiều cao 1080/900/768/375.

## A · Phạm vi đã chạy khi dừng

| Mục | Bằng chứng và giới hạn |
|---|---|
| 1 | Ảnh không tiền tố và meter, hai nhóm hàng công cụ Studio, hàng đầu xuống dòng ở màn hình hẹp. Chưa đo tất cả điều khiển. |
| 2 | Ảnh meter cho thấy ba ô Quantize mờ khi chưa chọn. Chưa kiểm các trạng thái khác, tooltip, timing hoặc ghi mới. |
| 3 | Chưa kiểm kéo, vẽ 1/8 và G. |
| 4 | Không thấy hàng tab trên ảnh. Chưa thao tác View. |
| 5 | Ảnh không tiền tố, bản sao QA-e với tên thử 40 ký tự FUNK POP ROCK - MODERN DANCE MIX VOL. 02. Nút mở Load Style, chữ cao 26 px, scrollHeight 27 px. Chưa xác nhận bằng mắt ở mọi cỡ khi có thông báo import. |
| 6 | Ảnh meter với Fixture Waltz R07, 3/4 khớp cả 8 tổ hợp. Ảnh long với QA-tail 4/4. FAIL như trên. Chưa xác nhận riêng Bar 128. |
| 7 | Chưa kiểm tooltip Admin. |
| 8 | Chưa đối chiếu hướng dẫn và ảnh. |
| 9 | Tìm lại đủ 8 bộ Project, Chord Track, MIDI. Đã dùng QA-e và QA-tail cho layout. Chưa so MIDI từng byte, chưa hoàn tất kiểm bản thu, phím, Mixer và Personal. |

## B · Nhật ký đến điểm dừng

2.442 tệp khớp SHA-256 theo bốn manifest. Miniflare 3.20250718.3, Node và Chromium old-space 1024 MiB. build:sites chạy trước. Không retry. Exit 0 của script thu ảnh chỉ xác nhận thu được bằng chứng, kết luận bằng mắt ở A6 là FAIL.

| Bài | Kết quả | Exit |
|---|---|---:|
| pnpm build:sites | đạt | 0 |
| pnpm test:sites | 5/5 | 0 |
| pnpm exec tsc --noEmit | đạt | 0 |
| Vitest Module 5, một worker, timeout 30 s | 732 đạt, 3 bỏ qua | 0 |
| Vitest full | chưa chạy | — |
| Chromium độc lập layout | chụp QA-e | 0 |
| Chromium độc lập meter | chụp Waltz | 0 |
| Chromium độc lập long | chụp QA-tail, phát hiện lỗi khi đọc ảnh và số đo | 0 |
| python3 -B test_compound_meter_fixture.py | đạt | 0 |
| python3 -B test_core_sound_lab_fixture.py | đạt | 0 |
| python3 -B test_sff_lab_source.py | đạt | 0 |
| python3 -B test_style_pipeline.py | đạt | 0 |
| check-r07-studio | chưa chạy | — |
| check-r08-integration | chưa chạy | — |
| check-r13-simple | chưa chạy | — |
| check-r17-ui | chưa chạy | — |
| check-r17b-ux lần 1 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17b-ux lần 2 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17b-ux lần 3 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17c-defaults | chưa chạy | — |
| check-r17d-ux | 25/25, 0 console error, 1 request failure được script bỏ qua | 0 |
| check-r18b-workflow | chưa chạy | — |
| check-r18-multitrack | chưa chạy | — |
| check-r18-multitrack ARRANGER_TEST_PERSONAL=1 | chưa chạy | — |
| check-r20b-storage | chưa chạy | — |
| check-r20b-studio | chưa chạy | — |
| check-r20m-harmony before | chưa chạy | — |
| check-r20m-harmony after | chưa chạy | — |
| check-r20m1-long before | chưa chạy | — |
| check-r20m1-long after | chưa chạy | — |
| check-r16-ai | chưa chạy | — |
| check-r16d-editor | chưa chạy | — |
| check-r16e-lab-editor | chưa chạy | — |
| check-r16f-midi-editor | chưa chạy | — |
| check-style-manager | chưa chạy | — |
| check-config-restore | chưa chạy | — |
| check-r06-workflow | chưa chạy | — |
| check-r06b-admin | chưa chạy | — |
| check-style-server | chưa chạy | — |
| check-style-recovery | chưa chạy | — |
| check-style-isolation | chưa chạy | — |
| check-audition-lab | chưa chạy | — |
| check-core-sound | chưa chạy | — |
| live24 tương đương ngoài Git | chưa chạy | — |
| render-r05a-mix | chưa chạy | — |
| check-r05a-mix | chưa chạy | — |
| check-r20n-ui | chưa chạy | — |

## C · Không phát hành

Dừng tại A6. Không thực hiện bước 12–15, không yêu cầu backup mới, không thao tác D1/R2 staging, không push Sites, không rollback. V25 8613b7b là mốc từ biên bản trước, chưa kiểm live lại. Không thay đổi main hoặc production, không xác nhận lại phiên bản từ xa. Giữ nguyên PROJECT_STATUS.md vì chưa có V26.

---

# Lượt 2 · R20N + R20N1 · BLOCKED trước V26

Kiểm độc lập lại từ đầu trên 1d71250eaed8f112e2a6a4a67e503f227ac257a6. Đọc đặc tả R20N, hai Audit R20N/N1 và biên bản lượt 1. Không thay mã ứng dụng hoặc test.

## A1 · Lỗi ứng dụng loại (a) tại ngưỡng 1280 px

**Tái hiện** trên Chromium 156, Studio, viewport 1280×800. Import QA-tail 1.035 ô ở 95 BPM từ bản xuất V24 đã dùng ở V25. Chỉ thay tham chiếu styleId và contentHash trên bản sao để khớp Fixture Pop Two R17D cùng revision trong D1 cục bộ. Đưa thanh vị trí tới đầu và cuối bằng Home và End, kiểm EN và VI. Không chèn dữ liệu vào DOM.

**Kết quả** ở cả hai đầu bài, khung phải kết thúc tại x=1270. Vùng dành cho chat bắt đầu tại 1280 − 16 − 56 = 1208 theo client/src/modules/arranger-studio/tools/check-r20m-harmony.mjs:323–329. Cụm vượt giới hạn này 62 px. Nút Export EN x=1228–1260, VI x=1229–1261, cùng y=758–790. Tâm nút VI (1245,774) nằm cách tâm chat quy ước (1236,756) khoảng 20 px, dưới bán kính 28 px. Đây là vi phạm vùng tránh chat theo kích thước dự án sử dụng. Testbed không gắn widget Sites, chưa thử click trên Sites thật.

| Viewport | Mép phải EN / VI | Giới hạn | Kết quả vùng tránh |
|---|---:|---:|---|
| 1920×1080 | 1666 / 1664 | 1848 | đạt |
| 1440×900 | 1360 / 1358 | 1368 | đạt |
| 1280×800 | 1270 / 1270 | 1208 | FAIL |
| 1024×768 | 971 / 969 | 1024 | đạt |
| 667×375 | 661 / 661 | 667 | đạt |

**Vị trí và hướng sửa** trong client/src/modules/arranger-studio/studio/studio.css:964–967, 1110–1117, 1122–1134, 1163. Từ 1280 px các ô quay về chiều rộng desktop, khoảng cách 12 px chưa đủ để giữ trống hai biên. Với cụm căn giữa ở 1280 px, chiều rộng tối đa là 1136 px. Đề xuất dùng biến thể hẹp giữ Position đầy đủ cho tới khi đủ chỗ cho desktop. Kiểm cả hai phía breakpoint, phím Xuất, EN/VI và giới hạn width − 72. Ma trận tools/check-r20n1-transport.mjs:221 nhảy từ 1024 lên 1440, bỏ qua 1280.

**Đối chứng lỗi cũ** tại 667×375 VI, ô 1035 phách 4, Dbmaj7, 43:34. Time x=264–322, khung giữa bắt đầu 334, Xuất x=627–659. Lỗi lượt 1 đã hết. Tọa độ ba khung, Meter, Chord, Position, Time và Xuất giống nhau giữa đầu và cuối ở cả 10 tổ hợp. Chưa đo mọi phách trung gian. Bản thử 60 BPM với C13(#11)/Bb trong JSON bị từ chối với cảnh báo hợp âm chưa hỗ trợ hoặc sai cú pháp. Chưa kết luận về Quick Entry, Time ≥1 giờ hay hợp âm dài. Không tính các ảnh của bản thử này là đạt.

Ảnh ngoài Git trong R20N1.zip, SHA-256 bea42c14e9b0a611a22137594ff514cbf49450c4ea2b9c5198883b340d0af683. 20 ảnh cắt vùng Transport tail{Home,End}{en,vi}{1920,1440,1280,1024,667}.webp và geometry.json. Tọa độ [trái, phải, trên, chiều cao] theo CSS px. Ảnh gốc cắt riêng R20N1-1280.png và R20N1-667.png.

## A2–10 · Dừng tại A1

| Mục | Trạng thái lượt 2 |
|---|---|
| 2 Hai hàng công cụ | Chưa kiểm độc lập |
| 3 Quantize | Chưa kiểm |
| 4 Snap, lưới, G | Chưa kiểm |
| 5 View | Chưa kiểm |
| 6 Tên Style | Chưa kiểm |
| 7 Meter | Ảnh A1 có 4/4, chưa kiểm khóa và nhịp khác |
| 8 Admin | Chưa kiểm |
| 9 Guide | Chưa đối chiếu |
| 10 Phím, thu âm, Mixer, Personal, 8 Project | Đã chuẩn bị 8 bộ, chỉ mở QA-tail, chưa so MIDI |

## B · Kết quả mới, không retry

Đã kiểm SHA-256 2.442 sample theo bốn manifest. Miniflare 3.20250718.3, Node và Chromium old-space 1024 MiB. Build Sites trước. Khi phát hiện lỗi, dừng hàng chờ kiểm thử, không dùng kết quả lượt 1.

| Bài | Kết quả | Exit |
|---|---|---:|
| pnpm build:sites | đạt | 0 |
| pnpm test:sites | 5/5 | 0 |
| pnpm exec tsc --noEmit | đạt | 0 |
| Vitest Module 5, một worker, timeout 30 s | Log cuối 735 đạt, 3 bỏ qua. Shell điều phối bị dừng (143) trước khi ghi exit riêng, không xác nhận exit 0 | — |
| Vitest full | chưa chạy | — |
| Chromium độc lập geometry | 20 ảnh QA-tail hoàn chỉnh, dừng khi thử bản 60 BPM. Lỗi vùng tránh xác định từ tọa độ | 1 |
| python3 -B test_compound_meter_fixture.py | đạt | 0 |
| python3 -B test_core_sound_lab_fixture.py | đạt | 0 |
| python3 -B test_sff_lab_source.py | đạt | 0 |
| python3 -B test_style_pipeline.py | đạt | 0 |
| check-r07-studio | chưa chạy | — |
| check-r08-integration | chưa chạy | — |
| check-r13-simple | chưa chạy | — |
| check-r17-ui | chưa chạy | — |
| check-r17b-ux lần 1 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17b-ux lần 2 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17b-ux lần 3 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17c-defaults | chưa chạy | — |
| check-r17d-ux | chưa chạy | — |
| check-r18b-workflow | chưa chạy | — |
| check-r18-multitrack | chưa chạy | — |
| check-r18-multitrack ARRANGER_TEST_PERSONAL=1 | chưa chạy | — |
| check-r20b-storage | chưa chạy | — |
| check-r20b-studio | chưa chạy | — |
| check-r20m-harmony before | chưa chạy | — |
| check-r20m-harmony after | chưa chạy | — |
| check-r20m1-long before | chưa chạy | — |
| check-r20m1-long after | chưa chạy | — |
| check-r16-ai | chưa chạy | — |
| check-r16d-editor | chưa chạy | — |
| check-r16e-lab-editor | chưa chạy | — |
| check-r16f-midi-editor | chưa chạy | — |
| check-style-manager | chưa chạy | — |
| check-config-restore | chưa chạy | — |
| check-r06-workflow | chưa chạy | — |
| check-r06b-admin | chưa chạy | — |
| check-style-server | chưa chạy | — |
| check-style-recovery | chưa chạy | — |
| check-style-isolation | chưa chạy | — |
| check-audition-lab | chưa chạy | — |
| check-core-sound | chưa chạy | — |
| live24 tương đương ngoài Git | chưa chạy | — |
| render-r05a-mix | chưa chạy | — |
| check-r05a-mix | chưa chạy | — |
| check-r20n-ui | chưa chạy | — |
| check-r20n1-transport | chưa chạy | — |

## C · Chưa phát hành

Dừng do A1. Không thực hiện bước 13–16, không lấy backup hoặc truy cập D1 staging, không deploy, không rollback, không sửa main hay production. V25 8613b7b là tham chiếu bàn giao, chưa xác minh lại live. Chưa ghi PROJECT_STATUS vì Sites chưa trả V26.

---

# Lượt 3 · R20N + R20N1 · BLOCKED tại A3

Tiếp tục trên đúng 1d71250eaed8f112e2a6a4a67e503f227ac257a6. Không sửa ứng dụng hay test. Reviewer đã hủy lý do chặn ở 19971b2. Vấn đề mới nằm ở Quantize MIDI.

## A1 · Đạt theo quyết định mới

Bỏ điều kiện né widget chat Sites ở mọi độ rộng. Chỉ xét các ô ứng dụng không bị che, cắt, chồng, không vượt màn hình, một hàng và cụm căn giữa. Không thay assertion trong check-r20m-harmony. Giữ số đo QA-tail lượt 2, EN và VI tại 1280×800 từ x=10 đến 1270, tâm 640, nút Xuất x=1228–1260 và 1229–1261. Hình học ổn định ở đầu và cuối. Ảnh tail{Home,End}{en,vi}1280.webp trong R20N1.zip. Không nâng ca thử riêng trên một giờ của lượt 2 thành PASS.

## A3 · FAIL loại (a) · Nốt đầu vẫn lệch lưới sau Quantize 100%

1. Studio EN, import bản xuất oldQA-e.tkarranger.json của V24 từ bộ đối chứng V25, có MIDI giả lập và audio. Trên bản sao chỉ cập nhật styleId và contentHash trỏ tới cùng tên và revision của Fixture Pop Two R17D ở D1 cục bộ. Không tạo nốt bằng mã. Mở bản thu có clip MIDI bắt đầu tick 987, ba nốt tại tick tương đối 0, 441, 858.
2. Giữ Snap bật, Grid clip 1/4, Quantize 1/16 và 100%. Chọn clip MIDI, bấm Quantize, bấm Save, chờ Saved. Đọc clips trong Project đã lưu trên trình duyệt. Tính tick tuyệt đối bằng startTick của clip cộng startTick của nốt.
3. PPQ 960, bước 1/16 bằng 240 tick. Tick tuyệt đối trước là 987, 1428, 1845. Kỳ vọng gần nhất 960, 1440, 1920. Thực tế **987**, 1440, 1920. Nốt đầu vẫn muộn 27 tick, không nằm trên bất kỳ điểm lưới 1/16 nào. Cả ba trường độ giữ nguyên 367, 366, 379. Nốt thứ hai về 1440 chứng minh dùng lưới riêng thay vì lưới clip 1/4.

Trong client/src/modules/arranger-studio/, model.ts:3 và studio/editing.ts:26–45 xác định PPQ và phép làm tròn. Tại dòng 39–44, 960 − 987 = −27 bị Math.max(0, …) chặn về 0. studio/RecordingEditor.tsx:368–377 thay nốt nhưng giữ đầu clip tại 987. Quy tắc này có từ trước R20N (editing.ts ở c82afd9), vi phạm tiêu chí A3 và mô tả trong studio/i18n-guide.ts:16–17. tools/check-r20n-ui.mjs:196–199,391–395 dùng clip bắt đầu tick 0 nên bỏ sót biên này.

Đề xuất tính các đích tuyệt đối trước. Khi nốt cần lùi qua mép trái, mở rộng đầu clip tới đích sớm nhất, quy đổi lại tick tương đối của các nốt để giữ vị trí tuyệt đối nốt không chọn, độ dài nốt, velocity và mép phải. Kiểm thêm Undo/Redo, Save và MIDI export với clip bắt đầu 987, chọn cả clip và từng nốt, mức 0/50/100%. Chưa áp dụng sửa đổi.

## A2–10 · Kết quả tại điểm dừng

Bằng chứng ngoài Git R20N1-round3.zip, SHA-256 32132adc66a98778c7de3fb0155f0c350ec0304d1ae3d316195c3e39302d9750. Ảnh EN/VI theo chiều rộng 1920, 1440, 1024, 667 tương ứng chiều cao 1080, 900, 768, 375. Ảnh Quantize riêng ở EN 1440. Không đưa bản thu hoặc dữ liệu cá nhân vào Git.

| Mục | Kết quả |
|---|---|
| 2 | Ảnh {en,vi}{width}.webp và meter{en,vi}{width}.webp. Có nhóm Clip, Snap/Grid, Quantize, Undo/Redo, Zoom/Fit/Inspector và hàng thêm MIDI/Audio, Sections. Chưa xác nhận hết tương tác. |
| 3 | quant-before.webp, quant-after.webp, quant.log. Không chọn gì và chỉ Audio đều khóa 3 ô, opacity 0,5. Chọn clip có nốt mở cả 3, opacity 1. Sai tick đầu sau lưu. Chưa kiểm clip rỗng, chọn nốt riêng, tooltip, thu mới và các tổ hợp còn lại. |
| 4 | Xác nhận lưới Quantize độc lập cho nốt thứ hai. Chưa kiểm kéo, vẽ 1/8 và G. |
| 5 | Không thấy hàng tab trên ảnh. Chưa thao tác View. |
| 6 | QA-e với tên thử 40 ký tự FUNK POP ROCK - MODERN DANCE MIX VOL. 02. Bấm nút mở được hộp Load Style. Chưa kiểm mắt toàn bộ tên ở mọi cỡ. |
| 7 | Meter 4/4 trên QA-e, 3/4 trên Fixture Waltz R07 ở 8 tổ hợp, meter.log. TransportBar.tsx:108 dùng output. |
| 8 | Chưa kiểm Admin. |
| 9 | Đã đọc hướng dẫn Quantize EN/VI. Chưa kiểm đủ hướng dẫn và ảnh. |
| 10 | Tám Project qua import file đạt bảng bên dưới, có waveform QA-e. Chưa chạy lại thu mới, phím, Mixer hai chế độ và Personal. |

| Project | Số khối Chord Track khớp startUnit, endUnit, bar, beat, chữ hiển thị | MIDI so từng byte với V24 |
|---|---:|---|
| QA-a | 13 | giống |
| QA-b | 23 | giống |
| QA-c | 13 | giống |
| QA-d | 13 | giống |
| QA-e | 13 | giống trước khi thử sửa |
| QA-g | 16 | giống |
| QA-long | 1034 | giống |
| QA-tail | 1035 | giống |

Xem projects.log và midi-sha256.txt. Chỉ đối chiếu dữ liệu xuất trước khi chỉnh, không suy ra Quantize đạt.

## B · Exit code lượt 3

Giữ kết quả thiết lập, build, tsc, Python và smoke cùng SHA ở lượt 2 theo yêu cầu tiếp tục. Vitest Module 5 chạy lại một worker timeout 30 giây. Exit của các script độc lập cho biết đã thu xong dữ liệu, kết luận A3 dựa trên tick sau Save. Dấu — là chưa chạy do lệnh dừng, không tính PASS.

| Bài | Kết quả | Exit |
|---|---|---:|
| Vitest Module 5 | 735 đạt, 3 skip | 0 |
| Vitest toàn bộ | ngắt chủ động khi xác nhận lỗi A3, chưa có kết luận | 143 |
| Chromium projects | 8/8 | 0 |
| Chromium layout | chụp 8 tổ hợp, mở Load Style | 0 |
| Chromium meter | 8/8 Waltz | 0 |
| Chromium quant | thu số liệu thành công, chức năng FAIL | 0 |
| pnpm build:sites | đạt | 0 |
| pnpm test:sites | 5/5 | 0 |
| pnpm exec tsc --noEmit | đạt | 0 |
| python3 -B test_compound_meter_fixture.py | đạt | 0 |
| python3 -B test_core_sound_lab_fixture.py | đạt | 0 |
| python3 -B test_sff_lab_source.py | đạt | 0 |
| python3 -B test_style_pipeline.py | đạt | 0 |
| check-r07-studio | chưa chạy | — |
| check-r08-integration | chưa chạy | — |
| check-r13-simple | chưa chạy | — |
| check-r17-ui | chưa chạy | — |
| check-r17b-ux lần 1 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17b-ux lần 2 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17b-ux lần 3 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17c-defaults | chưa chạy | — |
| check-r17d-ux | 25/25, 0 console error, 1 request failure được script bỏ qua | 0 |
| check-r18b-workflow | chưa chạy | — |
| check-r18-multitrack | chưa chạy | — |
| check-r18-multitrack ARRANGER_TEST_PERSONAL=1 | chưa chạy | — |
| check-r20b-storage | chưa chạy | — |
| check-r20b-studio | chưa chạy | — |
| check-r20m-harmony before | chưa chạy | — |
| check-r20m-harmony after | chưa chạy | — |
| check-r20m1-long before | chưa chạy | — |
| check-r20m1-long after | chưa chạy | — |
| check-r16-ai | chưa chạy | — |
| check-r16d-editor | chưa chạy | — |
| check-r16e-lab-editor | chưa chạy | — |
| check-r16f-midi-editor | chưa chạy | — |
| check-style-manager | chưa chạy | — |
| check-config-restore | chưa chạy | — |
| check-r06-workflow | chưa chạy | — |
| check-r06b-admin | chưa chạy | — |
| check-style-server | chưa chạy | — |
| check-style-recovery | chưa chạy | — |
| check-style-isolation | chưa chạy | — |
| check-audition-lab | chưa chạy | — |
| check-core-sound | chưa chạy | — |
| live24 tương đương ngoài Git | chưa chạy | — |
| render-r05a-mix | chưa chạy | — |
| check-r05a-mix | chưa chạy | — |
| check-r20n-ui | chưa chạy | — |
| pnpm build:sites | đạt | 0 |
| pnpm test:sites | 5/5 | 0 |
| pnpm exec tsc --noEmit | đạt | 0 |
| python3 -B test_compound_meter_fixture.py | đạt | 0 |
| python3 -B test_core_sound_lab_fixture.py | đạt | 0 |
| python3 -B test_sff_lab_source.py | đạt | 0 |
| python3 -B test_style_pipeline.py | đạt | 0 |
| check-r07-studio | chưa chạy | — |
| check-r08-integration | chưa chạy | — |
| check-r13-simple | chưa chạy | — |
| check-r17-ui | chưa chạy | — |
| check-r17b-ux lần 1 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17b-ux lần 2 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17b-ux lần 3 | chưa chạy, Draft hidden from the Member chưa kiểm | — |
| check-r17c-defaults | chưa chạy | — |
| check-r17d-ux | chưa chạy | — |
| check-r18b-workflow | chưa chạy | — |
| check-r18-multitrack | chưa chạy | — |
| check-r18-multitrack ARRANGER_TEST_PERSONAL=1 | chưa chạy | — |
| check-r20b-storage | chưa chạy | — |
| check-r20b-studio | chưa chạy | — |
| check-r20m-harmony before | chưa chạy | — |
| check-r20m-harmony after | chưa chạy | — |
| check-r20m1-long before | chưa chạy | — |
| check-r20m1-long after | chưa chạy | — |
| check-r16-ai | chưa chạy | — |
| check-r16d-editor | chưa chạy | — |
| check-r16e-lab-editor | chưa chạy | — |
| check-r16f-midi-editor | chưa chạy | — |
| check-style-manager | chưa chạy | — |
| check-config-restore | chưa chạy | — |
| check-r06-workflow | chưa chạy | — |
| check-r06b-admin | chưa chạy | — |
| check-style-server | chưa chạy | — |
| check-style-recovery | chưa chạy | — |
| check-style-isolation | chưa chạy | — |
| check-audition-lab | chưa chạy | — |
| check-core-sound | chưa chạy | — |
| live24 tương đương ngoài Git | chưa chạy | — |
| render-r05a-mix | chưa chạy | — |
| check-r05a-mix | chưa chạy | — |
| check-r20n-ui | chưa chạy | — |
| check-r20n1-transport | chưa chạy | — |

## C · Chưa phát hành

Dừng do A3, chưa qua bước 13–16. Không yêu cầu backup mới, không truy cập D1 staging, không push Sites, không rollback. V25 8613b7b theo bàn giao, chưa kiểm live lại. Không tác động production hoặc main. Không ghi PROJECT_STATUS khi Sites chưa xác nhận V26.

---

# Lượt 4 · R20N2 · A3 đạt, V26 chưa phát hành

Nguồn cố định 47a3a487c5099a93bace30377c78dd9da11faad1. Đọc Audit R20N2 và mục 10 đặc tả. Không sửa mã ứng dụng hay test. Chạy lại build Sites trước, 2.442 sample khớp SHA-256, Miniflare 3.20250718.3, Node và Chromium old-space 1024 MiB. Chromium tuần tự, mỗi lần hồi quy một port riêng. Kiểm trên testbed cục bộ với D1 thử. Không sử dụng kết quả lượt trước thay thế.

## A · Kiểm độc lập

**A3 đạt trên bản thu oldQA-e.** Import lại JSON của V24, chỉ thay styleId và contentHash của lần nạp cùng Style thử. Clip bắt đầu 987, nốt tương đối 0/441/858. Không dựng lại nốt. Lưới Clip 1/4, Quantize 1/16, 960 PPQ. Mỗi ca lưu sau Quantize, một Undo, một Redo rồi tải MIDI toàn bài. Đọc Project từ localStorage và cộng delta tick của track MIDI 1 trong file bằng mido 1.3.3 độc lập.

| Chọn | % | Đầu clip sau lưu và Redo | Tick tuyệt đối trong Project | Note On MIDI |
|---|---:|---:|---|---|
| Cả clip | 100 | 960 | 960 / 1440 / 1920 | 960 / 1440 / 1920 |
| Chỉ nốt đầu | 100 | 960 | 960 / 1428 / 1845 | 960 / 1428 / 1845 |
| Cả clip | 50 | 973 | 973,5 / 1434 / 1882,5 | 974 / 1434 / 1883 |
| Chỉ nốt đầu | 50 | 973 | 973,5 / 1428 / 1845 | 974 / 1428 / 1845 |

Undo ở cả bốn ca trả đầu clip về 987, nốt về 987/1428/1845. Trường độ 367/366/379 và velocity 96 giữ nguyên. MIDI giữ cao độ 62/66/69, làm tròn tới tick nguyên. Không chọn và chỉ Audio đều khóa cả ba điều khiển, chọn MIDI có nốt mở. Clip vẽ rỗng đã kiểm nút Quantize bị khóa, không đo riêng opacity từng ô ở ca đó.

| Mục | Kết quả và bằng chứng |
|---|---|
| A1 | QA-tail tới 1035 phách 4, 43:34. EN/VI tại 1440 và 667 cùng hai cỡ còn lại. 667 hiện 1035 · 4, Time không chồng Play. Ma trận DOM riêng 36 tổ hợp đạt. Không áp dụng vùng chat. longvi667-bar, longen1440-bar. Xem B về phép đo khung. |
| A2 | Thứ tự nhóm Clip, Snap/Grid, Quantize, Undo/Redo, Zoom/Fit/Inspector đúng. Hàng dưới chỉ thêm MIDI/Audio và Sections. vi667, en1440. |
| A4 | Phím G tắt rồi bật Snap. Grid 1/8, vẽ clip tại 8160 rồi kéo sang 9120, đều chia hết cho 480. Quantize giữ 1/16. draw, extra2.log. |
| A5 | View chuyển hai chiều, không còn hàng tab, kiểm menu EN/VI. viewen, viewvi. |
| A6 | Nút tên mở Load Style. Kiểm tên 40 ký tự và hai dòng bằng check-r20n-ui, after-arranger-track-40chars. |
| A7 | 4/4 Pop và 3/4 Waltz, Meter chỉ đọc. metervi667, meteren1440. |
| A8 | check-r20n-ui kiểm không còn title gốc trên các tab Admin. Không tuyên bố đã rà thủ công mọi nút trong mọi trạng thái. |
| A9 | Mở Guide hai ngôn ngữ, kiểm modes, transport, recording-edits, tracks, record. Mô tả Position gọn, hai hàng, View, Quantize và Count-in phù hợp. Ảnh modes, tracks, record tải được. entransport, vimodes, virecording-edits. |
| A10 | Space/Shift+Space, Mixer, thu MIDI và micro giả lập, lưu/mở Personal qua các bài bên dưới. Không thử phần cứng. So JSON cũ a/b/c/d/e/g/long/tail với dữ liệu gốc, lần lượt 13/23/13/13/13/16/1034/1035 khối trùng vị trí và tên, cả 8 MIDI giống từng byte. projects.log, midi.txt. |

Bằng chứng ngoài Git R20N2-verify.zip (SHA-256 48c900061192bbb90d7d7a7a7304b412a7ec2dff3af5c5c0d40f8760966237e2), ảnh clip100, clip50, roll100, roll50, log từng ca và ticks.log.

## B · Kết quả thực thi

Bảng ghi exit code thực. Dấu — là không retry. Vitest một worker, testTimeout 30000. Mỗi test Chromium dùng tên script check-*.mjs trong client/src/modules/arranger-studio/tools. Before dùng checkout riêng 20d6244 để tạo đối chứng, after dùng 47a3a48.

| Bài | Exit đầu | Retry | Chi tiết |
|---|---:|---|---|
| pnpm build:sites | 0 | — | R20N2 |
| pnpm test:sites | 0 | — | 5/5 |
| pnpm exec tsc --noEmit | 0 | — | đạt |
| Vitest Module 5 | 0 | — | 745 đạt, 3 skip |
| Vitest full | 0 | — | 2342 đạt, 3 skip, không có lỗi Piano Academy |
| python3 -B test_compound_meter_fixture.py | 0 | — | đạt |
| python3 -B test_core_sound_lab_fixture.py | 0 | — | đạt |
| python3 -B test_sff_lab_source.py | 0 | — | đạt |
| python3 -B test_style_pipeline.py | 0 | — | đạt |
| Chromium ngoài Git q | 1 | 0/0/0/0 | (b) đọc theo tên QA-e trùng giữa các lần import. Tách profile clip100, roll100, clip50, roll50 để đối chiếu độc lập |
| Chromium long | 0 | — | QA-tail |
| Chromium layout | 0 | — | hai hàng và tên Style |
| Chromium meter | 0 | — | 8 tổ hợp |
| Chromium projects | 0 | — | 8/8 |
| Chromium extras | 1 | 0 | Guide vẫn mở sau Esc khi đổi ngôn ngữ, lần sau dùng nút đóng. Chưa xác nhận nguyên nhân Esc |
| check-r20n1-transport | 0 | — | 2 checks, 36 tổ hợp |
| check-r17d-ux | 0 | — | 25 |
| check-r20n-ui | 0 | — | 12 gồm R20N2 |
| check-r17-ui | 0 | — | 14 |
| check-r07-studio | 0 | — | 30 |
| check-r17b-ux 1 | 0 | — | 14, Draft hidden from the Member đạt |
| check-r17b-ux 2 | 0 | — | 14, Draft hidden from the Member đạt |
| check-r17b-ux 3 | 0 | — | 14, Draft hidden from the Member đạt |
| check-r08-integration | 0 | — | 10 |
| check-r13-simple | 0 | — | 17 |
| check-r17c-defaults | 0 | — | 9 |
| check-r18b-workflow | 0 | — | 22 |
| check-r16-ai | 0 | — | 10 |
| check-r18-multitrack | 0 | — | 38 |
| check-r18-multitrack ARRANGER_TEST_PERSONAL=1 | 0 | — | 39 |
| check-r20b-storage | 0 | — | 5 |
| check-r20b-studio | 0 | — | 7 |
| check-r06b-admin | 1 | 1 rồi 0 | 27 ở lần 3 |
| Chromium probe ngoài Git | 0 | — | quan sát DOM Admin |
| check-config-restore | 0 | — | 12 |
| check-style-manager | 0 | — | 32 |
| check-core-sound | 0 | — | render 130 |
| check-audition-lab | 0 | — | 7 |
| check-style-isolation | 0 | — | đạt |
| live24 tương đương ngoài Git | 0 | — | 130 nút Nghe tạo nguồn có buffer, không đánh giá âm sắc |
| check-style-server | 0 | — | 23 |
| check-style-recovery | 0 | — | 14 |
| check-r06-workflow | 0 | — | 26 |
| check-r16d-editor | 0 | — | 12 |
| check-r16e-lab-editor | 0 | — | 11 |
| check-r16f-midi-editor | 0 | — | 29 |
| render-r05a-mix | 0 | — | ngoài Git |
| check-r05a-mix | 0 | — | 6 khôi phục, 3 kiểm trang nghe |
| build:sites đối chứng 20d6244 | 0 | — | riêng |
| check-r20m-harmony before | 0 | — | đối chứng |
| check-r20m-harmony after | 1 | 1 | dòng 307 ở 667×375 |
| Chromium border ngoài Git | 0 | — | đo EN/VI |
| check-r20m1-long before | 0 | — | đối chứng |
| check-r20m1-long after | 0 | — | 5, mở lại 1035 ô đúng hợp âm và MIDI |

**Admin (c) timing.** check-r06b-admin.mjs:194–215,551 so phần tử đầu sau 1500 ms. Lần 1 /admin/audit so p đang tải với p đã tải. Probe thấy cả cold và warm chuyển từ admin-feedback padding 16 px sang admin-empty 0 px, cold tại khoảng 1582 và 1600 ms. Lần 2 /admin/modules đang ở cổng kiểm quyền. Lần 3 nguyên test khớp 9 trang × 11 probe × 21 thuộc tính. Nên chờ cùng trạng thái dữ liệu thay vì chờ cố định.

**Còn đỏ (b), chưa chứng minh lỗi hiển thị.** Chạy check-r20m-harmony.mjs before rồi after với R20M_BEFORE trỏ tới before-artifacts.json. Trên Chromium 156 và Playwright Chromium Headless Shell, sau khi mở Section cũ, so 17 khối và 4024 byte MIDI, Save, đổi Simple/Studio và EN/VI, cả hai dừng ở dòng 307. Dòng 189 lấy scrollWidth trừ clientWidth, yêu cầu ≤ 0. 667×375 trả page 0, row 0, frames 1/0/0. Các assertion sau đó chưa chạy hết. Không liên quan điều kiện chat đã bỏ.

Đo bổ sung QA-tail EN và VI cùng 667×375 cho khung trái rộng 316,484375 px, viền 1 px, clientWidth 314, scrollWidth 315. Time kết thúc x=322, khung kết thúc x=322,484375, chữ kết thúc x=305,859375. Ô lấn 0,515625 px vào vùng viền trong, vẫn trong mép ngoài. overflow-x visible, gán scrollLeft=10 đọc lại 0. Không thấy cắt chữ, cuộn hay chồng ô. R20N2-667.webp và R20N2-667.txt ngoài Git. Đề xuất reviewer quyết định kiểm biên thực bằng DOMRect và khả năng cuộn hoặc dành thêm 1 px bên trong khung. Không tự sửa test, không tính PASS.

## C · Chưa phát hành

Chưa đạt cổng B. Chưa thực hiện diff phát hành, backup mới, snapshot, push Sites, kiểm live hay rollback. Không chạm D1/R2 staging, main hoặc production. Chưa có xác nhận Sites V26 nên chưa ghi dòng phát hành vào PROJECT_STATUS.md. Cần xử lý bài đỏ và có Factory JSON tải mới trước bước phát hành.

# Lượt 5 · R20N2 · Đã phát hành staging V26

## A và B · Đối chứng phép đo

Ứng dụng 47a3a48. Commit 724d64d64b0fa42ca48a7cfd5ae3192ac0d363b4 chỉ thay bốn file tools/. Nguồn quyết định “reviewer 22/12: đo tràn chữ bằng bề rộng chữ thật”. Lượt này chạy lại ba bài bị ảnh hưởng. Các kiểm tra khác xem bảng lượt 4.

Dùng Range.getBoundingClientRect() cho chữ, đo bản sao cùng kiểu chữ với giá trị native và nhãn compact do CSS sinh. So với chiều rộng thực trừ border và padding hai bên. Log Transport px gồm text, inner, overflow. Chỉ phép đo chữ cho phép dư ≤1 px. Không cho phép ô chồng, ra khỏi khung hay vượt viewport. Giữ kiểm tra cùng hàng, căn giữa và kiểm tra chat 1920/1440.

| Chromium, node tools/check-*.mjs trong Module 5 | Nguồn | Exit | Kết quả |
|---|---|---:|---|
| check-r20m-harmony, after, EN ngắn ban đầu | 3e8ed7b | 0 | Không kích hoạt lỗi VI, bổ sung ca cuối bài |
| check-r20m-harmony, after, thêm VI 667×375 | 3e8ed7b | 1 | Đối chứng âm bắt đúng lỗi |
| check-r20n1-transport | 3e8ed7b | 1 | VI 667×375 codex, Time ra ngoài khung và Export vượt viewport |
| check-r20m-harmony, after, trước khi thêm VI | 47a3a48 | 0 | 11 kiểm tra |
| check-r20m-harmony, after, có VI | 47a3a48 | 0 | 11 kiểm tra, gồm so MIDI cũ |
| check-r20n-ui | 47a3a48 | 0 | 12 kiểm tra |
| check-r20n1-transport | 47a3a48 | 0 | 2 kiểm tra, gồm 36 tổ hợp |

Dùng R20M_BEFORE từ bản before lượt 4. Phép thử bố cục bổ sung đặt các nhãn oldQA-tail vào DOM như R20N1 (ô 1035, phách 4, Dbmaj7, 43:34). Đây là kiểm tra nhãn, không phải nhập lại project thật. Trích log Chromium theo CSS px:

    3e8ed7b VI 667×375 timeRight=350.546875 middleLeft=341.390625 exportRight=670.125 viewport=667
    AssertionError: now-time outside frame, transport-export outside viewport
    47a3a48 VI 667×375 timeRight=322 middleLeft=334.484375 exportRight=659.359375 viewport=667
    now-time text=25.734375 inner=52 overflow=-26.265625 errors=[]

Bản cũ chồng khung giữa 9,15625 px. Bản mới còn khoảng trống 12,484375 px. Không sửa mã ứng dụng.

## C · Sao lưu, phát hành và kiểm live

- git diff f41d9f3 724d64d rỗng cho worker, db, drizzle, style-library/server và style-library/api.ts. Không migration. Cây client Sites trùng nguồn. Tại repo staging pnpm build:sites, pnpm test:sites (5/5), pnpm exec tsc --noEmit đều exit 0.
- Factory v1 xuất 2026-12-21T20:16:56.837Z, SHA-256 445f52a79006112fa3d27829f93d8c70cdcad78fbb9f680cc518a0e58c834d31. Digest d04041ce48e49d4eebb925ca3c6c83ebab63a89c693f3c8e930b8ffd5e5677d5. restoreBackup trên SQLite trống đã migrate kiểm hash revision, 0 lỗi. SQL khớp 23/23 ID audit, đúng một dòng ngoài backup là backup.export success, Admin chủ dự án, occurred_at=1797884216837 trùng exportedAt. Audit được ghi sau khi tạo file.
- Snapshot riêng ngoài Git và thư mục chia sẻ gồm 12 bảng và dòng audit thừa. SHA-256 44e5968eebc904d92753d3305ea85c12b05fc7fa899177f9e827475281280f18.
- Sites staging fast-forward 8613b7b → b24b12d71b4545aa85f2b356a8d9fc049c588d71. Sites xác nhận V26, deployment appgdep_6b298b3b6008819194e502444036320f succeeded. Không force push, rollback hay thay R2.
- [Arranger Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio), /api/styles/personal và /api/styles/submissions đều 401 với khách. Đọc bằng quyền Sites hiện có trả 200, index-CoPA8nwx.js trỏ ArrangerStudioPage-e7P5CxLJ.js, SHA-256 aba73b1b0d4600c4a69bb88773fcfe983a5b5f4ac47706a2e0369af14f168858. Có Meter và Nhịp, không còn work-tabs, mode-global, mode-section.
- Hai lần chụp D1 trước và ngay sau deploy trùng 18 số dòng. admin_audit 1, data_updates 1, leaderboard_cache 1, member_profiles 2, practice_sessions 0, scored_sessions 0, style_audit 24, style_catalog_meta 1, style_categories 9, style_guard 0, style_limits 0, style_personal 6, style_revisions 6, style_sound_refs 33, style_stars 0, style_submissions 1, style_versions 8, styles 4.
- Khớp mọi dòng và cột style_personal, style_limits, style_stars, style_submissions và id, rev, origin_id, origin_rev, category, summary, created từng style_versions. SHA-256 kết quả chuẩn hóa 5810f62273523bc6c03f2d42786160331bd8bb4e7a55c097b2d83fc6240aef09.
- File bổ sung xuất sau đối chiếu lúc 20:33:06.364Z khôi phục thử 0 lỗi. Năm bảng nội dung Factory y nguyên, audit trong file 24. D1 sau lần tải thêm có 25 dòng audit, xác nhận backup.export success của Admin cùng mili giây. Không dùng file này thay backup trước deploy.
- GitHub main và production Sites V42 cùng 8d960db691aee07c9efff226f468ee6bff9ceb9b, không thay đổi.

### Rủi ro đã chấp nhận

Sites cắt dữ liệu dài của 6 style_revisions (có bản Factory) và payload 8 style_versions. Không thể xác nhận hoặc phục hồi trọn payload qua snapshot này. Chủ dự án kiểm tra Personal Styles bằng tài khoản thật. R22/production cần backup đầy đủ D1 và thử restore thành công.
