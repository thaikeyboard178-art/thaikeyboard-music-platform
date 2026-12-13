# Audit MT-05V2.R16D — Visual Style Editor

Nhánh `mt-05v2-arranger-studio`. Production giữ V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`. Không merge `main`, không deploy, không PR.

## 1. Phạm vi

Thêm **Style Editor trực quan (chỉ xem)** vào Admin Style Manager, đọc dữ liệu Style thật từ Arranger Engine, theo ba chế độ kiểu FL Studio:

| Chế độ | Tham chiếu | Nội dung |
| --- | --- | --- |
| Pattern | Channel Rack | Mỗi track một hàng; track trống/bộ gõ tách thành từng hàng theo **tên âm trống** (Kick, Snare, Hi-hat đóng…) |
| Piano Roll | Piano Roll | Một track: cao độ, vị trí, độ dài, velocity (làn velocity); track trống hiện tên âm, không hiện phím piano |
| Arrangement | Playlist | Track × 6 section (Intro, Main A, Fill A, Main B, Fill B, Outro), clip có xem trước nốt, đánh dấu pattern lặp |

Chọn section bằng chip (section rỗng bị gạch và đánh dấu). Phóng to/thu nhỏ (nút, thanh trượt, Ctrl/⌘ + cuộn), cuộn hai chiều, chiều cao hàng (Piano Roll), "Theo con trỏ". Con trỏ phát đồng bộ với bộ phát của Style Manager.

**Phân biệt hai lớp dữ liệu** (nút Nguồn / Thực tế / Cả hai): *Nguồn* là sự kiện pattern lưu trong Style (nốt CASM với `sourceMidi`, quy tắc bass, voicing, degree, strum); *Thực tế* là nốt Engine phát sau khi áp hợp âm (`compileDocumentSection`). Hai lớp liên kết bằng `sourceKey`; bấm một nốt hiện chi tiết Nguồn và Thực tế ở thanh kiểm tra phía dưới.

Không dùng dữ liệu minh họa hay pattern giả: mọi nốt đến từ `StudioStyle` và `Playable.score` của Engine.

## 2. Kiến trúc

Thư mục `client/src/modules/arranger-studio/style-editor/`:

| Tệp | Vai trò |
| --- | --- |
| `model.ts` | View model thuần (không React): `buildStyleView(playback, {chords, tempoBpm})` dựng `SourceNote`/`RealNote` cho cả 6 section; `playheadIn`, `selectionScope`, `EditScope` |
| `model.test.ts` | 9 test |
| `drum-names.ts` | Tên âm trống (`canonicalHit`), thứ tự hàng, tên cao độ |
| `layout.ts`, `parts.tsx` | Hằng số bố cục, thước, con trỏ, biến CSS lưới |
| `PatternView.tsx`, `PianoRollView.tsx`, `ArrangementView.tsx` | Ba chế độ |
| `StyleEditor.tsx`, `style-editor.css` | Khung, thanh công cụ, thanh kiểm tra; giao diện tối thang màu thương hiệu `#FF583B`, CSS giới hạn trong `.vse` |

Tích hợp: một tệp hiện có của Module 5, `style-manager/SavedStyleEditor.tsx` (thêm import và một phần tử `<StyleEditor …/>`; dùng chung bộ phát, hợp âm, tempo của editor, không tạo bộ phát mới). **Không** sửa Engine, Sound Library, Module 1–4, Piano Academy, hạ tầng chia sẻ.

**Sẵn sàng cho bước sau (chưa làm):** mỗi nốt có khóa ổn định `section/track/eventIndex@loop`; `EditScope { styleId, sectionType, trackId?, barRange?, eventIndexes? }` và callback `onScopeChange` mô tả vùng đang chọn, là đầu vào chung cho chỉnh sửa MIDI và cho tái tạo AI theo track/section. Lớp Nguồn tách khỏi lớp Thực tế nên chỉnh sửa sau này ghi vào sự kiện pattern rồi biên dịch lại.

## 3. Giới hạn trung thực

- **Chỉ xem.** Chưa chỉnh nốt, chưa lưu thay đổi, chưa tái tạo AI, chưa API trả phí.
- Chỉ xuất hiện khi mở Style từ **thư viện** (Quản lý kho → Mở trong editor). **Chưa** gắn vào Style Import Lab (màn nhập file).
- Style có lệch nhịp (ví dụ Funk Pop Rock gốc chỉ khoảng 39% nốt khớp lưới 16) được vẽ ở tick thật, không ép lưới.
- Pattern ngắn hơn section được Engine lặp lại; Editor vẽ lặp đúng chu kỳ và ghi nhãn.
- Hợp âm không hợp lệ: lớp Thực tế của section đó báo lỗi, lớp Nguồn vẫn hiện.
- Tôi không nghe được âm thanh; kiểm tra đồng bộ con trỏ là so vị trí con trỏ với ô nhịp của thanh transport.

## 4. Kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| `tsc --noEmit` | sạch |
| Vitest model Style Editor | 9/9 |
| Vitest Arranger Studio | 522 đạt (+3 bỏ qua) (513 + 9) |
| Vitest toàn bộ | 2119 đạt (+3 bỏ qua) (2110 + 9) |
| Chromium `tools/check-r16d-editor.mjs` | 12 mục (xem dưới) |
| Hồi quy đầy đủ | xem mục 5 |

Chromium R16D: ba chế độ + sáu chip section (Intro/Outro rỗng được đánh dấu); số hàng Pattern = số track (8); tên âm trống (Hi-hat đóng, Snare, Scratch A, Hi-hat mở, Kick), không có tên phím piano trên hàng trống; lớp Nguồn/Thực tế tách (144 nguồn / 126 thực tế ở Main A); zoom 1304→2576 px và cuộn ngang; Piano Roll nốt có tên cao độ (track giai điệu) và tên âm (trống), làn velocity, thanh kiểm tra Nguồn + Thực tế; Arrangement 8 × 6 clip (16 clip rỗng), nháy đúp mở Piano Roll; con trỏ phát hiện khi phát, tiến theo bộ phát, khớp ô nhịp transport, biến mất khi dừng; đổi chuỗi hợp âm đổi nốt Thực tế và không đổi Nguồn; không tràn ngang ở 390×844; không lỗi console.

Lỗi tìm thấy và sửa trong lúc kiểm thử: lớp nốt Nguồn (viền) nằm trên nốt Thực tế chặn chuột khi chọn nốt Thực tế; ở chế độ "Cả hai" nốt Nguồn giờ không nhận chuột (chọn Nguồn bằng lớp Nguồn). Tên thuộc tính (`data-vse-track`) và nhãn nút phát ("… trong Style Editor") được chọn để không trùng bộ kiểm tra cũ; không sửa kiểm thử cũ nào.

## 5. Hồi quy đầy đủ

**Lần chạy đầu** (`regress-first`, runner R16B + thêm `check-r16d-editor`): 26/28 bước đạt, **2 bước lỗi**:

1. `vitest-full`: 1 test lỗi, `piano-academy/progress-integrity.test.tsx` ("Unable to find … Completed 1"), 2118 đạt. Tệp không liên quan Module 5 và không bị sửa. Chạy lại riêng: 12/12 đạt. Nghi ngờ do tải máy lúc chạy song song, **chưa xác định nguyên nhân gốc**.
2. `check-r07-studio`: dừng ở mục 10 (rời Studio), "Play is disabled" (sau 27 PASS). Chạy lại nguyên bộ: **30/30 đạt**. Bộ kiểm tra này là Arranger Studio của học viên, không dùng Style Editor; R16D không sửa Studio. Chưa xác định nguyên nhân gốc của lần lỗi đầu (nghi do tải).

Mọi bước còn lại đạt ở lần đầu: tsc, Vitest Arranger (522), Python, build static/sites/lab, test sites, config-restore, Style Manager (32, kể cả luồng mở Style trong editor có Style Editor mới), Core sound, Audition Lab, isolation, live24, R05A mix, style server, recovery, R06 workflow, R06B admin, R08–R13, R16 AI, **R16D editor (12)**.

Không sửa kiểm thử cũ nào để qua; không có kỳ vọng cũ nào bị thay đổi.

## 6. Kiểm tra với Funk Pop Rock thật (nội bộ)

Cùng bộ kiểm tra với file `.prs` Yamaha tham chiếu (chỉ nội bộ, không đưa vào Git; ảnh nằm ở gói bàn giao): 10 track, Main A 558 nốt nguồn → 526 nốt thực tế; 12/12 mục đạt. Có một hàng trống hiện là "Nốt MIDI 26" vì âm đó chưa có tên trong bảng tên âm trống (hiển thị trung thực, không đoán tên).

## 7. Việc còn lại / câu hỏi phê duyệt

Chưa nghiệm thu chất lượng âm nhạc và giao diện bằng mắt người dùng. Bước kế tiếp đề xuất (cần duyệt riêng): gắn vào Style Import Lab; chỉnh sửa nốt (ghi vào sự kiện pattern); tái tạo AI theo track/section dùng `EditScope`.

## 8. Bổ sung R16E — tích hợp vào Style Import Lab (được owner đồng ý)

Style Editor giờ có trong **Style Import Lab** (màn Upload → Nghe thử → Tinh chỉnh) và vẫn có trong editor của Style lấy từ kho.

- **Dữ liệu:** Style đang import/chỉnh sửa, dựng bằng cùng `compileSffStyle` mà bộ phát dùng, theo ánh xạ section, âm sắc, mixer, hợp âm và tempo hiện tại; chỉ dựng khi panel đang mở.
- **Một bộ phát, một mixer, một transport:** Editor không có audio, Mixer hay thanh transport riêng. Nút Phát/Dừng của Editor gọi `play`/`resetPlay` của Lab; con trỏ đọc tick của bộ phát Lab. Kiểm thử xác nhận chỉ có 1 transport, 1 Master, 0 mixer trong Editor, và danh sách track của Editor trùng với mixer của Lab.
- **Đồng bộ:** section vừa phát từ Lab được chọn trong Editor (prop `section`); track chọn ở hai phía dùng chung (bấm tên track trong Mixer ↔ chọn track ở Piano Roll; prop `focusTrackId`, `onScopeChange`; hàng mixer được tô viền cam); ô "Vòng hợp âm" của Lab điều khiển nốt Thực tế của Editor; con trỏ khớp ô nhịp của transport.
- **Thu gọn:** panel `StyleEditorPanel` (`<details>`), **mặc định thu gọn trong Lab** (không làm nặng quy trình), mặc định mở trong editor của kho (giữ hành vi R16D). Khi thu gọn không dựng gì.
- **Tệp đổi:** `style-import-lab/StyleImportLab.tsx` (thêm panel, state track/section, `editorPlayback`), `style-import-lab/TrackMixer.tsx` (hai prop tùy chọn `focusTrackId`, `onFocusTrack`), `style-manager/SavedStyleEditor.tsx` (bọc bằng panel), `style-editor/StyleEditor.tsx` (hai prop tùy chọn), `style-editor/StyleEditorPanel.tsx` (mới), CSS. Không đổi Engine, Sound Library, Module 1–4, Piano Academy; chưa chỉnh nốt MIDI, chưa API AI trả phí.
- **Lỗi tìm thấy khi kiểm thử:** mở panel ở 390 px làm cả trang rộng ra (696 px tràn ngang) do phần tử cha không co; sửa bằng `min-width:0; max-width:100%` cho panel. Một vòng lặp đồng bộ track giữa Lab và Editor (callback không ổn định) được chặn bằng `useCallback`.
- **Kiểm thử:** `tools/check-r16e-lab-editor.mjs` (Chromium, Lab): panel thu gọn mặc định và không dựng gì; không trùng bộ phát/transport/mixer; cùng danh sách track; Lab phát → Editor đổi section, con trỏ khớp ô nhịp; Phát/Dừng trong Editor đi qua bộ phát Lab; đồng bộ track hai chiều; hợp âm của Lab đổi nốt Thực tế, nguồn giữ nguyên; ba chế độ hoạt động; thu gọn rồi vẫn nghe thử bình thường; không tràn ngang 390×844; không lỗi console. Chạy lại `check-r16d-editor` (12 mục) sau thay đổi CSS: đạt.

### Hồi quy đầy đủ cho R16E

Lần chạy đầu (`regress-first`, runner R16D + `check-r16e-lab-editor`): tsc, Vitest Arranger 522 (+3 bỏ qua), Vitest toàn bộ, Python, build static/sites/lab, test sites và mọi check Chromium đạt (kể cả R16D editor 12 và R16E Lab editor), **trừ `check-r07-studio`**: dừng ở mục 10 với "Play is disabled" sau 27 PASS, giống lần chạy đầu của R16D.

Điều tra, trung thực về mức chắc chắn:
- Chạy lại riêng `check-r07-studio` trên cây hiện tại: **30/30 đạt** (hai lần, một lần sau `check-r06b-admin` theo đúng thứ tự runner: cũng 30/30).
- Chạy toàn bộ hồi quy trên commit R16C `55838e8` (chưa có Style Editor) trong cùng điều kiện: `check-r07-studio` đạt 30/30, nhưng **`check-core-sound` lại lỗi** (exit 1) ở lần đó, tức bộ kiểm tra Chromium dài có lỗi chập chờn ở nhiều bước, không chỉ ở một bước.
- Mã bị lỗi (Studio của học viên) không import Style Editor; `check-r07-studio` kiểm `Play` ngay sau khi mở dự án mà không chờ nó sẵn sàng (`play()` ném lỗi nếu nút còn bị khóa).
- **Kết luận:** nghi là lỗi thời điểm khi máy tải nặng, **chưa chứng minh được nguyên nhân gốc**, và không thể loại trừ hoàn toàn ảnh hưởng của thay đổi (hai lần lỗi trong hai lần chạy đầy đủ trên cây mới; không lần nào trên cây cũ). Không sửa kiểm thử cũ để qua. Đề nghị Codex chạy lại `check-r07-studio` trên staging; nếu còn lỗi lặp lại, báo để điều tra.
