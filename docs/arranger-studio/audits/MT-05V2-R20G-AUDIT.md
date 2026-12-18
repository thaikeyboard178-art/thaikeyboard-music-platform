# MT-05V2-R20G · Audit · 18/12/2026

Nguồn: `mt-05v2-arranger-studio` @ `bc73309` (R20F). Không deploy, không merge main. V22 sẽ gồm R20D–R20G (Codex chưa deploy).
Yêu cầu của chủ dự án (17/12): (1) thanh transport thấp lại, học cách bố trí Cubase, nhãn ngắn ngay cạnh nút, GIỮ Transpose; (2) bỏ thanh ngang "Fixture Pop R18 · Rev 1 · Pop · 4/4 · AI", đưa tên Style vào đầu hàng Arranger Track giống tên sound ở track MIDI; (3) nút AI tạm thời chuyển vào menu Tools.
Log nằm NGOÀI Git trong `/tmp/claude-0/s/060944055288/scratchpad/r17b/` (`$R`). Các lượt tính chạy ở chế độ FOREGROUND (sau khi phiên bị dừng làm mất lượt nền trước đó).

## Thay đổi

- **Style vào Arranger Track.** `TrackArea` nhận `styleHead`; cột tên của Arranger Track có nút «♪ tên Style» (bấm = mở Load Style, như nút sound của track MIDI) và dòng nhỏ «Rev 1 · Pop · 4/4 [· AI variant]». Phần tử vẫn giữ `data-testid="style-banner"` nên mọi test nạp Style không đổi. Thanh ngang cũ biến mất; chỉ còn dải mỏng `style-notices` khi có cảnh báo (`style-superseded`, `style-withdrawn`, `style-blocked`) và nút Mixer ở bố cục medium. Khi chưa có chordLane (Style bị chặn) banner vẫn hiện ở đầu trang như cũ.
- **AI vào Tools.** Mục «AI Style…» (`menu-ai`) trong menu Tools, khóa với lý do khi chưa có Style; panel AI không đổi.
- **Transport một hàng** từ 1280 px (cao ≈ 56 px, trước ≈ 104 px): nhãn nằm cạnh điều khiển thay vì phía trên, nhãn Metronome → «Metro» (đã duyệt), Transpose giữ nguyên. Section name, dòng «No armed track», đơn vị BPM/st và chữ «Export» trên nút được thu thành «chỉ cho trình đọc màn hình/test» (vẫn trong DOM, không chiếm chỗ); tổng thời lượng «/ 0:30» của ô Time vẫn hiện. Điện thoại: nhãn của hàng cài đặt cũng nằm cạnh điều khiển. Màn 900–1279 px chưa đổi (vẫn bố cục nhiều tầng cũ).
- i18n: thêm «AI Style…», «AI Style», «Load a Style first.», «Ask the AI…», «Style: {name}…», «Metro».

## Kỳ vọng test đổi theo quyết định của chủ dự án (không nới assertion nào khác)
- `check-r16-ai.mjs`: nút AI không còn cạnh Style → mở AI qua `menuItem(p, "menu-ai")`; kiểm có đúng 1 mục `menu-ai` trong menu Tools. `studio-menu.mjs`: thêm `"menu-ai": "tools"`.
- `check-r17b-ux.mjs`: danh sách mục menu Tools = `["MIDI Settings…", "AI Style…", "Audio Setup…"]`; nhãn transport «metro» thay «metronome».
- `check-r18b-workflow.mjs`: nhãn transport «Metro» thay «Metronome».
- `check-r07-studio.mjs:716`: cảnh báo «bản mới hơn» nằm ở `style-superseded` (dải riêng) thay vì trong banner.

## Lượt loại (đã đổi mã/test sau đó) — để minh bạch
- `$R/r20g-attempts/regress-attempt2/summary.txt` (cảnh báo/Tools/Metro chưa cập nhật: r07-studio, r17b-ux fail; các mục dùng Lab fail vì server Lab 4186 đã tắt giữa chừng) → đã sửa test/khởi động lại Lab.
- `$R/r20g-attempts/ux1-FAIL-time-total.log` (exit 1): `check-r17b-ux` phát hiện tôi đã ẩn mất «/ 0:30» (tổng thời lượng) của ô Time → khôi phục.
- `$R/r20g-attempts/regress-attempt3` + `attempt3-*.log`: chạy nền đạt hết nhưng sau đó tôi thu hẹp thêm khoảng cách → toàn bộ lượt phải chạy lại. Tiến trình nền bị mất khi phiên dừng.

## Lượt tính (mã chốt, foreground) — lệnh · log · exit
Nhóm hồi quy: `bash $R/run-part.sh r20g-fg <các bước>` (cùng lệnh với `run-all.sh`, chia nhóm ≤ 9 phút); tổng hợp `$R/regress-r20g-fg/summary.txt` (32 mục, mỗi mục `exit 0`, kết thúc `FINISHED`); log từng mục `$R/regress-r20g-fg/<mục>.log`.

| Mục | Kết quả |
|---|---|
| tsc | exit 0 |
| Vitest Module 5 / toàn bộ | exit 0 · 675 + 3 bỏ qua / 2.272 + 3 bỏ qua |
| python, build-static, build-sites, build-lab, test-sites | exit 0 |
| check-config-restore, style-manager, core-sound, audition-lab, style-isolation, live24, r05a-mix, style-server, style-recovery, r06-workflow, r06b-admin | exit 0 |
| check-r07-studio, r08-integration, r13-simple, r16-ai, r16e-lab-editor, r16f-midi-editor, r17-ui | exit 0 |
| check-r17b-ux (trong hồi quy) | exit 0 · 13/13 |
| check-r17c-defaults / r17d-ux | exit 0 · 9/9 / 25/25 |
| check-r18-multitrack | exit 0 · 37/37 |
| check-r18b-workflow / r16d-editor | exit 0 · 22/22 / exit 0 |

Các kiểm tra riêng (lệnh: `ARRANGER_CORE_SOUND_ASSETS=…/sound-assets-r18c bash $R/run-ux.sh <tag> <check>.mjs`):

| Lượt | Log | Exit | Kết quả |
|---|---|---|---|
| check-r17b-ux lượt 1 | `$R/r20gfg-ux1.log` | 0 | 13/13 |
| check-r17b-ux lượt 2 (không sửa gì giữa các lượt) | `$R/r20gfg-ux2.log` | 0 | 13/13 |
| check-r17b-ux lượt 3 | `$R/r20gfg-ux3.log` | 0 | 13/13 |
| check-r18-multitrack Personal (`ARRANGER_TEST_PERSONAL=1`, tag `r20gfg-personal`) | `$R/r20gfg-personal.log` | 0 | 38/38 |
| check-r20b-studio | `$R/r20gfg-r20b-studio.log` | 0 | 7/7 |
| check-r20b-storage | `$R/r20gfg-r20b-storage.log` | 0 | 5/5 |

Ở mọi lượt tính không có retry; mỗi script chạy một lần trọn vẹn. (Lượt `r20gfg-ux3` bị hệ thống chuyển sang nền sau 10 phút nhưng vẫn chạy trong cùng lượt trả lời và kết thúc exit 0.)

## Ảnh trước/sau (ngoài Git)
`/tmp/claude-0/s/060944055288/scratchpad/deliver/r20g/{before,after}-{1440,1024,390}.png` — trước = lượt R20F (`out-r20f-r18`), sau = lượt tính này (`out-r20g-fg-r18`). Ở 1440 px thanh transport cao ≈ 56 px (trước ≈ 104 px), thanh Style ngang đã bỏ; timeline thêm ≈ 100 px chiều cao.

## Giới hạn / chưa làm
- Ở 1440 px, chữ «TEMPO» ở đầu hàng cài đặt bị cắt khoảng vài px (vùng cuộn ngang của `.as-controls`); ô nhập tempo vẫn dùng được. Chưa sửa để không phải chạy lại toàn bộ.
- Màn 900–1279 px và điện thoại 390 px chưa thu thanh transport thành một hàng (điện thoại ≈ 120 px, nhưng đã bỏ thanh Style ≈ 50 px). Cần chỉ đạo nếu muốn tiếp.
- Tên Style dài bị cắt «…» trong cột 150–208 px (chính sách tooltip không cho hiện tên đầy đủ).
- Không nghe âm thanh; không thử trên phần cứng.
- Baseline gợi ý cho CLAUDE.md: Vitest Module 5 675+3 · toàn bộ 2.272+3 · r18-multitrack 37 (Personal 38) (chưa sửa CLAUDE.md).
