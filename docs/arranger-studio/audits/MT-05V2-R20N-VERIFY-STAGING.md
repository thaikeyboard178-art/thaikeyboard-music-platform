# MT-05V2-R20N · Kiểm chứng độc lập · BLOCKED trước V26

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
