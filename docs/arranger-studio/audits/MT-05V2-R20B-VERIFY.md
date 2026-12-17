# MT-05V2-R20B — Biên bản kiểm chứng độc lập

## Nguồn và môi trường

- GitHub thaikeyboard178-art/thaikeyboard-music-platform, nhánh mt-05v2-arranger-studio. HEAD remote và worktree tách riêng trước kiểm thử cùng là `44bf97568ace4a278776d350a157578ae5dccd37`. Đã đọc CLAUDE.md, đặc tả và Audit R20B. Chỉ báo cáo này được đưa vào Git.
- Linux x86_64, Node 24.22.3, pnpm 10.18.0, TypeScript 5.9.3, Vitest 2.1.9, Vite 7.3.7, Chromium 156.0.8078.79, playwright-core 1.66.0, **Miniflare 3.20250718.3** riêng. Không dùng Miniflare 4 cài sẵn.
- Đối chiếu SHA-256 từng tệp trước khi chạy. 2.442/2.442 khớp, 0 thiếu, 0 sai. Theo provenance của sampled.json 330, synthesized.json 73, expansion.json 1.872, expansion-synth.json 167. Đây là số tệp theo manifest hiện hành sau các đợt bổ sung và thay sample, không phải số tệp theo đợt phát hành. Dùng bộ sample cục bộ và phần R18C, không tải từ staging.
- Log, ảnh, tài nguyên, DB thử và công cụ phụ nằm ngoài Git. Mỗi lượt Chromium chạy tuần tự, cache Vite mới, cổng riêng. Dùng tài khoản giả lập, fixture của dự án, Web MIDI mô phỏng và microphone giả Chromium. Không nghiệm thu phần cứng hoặc phiên đăng nhập thật. Chỉ khởi tạo schema trong DB thử trống qua testbed và CLI theo yêu cầu. Không áp migration vào hệ thống, không deploy, không ghi dữ liệu staging/production.

## Kiểm thử nền

| Hạng mục | Lượt đầu | Retry |
|---|---|---|
| pnpm install --frozen-lockfile | PASS | — |
| tsc --noEmit | PASS | — |
| Vitest Module 5 | 645 PASS, 3 SKIP, 0 FAIL | — |
| Vitest toàn bộ | 2.242 PASS, 3 SKIP, 0 FAIL | — |
| Hai file Piano Academy chạy riêng | 14/14 PASS | — |
| pnpm build:sites | PASS, cảnh báo script config không có type=module và chunk >500 kB | — |
| pnpm test:sites | 5/5 PASS | — |
| CLI full backup, database thử | PASS, fingerprint MATCH | — |

Vitest dùng `run --maxWorkers=1 --minWorkers=1 --testTimeout=30000`, lọc client/src/modules/arranger-studio ở lượt Module 5. Số PASS riêng cao hơn kỳ vọng 641 đúng 4 ca. So với 2d8a833, có thêm r20b-storage.test.ts (10) và r20b-backup.test.ts (4), cộng nền 631 thành 645. Ba SKIP thuộc ai-style-sff.test.ts, r16b-real-style.test.ts và style-coverage-local.test.ts, cần dữ liệu Style ngoài fixture. Bộ full đã bao gồm các test Module 5.

Không tái hiện hai lỗi đã ghi trong Audit. progress-integrity.test.tsx (12) và treble-notes-lesson.test.tsx (2) đều PASS ở lượt full và lượt riêng. Không kết luận rằng lỗi timing đã được sửa.

## Backup vận hành

Dùng TestD1 với SQLite mới, dữ liệu giả lập theo r20b-backup.test.ts. Tạo Factory, publish, tạo và cập nhật Personal Styles, thêm Favorites và gửi duyệt qua handleStyles. Seed trực tiếp profile và hạn mức trong fixture. Chạy `pnpm exec tsx client/src/modules/arranger-studio/tools/style-full-backup.mjs` lần lượt với `export src.sqlite full.json`, `restore dest.sqlite full.json` vào đường dẫn mới và `verify src.sqlite dest.sqlite`.

- Đếm export và restore giống nhau trên 11 bảng. Meta 1, categories 9, styles 2, revisions 2, soundRefs 4, audit 4, personal 4, versions 8, limits 1, stars 4, submissions 2.
- CLI trả về `integrity: Factory OK · Personal OK` và `fingerprint MATCH · integrity OK`. Không dùng JSON Factory của Admin làm bản sao đầy đủ.

## Chromium · kết quả theo script trong tools/

Dấu — là không chạy lại. Chỉ tính PASS khi script kết thúc thành công. Số bước trước lỗi không phải kết quả PASS của cả script. Với cổng n, Vite dùng n, testbed dùng n+1. Storage dùng origin mô phỏng không cần máy chủ, R16F chỉ chạy Lab.

| Script | Cổng | Lượt đầu | Retry |
|---|---:|---|---|
| check-r20b-storage.mjs | nội bộ | PASS 5/5 | — |
| check-r20b-studio.mjs | 4622 | PASS 7/7 | — |
| check-r18-multitrack.mjs | 4624 | Dở dang, Target crashed :384 | PASS 28/28, cổng 4670 |
| check-r18-multitrack.mjs với ARRANGER_TEST_PERSONAL=1 | 4626 | Dở dang, Target crashed :441 | PASS 29/29, cổng 4672 |
| check-r11-mp3.mjs | 4628 | FAIL (b) audio-connect | — |
| check-r10-audio.mjs | 4630 | FAIL (b) audio-unsupported | — |
| check-r12-journey.mjs | 4632 | FAIL (b) midi-connect | — |
| check-r09-midi.mjs | 4634 | FAIL (b) midi-unsupported | — |
| check-r16-ai.mjs | 4636 | PASS 10/10 | — |
| check-r17c-defaults.mjs | 4638 | FAIL (b) Count-in, sau 7 bước | — |
| check-r17d-ux.mjs | 4640 | FAIL (b) add-intro, sau 24 bước | — |
| check-r18b-workflow.mjs | 4642 | PASS 22/22 | — |
| check-r16f-midi-editor.mjs | 4644 | PASS 29/29 | — |

- Storage: IndexedDB v1→v2 giữ bản thu, tách kho theo tài khoản, tab B không dọn bản thu đang được A giữ, bản thu mới được bảo vệ, dựng lại danh sách và hoàn tác khi hết quota.
- Studio: hai tài khoản mô phỏng dùng chung một hồ sơ trình duyệt. Project cũ được liệt kê riêng, chép có chủ động và bản gốc còn nguyên. Sáu sự kiện bị script bỏ qua là lỗi chứng chỉ Google Fonts và favicon 404. Không ghi nhận thiếu sample trong các sự kiện đó.
- R16F vượt bước thêm track với 114 nhạc cụ giai điệu và 16 bộ trống. R18B kiểm tra cả bản luyện tập riêng, routing mixer và WAV.

### Chuyển chế độ và Timeline · loại (b)

1. **check-r17c-defaults.mjs:469–475.** Studio 14 ô, bật Loop song, Count-in 2 rồi chuyển sang Simple. Dòng 79 tự chấp nhận hộp thoại tạo bản luyện tập. Dòng 473 đòi 2, thực tế 1. Dòng 475 còn đòi giữ nguyên cấu trúc Studio trong Simple. Đối chiếu studio/ArrangerStudio.tsx:1316–1336 và Audit R18C dòng 8–9. Đề xuất kiểm tra bản luyện tập riêng có 8 ô, Count-in 1, quay lại Studio mới so với timeline gốc và Count-in 2. Đã qua playback Simple 8→1 không đếm lại và Studio tự dừng sau Outro ô 14. Các bước sau 473 chưa chạy.
2. **check-r17d-ux.mjs:471,790–799.** Chọn Simple và fixture sáu Section, sau đó kéo Intro. Timeout chờ add-intro. Theo studio/ArrangerStudio.tsx:478,1153, Simple chỉ cho Main và Fill. Đề xuất xác nhận cả Intro/Outro vắng mặt ở Simple rồi chuyển Studio để kiểm tra kéo và mở lại sáu Section. Đã qua kiểm tra Header, ngôn ngữ, kéo bằng chuột và cảm ứng, đổi Style cùng và khác số chỉ nhịp. Không tính bước cuối là đạt.

### Multitrack · lượt đầu

- Cả hai lượt đều đã qua xác nhận MIDI và Audio Undo/Redo tại check-edits.mjs:36–43,61–69. Không tái hiện treo tại phím history. Các script dùng 2 track MIDI và 2 track Audio.
- Thường: check-r18-multitrack.mjs:384, `locator.click: Target crashed` khi bấm clip-later (+10 ms). Xếp (d) tạm thời, không có mẫu đếm OOM ngay trước lượt này.
- Personal: đã tải Personal Style trước đổi tên và xóa, đã di chuyển clip và thao tác mixer. Dòng 441 `locator.isVisible: Target crashed` trong bước mở lại. Loại (d). Bộ nhớ cgroup 8.584.900.608 / 8.589.934.592 byte ngay trước sự cố, oom_kill tăng 15→16. Không kết luận nguyên nhân sâu của mức dùng RAM.
- Retry dùng cùng Chromium qua launcher ngoài Git, giới hạn old-space V8 1024 MiB, optimize-for-size, disable-gpu và log Playwright. Không đổi source, timeout, assertion hay đường đi của test.

### Multitrack · kết quả chạy lại

Cả hai kết thúc với mã 0, lần lượt `ALL 28 CHECKS PASSED` và `ALL 29 CHECKS PASSED`. Không treo ở phím tắt history khi bật Personal. Cả hai qua bước Copy Old R17 project, lưu lại theo schema 2 giữ nguyên hợp âm và hai nốt. Các ca từ chối quyền MIDI, microphone và rút bàn phím đang thu đều đạt trong mô phỏng.

Bước 18 xuất WAV mixdown, backing WAV, MP3 và MIDI. MP3 mỗi lượt 824.424 byte, peak WAV lần lượt 0,54 và 0,50. Điều này xác minh xuất MP3 trong luồng R18. Riêng lỗi tải chunk lamejs HTTP 504 của R11 vẫn chưa xác minh được.

### Các script lịch sử R09–R12 · loại (b)

Cả bốn file dưới tools/ đều ghi tại dòng 1–3 rằng R18 đã thay đổi mô hình thu âm. Chạy nguyên bản sau khi đã build Sites, dùng local Worker, D1 thử mới và fixture Pop. Đều timeout 30 giây. Không chạy retry giống hệt cho selector không còn ở màn hình đó. Không kết luận các chức năng thu âm tương ứng bị hỏng.

| Script và dòng | Điểm dừng trong log | Đề xuất cho người bảo trì |
|---|---|---|
| check-r09-midi.mjs:279 | Chờ midi-unsupported sau khi mở Studio ở ca không hỗ trợ Web MIDI | Mở MIDI Settings trước, kiểm tra trạng thái tại studio/Popovers.tsx:120. Kiểm tra Record chung theo Arm thay vì đòi ẩn toàn bộ. |
| check-r10-audio.mjs:324 | Chờ audio-unsupported | Tạo và chọn Audio Track, mở Inspector rồi kiểm tra trạng thái tại studio/TrackInspector.tsx:55. |
| check-r11-mp3.mjs:338 | Chờ audio-connect. Chưa vào bước thu hoặc tải encoder | Thực hiện luồng Audio Track, Inspector (TrackInspector.tsx:56), Arm và Record chung. Giữ phần so MP3 đã giải mã với WAV. Không coi test này xác minh được lỗi 504. |
| check-r12-journey.mjs:433 | Chờ midi-connect sau khi vào từ Home, nạp Style, nhập C–Am–F–G, tempo 90 và transpose −1 | Mở MIDI Settings (Popovers.tsx:121) và chọn từng track cho thu âm. Bỏ giả định mô hình một take. |

R12 đã kiểm tra sự tồn tại của hai chunk Studio và lamejs trong bản build. Đây chưa phải bằng chứng tải xuống thành công. Phần sau điểm lỗi của mỗi script vẫn chưa được xác minh bởi chính script đó.

## Kết luận

- Chromium đạt trọn 5/13 cấu hình ở lượt đầu, 7/13 sau khi chạy lại hai cấu hình R18. Sáu script còn lại thuộc nhóm (b) do kỳ vọng giao diện hoặc quy tắc cũ. Không có bằng chứng quy sáu lỗi này cho khóa tài khoản hay IndexedDB v2.
- Hai lần Chromium crash thuộc nhóm (d) với mức độ chắc chắn nêu trên. Chưa xác nhận lỗi ứng dụng R20B nhóm (a) hoặc lỗi timing nhóm (c). Không suy ra rằng các bước chưa chạy đều đạt.
- Chưa xác minh ba ca Vitest bỏ qua, các bước phía sau sáu điểm dừng, thiết bị thật và dữ liệu dịch vụ thật. Chưa thể xác nhận toàn bộ bộ kiểm thử đạt. Không sửa ứng dụng hoặc script.
