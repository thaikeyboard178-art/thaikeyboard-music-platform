# MT-05V2.R07 — Audit: User Arranger Studio

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R06B `899bb353d8bf646c31fa9d0d9b517e0cd4ecdd0a`.
- **Checkpoint mã nguồn R07:** `a3010a7`; hash đầy đủ ở §12.
- **Không đổi:**
  - production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b` và `main`;
  - Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID);
  - Importer, Style Library / D1, hợp đồng API R04, Database;
  - Authentication, Authorization, Member Management, XP, Scoring;
  - App Router, Home Page, Navigation, Shared Components, hosting;
  - Module 1–4, Piano Academy;
  - thuật toán Basic Mix, Instrument Calibration (không áp dụng guitar −11 dB / organ −9 dB), cảnh báo Mute.
- **Không làm:** merge, deploy, migration production, PR, bắt đầu R08.

## 1. Kết luận ngắn

- **Arranger Studio cho học viên đã có, chạy trong môi trường dev tích hợp R06B** tại `/dev/arranger-studio`.
  - **Bố cục:** bàn làm việc gồm thanh công cụ trên, Thư viện Style bên trái, Hòa âm và Cấu trúc bài ở giữa, Mixer bên phải, thanh phát cố định ở đáy. Hai cột bên thu gọn được.
  - **Tablet:** Thư viện và Mixer thành ngăn kéo.
  - **Điện thoại:** bốn tab, thanh phát luôn hiện.
  - Đây không phải Lab, không phải giao diện Admin và không phải một form dài.
- **Tái sử dụng R01–R06B; không có engine hay thư viện thứ hai.**
  - `compileArrangement`, `parseChord` / `readProgressionText` và quy tắc nhịp R02;
  - `ArrangerPlayer` / `usePlayer` / `useLevels` / `LevelMeter`;
  - `HttpCatalogStore` R04 (`/api/styles/*`, ghim Revision, Unpublish, Hard Revoke);
  - mẫu 03D và `renderAudition` / `encodeWav`.
- **Hai chế độ hòa âm chạy trên cùng một engine.** Global là một vòng liên tục: Intro chỉ có trống nên không tiêu hòa âm, Fill thì có. Section cho mỗi đoạn một vòng riêng. Studio hiện rõ hợp âm, đoạn, ô và phách đang phát.
- **Mixer của học viên** được khởi tạo từ Admin Style Mix. Thay đổi chỉ thuộc về dự án, không bao giờ ghi ngược vào Style; Solo không được lưu. Server từ chối mọi API quản trị Style của tài khoản Member (401/403).
- **Dự án được lưu trên thiết bị** (`localStorage`), màn hình ghi rõ "chưa lưu lên máy chủ". Học viên có thể xuất và mở lại tệp dự án. Không mở rộng DB dùng chung và không tuyên bố đã lưu lên server.
- **Xuất file:** WAV và MIDI cho **nhạc đệm**. MP3, thu âm micro và thu MIDI biểu diễn **chưa làm** và không có nút giả (§7).
- **Tích hợp vào ứng dụng chính chưa làm.** Không sửa file dùng chung nào. Danh sách file, thay đổi và tác động đang chờ phê duyệt riêng (§9).
- **E2E hai trình duyệt** trên Worker + D1: Admin nhập, ghép, mix và xuất bản 3 Style thuộc 3 thể loại (Pop 4/4, Waltz 3/4, Jazz 6/8). Member đi hết quy trình học viên. Kết quả: **30/30**, 0 lỗi console.
- **Chất lượng âm nhạc** của các Style mẫu và của Basic Mix vẫn **chưa được ai nghe đánh giá**; không ghi PASS cho mục đó.

## 2. Kết quả kiểm thử

Lượt đầu và lượt chạy lại được ghi riêng. Nhật ký thô nằm trong gói bàn giao, ngoài working tree. Bản tóm tắt nằm ở `evidence/r07/`.

| Hạng mục | Baseline R06B | **R07** |
| --- | --- | --- |
| TypeScript | PASS | **PASS** |
| Build `build:static` / `build:sites` / Lab | PASS | **PASS** (cả ba) |
| Arranger Studio (Vitest) | 345/345 | **360/360** (33 file; +15) |
| Python | 12/12 | **12/12** |
| Full regression | 1942/1942 | **1957/1957** (175 file; +15) |
| Sites smoke | 5/5 | **5/5** |
| Chromium config-restore | 12/12 | **12/12** |
| Chromium Style Manager | 32/32 | **32/32** |
| Chromium Core Sound / 24 preset / Audition Lab / cô lập IndexedDB / R05A | exit 0 / 24/24 / 7/7 / PASS / PASS | **exit 0 / 24/24 / 7/7 / PASS / PASS** |
| Worker + D1, hai trình duyệt | 23/23 | **23/23** |
| Sao lưu / khôi phục | 14/14 | **14/14** |
| Workflow R06 | 26/26 | **26/26** |
| Admin Dashboard tích hợp R06B | 27/27 | **27/27** |
| **Mới:** User Arranger Studio (`check-r07-studio.mjs`) | — | **30/30**, 0 lỗi console |

**Lượt đầu của toàn bộ regression trên mã cuối (`regress-first`): mọi hạng mục PASS, không cần chạy lại.**

Bộ kịch bản đầy đủ là `$SP/r07/run-all.sh`, gồm tất cả hạng mục của R06B cộng `check-r07-studio.mjs`. Lượt chạy này nằm sau 10 lần chạy E2E trong quá trình phát triển (§6). Sau lượt chạy, mã nguồn không đổi; chỉ tài liệu và dòng in địa chỉ trong `run.sh` được sửa.

Không có kịch bản cũ nào bị sửa.

### Test mới (+15 Vitest, file `studio/project.test.ts`)

Bộ test mới bao phủ:

- nhập nhanh bằng chữ (`%`, vị trí `@n`, báo lỗi theo ô, từ chối chia đôi ô rơi giữa đơn vị nhịp);
- vị trí theo nhịp 3/4 và 6/8;
- hòa âm Global liên tục qua các đoạn, Intro không tiêu hòa âm, Fill có tiêu;
- chế độ Section, có lặp đoạn;
- Dịch giọng;
- đoạn mà Style không có;
- mixer không ghi ngược và không lưu Solo;
- track ngoài âm vực chỉ bị tắt khi phát;
- `localStorage`, tệp dự án, MIDI (đọc lại bằng bộ đọc SMF);
- metronome và đếm vào (nhịp 4/4, 6/8, vòng lặp).

Không test cũ nào bị sửa hay bỏ.

## 3. Đối chiếu yêu cầu R07

| Yêu cầu | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Bố cục bàn làm việc, cột thu gọn, màu `#FF583B`, không phải form dài | Có | Ảnh `r07-01`, `r07-06`; kiểm tra `noOverflow` |
| Responsive tablet và điện thoại, thanh phát luôn với tới | Có | `r07-07…11`; E2E kiểm tra 29–30 |
| Thư viện Style: chỉ Style đã xuất bản, thể loại của Admin, tên, tempo, nhịp, mô tả, tìm kiếm, nghe thử; không lộ Draft hay dữ liệu nội bộ | Có | E2E kiểm tra 6–7: Draft bị ẩn; giao diện không hiện thông tin quyền, CASM hay Draft. Tài liệu Member nhận được là `PlaybackDocument` của R04 và không có `authoring` (đã kiểm trong conformance R04) |
| Chọn Style tải đúng Revision, Sound Mapping và Admin Style Mix | Có | Kiểm tra 8: mixer khớp **chính xác** Admin Style Mix trên server |
| Ghim revision, Unpublish, Hard Revoke | Có | Kiểm tra 25–27 |
| Trình soạn hợp âm: thêm, sửa, xóa, nhân bản ô; nhiều hợp âm một ô; vị trí; Maj, m, 7, maj7, m7 và các loại khác; hợp âm chéo; Dịch giọng; Tempo; nhịp theo Style; không cần JSON; nhập nhanh là tùy chọn | Có | Kiểm tra 10, 17, 23–24 |
| Chế độ Global và Section, cùng một engine, hiện hợp âm và vị trí | Có | Kiểm tra 12, 17 |
| Timeline 6 loại đoạn: thêm, xóa, đổi thứ tự, nhân bản, số ô hoặc số lần lặp, tổng độ dài, không có đoạn giả | Có. Intro, Fill, Outro giữ độ dài pattern 1 ô (ràng buộc của engine) và đổi bằng số lần lặp | Kiểm tra 9, 11 |
| Mixer người dùng: tên, âm sắc, Volume, Pan, Mute, Solo, đồng hồ mức, Master. Khởi tạo từ Admin Mix, không ghi ngược, Solo không lưu, đổi âm lượng không mất vị trí | Có | Kiểm tra 8, 12–13, 19–20 |
| Transport: Play, Stop, Loop, Tempo, Metronome, Count-in, vị trí, thời lượng, hợp âm; tắt âm khi rời Studio | Có | Kiểm tra 12–16, 28 |
| Dự án: tạo, lưu, mở lại, sửa; giữ Style ID + Revision, hòa âm, chế độ, timeline, tempo, mixer; phân biệt dự án với Style; lưu cục bộ có thông báo | Có | Kiểm tra 19–22 |
| Ghi âm và xuất file: kiểm kê, phân biệt nhạc đệm với phần chơi, không có nút giả | WAV và MIDI có; MP3, thu âm, thu MIDI chưa làm | §7 |
| Không sửa file dùng chung khi chưa được duyệt | Đúng. Danh sách chờ duyệt ở §9 | `git diff --stat` (§4) |
| E2E: ≥3 Style thuộc 3 thể loại; 4/4, 3/4, 6/8; Global và Section; hợp âm chéo; nhiều hợp âm một ô; Member không sửa được Admin Mix; bản đã Unpublish và Hard Revoke | Có | §5 |

## 4. Mã đã thêm hoặc sửa (chỉ trong Module 5)

**Đã sửa (3 file của Module 5):**

| File | Thay đổi |
| --- | --- |
| `player.ts` (+80 dòng) | Chỉ **thêm**. `setClick` thêm metronome và đếm vào; tiếng click là oscillator, không dùng mẫu âm. `play(..., countIn = true)` dời mốc phát đi `countInBars` ô. `snapshot().countingIn` báo trạng thái đếm vào, và kiểu `PlayerSnapshot` được export. Khi không bật click, hành vi giữ nguyên như trước: mặc định `noClicks`, và mọi test cũ của player vẫn đạt. |
| `style-manager/integrated-dev/vite.config.ts` | Phục vụ trang dev `/dev/arranger-studio`. |
| `style-manager/integrated-dev/run.sh` | In thêm địa chỉ Studio. |

**Thêm mới:**

| File | Vai trò |
| --- | --- |
| `click.ts` | Lịch click theo nhịp; nhịp ghép 6/8, 9/8, 12/8 gõ theo nhóm ba móc đơn. |
| `studio/project.ts` | Mô hình dự án, chuyển đổi hòa âm, biên dịch qua `compileArrangement` (lặp đoạn, vòng riêng cho từng lần lặp), vị trí đang phát, vùng lặp, mixer, `silenceTracks`. |
| `studio/project-storage.ts` | Lưu trên thiết bị, tệp dự án. |
| `studio/midi-export.ts` | Xuất SMF type 1 và bộ đọc dùng cho test. |
| `studio/exporters.ts` | WAV qua `renderAudition` / `encodeWav`. |
| 7 component (`ArrangerStudio`, `StudioLibrary`, `ChordEditor`, `TimelineEditor`, `StudioMixer`, `TransportBar`, `ArrangerStudioPage`) | Giao diện. |
| `studio/studio.css` | Mọi selector nằm dưới `.arranger-studio`. |
| `integrated-dev/arranger-studio.tsx` | Trang dev. |
| `tools/check-r07-studio.mjs` | E2E. |
| `studio/project.test.ts` | Test đơn vị. |
| `docs/arranger-studio/user-studio-r07.md` | Tài liệu. |

`git diff --stat` so với R06B: chỉ 3 file đã có bị sửa (`player.ts`, `vite.config.ts` và `run.sh` của dev tích hợp), cả ba thuộc `client/src/modules/arranger-studio/`. Không file nào ngoài Module 5 bị sửa, kể cả `PROJECT_STATUS.md` và `CLAUDE.md` (hai file này được cập nhật trong commit tài liệu theo quy trình).

## 5. Bằng chứng E2E (`check-r07-studio.mjs`, 30/30)

Hai trình duyệt (context) riêng chạy trên môi trường dev tích hợp R06B, gồm ứng dụng chính, parser, mẫu 03D, và Worker + D1 qua Miniflare với D1 mới. Kịch bản:

1. Member mở Studio: thư viện trống, nút Phát bị khóa.
2. Admin, từ Dashboard, đi qua Import → Mapping → Mixer → Lưu Draft (Member không thấy) → Xuất bản, cho **Pop 4/4** (8 track, không có Intro/Outro), **Waltz 3/4** (5 track) và **Jazz 6/8** (3 track). Fixture là bản nguyên của dự án, không dùng dữ liệu Yamaha.
3. Member: thư viện có đúng 3 Style, bộ lọc theo thể loại và tìm kiếm chạy đúng, nghe thử được.
4. Chọn Pop. Mixer bằng **chính xác** Admin Style Mix. Chỉ hiện nút thêm những đoạn Style có thật.
5. Hòa âm `C | Am, F@3 | Dm7 | G/B, G7@4`: sửa trực quan nốt gốc, loại hợp âm, bass chéo và vị trí; thêm, nhân bản, xóa ô; hợp âm sai thì báo đúng ô.
6. Cấu trúc 18 ô: Main B lặp ×2, nhân bản, đổi thứ tự, xóa. Fill giữ 1 ô.
7. Phát ở 200 BPM: nghe đúng thứ tự Main A → Fill A → Main B và từng hợp âm, kể cả hợp âm chéo và ô có hai hợp âm. Hòa âm nối liền qua các đoạn.
8. Đổi âm lượng trong lúc phát: vị trí vẫn tiếp tục. Lặp riêng Main B (cả hai lần lặp) và quay vòng. Dừng.
9. Đếm vào 1 ô và Metronome: 11 tiếng click.
10. Chế độ Section: Main B `Em | Am7` phát vòng riêng. Dịch giọng +2: hiện và nghe đúng tên đã dịch (D, Bm, …).
11. Em đẩy track SlideSolid vượt âm vực mẫu 03D. Chỉ track đó bị tạm tắt và có nhãn; phần còn lại vẫn phát; nút Mute của học viên không bị đụng tới (§6.2).
12. Mute, Solo, Master, Pan. Lưu "Bài Pop của em": Admin Mix trên server không đổi; Member gọi API quản trị bị từ chối 401/403.
13. Tải lại trang, mở dự án: mọi thứ được khôi phục, trừ Solo.
14. Xuất MIDI (`MThd`), WAV (RIFF/WAVE, dài bằng bài cộng đuôi nhả âm) và tệp dự án (không chứa Solo). Mở tệp → thành dự án mới.
15. Waltz 3/4 `Fmaj7 | Fm7, C@3` và Jazz 6/8 `C, G@4 | Am, F@6`: vị trí tính theo đơn vị của nhịp, phát đúng chỗ.
16. Admin xuất bản bản 2: dự án vẫn dùng bản 1 và báo có bản mới hơn. Admin Unpublish: Style biến khỏi thư viện, dự án vẫn phát và báo "đã gỡ". Admin Hard Revoke bản 1: dự án vẫn mở, hiện bài của học viên ở dạng chỉ xem, khóa Phát.
17. Rời Studio khi đang phát: mọi AudioContext bị đóng, không còn âm.
18. Tablet 1024 và điện thoại 390: không tràn ngang, thanh phát luôn với tới.

Báo cáo JSON đầy đủ: `evidence/r07/r07-studio-report.json`. Ba yêu cầu mạng bị trình duyệt ghi lỗi là các mã **được chờ đợi**: 404 khi Style đã gỡ, 410 khi bản đã thu hồi. Chúng được ghi vào mục `ignoredConsole` của báo cáo, không bị giấu.

## 6. Lỗi phát hiện khi kiểm thử và cách xử lý

E2E đã chạy 10 lần cho tới khi đạt 30/30. Mỗi lần chạy lại là chạy **toàn bộ** kịch bản.

### 6.1 Lỗi của script E2E (không phải lỗi sản phẩm)

- **Không đếm được tiếng mẫu.** Script chỉ gắn hook vào `AudioScheduledSourceNode.start`, nhưng `AudioBufferSourceNode` có `start` riêng, nên không đếm được voice mẫu. Đã gắn hook cho cả hai.
- **Sai kỳ vọng khi thêm hợp âm.** Hợp âm mới sao chép hợp âm trước trong ô (Dm7). Script chỉ đổi nốt gốc nên được Gm7, không phải G. Script giờ đổi cả loại hợp âm.
- **Nhập nhanh sai cố ý.** Script vẫn chờ hộp nhập đóng lại. Đã thêm nhánh `expectError`.

### 6.2 Lỗi sản phẩm (đều đã sửa)

1. **Thanh trượt âm lượng làm tròn và kẹp giá trị.** Phạm vi cũ −30…+6 dB, bước 0,5, nên −3,19 dB của Admin hiển thị thành −3. Giá trị trong dự án vẫn đúng, nhưng thanh trượt hiển thị sai, và Admin Mix có thể xuống tới −60 dB. Đã đổi thành −60…+6 dB, bước 0,1, giống trình soạn của Admin. Master −32…+6. Giá trị chính xác được ghi vào `data-gain-db`.
2. **Hợp âm vượt âm vực chặn cả bài.** Học viên nhập Em → track SlideSolid lên tới nốt 52, quá âm vực 33–51 của âm sắc. Quy tắc R05/R06 `describePlaybackRegister` chặn cả bài, và chỉ hiện "Sửa lỗi…" mà không nói sửa gì. **Quyết định:** giữ nguyên chính sách của Admin (không kéo giãn mẫu nếu Admin chưa cho phép). Nhưng Studio chỉ tạm tắt đúng track đó khi phát và xuất, kèm nhãn trên dải mixer và một dòng hướng dẫn. Việc tạm tắt không đụng Mute của học viên và không được lưu. Lỗi biên dịch khác giờ hiện nguyên văn ở thanh phát. Màn hình Admin và `UserStyleLibrary` của R03/R04 giữ nguyên hành vi chặn. Xem §10.1 nếu chủ dự án muốn chọn khác.
3. **Trạng thái bản ghim không được cập nhật khi mở lại cùng dự án.** Studio chỉ tải lại khi Style hoặc Revision đổi. Giờ Studio hỏi lại khi mở dự án và khi học viên quay lại trang (focus hoặc hiện lại). Lần hỏi lại giữ nguyên tài liệu đã tải, nên không dừng nhạc.
4. **"Đã gỡ" bị báo thành "Có bản mới hơn".** API R04 trả trạng thái của chính bản đã ghim: bản 1 vẫn là `superseded` sau khi cả Style bị gỡ. Studio giờ hỏi thêm bản đang xuất bản; nếu nhận 404 thì báo "đã gỡ" và ẩn nút "Dùng bản mới nhất". Hợp đồng API giữ nguyên.
5. **Bản bị thu hồi làm mất hẳn bài khỏi màn hình,** dù thông báo nói bài vẫn được giữ. Đã thêm khung "Bài của bạn (chỉ xem)", dựng từ dữ liệu dự án mà không cần Style.
6. **Ô hợp âm quá nhỏ trên điện thoại.** Ở 6/8, hợp âm ở vị trí 6 chỉ rộng khoảng 25 px. Trên điện thoại giờ mỗi hàng một ô nhịp, khoảng 55 px cho mỗi đơn vị.

## 7. Báo cáo Ghi âm và Xuất file

Kiểm kê repo trước R07 (tìm `MediaRecorder`, `getUserMedia`, `requestMIDIAccess`, encoder MP3 và các bộ ghi SMF):

| Tính năng | Đã có trước R07 | Kết quả R07 |
| --- | --- | --- |
| Xuất WAV | `renderAudition` + `encodeWav` (Lab, công cụ đo R05) | **Có.** WAV nhạc đệm 44,1 kHz / 16-bit stereo, theo tempo, mixer và Dịch giọng của dự án |
| Xuất MIDI | Không có bộ ghi SMF | **Có, viết mới.** Type 1, PPQ 960. Track nhạc trưởng chứa tên bài, nhịp, tempo, marker đoạn, tên hợp âm. Mỗi track Style thành một track MIDI; trống ở kênh 10 với phím GM; program GM theo âm sắc; CC7/CC10 theo mixer. Track đang tắt bị bỏ qua. Nốt đổi cao độ được tách đúng chỗ |
| Xuất tệp dự án | — | **Có.** `.tkarranger.json`, không chứa Solo; mở lại thành dự án mới |
| Xuất MP3 | Không có encoder | **Chưa làm.** Cần thêm thư viện, tức là sửa `package.json` dùng chung |
| Thu âm micro / audio interface | Không | **Chưa làm** |
| Thu MIDI biểu diễn (Web MIDI) | Không | **Chưa làm.** Khi làm, MIDI biểu diễn **không** được điều khiển hòa âm |

Mọi file xuất đều là **nhạc đệm**. Hộp "Xuất" ghi rõ điều này và nói MP3 / thu âm chưa có. Không có nút giả.

**Đề xuất phạm vi tiếp theo** (chưa làm, chờ chủ dự án):

- **(a) Thu âm micro trong trình duyệt.** `getUserMedia` + `MediaRecorder` trên một luồng riêng; ghép với nhạc đệm khi xuất; xử lý độ trễ (bù latency đo được).
- **(b) Thu MIDI biểu diễn.** Web MIDI, ghi vào một track "Biểu diễn" riêng, không đi vào bộ nhận hợp âm.
- **(c) MP3.** Encoder WASM, cần duyệt dependency.
- **(d) Lưu dự án trên máy chủ.** Cần quyết định schema và DB dùng chung.

## 8. Đã hoàn thành / chưa hoàn thành

**Đã hoàn thành:**

- toàn bộ màn hình học viên ở §3;
- lưu và mở dự án trên thiết bị, tệp dự án;
- WAV, MIDI;
- metronome, đếm vào;
- xử lý bản ghim (bản mới, gỡ, thu hồi);
- responsive;
- E2E 30/30, test đơn vị.

**Chưa hoàn thành, hoặc có giới hạn:**

1. **Route trong ứng dụng chính** chờ phê duyệt (§9). Hiện Studio chỉ chạy ở `/dev/arranger-studio`.
2. **Production chưa chạy được Studio:** V42 chưa có Style API (Worker + D1) và chưa phục vụ mẫu 03D. Cần quyết định hosting, như đã nêu ở R06B §9.1.
3. **Lưu trên máy chủ** chưa có. Dự án chỉ nằm trong trình duyệt của thiết bị: xóa dữ liệu trình duyệt là mất; giới hạn khoảng 5 MB, đủ cho khoảng 200 dự án.
4. **MP3, thu âm micro, thu MIDI** chưa làm (§7).
5. **Intro, Fill, Outro không đổi được số ô,** chỉ đổi số lần lặp. Engine schema 2 yêu cầu pattern 1 ô cho các đoạn này.
6. **Chất lượng âm nhạc chưa được nghe đánh giá.**
7. **Phần ngoài phạm vi theo yêu cầu:** Live Arranger, nhận hợp âm trực tiếp, Keyboard Split, XP, Level, Scoring, AI tạo Style.

## 9. File dùng chung cần phê duyệt riêng (CHƯA SỬA)

| # | File | Thay đổi đề xuất | Tác động |
| --- | --- | --- | --- |
| 1 | `client/src/App.tsx` | `React.lazy(() => import("@/modules/arranger-studio/studio/ArrangerStudioPage"))` + `<Route path="/arranger-studio">` trong `Suspense`, đặt trước `NotFound` | Thêm một route. Chunk của Studio chỉ tải khi mở route |
| 2 | `client/src/pages/Home.tsx` | Một thẻ "Arranger Studio — Đệm theo Style" dẫn tới `/arranger-studio`, **không** đưa vào `moduleRegistry` | Thêm một thẻ; bốn module hiện có giữ nguyên |
| 3 | `client/src/app/TrainingShell.tsx` (tùy chọn) | Thêm liên kết "Arranger" trong điều hướng | Thêm một mục điều hướng |
| 4 | `client/src/pages/Home.test.tsx`, `client/src/app/TrainingRouter.test.tsx` | Thêm test cho thẻ và route; không sửa kỳ vọng cũ | Kiểm thử |
| 5 | `client/public/manus-routes.json` | Thêm `/arranger-studio` **chỉ khi** hosting tĩnh cần khai báo deep link | Đụng hạ tầng hosting và `moduleRegistry.test.ts`; cần quyết định riêng |

Không đề xuất đưa Studio vào `moduleRegistry`: registry đó dành cho module luyện tập có XP, Scoring và thống kê.

## 10. Quyết định thiết kế cần chủ dự án biết

1. **Âm vực.** Studio giữ chính sách của Admin, nên track vượt âm vực sẽ bị tạm tắt (§6.2 mục 2). Có hai phương án khác: (a) cho phép kéo giãn mẫu với mọi track ở chế độ học viên, hoặc (b) Admin bật `allowOutOfRange` cho từng track khi xuất bản. Phương án (b) đã có sẵn trong Style Manager.
2. **Hợp âm mới trong một ô** sao chép hợp âm đứng trước và đặt vào nửa ô (phách 3 ở 4/4, móc đơn 4 ở 6/8). Học viên sửa lại bằng các ô chọn.
3. **Khi chuyển sang chế độ Section,** mỗi đoạn chưa có vòng riêng được chép vòng chung, để bài phát được ngay. Fill chỉ phát ô đầu của vòng, và Studio ghi chú điều này.
4. **Đổi Style.** Nếu cùng nhịp thì hòa âm được giữ; khác nhịp thì vòng mẫu của Style mới được dùng. Mixer riêng chỉ được giữ khi Style và các track giống hệt.

## 11. Rủi ro

- **Bộ nhớ dự án.** `localStorage` riêng theo thiết bị và trình duyệt, nên học viên có thể mất dự án khi xóa dữ liệu trình duyệt. Màn hình đã cảnh báo và có xuất tệp.
- **Xuất WAV chạy trên luồng chính.** WAV được render bằng `OfflineAudioContext`; bài dài khoảng 5 phút có thể mất vài giây và cần bộ nhớ lớn. Chưa đo trên thiết bị yếu.
- **E2E là kiểm thử tự động trên Chromium headless.** Chưa thử trên Safari iOS hay thiết bị thật (độ trễ âm thanh, chính sách autoplay).

## 12. Checkpoint, an toàn, việc chủ dự án cần làm

- Commit mã nguồn R07: `a3010a75782aad719e6a01d6e825ac3fef2be9f0` (mã, test, công cụ, tài liệu Studio). Commit tiếp theo chứa Audit này, bằng chứng tổng hợp, `PROJECT_STATUS.md` và `CLAUDE.md`.
- Git không chứa nhị phân lớn, mẫu âm thanh hay dữ liệu Yamaha. Ảnh chụp màn hình nằm trong gói bàn giao, không đưa vào Git.
- Việc chủ dự án cần làm:
  1. Chạy `run.sh` (hướng dẫn ở `user-studio-r07.md` §6) và thử Studio với tài khoản Member.
  2. Phê duyệt hoặc từ chối từng mục ở §9.
  3. Quyết định về hosting cho production (API + mẫu 03D).
  4. Chọn chính sách âm vực ở §10.1.
  5. Chọn phạm vi ghi âm ở §7.
