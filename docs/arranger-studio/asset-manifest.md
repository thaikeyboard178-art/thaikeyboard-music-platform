# MT-05 V2 — Asset Manifest & Recovery

## MT-05V2.03B — Acoustic Pop Master

Sound pack `acoustic-pop-master@1` ghép 29 bản thu Piano, Bass và Drums của prototype với 32 bản thu mới. Tệp [master-pack.json](../../client/src/modules/arranger-studio/audio-assets/master-pack.json) ghi URL ghim commit, đường dẫn nguồn, SHA-256 của bản gốc và WAV, root MIDI, detune, dải velocity, frame cắt và fade.

| Track | Nguồn ghim | Cách sử dụng |
| --- | --- | --- |
| CHD2 · Guitar nylon | FreePats Spanish Classical Guitar của Roberto, bản 2019-06-18, `6f4eb1b092acc88f5448cea1a0001bd07b971af8`, CC0 1.0. [Nguồn](https://freepats.zenvoid.org/Guitar/acoustic-guitar.html) | 14 root thu bằng gảy dây. Bản phối dùng rải, quạt lên/xuống và ngắt bằng trường độ ngắn trên cùng bản thu gảy. Mỗi root một lớp velocity |
| RHY2 · Percussion | Versilian Community Sample Library, `c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e`, CC0 1.0. [Nguồn](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e) | Bốn bản shaker theo hai hướng gảy và ngưỡng velocity, mỗi nhóm có hai take. Tambourine có hai take độc lập |
| PAD · Viola | VSCO 2 Community Edition, Viola Section, `440300901dfe9275fd84e0b7763af1f8443ae62e`, CC0 1.0. [Nguồn](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e) | Sáu root arco sustain, mỗi root có hai lớp ghi âm. Gain theo lớp cân đầu vào, lớp thu giữ khác biệt về âm sắc |

Các WAV mới dùng PCM16 44,1 kHz, giữ số kênh gốc, cắt lặng đầu âm và fade ở đuôi. Metadata gain và detune được áp lúc lập lịch. Mười bốn root guitar là mono. Percussion và viola giữ stereo. Tổng dữ liệu sample trước giải mã là 19.522.084 byte.

Chromium 156 nạp và giải mã 61 mẫu của ca C Global trong khoảng 1,14 giây. Tổng AudioBuffer là 101.218.464 byte. Đã kiểm tra phát buffer thuộc đủ sáu nguồn nhạc cụ. [Kết quả benchmark](master-style-handoff.md)

```bash
arranger=client/src/modules/arranger-studio
python3 "$arranger/tools/restore-samples.py"
python3 "$arranger/tools/restore-master-samples.py"
python3 "$arranger/tools/restore-master-samples.py" --restore
```

WAV đã xử lý nằm trên nhánh phát triển. Nếu thiếu bản Master, lệnh restore tải đúng file nguồn ghim, kiểm tra SHA-256, dựng lại bằng FFmpeg `7.1.5-0+deb13u1` và kiểm tra WAV trước khi ghi. Quy trình khôi phục 29 mẫu của prototype dùng manifest tương ứng bên dưới. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

## MT-05V2.03A

Revision `sections-2` tiếp tục dùng sound pack `acoustic-pop-prototype@1`. Tệp tham chiếu của chủ dự án `FunkPopRock.T108.prs` có SHA-256 `00272bcdb14d8c44b0de6f393465079947ba1d7536ddad23fe065b3d0797f6db`, trùng bản Gate 1. Tệp này nằm trong đính kèm tham chiếu. Các pattern và bản thu của Arranger Studio được lưu cùng manifest bên dưới.

## Bộ sample của MT-05V2.02

Prototype dùng 29 bản thu, tổng cộng 5.079.046 byte âm thanh nén hoặc PCM trước khi giải mã. Mỗi sample được ghim nguồn, revision và SHA-256 trong [sound-pack.json](../../client/src/modules/arranger-studio/audio-assets/sound-pack.json). Các WAV đã xử lý nằm trên GitHub cùng mã module. Piano đọc 13 MP3 sẵn có trong V42 và dùng tuning của từng root.

| Track | Nguồn và giấy phép | Articulation, velocity và round robin |
| --- | --- | --- |
| Acoustic Piano | Salamander Grand Piano của Alexander Holm, CC BY 3.0. Dùng các root 48–84 cách nhau ba bán âm. [Nguồn và ghi công](../../client/src/modules/piano-academy/audio-assets/CREDITS.md) | Bản thu nhấn phím thường, một layer, gain theo velocity và envelope nhả |
| Fingered Electric Bass | Finger Bass YR, Andrea Biasior, Yamaha RBX đánh ngón, CC0 1.0. Bảy root lấy từ bản `2019-09-30`, commit `8dcb7ea9116f417273ef8c030d15e7b3aa654301`. [FreePats](https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Fingered sustain từ bản thu, một layer, gain theo velocity và nhả ngắn |
| Acoustic Drums | MuldjordKit của Lars Muldjord, bản stereo FreePats, CC BY 4.0. Các hit lấy từ bản `2020-10-18`, commit `a8a3f96e3f1a88c84c90b18d0be182488b677672`. [FreePats](https://freepats.zenvoid.org/Percussion/acoustic-drum-kit.html) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Kick và snare có hai lớp thu. Hi-hat đóng luân phiên hai take, đồng thời chặn đuôi hi-hat mở. Crash và tom dùng một take |

Bản WAV bass và trống giữ sample rate 44,1 kHz và cấu hình mono/stereo gốc. Đã đổi FLAC thành PCM 16-bit, cắt phần đuôi theo giới hạn của từng tiếng, thêm fade ngắn và giữ khoảng đệm đầu âm khi cắt phần lặng. Phép đo cửa sổ RMS khoảng 1 ms cho thấy sample bass root 39 từ khoảng 7,98 ms còn 1,50 ms. Kick và các bass root còn lại nằm trong khoảng 0–1,50 ms theo cùng phép đo. Đây là vị trí onset trong tệp, trước độ trễ của trình duyệt và thiết bị phát.

```bash
python3 client/src/modules/arranger-studio/tools/restore-samples.py
python3 client/src/modules/arranger-studio/tools/restore-samples.py --restore
```

Lệnh thứ nhất đối chiếu bytes. Lệnh thứ hai tải lại từng bản FLAC theo revision đã ghim nếu WAV thiếu hoặc sai checksum, rồi dựng lại bằng FFmpeg và kiểm tra SHA-256 trước khi ghi. Các biểu cảm legato riêng, release sample, pedal của piano, layer nhiều lực cho bass/piano và round robin ngoài hi-hat đóng thuộc đợt thẩm âm sau.

## Tài nguyên đã kiểm tra ở MT-05V2.01

MT-05V2.01 ghi nhận hai nguồn piano đã có trong V42 để đánh giá cho prototype.

| Tài nguyên tham chiếu | Revision có thể khôi phục | Quyền sử dụng và bằng chứng |
| --- | --- | --- |
| 30 MP3 Salamander Grand Piano, Alexander Holm | GitHub V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b` tại `client/src/modules/piano-academy/audio-assets/` | CC BY 3.0. Giữ tên tác giả, URL giấy phép và mô tả thay đổi nếu tái sử dụng. SHA-256 của bảng checksum 30 tệp sắp theo tên đường dẫn `846185701b7f703e42a3f0229bceda04bc77e346d86f527a48ec36f08deb2abd`. [CREDITS](../../client/src/modules/piano-academy/audio-assets/CREDITS.md) |
| `piano-c4.wav` từ FreePats Kawai Upright | Bản thu gốc tại `570f6c60ed2eff67accad3b85d5b452e57a3ad28`, WAV hiện có trong GitHub V42 | CC0-1.0 theo provenance. SHA-256 WAV `3564d010fdd5d42d7c3c6f3b3afc4a51219a373b98c95ac2e5944aa46d610482`. [Provenance, tệp gốc và phép chuyển](../../client/src/modules/rhythm-training/assets/provenance.json) |

Hai mục trên chỉ là tài nguyên tham chiếu đã có kiểm chứng bytes. Các bản thu này cung cấp acoustic piano. Velocity layers, release sample, trống và bass phù hợp cho Master Style cần kiểm toán riêng.

## Khôi phục các tài nguyên tham chiếu

Chạy từ checkout GitHub đã có commit V42. Lệnh tạo worktree cùng thư mục cha để giữ checkout phát triển đang làm việc.

```bash
git worktree add --detach ../thaikeyboard-v42-assets 8d960db691aee07c9efff226f468ee6bff9ceb9b
cd ../thaikeyboard-v42-assets
git ls-files -- 'client/src/modules/piano-academy/audio-assets/*.mp3' |
  LC_ALL=C sort |
  while IFS= read -r sample_path; do sha256sum "$sample_path"; done |
  sha256sum
sha256sum client/src/modules/rhythm-training/assets/piano-c4.wav
```

Đối chiếu hai SHA-256 với bảng. Piano Academy cung cấp tuning từ sample root trong cùng thư mục. Rhythm Training có loop frames và metadata giải mã trong provenance.

## Hợp đồng manifest cho một sound pack tương lai

| Cấp | Giá trị cần lưu |
| --- | --- |
| Pack | `schemaVersion`, `id`, `revision`, danh sách instruments, vị trí gói nguồn bền vững nếu asset ở ngoài Git, SHA-256 của archive |
| Instrument | `id`, loại `pitched` hoặc `drum`, range, articulations, chính sách sustain/release, mapping hit hoặc vùng phím |
| Sample | Đường dẫn tương đối, note root MIDI và tuning nếu có, khoảng note và velocity, articulation, nhóm round robin, loop start/end theo frame, sample rate, channels, độ dài và SHA-256 |
| Xuất xứ | Tên tác giả/copyright, URL nguồn, revision hoặc mốc bất biến, giấy phép, ghi công bắt buộc, các bước chuyển đổi và quyền phân phối lại theo đích triển khai |

Khi thêm một nguồn ngoài Git trong mốc sau, ghi lệnh tải theo revision hoặc đường dẫn archive được duyệt, phiên bản công cụ chuyển đổi, file đầu ra và SHA-256. Sau bước kiểm tra bytes, sampler mới lập chỉ mục vùng phím và velocity. Với tài nguyên chỉ có thể phân phối riêng, tệp hướng dẫn trỏ tới bản sao được cấp phép trong kho lưu phù hợp. Project lưu tham chiếu revision. Khi thiếu tài nguyên, Studio báo chính xác pack và revision cần khôi phục.
