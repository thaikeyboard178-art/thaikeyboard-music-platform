# MT-05V2.R07 — User Arranger Studio

Arranger Studio là màn hình dành cho **học viên**. Học viên chọn Style mà Admin đã xuất bản, nhập vòng hợp âm, sắp xếp các đoạn, nghe, chỉnh mixer riêng và lưu dự án. Học viên không cần biết MIDI, CASM, Voice Mapping hay dữ liệu nội bộ.

Màn hình không phải Style Import Lab, công cụ thử engine hay giao diện Admin. Màn hình dùng lại engine, thư viện Style, Core Sound Library 03D và player đã có từ R01–R06B. R07 không thêm engine, thư viện Style hay Sound Library thứ hai.

## 1. Bố cục

| Vùng | Desktop (≥ 1180 px) | Tablet (760–1179 px) | Điện thoại (< 760 px) |
|---|---|---|---|
| Thanh công cụ trên | Tên dự án, trạng thái lưu, Mới, Mở, Lưu, Lưu bản sao, Xuất…, Mở tệp | Như desktop, thêm nút mở Thư viện và Mixer | Như desktop, các nút xuống dòng |
| Cột trái — Thư viện Style | Cố định, thu gọn được | Ngăn kéo bên trái | Tab "Style" |
| Giữa — Hòa âm + Cấu trúc bài | Luôn hiển thị | Luôn hiển thị | Tab "Hòa âm" và tab "Cấu trúc" |
| Cột phải — Mixer | Cố định, thu gọn được | Ngăn kéo bên phải | Tab "Mixer" |
| Thanh phát dưới | Cố định ở đáy | Cố định ở đáy | Cố định ở đáy |

Thanh phát luôn có Phát/Tạm dừng, Dừng, hợp âm đang vang, đoạn và vị trí, thời gian đã phát và tổng thời lượng, Lặp, Tempo, Metronome và Đếm vào. Màu thương hiệu là `#FF583B`. Mọi CSS nằm trong `.arranger-studio` (`studio/studio.css`) nên không ảnh hưởng phần khác của nền tảng.

## 2. Chức năng và nguồn tái sử dụng

| Chức năng | Mô tả | Tái sử dụng |
|---|---|---|
| Thư viện Style | Chỉ hiện Style đã xuất bản. Thể loại lấy từ kho của Admin, có tìm kiếm, tempo, nhịp, mô tả và nút nghe thử | `HttpCatalogStore` (R04): `/api/styles/catalog`, `/api/styles/:id`, `/api/styles/:id/revisions/:n` |
| Chọn Style | Ghim Style ID và Revision vào dự án; tải Sound Mapping và Admin Style Mix của đúng bản đó | `resolvePinned` / `getPublished` (R04) |
| Nhập hợp âm | Lưới ô nhịp. Một ô có nhiều hợp âm, mỗi hợp âm có vị trí. Chọn nốt gốc, loại hợp âm, bass (hợp âm chéo); thêm, sửa, xóa, nhân bản ô; dịch giọng; nhập nhanh bằng chữ là tùy chọn | `parseChord`, `readProgressionText`, quy tắc nhịp R02 (vị trí tính theo đơn vị mẫu số) |
| Hai chế độ hòa âm | Global: một vòng chạy liên tục, Intro chỉ có trống nên không dùng hòa âm, Fill dùng ô kế tiếp. Section: mỗi đoạn có vòng riêng, bắt đầu từ ô đầu của đoạn | `compileArrangement` (R01/R02) |
| Cấu trúc bài | Chỉ cho thêm đoạn mà Style thật sự có. Main A/B đổi được số ô; Intro, Fill, Outro giữ độ dài pattern (1 ô). Có lặp ×1–16, đổi thứ tự, nhân bản, xóa và tổng độ dài | Lặp được biên dịch thành các đoạn liên tiếp trong `compileArrangement`; engine không đổi |
| Mixer người dùng | Một dải cho mỗi track thật: tên, âm sắc, Âm lượng, Pan, Mute, Solo, đồng hồ mức; có Master. Khởi tạo từ Admin Style Mix; "Về mix của Style" | `ArrangerPlayer.setMix`, `levels()`, `LevelMeter` (R06) |
| Transport | Phát, tạm dừng, dừng, kéo vị trí, lặp cả bài hoặc đoạn đang chọn, tempo, metronome, đếm vào 1–2 ô | `ArrangerPlayer`. R07 thêm metronome và đếm vào; cả hai mặc định tắt |
| Dự án | Mới, lưu, lưu bản sao, mở, xóa; xuất và mở tệp dự án | Mới ở R07: `studio/project-storage.ts`, lưu trên thiết bị |
| Xuất | WAV nhạc đệm, MIDI nhạc đệm, tệp dự án | `renderAudition` + `encodeWav` (R05); mới: `studio/midi-export.ts` |

Khi học viên sửa hợp âm hoặc cấu trúc trong lúc phát, bản biên dịch mới tiếp tục từ đúng vị trí đang phát, không đếm vào lại. Khi đổi âm lượng, pan hoặc tempo, nhạc không dừng. Khi rời Arranger Studio, player được giải phóng và AudioContext bị đóng. Khi trang bị ẩn, nhạc tạm dừng (`usePlayer`).

## 3. Dữ liệu dự án

`studio/project.ts` định nghĩa `StudioProject`, schema 1, `format: "thaikeyboard-arranger-project"`:

- `style`: `styleId`, `revision` (bản đã ghim), tên, thể loại, nhịp và `contentHash`;
- `harmonyMode`, `globalProgression`, và `progression` riêng của từng đoạn. Dự án giữ dữ liệu của cả hai chế độ, nên đổi qua lại không mất gì;
- `sections` gồm `id`, `type`, `bars` (chỉ cho Main) và `repeat`;
- `tempoBpm`, `transposeSemitones`, `loop`, `metronome`, `countInBars`;
- `mixer`: mixer riêng. Không có trường này nghĩa là dự án dùng Admin Style Mix của bản đã ghim. Dự án không bao giờ lưu Solo.

Dự án là **bài của học viên**, không phải Style. Không đường nào trong Studio ghi ngược vào thư viện Style. Studio chỉ gọi API đọc `/api/styles/*`. Máy chủ từ chối mọi API quản trị Style của tài khoản Member với mã 401 hoặc 403.

### Nơi lưu

Nền tảng chưa có chỗ lưu dự án phía máy chủ, và R07 không mở rộng cơ sở dữ liệu dùng chung. Vì vậy dự án được lưu **trong trình duyệt trên thiết bị này** (`localStorage`). Màn hình ghi rõ: "Dự án được lưu trong trình duyệt trên thiết bị này — chưa lưu lên máy chủ." Để chuyển sang máy khác, học viên dùng "Xuất…" → "Tệp dự án (.tkarranger.json)" rồi "Mở tệp" trên máy kia. Tệp mở ra thành dự án mới và không ghi đè dự án đang có.

### Bản Style đã ghim

| Tình trạng của bản đã ghim | Studio làm gì |
|---|---|
| Đang xuất bản | Phát bình thường |
| Đã có bản mới hơn | Vẫn phát bản đã ghim, báo "Đã có bản mới hơn", có nút "Dùng bản mới nhất" |
| Style đã bị gỡ xuất bản | Style biến khỏi thư viện. Dự án vẫn mở và phát bản đã ghim, kèm thông báo |
| Bản bị thu hồi cứng | Dự án vẫn mở. Hòa âm và cấu trúc của học viên hiện ở dạng **chỉ xem** ("Bài của bạn"). Studio báo đã thu hồi, khóa nút Phát và đề nghị chuyển sang bản đang xuất bản nếu còn |

Studio hỏi lại tình trạng bản đã ghim mỗi khi mở một dự án và mỗi khi học viên quay lại trang (focus hoặc hiện lại tab). Khi kiểm tra lại một bản đã tải, Studio không dừng nhạc và không tải lại Style. API R04 trả về trạng thái của **chính bản đã ghim**. Một bản đã bị thay thế vẫn báo `superseded`, kể cả khi sau đó cả Style bị gỡ xuất bản. Vì vậy, khi gặp `superseded`, Studio hỏi thêm bản đang xuất bản: nếu không còn bản nào thì báo "đã gỡ khỏi thư viện" và không hiện nút "Dùng bản mới nhất". Hợp đồng API R04 giữ nguyên.

### Hợp âm làm track vượt âm vực của âm sắc

Quy tắc âm vực từ R05/R06 vẫn giữ nguyên: một track chỉ được kéo giãn mẫu ra ngoài âm vực của âm sắc khi Admin cho phép (`allowOutOfRange`). Học viên có thể nhập hợp âm mà Admin chưa thử, ví dụ Em làm bass đi lên nốt 52 trong khi mẫu 03D chỉ tới 51. Admin dashboard chặn cả bài trong trường hợp này. Studio thì chỉ **tạm tắt đúng track đó** khi phát và xuất. Dải mixer của track hiện nhãn "Ngoài âm vực · tạm tắt", và một dòng thông báo nêu tên track cùng cách khắc phục (đổi hợp âm, nốt bass hoặc Dịch giọng). Phần còn lại của bài vẫn phát. Việc tạm tắt này không đụng nút Mute của học viên và không được lưu vào dự án (`silenceTracks` trong `studio/project.ts`).

## 4. Ghi âm và xuất file

| Tính năng | Đã có trước R07? | R07 |
|---|---|---|
| Xuất WAV | Có `renderAudition` + `encodeWav` dùng trong Lab và công cụ đo | **Có.** WAV nhạc đệm 44,1 kHz, 16-bit stereo, theo tempo và mixer của dự án |
| Xuất MIDI | Không | **Có, viết mới.** SMF type 1: track tempo, nhịp, marker đoạn, tên hợp âm; mỗi track Style một track MIDI; trống ở kênh 10 với phím GM; CC7/CC10 theo mixer; bỏ track đang tắt |
| Xuất MP3 | Không; repo không có encoder MP3 | **Chưa làm.** Cần thêm thư viện encoder, tức là sửa `package.json` dùng chung, nên cần phê duyệt |
| Thu âm micro / audio interface | Không (không có `getUserMedia`/`MediaRecorder` trong repo) | **Chưa làm.** Không có nút giả |
| Thu MIDI biểu diễn | Không (không có `requestMIDIAccess`) | **Chưa làm.** Khi làm, MIDI biểu diễn không được điều khiển hòa âm |

> **Cập nhật R09–R11:** ba dòng "Chưa làm" ở bảng trên nay đã có: [ghi phần biểu diễn MIDI (R09)](midi-performance-r09.md), [thu âm micro / audio interface (R10)](audio-recording-r10.md), [xuất MP3 (R11)](export-mp3-r11.md). Các nút xuất nhạc đệm của R07 giữ nguyên. Bảng và đoạn dưới giữ nguyên như lúc R07 bàn giao.

Mọi file xuất là **nhạc đệm** của dự án, không phải bản thu phần chơi của học viên. Hộp "Xuất" ghi rõ điều này, kèm dòng "MP3 và thu âm (micro, MIDI) chưa có trong phiên bản này."

## 5. Tích hợp vào ứng dụng chính — CẦN PHÊ DUYỆT RIÊNG (chưa sửa)

> **Cập nhật R08:** mục 1, 2 và 4 đã làm (route `/arranger-studio`, banner Trang chủ, kiểm thử); mục 3 và 5 không làm. Chi tiết và lý do: [Tích hợp vào ứng dụng chính (R08)](main-app-integration-r08.md). Bảng dưới đây giữ nguyên như đề xuất của R07.

R07 **không sửa** file dùng chung nào. Trang `studio/ArrangerStudioPage.tsx` (default export) đã sẵn sàng để nạp lười (lazy) từ route. Trong lúc chờ phê duyệt, Studio chạy trong môi trường dev tích hợp R06B tại `/dev/arranger-studio`.

Đề xuất thay đổi (chờ chủ dự án chấp thuận):

| # | File | Thay đổi | Tác động |
|---|---|---|---|
| 1 | `client/src/App.tsx` | Thêm `const ArrangerStudioPage = React.lazy(() => import("@/modules/arranger-studio/studio/ArrangerStudioPage"))` và `<Route path="/arranger-studio">` có `Suspense`, đặt trước `NotFound` | Thêm một route. Chunk Studio chỉ tải khi mở route; các route khác giữ nguyên |
| 2 | `client/src/pages/Home.tsx` | Thêm một thẻ "Arranger Studio — Đệm theo Style" dẫn tới `/arranger-studio`, đặt cạnh danh mục bài học (không đưa vào `moduleRegistry`) | Thêm một thẻ trên trang chủ. Không đụng thứ tự hay nội dung bốn module hiện có |
| 3 | `client/src/app/TrainingShell.tsx` (tùy chọn) | Thêm liên kết "Arranger" vào thanh điều hướng | Thêm một mục điều hướng |
| 4 | `client/src/pages/Home.test.tsx`, `client/src/app/TrainingRouter.test.tsx` | Thêm kiểm thử cho thẻ và route mới; không sửa kỳ vọng cũ | Kiểm thử |
| 5 | `client/public/manus-routes.json` | Thêm `/arranger-studio` **chỉ khi** hosting tĩnh cần khai báo deep link. Việc này đụng hạ tầng hosting và `moduleRegistry.test.ts` (đang kiểm tra manifest chỉ gồm module hoạt động) | Hạ tầng; xin quyết định riêng |

**Không đề xuất** đưa Studio vào `moduleRegistry`. Registry dành cho module luyện tập có XP, Scoring và thống kê (MemberPage, AdminLists và XPSummary đều liệt kê module hoạt động). Arranger Studio không có XP, Level hay Scoring.

**Điều kiện để chạy trên production:** production V42 chưa có Style API (Worker + D1) và chưa phục vụ mẫu âm Core Sound Library 03D. Trước khi bật route trên production cần có quyết định về hosting (đã nêu trong R06B). Cho tới khi đó, route chỉ nên bật trên nhánh và môi trường dev.

## 6. Chạy thử (môi trường dev tích hợp, chỉ để kiểm thử)

```bash
ARRANGER_CORE_SOUND_ASSETS=<thư mục mẫu 03D> ARRANGER_MINIFLARE_DIR=<thư mục có node_modules/miniflare> \
  bash client/src/modules/arranger-studio/style-manager/integrated-dev/run.sh
```

1. Mở `http://127.0.0.1:4197/dev/accounts` và chọn "Quản trị A". Vào Admin → Style Manager rồi nhập, ghép và xuất bản một Style.
2. Ở trình duyệt hoặc hồ sơ trình duyệt khác, chọn "Thành viên B" rồi mở `http://127.0.0.1:4197/dev/arranger-studio`.

Kiểm thử tự động: `node client/src/modules/arranger-studio/tools/check-r07-studio.mjs <thư-mục-ngoài-repo>`.

## Recording Editor · R20O

**Tiếng Việt.** Ở hàng đầu của Studio, dùng Chọn (1), Vùng (2), Tách (3), Nối (4), Tẩy (5) hoặc Vẽ (8). Gạch cam đánh dấu công cụ đang dùng. Tách chia clip tại điểm bấm. Cắt trong menu Sửa chuyển phần được chọn vào bộ nhớ tạm.

Nhấn nam châm (G) để bật hoặc tắt Snap. Đèn sáng báo clip sẽ bám lưới bên cạnh nam châm khi vẽ hoặc kéo. Nhóm thứ ba là Quantize (Q). Chọn nốt hoặc clip MIDI có nốt, chọn lưới riêng và mức phần trăm rồi nhấn Quantize. Sau đó là Hoàn tác, Làm lại, hai kính lúp với nút Vừa ở giữa và Inspector. Trên màn hình hẹp, vuốt ngang ngay trên thanh để tới các nhóm bên phải.

**English.** In Studio’s first row, choose Select (1), Range (2), Split (3), Glue (4), Erase (5) or Draw (8). An orange underline marks the current tool. Split divides a clip at the click position. Edit → Cut moves the selection to the clipboard.

Click the magnet (G) to toggle Snap. When the light is on, drawing and moving clips follows the adjacent grid. Quantize (Q) is the third group. Select notes or a MIDI clip containing notes, set the independent grid and strength, then press Quantize. Undo and Redo come next, followed by the zoom controls with Fit between the magnifiers, then Inspector. On narrow screens swipe horizontally within this row to reach the last groups.

## R22C · Simple / Studio

**VI** — Nút Lưu có nền cam. Gạch dưới cam cho biết chế độ và ngôn ngữ đang dùng. Ở Simple, chọn Độ dài (biểu tượng lặp khi hẹp) 4, 8, 12 hoặc 16 ô. Zoom nằm bên phải. Ở Studio, bấm + MIDI Track hoặc + Audio Track (khi hẹp là + MIDI hoặc + Audio). Các Section có chấm màu và tên, không còn nhãn nhóm. Bấm để thêm cuối bài hoặc kéo vào vị trí mong muốn. Vuốt ngang trong hàng nếu thiếu chỗ. Ô hợp âm hiện — khi chưa có hợp âm. Nếu phiên bản Style cá nhân cũ đã bị dọn, dự án dùng bản mới nhất và hiện thông báo.

**EN** — Save is orange. An orange underline marks the active mode and language. In Simple, use Length (repeat icon in narrow layouts) for 4, 8, 12 or 16 bars. Zoom is on the right. In Studio, use + MIDI Track or + Audio Track (shortened to + MIDI or + Audio). Sections show coloured dots and names without a group caption. Click to append or drag to place. Scroll within the row on small screens. A dash (—) means no chord. If an older Personal Style revision was pruned, the project uses the latest version and displays a notice.
