# MT-05V2.03 — Bàn giao Acoustic Pop

Nhánh `mt-05v2-arranger-studio` tiếp tục từ Addendum `af9ea5674d8a52204623a3e3d13bf792856b7491`. [Section Architecture `bc7133d`](https://github.com/thaikeyboard178-art/thaikeyboard-music-platform/commit/bc7133d68f5fbe143c46b7061a1bff12c767ed18) · [Master Style `2219abb`](https://github.com/thaikeyboard178-art/thaikeyboard-music-platform/commit/2219abbe205fd37a7704e2ee46e3b4a6feed54c1)

Acoustic Pop revision `master-1` chạy 4/4 ở 84 BPM với Trống, Percussion, Bass, Piano, Guitar nylon và Viola. Intro dành một ô cho tiếng trống và tạm dừng pha hòa âm. Hai Fill có câu chuyển riêng. Outro giữ hợp âm đã nhập và cho phép đuôi âm tắt sau ô cuối. Project năm section vẫn ghim style v1 theo revision cũ.

FunkPopRock là tài liệu tham khảo về cách tách lớp nhịp, bass bám điểm nhấn, guitar và piano nhường chỗ cho nhau, và bè nền vào từng đoạn. Tệp đính kèm khớp checksum với Gate 1. Bản phối mới sử dụng pattern nguyên bản và 61 bản thu có nguồn đã ghim. [Manifest và kiểm tra mẫu](asset-manifest.md)

## Nghe thử

- 10 Full Mix của A–E ở Global và Section, cùng project JSON và trace của Song Timeline và Harmony Timeline. Tempo mặc định cho 14 ô và 2,3 giây đuôi, mỗi Full Mix dài 42,300 giây.
- Sáu stem căn cùng mốc với ca C Global. Hai bản Fill dùng cùng Cmaj7, cùng Main A trước Fill và Main B sau Fill để đối chiếu.
- Sound check tách Guitar nylon, Percussion và Viola. Guitar có gảy rải, quạt lên/xuống theo thế bấm và nốt ngắt bằng trường độ ngắn. Gain của sound check lấy từ mixer của style.
- Bản HTML độc lập dùng Developer Test Panel để thử sửa hợp âm, thêm/xóa/nhân bản/di chuyển section, tempo, transpose, seek, loop và mixer sáu track. Thiết kế workspace chính thức thuộc mốc mockup .04A.

## Kiểm thử ngày 09/12/2026

| Hạng mục | Kết quả |
| --- | --- |
| TypeScript, app build, Sites build và prototype build | PASS |
| Regression, module và Sites smoke | 1.655/1.655. Bộ Arranger Studio 63/63. Sites smoke 5/5 |
| Lượt chạy lại regression | Ca khám phá nốt khóa Sol của Piano Academy không ghi nhận lệnh phát một lần trong lượt chạy song song với bước render. Test tách riêng đạt 2/2, toàn suite sau đó đạt 1.655/1.655 |
| Compiler và timeline | Sáu section, Intro lặp giữa bài, cả hai Fill, Main kéo và cắt, Global/Section, đổi hợp âm giữa ô, slash bass, transpose, Outro về hợp âm đã chọn |
| PCM và manifest | 21 WAV stereo PCM16 44,1 kHz hợp lệ. Peak Full Mix lớn nhất 0,2695 FS. Sáu stem cộng lại khớp Full Mix C Global trong hai đơn vị PCM16. Đuôi âm ca C còn 0,523 giây sau timeline 40 giây. 32 mẫu mới tái dựng khớp SHA-256 |
| Giao diện Chromium | Desktop 1440×900, mô phỏng cảm ứng 390×844 và 740×360. HTML phát mẫu thật sau khi ngắt mạng, có hai Fill và sáu kênh mixer |
| Playback Chromium 156.0.8078.79 | Ca C Global lặp đủ bốn vòng trong 181,11 giây audio. Cả sáu nhạc cụ phát buffer. 1.749 lần lập lịch, 0 lần bị bỏ, P95 trễ lập lịch 0 ms theo audio clock. Pause/resume sau khi ngưng AudioContext, seek, đổi tempo và Stop đạt |
| Tài nguyên | 61 mẫu, 18,62 MiB tải và 96,53 MiB trong AudioBuffer. Nạp và giải mã khoảng 1,14 giây. Đỉnh 17 voice realtime và 19 voice trong các bản thu offline. Stop về 0 voice |
| Lượt đo lại Web Audio | Vite gắn timestamp vào import Sampler khi hot reload, nên lượt đo đầu có số lịch phát nhưng thiếu bộ đếm theo instrument. Lượt đo lại đếm từ AudioBufferSource gắn với mẫu đã giải mã và đạt cả sáu instrument |
| Safari iPhone thật | NOT TESTED |

Trên iPhone, mở preview bằng Safari, chọn ca C và chạm **Phát**. Kiểm tra Intro hiện dấu — ở ô hợp âm, rồi chạm ô 6 và 9 để nghe hai Fill. Thử **Tạm dừng**, **Phát**, **Lặp** và **Solo** guitar hoặc viola. Ghi mẫu iPhone và phiên bản iOS nếu thấy lỗi tải mẫu, giật nhịp hoặc kẹt tiếng.

## Tái tạo

Chạy từ repo đã cài các dependency. Chromium cần Playwright Core. Nếu dùng bản cài ngoài repo, truyền đường dẫn module qua `ARRANGER_PLAYWRIGHT_MODULE` và đường dẫn Chromium qua `ARRANGER_CHROMIUM`.

```bash
arranger=client/src/modules/arranger-studio
python3 "$arranger/tools/restore-samples.py"
python3 "$arranger/tools/restore-master-samples.py"
npx --no-install vite build --config "$arranger/prototype/vite.config.ts" --outDir "$PWD/dist/arranger-web"
node "$arranger/tools/pack-prototype.mjs" dist/arranger-web dist/Arranger-Studio-Master.html
node "$arranger/tools/check-ui.mjs" dist/Arranger-Studio-Master.html dist/arranger-evidence
npx --no-install vite --config "$arranger/prototype/vite.config.ts" --host 127.0.0.1 --port 4179 --strictPort
```

Chạy các lệnh sau ở terminal khác trong lúc Vite đang phục vụ module.

```bash
arranger=client/src/modules/arranger-studio
node "$arranger/tools/render-master.mjs" dist/arranger-master-auditions
node "$arranger/tools/benchmark.mjs" dist/arranger-evidence
```

MT-05V2.03 chờ chủ dự án thẩm âm trước khi bắt đầu MT-05V2.04A.
