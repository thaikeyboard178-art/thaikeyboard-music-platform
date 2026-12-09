# MT-05 V2 — Asset Manifest & Recovery

MT-05V2.01 ghi nhận hai nguồn piano đã có trong V42 để đánh giá cho prototype. Bộ trống và bass đầu tiên cần chọn và thẩm âm ở MT-05V2.02. Manifest hiện chưa có sound pack mới hoặc tệp asset ngoài Git cần khôi phục.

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
