# Audit MT-05V2-R18 — Thu âm nhiều track & không gian Studio

Nền: R17D `569c58f`. Phạm vi: chỉ Module 5 (`client/src/modules/arranger-studio/`, `docs/arranger-studio/`). Không đụng Module 1–4, Piano Academy, Auth, DB, hạ tầng. Không đổi Sound Library và Arranger Engine.

## 1. Đã làm
- **Simple / Studio**: Simple vẫn là máy phát nhạc nền (không công cụ thu âm). Studio thêm MIDI Track, Audio Track, thu nhiều track, Overdub, Track Inspector, Clip, Mixer nhiều track, xuất trộn đầy đủ. Đổi qua lại không mất dữ liệu (track ẩn vẫn nằm trong dự án).
- **Track**: Chord (nhiều hợp âm mỗi ô, độ rộng theo thời lượng thật), Arranger (Section màu, kéo thả), MIDI, Audio. Thêm / xóa / nhân đôi / đổi tên / đổi màu / sắp xếp lại. Chung một Timeline, thước ô, playhead, zoom, cuộn ngang.
- **Thu âm**: một nút Record chung (đã bỏ REC MIDI / REC AUDIO). Quy trình: Add Track → chọn nhạc cụ/đầu vào → Arm → Record. Record bị khóa kèm Tooltip nếu không có track arm hợp lệ. Overdub nghe được Arranger và các track đã thu; take mới không ghi đè take cũ; thu từ đầu hoặc từ Playhead; theo Count-in và Metronome; bù độ trễ; dừng an toàn; xử lý rút thiết bị và từ chối quyền mic/MIDI.
- **Clip**: MIDI Clip hiện nốt thật, Audio Clip hiện dạng sóng thật. Chọn, di chuyển, xóa, đổi tên, nhân đôi, Snap, Zoom; nhiều clip mỗi track; vị trí clip đi vào phát và xuất. Kiến trúc chừa chỗ cho R19, không làm công cụ R19.
- **Mixer**: tích hợp track thu vào Mixer cũ, phân biệt Arranger / MIDI / Audio / Master; cùng hệ phát và xuất.
- **Lưu trữ**: schema v2 (`recTracks`, `clips`); mở dự án R17 (schema 1) an toàn, không mất dữ liệu; âm thanh nhúng vào tệp dự án (PCM16 base64), mở lại được trên máy khác.
- **Xuất**: WAV, MP3, MIDI (nói rõ Audio không xuất được thành MIDI), Backing Track; theo Volume/Pan/Mute/Solo.
- **Phím tắt**: Edit ▸ Key Commands (tìm, gán lại, xóa, phát hiện trùng, Reset một / Reset All), lưu theo trình duyệt; không bắt phím khi đang gõ / IME / hộp thoại; không chiếm phím hệ thống (ví dụ Ctrl+W bị từ chối). Studio không có Undo/Redo nên không có phím Undo/Redo (nói rõ trong hướng dẫn).
- **Ngôn ngữ**: Edit ▸ Preferences, English (mặc định) / Tiếng Việt, đổi tức thì không tải lại, không ngắt phát/thu, được nhớ. Từ điển riêng (`i18n-dictionary.ts`, `i18n-guide.ts`). Không dịch tên Style, nhạc cụ, dự án.
- **Help ▸ User Guide**: song ngữ, 14 chủ đề, 28 ảnh chụp từ giao diện thật (`studio/guide-images/`, ~1,2 MB), chỉ mô tả tính năng đã có.

## 2. Kết quả kiểm thử
**Quan trọng: toàn bộ thu MIDI/Audio được kiểm bằng thiết bị GIẢ LẬP** (Web MIDI giả bằng `window.__midiSend`; micro giả của Chromium phát âm 440 Hz). **Chưa thử bằng bàn phím MIDI hay micro thật.** Độ trễ thật, driver, rút/cắm thật chưa được kiểm chứng.

Hồi quy đầy đủ `r18b` (chạy lần đầu sau mọi sửa) — tất cả xanh:
- tsc 0; Python, build-static, build-sites, build-lab, test-sites đều 0.
- Vitest Arranger: 55 tệp | 2 bỏ qua; **588 pass (+3 bỏ qua)**. Vitest toàn bộ: 197 tệp; **2185 pass (+3 bỏ qua)**.
- Chromium: r07-studio 30, r08-integration 10, r17-ui 14, r17b-ux 12, r17c-defaults 9, r17d-ux 24, **r18-multitrack 24**, cùng các check config-restore, style-manager, core-sound, audition-lab, style-isolation, live24, r05a-mix, style-server, style-recovery, r06-workflow, r06b-admin, r13-simple, r16-ai, r16d/e/f — đều 0.

`check-r18-multitrack.mjs` (24 mục): 20 bước hành trình (Studio → Load Style → nhiều hợp âm/ô → Section → MIDI Piano thu → MIDI Strings overdub → Audio Guitar → Audio Vocal → di chuyển Clip → Mixer → Save → reload/Open → kiểm lại → xuất WAV/MP3/MIDI → Simple⇄Studio không mất → đổi phím tắt → EN/VI), mở dự án schema 1, không có Web MIDI, từ chối quyền MIDI/mic, rút bàn phím khi đang thu (dừng an toàn, giữ clip), 0 lỗi console. Kết quả xuất: WAV peak ≈ 0,5; MP3 824.424 byte; MIDI có Piano và Strings, không có Guitar/Vocal; tệp dự án nhúng 2 audio.

### Lần chạy đầu vs chạy lại (trung thực)
- Hồi quy lần đầu `r18a` (trước khi cập nhật test cũ): **9 check Chromium cũ rớt** (r07, r08, r09, r10, r11, r12, r17-ui, r17b, r17d), Vitest 2185 pass. Nguyên nhân: các test cũ mã hóa thiết kế cũ (nhãn tiếng Việt, nút REC MIDI/AUDIO, panel Performance/Audio, cột Style…), không phải lỗi chức năng R18.
- Sau đó sửa và chạy lại 9 vòng (fix1–fix9), rồi `r18b` xanh toàn bộ.
- Journey R18 chạy 18 lần mới đạt 24/24; mỗi lần rớt là lỗi test hoặc lỗi thật đã sửa.

### Test cũ đã đổi (vì thiết kế cũ đổi, không phải để ép PASS)
- r07: regex thông báo bản tiếng Anh. r08: đặt ngôn ngữ vi cho cổng tiếng Việt. `platform/integration.test.tsx`: đặt `vi` ở setup (assertion giữ nguyên).
- r17-ui: bỏ REC MIDI/AUDIO và hai panel cũ khỏi danh sách hiển thị ở Simple; Mixer có `style.tracks + 2` strip.
- r17b: Tooltip tiếng Anh; bỏ mục 6 (UX REC cũ); menu Edit/Help theo thiết kế mới. r17d: Tooltip tiếng Anh, cuộn lane trước khi kéo.
- **r09, r10, r11, r12 đã loại khỏi hồi quy** (thay bằng r18-multitrack) vì điều khiển nút REC MIDI/AUDIO và panel đã bỏ; tệp giữ lại với ghi chú SUPERSEDED. **Khoảng hở độ phủ**: UI chỉnh latency nudge, UI reset tempo audio, một số chi tiết credit MP3 cũ chưa được test lại theo dạng cũ.

## 3. Lỗi thật tìm thấy và đã sửa
- Mở lại dự án có tick lẻ (số thập phân) bị lỗi → chuẩn hóa khi đọc.
- `data-studio-lang` không được đặt sau reload → đặt ngay khi khởi tạo `i18n.ts`.
- Bảng Section nằm ngoài màn hình nên không kéo từ bảng vào lane Arranger được → chuyển xuống ngay dưới lane.

## 4. Giới hạn đã biết
- Chưa thử thiết bị thật (xem trên).
- Màn hình Admin Style Manager không theo công tắc ngôn ngữ (vẫn tiếng Việt).
- Phím tắt lưu theo trình duyệt/thiết bị, không đồng bộ giữa máy.
- Không có Undo/Redo.
- Audio khóa theo tempo, không co giãn thời gian; thu Loop chỉ một lượt; tối đa một track MIDI + một track Audio arm cùng lúc.
- Quan sát giao diện chưa sửa: nhãn Chord Track có thể bị cắt ở header dính; Inspector ở vùng dưới có thể bị cắt đáy; banner thông báo làm dịch bố cục; Mixer báo CLIP ở +6 dB trên Standard Kit (có từ trước).
- Không làm: công cụ R19 (Split/Glue/Trim/Fade/Piano Roll/Velocity/Quantize), AI Composer, VST, Automation, Time Stretching.

## 5. Nhánh và an toàn
Nhánh `mt-05v2-arranger-studio`. Không merge main, không deploy production (V42 giữ nguyên), không PR, không đổi hạ tầng dùng chung. Không có mẫu âm/ZIP/WAV trong Git. Codex cập nhật staging để nghiệm thu.

## 6. Kiểm tra trước khi triển khai staging

- Sửa CSS để Chord Track nằm ngay dưới thước ô khi cuộn và chữ CLIP không bị cắt trong Mixer. Kiểm tra ca cuộn tới cuối Inspector cho thấy nút thao tác cuối có thể đưa lên trên Transport. Banner thông báo vẫn chiếm chỗ và preset Standard Kit vẫn có thể báo CLIP ở +6 dB; mức gain, dữ liệu Style và xử lý audio giữ nguyên.
- Giữ bản sửa của staging R17C để chuyển chế độ sau khi Save không tự thay cấu hình. R17C đạt 9/9 với fixture đủ sáu Section. Kiểm lại 24 ca R17D và ca kéo Intro/Outro, đổi chế độ, lưu rồi mở lại (xem Audit R17D).
- Bổ sung vào kiểm thử R18 thay thế R09–R12: nhập offset MIDI/audio, audio clip bị chặn khi đổi tempo và mở khóa khi khôi phục tempo gốc, ghi công LGPL và liên kết LAME trong hộp xuất MP3. Các ca migration schema 1, thu và overdub, clip/waveform, Mixer, tệp dự án và xuất WAV/MP3/MIDI vẫn được kiểm bằng Chromium với thiết bị giả lập.
- TypeScript, build Sites và smoke 5/5 đạt. Arranger Vitest đạt 588, bỏ qua 3. Không chạy lại toàn bộ 34 bước hồi quy trong đợt triển khai.
