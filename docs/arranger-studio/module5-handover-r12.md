# Module 5 — Arranger Studio: bàn giao để nghiệm thu (MT-05V2.R12)

Tài liệu này dành cho chủ dự án nghiệm thu **toàn bộ Module 5 một lần**:
- Module 5 có những gì, tương ứng phạm vi đã thống nhất.
- Cách tự chạy và thử.
- Bằng chứng kiểm thử.
- Giới hạn.
- Những quyết định còn cần chủ dự án trước khi merge `main` hay lên production.

- **Nhánh:** `mt-05v2-arranger-studio`. Commit bàn giao: commit R12 trên nhánh này (đối chiếu bằng `git rev-parse HEAD`; danh sách mốc ở §7).
- **Chưa merge `main`, chưa deploy, không migration production, không PR.** Production vẫn là V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`.

## 1. Module 5 có gì

### Admin (Dashboard → Style Manager)

| Chức năng | Mốc | Tài liệu |
|---|---|---|
| Nhập Style SFF1/SFF2 (Yamaha), ánh xạ Section / Voice / Drum vào Core Sound Library | R02–R03 | [Style Import Pipeline](reference-import-stage2.md), [SFF Playback](sff-playback-stage2b.md) |
| Core Sound Library 03D: 24 preset, 401 mẫu, manifest và SHA-256 | 03D | [Core Sound Library](core-sound-library-stage03d.md), [Asset Manifest](asset-manifest.md) |
| Nghe thử liên tục (Audition Lab), chuyển section, Global / Section | R05 | [Voice Matching R05](voice-matching-r05.md) |
| Basic Mix (đo mức, áp dụng), Instrument Calibration, Mixer của Style | R05A–R06 | [Basic Mix](basic-mix-r06.md), [Instrument Calibration](instrument-calibration-r06.md) |
| Lưu bản nháp, Revision, Xuất bản (kèm cảnh báo Mute), Gỡ xuất bản, Thu hồi cứng, danh mục | R03–R06B | [Style Data Model](style-data-model.md), [Admin Style Manager](admin-style-manager-r06.md), [Tích hợp Admin](admin-integration-r06b.md) |
| Thư viện Style trên máy chủ (Worker + D1): API, phân quyền, đồng thời, sao lưu / khôi phục | R04 | [Style Library API](style-library-api.md), [Kiến trúc](style-library-architecture.md) |

### Học viên (Trang chủ → banner "Arranger Studio — Đệm theo Style")

| Chức năng | Mốc | Tài liệu |
|---|---|---|
| Vào Studio từ Trang chủ, route `/arranger-studio`, đăng nhập nền tảng, deep link | R08 | [Tích hợp ứng dụng chính](main-app-integration-r08.md) |
| Thư viện Style đã xuất bản (tìm, lọc danh mục, nghe thử), Style ghim theo Revision | R07 | [User Arranger Studio](user-studio-r07.md) |
| Hòa âm: lưới ô nhịp, nhiều hợp âm một ô, hợp âm chéo, nhập nhanh bằng chữ, Global / Section, Dịch giọng | R07 | như trên |
| Cấu trúc bài: Intro / Main A–B / Fill / Ending, số ô, lặp, sắp xếp | R07 | như trên |
| Phát / Tạm dừng / Dừng, Lặp, Đếm vào, Metronome, Tempo, vị trí theo ô và phách, tua | R07 | như trên |
| Mixer: Âm lượng, Pan, Tắt tiếng, Solo, đồng hồ mức, Về mix của Style | R07 | như trên |
| Dự án: Mới, Mở, Lưu, Lưu bản sao, Xóa (trên thiết bị); tệp dự án `.tkarranger.json` để chuyển máy | R07 | như trên |
| **Ghi phần biểu diễn MIDI** (Web MIDI), track riêng "Biểu diễn", không điều khiển hợp âm | R09 | [Biểu diễn MIDI](midi-performance-r09.md) |
| **Thu âm micro / audio interface**, track riêng "Bản thu" | R10 | [Thu âm](audio-recording-r10.md) |
| **Xuất** WAV, **MP3**, MIDI và tệp dự án: nhạc đệm / kèm biểu diễn / chỉ biểu diễn / toàn bộ / chỉ bản thu | R07, R09–R11 | [Xuất MP3](export-mp3-r11.md) |

### Ngoài phạm vi đã thống nhất (không làm)

- Live Arranger.
- Nhận dạng hợp âm khi chơi.
- Keyboard Split.
- XP / Level / Scoring cho Studio.
- Tạo Style bằng AI theo thời gian thực.

Phần biểu diễn MIDI và bản thu âm **không bao giờ** điều khiển hòa âm.

## 2. Tự chạy và thử

Production chưa có Module 5. Để thử, chạy **môi trường dev tích hợp**: chính ứng dụng `client/` cộng Worker + D1 thử, cùng một origin như production.

Cần:
- `pnpm install`;
- `python3`;
- thư mục mẫu Core Sound Library 03D (không nằm trong Git);
- `miniflare` cài ngoài repo.

Chi tiết ở [Tích hợp Admin](admin-integration-r06b.md).

```bash
ARRANGER_CORE_SOUND_ASSETS=/đường/dẫn/tới/sound-assets ARRANGER_MINIFLARE_DIR=~/arranger-tools \
  bash client/src/modules/arranger-studio/style-manager/integrated-dev/run.sh
```

Mở `http://127.0.0.1:4197/dev/accounts` rồi đi theo các bước:

1. **Admin:** chọn "Quản trị A" → `/admin` → Style Manager.
   - Mở một file style hoặc Fixture, ánh xạ, Phát / Nghe liên tục.
   - Basic Mix, Lưu Style… → Lưu bản nháp.
   - Quản lý kho → Xuất bản.
2. **Học viên:** ở trình duyệt (hoặc hồ sơ trình duyệt) khác, chọn "Thành viên B" → Trang chủ → banner Arranger Studio.
   - Chọn Style, viết hợp âm (ví dụ `C | Am | F | G`), chỉnh cấu trúc, tempo, Dịch giọng → Phát.
3. **Biểu diễn MIDI** (Chrome / Edge trên máy tính, cắm đàn MIDI):
   - "Kết nối đàn MIDI" → "● Ghi" → chơi → "■ Dừng ghi".
   - Dải "Biểu diễn" xuất hiện trong Mixer.
4. **Thu âm** (đeo tai nghe):
   - "Cho phép micro" → chọn thiết bị → "● Thu" → hát / chơi → "■ Dừng thu".
   - Nếu nghe lệch, chỉnh ±10 ms.
5. **Lưu**, tải lại trang, **Mở**: mọi thứ còn nguyên.
6. **Xuất…:**
   - chọn WAV hoặc MP3;
   - thử "toàn bộ", "chỉ bản thu", "MIDI nhạc đệm + biểu diễn";
   - mở các tệp bằng trình phát nhạc hoặc phần mềm DAW.
7. Thử trên điện thoại hoặc cửa sổ hẹp: các thẻ Style / Hòa âm / Cấu trúc / Mixer.

## 3. Bằng chứng kiểm thử

Lượt hồi quy cuối là `regress-r12a`, kết quả ở [Audit R12](audits/MT-05V2-R12-AUDIT.md). Mỗi bài dưới đây có kịch bản trong `client/src/modules/arranger-studio/tools/` và Audit của mốc tương ứng trong `audits/`.

| Bài | Nội dung |
|---|---|
| TypeScript, 3 bản build, Vitest Arranger, Vitest toàn repo, Python, Sites smoke | Toàn bộ mã, không chỉ Module 5 |
| Chromium config-restore, Style Manager, Core Sound, 24 preset, Audition Lab, cô lập IndexedDB, R05A | Admin, âm thanh, mixer |
| Worker + D1 hai trình duyệt, sao lưu / khôi phục | Thư viện Style trên máy chủ |
| R06 workflow, R06B Admin Dashboard | Quy trình xuất bản của Admin |
| R07 User Studio, R08 tích hợp ứng dụng chính | Studio của học viên, route, banner, bản build |
| R09 MIDI, R10 thu âm, R11 MP3 | Ba chức năng mới |
| **R12 hành trình trọn vẹn** | Một dự án dùng mọi chức năng, từ banner Trang chủ tới xuất file, kể cả giao diện điện thoại và bản build |

Về các thiết bị giả trong kiểm thử Chromium:
- Đàn MIDI và micro là thiết bị giả: Web MIDI thay thế và micro giả có sẵn của Chromium.
- Mọi phần sau API trình duyệt là mã thật.
- Với đàn và micro thật, độ trễ thực tế phụ thuộc thiết bị; xem §4.

## 4. Giới hạn đã biết

- **Trình duyệt:**
  - Web MIDI chỉ có trên Chrome, Edge và Opera trên máy tính. Safari và Firefox được báo rõ, không có nút giả.
  - Thu âm cần `getUserMedia` và AudioWorklet (trình duyệt hiện đại).
- **Độ trễ:**
  - Studio tự trừ độ trễ đầu ra (và đầu vào nếu trình duyệt báo).
  - Phần còn lại chỉnh tay: "Bù trễ khi ghi / thu" và ±10 ms.
  - Không nghe micro qua loa khi thu.
- **Dự án và bản thu nằm trên thiết bị:**
  - dự án trong localStorage;
  - âm thanh bản thu trong IndexedDB;
  - chuyển máy bằng tệp dự án, nhưng âm thanh bản thu không đi theo tệp; Studio báo rõ điều này;
  - xóa dữ liệu trang sẽ xóa dự án và bản thu.
- **Một bản thu mono và một phần biểu diễn mỗi dự án.** Không thu chồng nhiều lớp, không sửa từng nốt hay sóng âm, không quantize.
- **Bản thu không co giãn theo tempo.** Đổi tempo thì bản thu tạm không phát, có nút đặt lại tempo.
- **MP3:**
  - 192 kbps;
  - bắt đầu bằng khoảng 25 ms im lặng của bộ mã hóa;
  - không có thẻ ID3.
- **Import Style trong Admin** cần bộ phân tích SFF (Python / Pyodide) và các mẫu 03D. Hiện hai thứ này chỉ được phục vụ trong môi trường dev tích hợp (§5).

## 5. Cần chủ dự án quyết định trước khi merge `main` / lên production

1. **Hosting Style API** (Worker + D1):
   - cách gắn D1 production;
   - migration Style Library (bảng mới, không đụng bảng cũ);
   - sao lưu.
2. **Phục vụ 401 mẫu âm Core Sound Library 03D** trên production. Đề xuất R2 riêng trong [Sound Library Delivery](sound-library-delivery.md).
3. **Bộ phân tích SFF cho Admin Import trên production** (Pyodide hoặc dịch vụ riêng), hoặc tạm chỉ import trong môi trường nội bộ.
4. Xác nhận **dependency `@breezystack/lamejs`** (LGPL-3.0, đã được duyệt cho nhánh này) khi merge.
5. Thời điểm merge và kế hoạch kiểm tra production sau triển khai (quy trình phát hành trong `PROJECT_STATUS.md`).

Nếu merge khi chưa có (1) và (2):
- banner vẫn hiện;
- Studio báo "Thư viện Style trên máy chủ chưa trả lời", không hỏng trang;
- nhưng không nên để như vậy trên production.

## 6. File ngoài thư mục Module 5 đã thay đổi so với production V42 (đều đã được duyệt riêng)

Đối chiếu bằng `git diff --stat 8d960db691aee07c9efff226f468ee6bff9ceb9b HEAD`, bỏ qua `client/src/modules/arranger-studio/` và `docs/arranger-studio/`. Ngoài các file dưới đây chỉ có `CLAUDE.md` và `PROJECT_STATUS.md` (ghi chép dự án).

| File | Mốc | Thay đổi |
|---|---|---|
| `client/src/features/admin/AdminPage.tsx`, `adminData.ts`, `AdminPage.test.tsx` | R06B | Mục Style Manager trong Admin Dashboard |
| `db/schema.ts`, `drizzle/0006_style_library.sql` (+ `drizzle/meta`), `worker/index.js`, `worker/styles.js` | R04 | Style Library API trên Worker + D1: bảng mới, không đụng bảng cũ; chưa chạy trên production |
| `client/src/App.tsx` (+3 dòng), `client/src/pages/Home.tsx` (+2 dòng) | R08 | Route `/arranger-studio`, banner Trang chủ |
| `package.json`, `pnpm-lock.yaml` | R11 | `@breezystack/lamejs` |

Chi tiết từng thay đổi ở Audit của mốc tương ứng.

## 7. Các mốc trên nhánh

| Mốc | Commit |
|---|---|
| R07 User Arranger Studio | `0e2d0752de8a920aedeb4fa9b9870f8ee4a1f076` |
| R08 Tích hợp ứng dụng chính | `60b200371acce8d44c6f7f183e2a3356a2a299f5` |
| R09 Biểu diễn MIDI | `e7749191feaabebae9276e7a2625467dbe354e71` |
| R10 Thu âm micro / audio interface | `35f4f9b7a198b976e2f9265754603e18df42bef8` |
| R11 Xuất MP3 | `2c967b6c1c17f5161d022cfa4dba8ff74c4622a0` |
| R12 Tích hợp tổng thể và bàn giao | commit chứa tài liệu này |
