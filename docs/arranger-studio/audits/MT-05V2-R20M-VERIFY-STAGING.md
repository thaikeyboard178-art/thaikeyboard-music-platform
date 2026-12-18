# R20M · Kiểm chứng độc lập và quyết định phát hành V25

**BLOCKED ở A. Lỗi ứng dụng loại (a). Không triển khai.** Host staging, D1, R2, main và production không bị thao tác trong lượt này. Chưa ghi dòng phát hành PROJECT_STATUS vì chưa có V25 thực tế.

## 0. R20L tab Mixer

Nguồn R20M b0b3647853368177cccb034c2b16c012e9fd24a0. Commit a77b6d433b7f974f279d26bec6415456d07bb94c (R20L test debt) chỉ đổi hai script tools/check-r07-studio.mjs và tools/check-r17-ui.mjs. Cập nhật selector, kiểm tra cột 310 px khi rộng, tab dọc và drawer khi hẹp, giữ kiểm tra độ tương phản, thu gọn, không tràn, Timeline và Editor. Touch 390×844 kiểm màn xoay rồi thao tác ngang. Không đổi timeout. Hai script vẫn cần chạy sau khi gỡ chặn A.

Đợt V24 tôi đã bỏ sót cả hai script khi chọn danh sách hồi quy. Nhật ký ngoài Git lqa/state có d4.log, a1.log, personalFinal.log, last.log và các lượt khác nhưng không có lượt R07 Studio hay R17 UI, không có exit code của hai bài. Báo cáo thiếu bảng từng bài nên đã không lộ khoảng trống này. Các selector open-mixer, .as-right, .as-side và tab riêng điện thoại đã lỗi thời từ R20L. Không dùng kết quả của tác giả thay cho lượt chạy độc lập.

## A. Tái hiện lỗi chặn

1. Chromium trên 20d6244, Studio, dùng Style 4/4 Fixture Pop Two R17D do testbed cục bộ đã xuất bản, 95 BPM. Tạo Project mới QA-long. Giữ Global C | Dm | Em | F. Bật Sections. Nhập riêng qua Quick Entry, theo thứ tự sau Intro một ô.
2. Main A đầu F | G | Am | F, Fill A Bb, Main A thứ hai Em | Am | Dm, Fill B G7, Main B C | Am | F | G7, Outro C. Đặt Main A đầu 64 ô × 16 lần. Tổng 1.035 ô, có 1.034 ô hòa âm. Lưu và xuất JSON, MIDI. Chord Track cũ bắt đầu F, G, Am, F.
3. Mở cùng Project từ localStorage trên a77b6d4. Bấm Play, qua Intro tới ô 2 phách 1. Transport báo F, khối đang phát trên Chord Track ghi C. Dãy hiển thị bắt đầu C, Dm, Em, F. So sánh các bộ (đơn vị đầu, cuối, ô, phách, ký hiệu) cho thấy 777/1.034 khối khác bản cũ. MIDI vẫn giống từng byte, 266.605 byte, SHA-256 ece227d19fee00711ea5f29c2a54659e9a57948a2bbb91300288f24b3444198a. Không có bằng chứng MIDI bị hỏng. Lỗi nằm ở hiển thị và nguồn dữ liệu của trình sửa.
4. Ảnh ngoài Git old-long.png, new-long.png, long-mismatch.png trong R20M-evidence.zip. Tệp oldQA-long.tkarranger.json tham chiếu đúng revision ở DB thử, không mang Style sang DB khác.

### Rà soát đường đọc và ghi trong client/src/modules/arranger-studio/studio

- project.ts dòng 304 tạo global, 598–625 nhận dữ liệu cũ. harmony-upgrade.ts dòng 51–54 lấy cửa sổ theo lượt, 79–82 giữ nguyên Section nếu chu kỳ nhỏ nhất vượt 1.024. ArrangerStudio.tsx dòng 265 nâng cấp lịch sử khi có Style. project.ts dòng 471–490 vẫn biên dịch đúng Section trong trường hợp này.
- chord-lane.ts dòng 28–43 và 63–74 luôn đọc globalProgression. ArrangerStudio.tsx dòng 1175–1177, 1244 và 1637–1638 hiển thị và ghi Quick Entry vào Global dù nhánh phát đang đọc section.progression. Theo mã, chỉnh Global có nguy cơ không đổi âm nhạc đang phát. Chưa thử ghi tiếp sau khi phát hiện lỗi.
- ArrangerStudio.tsx dòng 325 dùng mode làm khóa, 1345 đặt global cho bản luyện, 1530–1533 đọc để hiện thông tin. TimelineEditor.tsx dòng 61 sao chép dữ liệu đoạn. Không thấy lệnh UI chủ động tạo mới mode section trong Studio. harmony-upgrade-fixtures.ts có dữ liệu thử riêng. Việc giữ lại mode cũ có thể xảy ra ngay lúc mở, không cần nút đổi chế độ.
- Đề xuất dùng cùng nguồn hòa âm hiệu lực cho khối, popup, Quick Entry và compiler. Với bài quá dài chưa biểu diễn được, hiển thị theo từng đoạn và ngăn ghi nhầm Global cho đến khi có cách sửa an toàn. Thêm ca vượt giới hạn có đoạn kết phá chu kỳ, so cả vị trí phát, khối hiển thị, sửa rồi Save/mở lại và MIDI. Không sửa mã ứng dụng hoặc test R20M trong lượt này.

### Sáu Project đối chứng trước khi phát hiện lỗi

Dùng UI cũ tạo mới từng Project, không nhập fixture Project R20M. Cùng Style sáu Section ở trên, hai Main A độc lập. Save localStorage, Export Project, Export MIDI all. Đổi build trên cùng origin và profile, mở local rồi nhập file độc lập trước khi Save. So nguyên chuỗi khối cả ô/phách, MIDI bằng Buffer.equals, kiểm tra đóng bằng reload không ghi đè chuỗi localStorage. Thử transpose +1, Undo, Redo, Undo. Save và mở lại. Các bản Section thường đã ghi global, bỏ progression riêng. Mỗi cột kết quả gồm cả MIDI và Chord Track.

| Project | Ca thử | Khối | Byte MIDI | SHA-256 đầu | Local | JSON | Sau Save |
|---|---|---:|---:|---|---|---|---|
| QA-a | Hai Main A khác nhau, Main B riêng | 13 | 3974 | 5b9242be8ea902b0 | Khớp | Khớp | Khớp |
| QA-b | D/F#, G phách 2, A7 phách 4 và các ô hai hợp âm | 23 | 3258 | 672fba74a0ad3270 | Khớp | Khớp | Khớp |
| QA-c | Vòng 6 trên 3 ô, 2 trên 3, 1 trên 4 | 13 | 3152 | 942f9a3fb90207e4 | Khớp | Khớp | Khớp |
| QA-d | Intro, hai Fill, Outro, +1, Loop Song | 13 | 2952 | 775c0e9644acdf69 | Khớp | Khớp | Khớp |
| QA-e | Thu MIDI và micro giả lập | 13 | 4551 | 96869a47f642ec05 | Khớp | Khớp | Khớp |
| QA-g | Global cũ | 16 | 4070 | 81a0a5675328824f | Khớp | Khớp | Khớp |

QA-e giữ nguyên hai track, MIDI 62/66/69, PCM16 44.100 Hz 111.657 frame, waveform. Import cấp ID asset mới, so theo dữ liệu đích của tham chiếu. Không kiểm phần cứng. QA-g local giữ nguyên toàn bộ JSON, nhập bản sao chỉ khác id và updatedAt, Save lại chỉ khác updatedAt. Một lần khởi động lại server cục bộ cho QA-long bị ERR_CONNECTION_REFUSED trước khi testbed sẵn sàng, sau đó kết nối được. Đây là lỗi môi trường (d), tách khỏi sai khác tái hiện trong app.

## B. Trạng thái tại điểm dừng

Chromium 156.0.8078.79, Miniflare 3.20250718.3, old-space 1024 MiB. Đọc bốn manifest, xác minh SHA-256 từng file của 2.442 đường dẫn. pnpm build:sites trên 20d6244 (oldbuild.log) và a77b6d4 (build.log) cùng exit 0 trước mỗi bộ kiểm tra. Kiểm UI độc lập dùng Vite tích hợp và Worker từ build Sites. Chưa chạy tsc, Vitest Module 5, full, Python, test:sites hoặc ma trận kích thước, phím và widget. Dấu — là chưa chạy vì dừng ở A, không có exit code.

| Chromium baseline CLAUDE.md | Exit |
|---|---|
| check-r07-studio | — |
| check-r08-integration | — |
| check-r13-simple | — |
| check-r17-ui | — |
| check-r17b-ux #1 | — |
| check-r17b-ux #2 | — |
| check-r17b-ux #3 | — |
| check-r17c-defaults | — |
| check-r17d-ux | — |
| check-r18b-workflow | — |
| check-r18-multitrack thường | — |
| check-r18-multitrack Personal | — |
| check-r20b-storage | — |
| check-r20b-studio | — |
| check-r16-ai | — |
| check-r16d-editor | — |
| check-r16e-lab-editor | — |
| check-r16f-midi-editor | — |
| check-style-manager | — |
| check-config-restore | — |
| check-r06-workflow | — |
| check-r06b-admin | — |
| check-style-server | — |
| check-style-recovery | — |
| check-style-isolation | — |
| check-audition-lab | — |
| check-core-sound | — |
| check-r05a-mix | — |
| live24 | — |

## C. Không phát hành

Chưa thực hiện bước 8–11, chưa yêu cầu backup mới, chưa truy cập D1 staging hay đẩy mã lên Sites. Không rollback. Cần sửa lỗi loại (a) và xác minh lại trước khi xét phát hành.
