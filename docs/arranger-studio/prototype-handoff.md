# MT-05V2.02 — Bàn giao Functional Prototype

Nhánh `mt-05v2-arranger-studio` tiếp tục từ đặc tả đã duyệt `866b53d1272f334c7284e963d6b12eb36a9aa681`. Mã prototype ở `client/src/modules/arranger-studio/`. Cấu hình Vite riêng dựng trang nghe thử độc lập.

## Sản phẩm nghe thử

- Acoustic Pop 4/4, 84 BPM. Intro 2 ô, pattern Main A và Main B mỗi phần 4 ô, Fill 1 ô, Outro 2 ô. Main B đổi tiết tấu, thêm chuyển động bè bass và mở voicing piano.
- Global Mode tiếp tục vòng hòa âm qua ranh giới section. Section Mode gắn từng vòng với ID instance. Cả hai dùng compiler 960 PPQ, bass theo nốt slash và piano giữ các bậc đặc trưng của hợp âm. Bộ hòa âm xử lý nốt đang ngân khi hợp âm thay đổi và báo ô/phách của ký hiệu không hỗ trợ.
- 10 project JSON, 10 event trace và 10 bản Full Mix cho ca A–E ở hai chế độ. Ba stem thuộc ca C Global. Tất cả WAV là stereo PCM 16-bit, 44,1 kHz, mỗi bản dài 39,443 giây kể cả đuôi nốt. Các stem cộng lại khớp Full Mix với sai số tối đa 2 đơn vị PCM.
- Bản HTML nhúng đủ 29 bản thu và giao diện. Sau khi tải xong, trình phát dùng audio đã nhúng. [Ghi công, revision và checksum](asset-manifest.md)

## Kết quả ngày 09/12/2026

| Hạng mục | Kết quả |
| --- | --- |
| TypeScript, build app, build Sites, build prototype | PASS |
| Regression | 1.630/1.630, gồm 38 test Arranger Studio |
| Sites smoke | 5/5 |
| Hòa âm, cấu trúc, loop mô phỏng | A–E ở cả hai chế độ. Qua 100 vòng tại 84 BPM, sai lệch tích lũy 0 tick, mỗi cặp note-on/off xuất hiện một lần. Kiểm tra toàn bài ở 60, 84 và 132 BPM |
| Ví dụ đổi cấu trúc | Ca D Section ở 132 BPM, tăng 2 bán âm, đảo Main B lên trước Main A, cắt Main B còn 3 ô và kéo Main A thành 5 ô. Tổng 15 ô, 57.600 tick |
| Chromium 156.0.8078.79 | 181,16 giây chạy Web Audio, 1.447 sự kiện được lập lịch, 0 bị bỏ. P95 trễ lập lịch 0 ms theo audio clock. Pause/resume, seek, đổi tempo và AudioContext suspend đạt. Stop giải phóng toàn bộ voice |
| Tài nguyên trên Chromium | 29 sample, 4,84 MiB trước giải mã, 69,0 MiB sau giải mã, nạp và giải mã khoảng 614 ms, đỉnh 15 voice trong ca C Global. Bộ nhớ giải mã vượt mục tiêu 64 MiB |
| Audio render | Bass và kick cùng bắt đầu ở một tick. Điểm vượt ngưỡng RMS của hai đầu âm cách nhau khoảng 1 ms trong render cách ly. Gain −6 dB, pan hai đầu, mute, solo và các stem đạt |
| UI Chromium | Desktop 1440×900 và mô phỏng cảm ứng 390×844, 740×360. Kiểm tra bản HTML sau khi ngắt mạng, playback, seek, tempo, transpose, lỗi nhập, chọn mode, sửa timeline và mixer |
| Safari trên iPhone thật | NOT TESTED |

## Thử trên iPhone

Mở link preview riêng trong Safari, chọn ca C ở chế độ Global rồi chạm **Phát**. Chạm vào các ô nhịp để nghe đổi hòa âm, chỉnh tempo khi đang phát và thử **Lặp → Theo ô**. Dùng **Mute** và **Solo** để nghe riêng từng nhạc cụ. Chuyển Safari sang nền hoặc khóa màn hình, sau đó quay lại, chạm **Phát** và kiểm tra phần tiếp tục. Bấm **Dừng** để đổi sang Section, rồi nghe lại các điểm chuyển Main A, Fill, Main B và Outro. Ghi mẫu iPhone và phiên bản iOS cùng kết quả.

## Tái tạo

Chạy từ repo sau khi cài dependencies của dự án.

```bash
arranger=client/src/modules/arranger-studio
python3 "$arranger/tools/restore-samples.py"
npx --no-install vite build --config "$arranger/prototype/vite.config.ts" --outDir "$PWD/dist/arranger-web"
node "$arranger/tools/pack-prototype.mjs" dist/arranger-web dist/Arranger-Studio-Prototype.html
```

Các script Chromium dùng Playwright Core. Nếu cài ngoài repo, đặt `ARRANGER_PLAYWRIGHT_MODULE` thành đường dẫn tuyệt đối tới module `playwright-core` và `ARRANGER_CHROMIUM` thành đường dẫn Chromium. Script kiểm tra HTML tự mở một cổng loopback.

```bash
node "$arranger/tools/check-ui.mjs" dist/Arranger-Studio-Prototype.html dist/arranger-evidence
npx --no-install vite --config "$arranger/prototype/vite.config.ts" --host 127.0.0.1 --port 4179 --strictPort
```

Giữ Vite chạy trong khi dùng terminal khác để dựng lại WAV, project, trace và số đo.

```bash
arranger=client/src/modules/arranger-studio
node "$arranger/tools/render-auditions.mjs" dist/arranger-auditions
node "$arranger/tools/benchmark.mjs" dist/arranger-evidence
```

MT-05V2.02 chờ chủ dự án kiểm tra chức năng và thẩm âm trước MT-05V2.03.
