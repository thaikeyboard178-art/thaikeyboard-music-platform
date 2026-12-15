# MT-05V2-R18 — Khảo sát R17D và thiết kế Multitrack Recording

## 1. Hiện trạng (R17D, `569c58f`)
- Một dự án (`StudioProject`, `schemaVersion: 1`) giữ **một** `performance` (MIDI, một track "Biểu diễn") và **một** `audioTake` (một bản thu mono). Mẫu âm thanh nằm trong IndexedDB (`take-storage.ts`), tệp dự án chỉ giữ mô tả → xuất dự án không mang theo âm thanh.
- Player (`player.ts`) có đúng **một** `PlayerClip` (`setClip`); MIDI thu thêm vào bản nhạc đệm bằng `withPerformance`; export `renderMix` trộn **một** clip audio sau khi render.
- Transport có hai nút REC (MIDI, AUDIO) riêng; hai panel PerformancePanel / AudioTakePanel.
- Khả dụng và giữ nguyên: Engine/Sampler (`playClip(trackId, buffer, …)` đã có bus theo `trackId`), `schedule.clipPieces`, `mixTakeInto`, `MixerSettings` theo `trackId`, `PerformanceRecorder` (MIDI → nốt theo tick), `capture.ts` (thu audio + bù trễ), `mp3.ts`, `midi-export.ts`.

## 2. Mô hình mới (`schemaVersion: 2`)
```
RecTrack { id, kind: "midi" | "audio", name, color, instrumentId? (midi), inputLabel? (audio),
           mix { gainDb, pan, mute }, hidden? }            // thứ tự = thứ tự mảng
MidiClip  { kind: "midi",  id, trackId, name, startTick, lengthTicks, notes[] (tick TƯƠNG ĐỐI clip) }
AudioClip { kind: "audio", id, trackId, name, startTick, assetId, tempoBpm, sampleRate, frames, compensationMs }
project.recTracks: RecTrack[]   project.clips: (MidiClip | AudioClip)[]
```
- **Chord Track** và **Arranger Track** là track ảo: lấy từ `globalProgression` / `sections` (không đổi, không có trong `recTracks`).
- Track thu (`rec-<id>` trong Engine): MIDI → thêm vào `score.style.tracks` + sự kiện nốt (cùng bộ phát, cùng sampler); audio → bus `rec-<id>` + `PlayerClip[]`.
- Ẩn track ở Simple không xóa dữ liệu: Simple chỉ không vẽ/không cho thao tác Track; **vẫn phát và xuất** các track thu (giữ trong dự án). Đổi chế độ không chạm `recTracks/clips`.

## 3. Migration v1 → v2 (không mất dữ liệu)
- `readProject` đọc v1 và v2. v1: `performance` có nốt → MIDI track "MIDI 1" (cùng âm sắc, mix) + một MidiClip (startTick = nốt đầu, nốt đổi sang tương đối). `audioTake` → Audio track "Audio 1" + AudioClip (`assetId = take.id`, khóa IndexedDB **không đổi** nên mẫu cũ vẫn tìm thấy).
- Luôn ghi v2. Dự án v1 đã lưu không bị sửa trên đĩa cho đến khi người dùng Save.
- Tệp dự án (Export Project): v2 kèm `assets` (PCM 16-bit mã hóa base64) để chuyển giao đầy đủ; Import ghi assets vào IndexedDB. Tệp v1 cũ nhập được (không có assets: như R10, audio chỉ có nếu máy còn mẫu).

## 4. Thu âm
- Một nút **Record** ở Transport. Điều kiện: ít nhất một track thu hợp lệ đang **Record Arm** (MIDI cần thiết bị MIDI; audio cần micro đã cho phép). Nếu không: nút vô hiệu + Tooltip nói lý do.
- Mỗi lần thu tạo **clip mới** trên track đang arm (không ghi đè clip cũ). Clip chồng nhau đều phát. Đây thay cho "punch-in merge" của R09.
- Đồng thời tối đa một MIDI + một Audio (một nguồn vào mỗi loại); arm thêm track cùng loại sẽ bỏ arm track trước (Tooltip nói rõ).
- Overdub: Player phát nhạc đệm + mọi clip khác trong lúc thu. Count-in và Metronome như hiện tại; bù trễ giữ `capture.ts`.
- **Loop**: thu trong Loop dừng ở cuối vùng Loop và báo ("Recording stops at the end of the loop"); không ghi đè âm thầm theo vòng.
- Mất thiết bị / quyền micro: thu dừng an toàn, giữ phần đã thu thành clip, báo lỗi.

## 4b. Giới hạn đã biết (từ R10, giữ)
- Audio không giãn theo tempo: mỗi AudioClip khóa ở `tempoBpm` lúc thu; đổi tempo thì clip đó im và báo (không giả vờ time-stretch).
- Không tự chuyển giọng bản thu khi đổi hợp âm.

## 5. Thứ tự triển khai
A. `studio/tracks.ts` (kiểu, migration, thao tác track/clip, bản nhạc có track thu) + Vitest → B. Player nhiều clip + export nhiều clip + MIDI nhiều track → C. Lưu/mở/nhập/xuất dự án v2 + assets → D. UI Studio (Track List, Timeline chung, Inspector, Mixer, Record chung) → E. Key Commands, Preferences + i18n EN/VI, User Guide → F. Chromium hành trình 20 bước, regression, Audit.
