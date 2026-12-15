# Audit MT-05V2-R18B — Tinh chỉnh không gian làm việc và quy trình

Nền: R18 (`748f59f`; Codex đã dời nhánh tới `e926f12`, đã gộp vào worktree). Phạm vi: chỉ Module 5 (`client/src/modules/arranger-studio/`, `docs/arranger-studio/`). Không đụng Module 1–4, Piano Academy, Auth, DB, hạ tầng dùng chung. Không đổi Arranger Engine, logic hợp âm, Style Import/Auto Mapping, Sound Library (126 preset), thu nhiều track, Overdub, Clip, lưu trữ/migration, Key Commands, EN/VI. Không làm R19, AI Composer, API trả phí, Personal Style Library, mở rộng Sound Library, VST, Automation, Time Stretching.

## 1. Đã làm (theo mục của đặc tả)

**§2 Header / giao diện / ngôn ngữ**
- Dark là mặc định lần đầu; công tắc Light/Dark nhớ theo thiết bị.
- Header dùng hết bề rộng: trái là biểu tượng + File/Edit/View/Tools/Help; giữa là tên dự án + trạng thái Saved/Unsaved; phải là Save, Simple/Studio, EN/VI, Light/Dark sát mép phải.
- EN/VI đổi ngay trên Header (không cần Preferences), mặc định English, được nhớ. Đã rà nhãn, menu, popup, trạng thái, Tooltip, các chuỗi vị trí ("Bar 1 : Beat 1" ↔ "Ô nhịp 1 : Phách 1") và chip "Saved/Unsaved". Thuật ngữ kỹ thuật được giữ nguyên có chủ ý (xem mục 4).
- **Lỗi Header/Transport lúc mở lần đầu: KHÔNG tái hiện được và KHÔNG kết luận nguyên nhân.** Xem mục 3.

**§3 Transport:** nhãn luôn hiện, không dựa vào Tooltip: Chord, Position, Time, Tempo, Transpose, Loop, Metronome, Count-in, Recording, Export. Đã bỏ quy tắc CSS từng ẩn nhãn khi chiều cao thấp. Nhãn dịch theo ngôn ngữ ngay lập tức. Simple không có công cụ thu; Studio có một nút Record chung + Record Arm trên từng track; không khôi phục REC MIDI/REC AUDIO.

**§4 Chord Track sửa trực tiếp:** bấm hợp âm hoặc ô nhịp → popup ngay tại đó (Root / Type / Slash Bass, phách bắt đầu, thêm/xóa hợp âm trong ô, Copy/Cut/Paste/Duplicate, chèn/nhân đôi/xóa ô nhịp của vòng). Bề rộng khối theo thời lượng thật; kéo thả trong chính vòng của nó; mọi sửa đổi được kiểm hợp lệ trước khi áp dụng (`studio/chord-lane.ts`, 12 test). Chọn Global/Section nằm trên Chord Track kèm Tooltip. Quick Entry giữ là popup. Panel Chords riêng đã xóa. Hợp âm lặp báo rõ khi đang sửa vòng gốc.

**§5 Available Sections:** hàng nút Section có màu phía trên Timeline, chỉ gồm Section mà Style thật sự có. Bấm = thêm vào cuối; kéo thả vào Timeline với vạch báo chỗ chèn; kéo khối để đổi thứ tự. Bấm khối → popup (số ô nhịp của Main, lặp, Duplicate, Delete; Intro/Fill/Outro theo giới hạn của Style). Dùng được bằng cảm ứng. Danh sách Arranger Sections dài đã xóa. Áp dụng cho cả Simple và Studio.

**§6 MIDI Track và Sound Selector:** + MIDI Track mặc định Grand Piano, hiện tên/loại/âm. Bấm tên âm → Sound Selector (tìm kiếm, nhóm, nghe thử, âm hiện tại). Đổi âm giữ nguyên MIDI đã thu. Không mở rộng Sound Library.

**§7 Inspector / MIDI Settings:** Inspector gọn, đóng mặc định, thu/mở được; đổi tên (bấm đúp), đổi màu, nhân đôi, xóa, di chuyển nằm ở danh sách track/menu của track. Cài đặt MIDI chuyển sang **Tools ▸ MIDI Settings…** (hộp thoại riêng, đóng bằng Escape).

**§8 Simple Mode:** dựng trên Timeline chung; Loop Length 4/8/12/16 (mặc định 8 ô nhịp, Count-in 1, Loop bật); cấu trúc ban đầu Main A 3 → Fill A 1 → Main B 3 → Fill B 1; nhập nhiều hợp âm mỗi ô, popup, copy/paste/kéo; Available Sections; Mixer mở/thu gọn. Loop Length **không xóa dữ liệu âm thầm** (xem quyết định 2 ở mục 5). Simple không có Add MIDI/Audio Track, Record Arm, Record chung, Inspector. Studio→Simple không mất bản thu.

**§9 Mixer:** giữ panel bên phải. Studio có hai tab: **Arranger Mixer** (từng nhạc cụ của Style + Arranger Bus) và **Project Mixer** (Arranger Bus, từng MIDI track, từng Audio track, Master). Định tuyến thật trong `sampler.ts`: nhạc cụ Style → Arranger Bus; Arranger Bus + track MIDI + track Audio → Master. **Một đồ thị âm thanh, một trạng thái**: hai tab đọc/ghi cùng `MixerSettings` (Bus là cùng một điều khiển), không engine thứ hai, không nhân đôi gain. Mute/Solo hoạt động trong từng nhạc cụ Arranger và toàn dự án (`stripAudible` dùng chung cho phát, xuất WAV/MP3 và xuất MIDI). Master có cảnh báo clipping thật (từ trước, giữ nguyên). Simple chỉ có Arranger Mixer + Bus + Master. View ▸ Mixer: **phím mặc định X** (xem quyết định 1).

**§10 Đồng bộ workspace:** thước chung, cuộn đúng, Header và Transport luôn thấy được, Mixer không che Timeline (lưới `minmax(0,1fr) 320px`, thu gọn còn 42 px), popup không bị cắt (đặt vị trí theo cửa sổ, kiểm bằng Chromium), không thanh cuộn ngang toàn trang. Giữ Pattern / Piano Roll / Arrangement. Đã cập nhật Key Commands, Tooltip, User Guide song ngữ (14 chủ đề, 28 ảnh chụp lại từ giao diện mới).

## 2. Kết quả kiểm thử

**Quan trọng: thu MIDI/Audio vẫn kiểm bằng thiết bị GIẢ LẬP** (Web MIDI giả `window.__midiSend`, micro giả của Chromium phát 440 Hz). **Chưa thử bằng bàn phím MIDI hay micro thật.** Giao diện hoạt động đúng không chứng minh chất lượng âm nhạc hay chất lượng bản thu: không ai nghe âm thanh trong đợt này; các kiểm tra âm thanh là số đo (đỉnh WAV, số lượng nốt/clip), không phải nghe.

Hồi quy đầy đủ `r18b` (chạy lần đầu sau khi mọi sửa đã xong): **tất cả 31 bước xanh ngay lần đầu, không phải chạy lại.**
- tsc 0; Python, build-static, build-sites, build-lab, test-sites đều 0.
- Vitest Arranger: 57 tệp | 2 bỏ qua; **613 pass (+3 bỏ qua)**. Vitest toàn bộ: 199 tệp; **2210 pass (+3 bỏ qua)**.
- Chromium: r07-studio 30, r08-integration 10, r17-ui 14, r17b-ux 12, r17c-defaults 9, r17d-ux 25, r18-multitrack 24, **r18b-workflow 19**, cùng config-restore, style-manager, core-sound, audition-lab, style-isolation, live24, r05a-mix, style-server, style-recovery, r06-workflow, r06b-admin, r13-simple, r16-ai, r16d/e/f — đều 0.

### Bản đồ độ phủ: kịch bản cũ → mới
| Kịch bản cũ (thiết kế R18) | Thay bằng (R18B) | Nơi kiểm |
|---|---|---|
| Panel Chords: thêm/nhân đôi/xóa ô nhịp bằng nút | Popup trên Chord Track: Insert/Duplicate/Delete bar | r07-studio, r18b-workflow |
| `chord-editor` làm tín hiệu "sẵn sàng" | `lane-chords` | tất cả check |
| Chip `chord-using`/`chord-editing-section` | `aria-pressed` Global/Section + `quick-target` | r17b-ux |
| Danh sách Arranger Sections (ô số ô nhịp, nút Move, Duplicate, Delete) | Hàng Available Sections + popup Section; sắp xếp lại kiểm bằng kéo thả | r07-studio, r17d-ux, r18b-workflow |
| Nút Select Section / tab Section trong panel Chords | Chọn Section bằng bấm khối trên Timeline | r07-studio |
| Sáu pad Section + `simple-mixer` + "không có cột Mixer ở Simple" | `section-palette` + panel Mixer bên phải (thu gọn mặc định ở Simple) | r17-ui, r13-simple |
| Inspector: tên, nhạc cụ, kết nối MIDI | Bấm đúp tên, Sound Selector, Tools ▸ MIDI Settings | r18-multitrack, r17-ui, r17b-ux |
| Mixer một danh sách (`style.tracks + 2` strip) | Hai tab; tab Project chứa MIDI/Audio | r17-ui, r18-multitrack |
| Giao diện sáng là mặc định | Dark mặc định (r17-ui đo Dark trước, rồi chuyển Light) | r17-ui, r17b-ux |

Phần mới: `tools/check-r18b-workflow.mjs` (19 mục, 19/19 xanh): lần đầu mở (Dark/EN, Header toàn bề rộng, nhóm tùy chọn sát phải, nhãn Transport, đổi cỡ cửa sổ); thử tái hiện lỗi mở lần đầu (cold, reload, tắt cache, mạng chậm — lấy mẫu mỗi 100 ms); Simple (không có công cụ thu, cấu trúc ban đầu, nhiều hợp âm mỗi ô, popup, copy/paste/kéo, Loop Length 4/8/12/16 không mất hợp âm, Available Sections bấm/kéo, Section popup, Mixer + Bus + Master, phát với Count-in, đổi ngôn ngữ/giao diện khi đang phát không ngắt và không tạo engine thứ hai); Studio (Grand Piano mặc định, Sound Selector, MIDI Settings, Record Arm trên từng track, một Record chung, hai tab Mixer dùng chung Bus, phím X, đổi chế độ không mất dữ liệu, xuất WAV khi Bus bị tắt tiếng → nhạc đệm im). Vitest mới: `studio/chord-lane.test.ts` 12, `studio/mixer-bus.test.ts` 13 (ma trận Solo/Mute, định tuyến Bus bằng AudioContext giả, lưu trữ).

### Lần chạy đầu vs chạy lại (trung thực)
- Hồi quy đầy đủ cuối cùng (`r18b`): xanh toàn bộ ngay lần chạy đầu.
- **Trước đó**, trong lúc chuyển các check Chromium cũ sang giao diện mới, nhiều check cũ rớt (r07, r17-ui, r17b, r17d, r08, r18-multitrack) vì kỳ vọng mã hóa thiết kế cũ; mỗi lần sửa kỳ vọng hoặc lỗi thật rồi chạy lại từng check riêng (r07 ~6 vòng, r17b ~5, r17-ui ~6, r17d 2, r08 2). Các lần rớt đó không phải lần hồi quy đầy đủ.
- `check-r18b-workflow` mới rớt 1 lần (dùng nhầm testid `record-live` thay vì `record`, lỗi của test), sau đó 19/19.

### Test cũ đã đổi (thiết kế cũ đổi, không phải để ép PASS)
- `style-library/mixer-workflow.test.ts`: số analyser 3→4 (track + **Arranger Bus** + master) và giá trị `arrangerBus` mặc định 1. Kỳ vọng cũ mã hóa đồ thị chưa có Bus.
- `check-r17b-ux`: menu Edit nay là Copy/Cut/Paste/Duplicate/Delete chung (trước là "… Clip"); View: Dark là mặc định; Tools: "MIDI Settings…" (trước "MIDI Setup…"), mở hộp thoại thay vì Inspector.
- `check-r07-studio`: vòng hợp âm lặp dọc Timeline nên chỉ đọc 4 ô nhịp đầu; hợp âm thêm mới vào phách trống kế tiếp (phách 2, trước đây phách 3); chọn Section bằng bấm khối; đọc hợp âm chuyển giọng từ khối Chord Track.
- `check-r08-integration`: cổng tiếng Việt nay hiển thị "Ô nhịp N : Phách M" và "● Chưa lưu" (đã dịch đúng) nên biểu thức chính quy được mở rộng.
- `check-r17-ui`, `check-r17b-ux`, `check-r17c-defaults`, `check-r17d-ux`, `check-r07-studio`: `studioStrips` loại strip Bus khỏi phép đếm strip Style.
- `check-r17d-ux`: không còn nút Move cho Section (sắp xếp lại bằng kéo thả vẫn được kiểm; Move lên/xuống của **track** vẫn còn ở menu track).
- `check-r18-multitrack`: đổi tên track bằng bấm đúp; kết nối MIDI qua Tools ▸ MIDI Settings; chọn âm qua Sound Selector; nhóm Mixer kiểm ở tab Project.
- Tất cả `check-*`: tín hiệu sẵn sàng `chord-editor` → `lane-chords`. `tools/studio-menu.mjs`: thêm các mục menu mới.
- **Khoảng hở độ phủ đã biết**: nút Move Section bằng bàn phím (đã bỏ có chủ ý theo §5); hành vi cũ "Using/Editing" chip của bảng Chords (thay bằng Global/Section trên Chord Track).

## 3. Lỗi Header/Transport lúc mở lần đầu
Chủ dự án thấy Header bị đẩy sang trái và Transport thiếu nhãn khi nghiệm thu, rồi tự đúng lại. **Không tái hiện được, không kết luận nguyên nhân.**
- Đã thử trong Chromium 1440×900: tải nguội, tải lại, tắt cache (CDP), mạng chậm (latency 300 ms, 250 KB/s, tắt cache); lấy mẫu mỗi 100 ms ngay từ lúc phần tử Studio xuất hiện: lớp bố cục (`as-wide`), vị trí/bề rộng Header, mép phải nhóm tùy chọn, số nhãn Transport và số nhãn bị ẩn. Kết quả: không mẫu nào có lớp bố cục sai, Header lệch hay nhãn bị ẩn (cold 61, reload 133, no-cache 61, slow-network 21 mẫu). Đây là bằng chứng "không tái hiện được" trong môi trường thử này, không phải bằng chứng lỗi không tồn tại.
- Phần cứng hóa đã làm (không phải kết luận nguyên nhân): nhãn Transport không còn bị ẩn theo chiều cao thấp và dịch theo ngôn ngữ tức thì; Header là một lưới toàn bề rộng, nhóm tùy chọn đặt sát phải; lớp bố cục (`as-wide/medium/narrow`) vẫn do JS đo cỡ khung, nhưng kiểm tra cho thấy đúng ở khung hình đầu tiên.
- Chưa thử: Safari/Firefox, trình duyệt thật của chủ dự án, môi trường staging thật (CDN/Sites). Nếu hiện tượng lặp lại trên staging, cần ảnh chụp + loại trình duyệt + có/không hard reload để điều tra tiếp.

## 4. Giới hạn đã biết
- Chưa thử phần cứng thật (MIDI/micro).
- F3 là phím dành riêng của trình duyệt (không gán được) nên View ▸ Mixer dùng **X** (đổi được trong Key Commands). Không có xung đột phím.
- Một số chuỗi giống nhau ở EN và VI có chủ ý: tên Style/nhạc cụ/Sound Library, tên loại hợp âm (Major/Minor/Dom7…), tab họ nhạc cụ, và các thuật ngữ Chord Track / Arranger Track / MIDI / Mixer / Tempo / Transpose / Loop / Metronome / Count-in / Snap / Inspector / Section.
- Admin Style Manager vẫn chỉ tiếng Việt (ngoài phạm vi).
- Không có Undo/Redo; phím tắt lưu theo trình duyệt.
- Audio khóa theo tempo, thu Loop một lượt, tối đa một MIDI + một Audio được arm cùng lúc (từ R18).
- Hợp âm chỉ kéo được trong chính vòng của nó; muốn chuyển sang Section khác dùng Copy/Paste. Paste đặt tại playhead.
- Mixer ở Simple thu gọn mặc định (mở bằng nút hoặc phím X).
- Vitest chạy trong môi trường node, không có DOM: giao diện được kiểm bằng Chromium (r18b-workflow, r17*, r07…).

## 5. Quyết định thiết kế đã ghi lại
1. **F3 → X** cho View ▸ Mixer (xem trên).
2. **Loop Length không phá dữ liệu**: đổi 4/8/12/16 làm các Main A/B dài ra hoặc ngắn lại cho đến khi Timeline đúng số ô nhịp (`studio/loop-length.ts`, `fitLength`). Không Section, hợp âm hay Fill nào bị xóa; hợp âm của Main bị rút ngắn vẫn nằm trong vòng và phát lại khi Main dài ra. Nếu không thể đạt độ dài mà không phải xóa gì (ví dụ không có Main, hoặc quá ngắn so với số lần lặp), **không đổi gì** và hiện lý do bằng lời. Kiểm bằng Chromium (r18b-workflow: 4→12→16→8, văn bản hợp âm không đổi) và Vitest.
3. Inspector mặc định đóng; thêm track không tự mở Inspector (tránh đẩy Timeline).
4. Arranger Bus là một điều khiển duy nhất, lưu trong `MixerSettings.arrangerBus` (Solo của Bus không lưu, như Solo của strip). Quy tắc câm/solo: strip bị Mute luôn im; Solo Bus cho cả backing qua trừ khi có nhạc cụ trong backing được Solo; Solo một track của học viên làm backing im trừ khi Bus/nhạc cụ được Solo.
5. Xuất MIDI bỏ strip Style khi Bus bị Mute; xuất WAV/MP3 dùng cùng `stripAudible`.

## 6. Lỗi thật tìm thấy và đã sửa trong đợt này
- Popup Section làm trang treo ("Maximum update depth exceeded") vì `setPlace` gọi mỗi lần render → thêm so sánh trước khi đặt.
- Hộp thoại MIDI Settings và Quick Entry không đóng bằng Escape → thêm.
- Thêm track tự mở Inspector làm lệch Timeline → bỏ.
- Simple không có panel Mixer bên phải và để trống phần lớn màn hình → CSS cấp panel phải cho cả Simple.
- Thiếu nhiều chuỗi trong từ điển EN/VI (~140 mục thêm) → test `i18n.test.ts` bắt được và đã đủ.

## 7. Nhánh và an toàn
Nhánh `mt-05v2-arranger-studio`. Không merge main, không deploy production (V42 `8d960db` giữ nguyên), không PR, không đổi hạ tầng dùng chung, không bắt đầu R19. Không có mẫu âm/ZIP/WAV trong Git. Không có Preview Artifact riêng; Codex cập nhật staging để nghiệm thu.
