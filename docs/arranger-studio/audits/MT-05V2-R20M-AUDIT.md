# R20M · Audit

Nguồn: `mt-05v2-arranger-studio @ d15360b` (mã = 20d6244). Chỉ sửa `client/src/modules/arranger-studio/` và tài liệu. Không đụng đăng nhập, D1, Worker, máy chủ Style Library. Không deploy, không merge main.

Log và ảnh nằm ngoài Git, trong `/tmp/claude-0/s/060944055288/scratchpad/` (viết tắt `SP`).

## 1. Fixture và so sánh trước/sau

Mỗi fixture là một tệp `.tkarranger.json` thật trong `studio/fixtures/r20m/`. Giá trị "trước" (golden) do đường biên dịch cũ của d15360b sinh ra (lệnh `R20M_WRITE_FIXTURES=1 pnpm exec vitest run …/harmony-upgrade.test.ts -t writes`, log `SP/r17b/r20m/fixtures-write.log`, exit 0). Test mở tệp bằng `readProject`, đổi sang một dãy, rồi so với golden: danh sách sự kiện (track, tick, cao độ, velocity, độ dài) giống từng sự kiện, đoạn hợp âm giống, MIDI xuất ra giống từng byte, vòng Loop, `describePosition` từng phách, độ dài dãy bằng độ dài hài hòa của bài, nâng cấp hai lần không đổi thêm, lưu rồi đọc lại, dữ liệu đầu vào không bị sửa.

| Fixture | Trường hợp | Nhịp | Số sự kiện (cũ) | Tick | Kết quả sau |
|---|---|---|---|---|---|
| multi-chord-bar | several chords in one bar | 4/4 | 8 | 15360 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| slash-chord | slash chords | 4/4 | 8 | 15360 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| same-type-twice | the same Section type three times with different chords | 4/4 | 24 | 46080 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| loop-longer | own loop longer than the bars that play (only the played part counts) | 4/4 | 10 | 19200 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| loop-shorter | own loop shorter than the bars (it repeats), and a one-bar loop over three repeats | 4/4 | 26 | 49920 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| intro-outro | Intro (no harmony) and Outro | 4/4 | 11 | 23040 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| fills | Fill between Mains | 4/4 | 20 | 38400 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| meter-6-8 | 6/8 | 6/8 | 12 | 17280 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| meter-3-4 | 3/4 | 3/4 | 20 | 28800 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| transpose-up | transpose +5 | 4/4 | 16 | 30720 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| transpose-down | transpose -3 | 4/4 | 16 | 30720 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| loop-song | Loop on: whole song | 4/4 | 12 | 23040 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| loop-section | Loop on: one Section | 4/4 | 16 | 30720 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| continuous-repeat | Section cut from Global (continuous harmony) with repeats | 4/4 | 18 | 34560 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| held-bars | held bars (empty bars keep the chord) | 4/4 | 16 | 30720 | sự kiện, đoạn hợp âm và MIDI giống từng byte |
| everything | Intro, repeats, Fills, Outro, several chords per bar, slash chord, transpose 2, Loop | 4/4 | 41 | 80640 | sự kiện, đoạn hợp âm và MIDI giống từng byte |

Thêm: tệp schema 1 (`schema1-multi-chord-bar`) đạt như trên. Dự án Global cũ trả về chính đối tượng đó, không đổi. Section không có hợp âm riêng dùng cửa sổ của dãy Global cũ (Em Am Dm G C Am F G). Dự án không có section hài hòa chỉ đổi chế độ. Lịch sử Undo/Redo nâng cấp đủ bước. Giới hạn: 2×64×16 ô thu về chu kỳ 4; 17 section khác nhau (1088 ô, không có chu kỳ) giữ dạng "section" và vẫn chơi được.

Ghi chú: fixture `section-without-chords` (có tệp trong thư mục) là dự án mà **mã cũ cũng báo lỗi** "Chưa có ô hợp âm nào", nên không có "trước" để so; chỉ kiểm hành vi mới ở mục trên.

Schema 2 có âm thanh nhúng: bước đổi chỉ thay trường hợp âm, không chạm phần nhúng. Test dùng tệp schema 1 và schema 2 không có âm thanh nhúng; phần nhúng không có test riêng trong R20M.

## 2. Đối chứng âm (negative control)

Cố ý làm hỏng bộ đổi (bỏ hợp âm thứ hai trong mỗi ô: `bar.chords.slice(0, 1)` ở dòng 22 của `harmony-upgrade.ts`). Chạy `pnpm exec vitest run …/harmony-upgrade.test.ts`: **8 test FAIL, 16 pass**, exit 1 (multi-chord-bar, slash-chord, meter-6-8, meter-3-4, transpose-up, held-bars, everything, tệp schema 1). Log `SP/r17b/r20m/negative-control.log`. Đã khôi phục mã (khớp bản sao gốc), chạy lại xanh (mục 4).

## 3. Chromium: dự án cũ mở thật

`tools/check-r20m-harmony.mjs`, chạy hai lần trên cùng dự án cũ ("Bài hợp âm Section cũ", transpose 2, 4 vòng khác hình dạng):
- Trước (mã d15360b trong worktree phụ): log `SP/r17b/r20m-before.log`, exit 0, 17 khối hợp âm.
- Sau (mã R20M): log `SP/r17b/r20m-after-final.log`, exit 0, 11 kiểm tra đạt.

Kết quả sau: mở từ localStorage (tải lại rồi Open Project) và từ tệp JSON đều ra đúng 17 khối hợp âm và đúng 4024 byte MIDI như app cũ, phát/dừng được, hiện "Saved" và bản đã lưu vẫn là dạng cũ sau khi mở. Bấm Save mới ghi `harmonyMode: "global"` không còn hợp âm theo section. Không có nút Global/Section ở Studio, Simple, EN, VI; nhãn "Xuất" ở tiếng Việt. Transport ở 1920, 1440, 1024, 667×375: ba khung cùng đỉnh (lệch ≤1 px), khoảng 12 px, tâm cụm lệch 0,0 px (ngưỡng 8), không cuộn ngang. Record tròn 38 px bằng Pause/Stop, chấm lệch 0,00 px. Export cùng hàng và cùng cao 32 px với Loop/Metronome/Count-in (ngưỡng 2 px), nhãn nằm trên. Cụm nằm bên trái vùng nút chat ở 1024/1440/1920. Record khóa: `disabled`, độ mờ 0,55.

Ảnh (ngoài Git): `SP/deliver/r20m/before-transport-{1920,1440,1024,667x375}.png` và `after-transport-…png`.

Giới hạn 667×375: cụm rộng khoảng 628 px, căn giữa thì nút Export (x 585–615, y ≥ 338) chạm vùng nút chat Sites. Ở ≥1024 không chạm. Không kiểm vùng chat ở 667×375 vì không thể thỏa cả hai yêu cầu. Cần chủ dự án quyết.

## 4. Lệnh, log, exit (lượt cuối trên mã cuối)

Thư mục `SP/r17b/regress-r20m-final/` (tóm tắt `summary.txt`), trừ khi ghi khác.

| Lệnh / bài | Log | Exit |
|---|---|---|
| pnpm exec tsc --noEmit -p tsconfig.json | regress-r20m-final/tsc.log | 0 |
| vitest Module 5 (64 tệp, 711 pass, 3 skip) | regress-r20m-final/vitest-arranger.log | 0 |
| vitest toàn bộ (206 tệp, 2308 pass, 3 skip), lượt 3 | regress-r20m-final/vitest-full.log | 0 |
| python (4 bài) | regress-r20m-final/python.log | 0 |
| pnpm build:sites, test:sites, build:static, build lab | build-sites.log, test-sites.log, build-static.log, build-lab.log | 0, 0, 0, 0 |
| check-r20m-harmony (sau) | SP/r17b/r20m-after-final.log | 0 |
| check-r17b-ux lần 1, 2, 3 | SP/r17b/r20m-final-r17b-1.log … -3.log | 0, 0, 0 (14/14) |
| check-r17d-ux | SP/r17b/r20m-final-check-r17d-ux.log | 0 (25/25) |
| check-r18b-workflow | SP/r17b/r20m-final-check-r18b-workflow.log | 0 (22/22) |
| check-r20b-studio | SP/r17b/r20m-final-check-r20b-studio.log | 0 |
| check-r18-multitrack thường | SP/r17b/r20m-final-r18.log | 0 (38/38) |
| check-r18-multitrack Personal (`ARRANGER_TEST_PERSONAL=1`) | SP/r17b/r20m-final-personal.log | 0 (39/39) |
| check-r08-integration, r13-simple, r16-ai, r17c-defaults | regress-r20m-final/<tên>.log | 0 |
| check-r16e-lab-editor, r16f-midi-editor, r16d-editor (có máy chủ Lab 4186) | regress-r20m-final/<tên>.log | 0 |
| check-config-restore, style-manager, core-sound, style-server, style-recovery, r06-workflow (có máy chủ Lab) | regress-r20m-final/<tên>.log | 0 |
| check-style-isolation, r06b-admin, audition-lab, live24, r05a-mix | regress-r20m-final/<tên>.log | 0 |

Máy chủ Lab 4186 do mình khởi động rồi tắt (theo tiến trình đã khởi động).

### Không đạt, có sẵn ở mã gốc d15360b (không do R20M)
- `check-r07-studio`: exit 1 tại dòng `getByTestId("open-mixer")` (không còn trong mã). Trên d15360b cũng exit 1: `SP/r17b/r20m/before-check-r07-studio.log`. Phần hợp âm R20M của bài này đã chạy và đạt trước điểm lỗi.
- `check-r17-ui`: exit 1 tại dòng 381 (`.as-right` không còn). d15360b cũng exit 1: `SP/r17b/r20m/before-check-r17-ui.log`. Đã sửa kỳ vọng Global/Section trong bài này, nhưng bài dừng sớm hơn nên kiểm tra mới ở dòng 440 chưa chạy tới. Hai bài này đã lỗi thời từ trước R20M; không sửa vì ngoài phạm vi và không nới kiểm tra. Đề nghị Reviewer quyết.

### Lượt lỗi hoặc thử lại (không tính)
- vitest toàn bộ lượt 1 và 2: mỗi lượt 1 lỗi ở `piano-academy/piano-reading-lesson.test.tsx` (hai test khác nhau mỗi lượt), log `vitest-full-try1-FAILED.log`, `vitest-full-try2-FAILED.log`. Piano Academy chạy riêng đạt trên mã R20M và d15360b (134/134: `SP/r17b/r20m/piano-academy-r20m.log`, `piano-academy-d15360b.log`). Lượt 3 xanh toàn bộ. Đây là test chập chờn khi máy tải, ngoài Module 5.
- check-r17b-ux lượt đầu: exit 1 do kỳ vọng R20H "Transport không có nhãn chữ export"; sửa theo quyết định 19/12 (mục 5), chạy lại ×3 xanh. Log `SP/r17b/r20m-final-r17b-try1-FAILED.log`.
- check-r18b-workflow lượt đầu: exit 1, cùng lý do; log `SP/r17b/r20m-final-check-r18b-workflow-try1-FAILED.log`.
- config-restore, style-manager, core-sound lượt đầu thiếu máy chủ Lab (ERR_CONNECTION_REFUSED), log `*-try1-nolabserver-FAILED.log`; lượt có máy chủ đạt.
- Các lần chuẩn bị `r20m-before` (đường dẫn sai, thiếu dist) và vitest Module 5 trước khi sửa: không tính.

## 5. Test đổi kỳ vọng (quyết định chủ dự án 19/12 thay "Global Chords + Section Chords")

- `studio/chord-lane.test.ts`: test Section Chords đổi thành "một dãy hợp âm cho cả bài".
- `studio/project.test.ts`: bỏ hai test R18C về `inheritSectionChords` (hàm đã xóa); test "Section Mode" đổi tên thành đường đọc cũ, chỉ để đọc dự án cũ.
- `ui/tips.test.ts`: bỏ thuật ngữ Global/Section Chords; thêm test khẳng định chúng đã biến mất.
- `tools/check-r07-studio.mjs`, `check-r17-ui.mjs`, `check-r17d-ux.mjs`, `check-r17b-ux.mjs`, `check-r18b-workflow.mjs`, `studio-menu.mjs`: bỏ thao tác nút Global/Section, khẳng định không còn nút; menu Edit không còn "Copy Global Chords to Section".
- `check-r17b-ux.mjs`, `check-r18b-workflow.mjs`: Export có nhãn chữ (R20H quy định không có), đổi theo mục 4 của quyết định 19/12. Bài R18C "Global → Sections chia tám ô" thay bằng: dãy gõ vào giữ nguyên, không có nút chuyển.
- Không nới ngưỡng, không tăng timeout.

## 6. Personal Style / Style

Hợp âm thuộc Project. Mã Style, Personal Style và máy chủ Style Library không bị sửa. `check-r18-multitrack` Personal đạt 39/39 (mục 4).

## 7. Việc còn lại cho Reviewer

1. Hai bài lỗi thời `check-r07-studio`, `check-r17-ui` (mục 4).
2. Cỡ 667×375: cụm Transport và nút chat (mục 3).
3. Chưa nghe âm thanh; chưa thử trên thiết bị thật.
