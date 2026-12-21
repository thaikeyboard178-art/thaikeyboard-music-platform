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
