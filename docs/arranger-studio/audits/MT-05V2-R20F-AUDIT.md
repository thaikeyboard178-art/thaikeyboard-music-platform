# MT-05V2-R20F · Audit · 17/12/2026

Nguồn: `mt-05v2-arranger-studio` @ `89a51b8` (R20E). Không deploy, không merge main, không đổi Module khác.
Mọi log nằm NGOÀI Git, trong `/tmp/claude-0/s/060944055288/scratchpad/r17b/` (viết tắt `$R`). Lệnh chạy một check: `ARRANGER_CORE_SOUND_ASSETS=…/sound/sound-assets-r18c bash $R/run-ux.sh <tag> <check>.mjs` (Miniflare 3, mẫu âm cục bộ khớp manifest, sau `pnpm build:sites`). Hồi quy đầy đủ: `bash $R/run-all.sh r20f`.

## Lỗi #1 — vạch chạy (playhead) lệch (chủ dự án báo, điện thoại 390 px)

**Nguyên nhân.** `TrackArea.tsx` giữ `headWidth = 208` cố định trong JS, còn `studio.css` đặt cột tên track 150 px khi cửa sổ ≤ 900 px. Vạch chạy, tự cuộn theo vạch và nút Fit dùng số 208 → lệch 58 px (điện thoại, máy tính bảng, cửa sổ hẹp).

**Sửa — một nguồn sự thật.** Chiều rộng cột tên track là biến CSS `--as-head-w` trên `.as-ta-inner` (208 px; 150 px khi ≤ 900 px). `flex-basis` của cột, bề rộng vùng cuộn và `left` của vạch chạy đều là `calc(var(--as-head-w) + …px)`. Mã JS không giữ bản sao nào: `studio/timeline-geometry.ts` (`measureHead` đọc cột đang hiển thị, `contentX`, `followScroll`, `tickToPx`, `pxToTick`) dùng cho tự cuộn và Fit. Vạch chạy thêm `margin-left: -1px` để TÂM vạch 2 px nằm đúng mép ô.

**Rà các chỗ dùng tọa độ timeline.** Bấm ruler để tua, bấm ô hợp âm, bấm ô trống, kéo clip MIDI/Audio, resize mép clip, Range, kéo Section và vạch chèn đều tính từ `getBoundingClientRect()` của chính phần tử lane/strip (không dùng `headWidth`) nên đúng ở mọi chiều rộng; chỉ vạch chạy, tự cuộn theo vạch và Fit dùng cột tên track — đã sửa. Chromium kiểm lại (bên dưới).

**Test.**
- Vitest `studio/timeline-geometry.test.ts` (5): tick ↔ px nhiều zoom, tick không âm, vị trí vạch với cột 208/150/120/0, điều kiện tự cuộn, cột đo từ phần tử thật.
- Chromium (`check-r18-multitrack`, mục "R20F"), một trình duyệt, 7 kích thước: 1800 (zoom 80%), 1440, 1024, 900, 768, 720 (zoom 200%), 390 px. Ở mọi kích thước: (a) vạch chạy cách mép trái ô 1 trên ruler **0 px** (ngưỡng ≤ 1); (b) tua tới ô 3 → vạch trùng mép ô 3 **0 px**; (c) bấm giữa ô 2 → Position báo `Bar 2 : Beat 3`. Cột tên track đo được 208 px (≥1024) và 150 px (≤900).
- (d) kéo Section vào giữa ở 1440/900/390 px: vạch chèn cách đầu Section 2 là 2 px (đúng cạnh vạch rộng 2 px; ngưỡng 4) và Section mới vào đúng vị trí 2.
- **Đối chứng:** hoàn tác riêng chỗ sửa `left` của vạch (trở về 208 cứng) → test báo đúng lỗi chủ dự án: `900px: resting playhead is 58.00 px from the start of bar 1` (log `$R/r20f-neg.log`, exit 1). Sau đó khôi phục bản sửa.
- Ảnh (ngoài Git): `/tmp/claude-0/s/060944055288/scratchpad/deliver/r20f/r20f-playhead-{390,900,1440}.png`, `r20f-section-drag-{390,900,1440}.png`.

## Việc 3 — vạch chạy so với tiếng nghe (độ trễ đầu ra)

Mã hiện tại: `Player.currentTick` = `(context.currentTime − anchor) / secondsPerTick` (player.ts:76–81), KHÔNG trừ độ trễ đầu ra. Độ trễ chỉ được bù ở đường GHI (`heardContextTime`, player.ts:~420–428, dùng `getOutputTimestamp` hoặc `outputLatency + baseLatency`). Vì vậy theo thiết kế, vạch chạy dẫn trước tiếng đúng bằng độ trễ đầu ra của thiết bị.
Số đo trong Chromium không đầu màn hình (không có card âm thanh thật): `baseLatency 0,01 s`, `outputLatency 0,03 s` (log mục "Output latency reported by this browser" trong `$R/r20f-personal.log`). Con số này không đại diện cho điện thoại hoặc tai nghe Bluetooth (thường lớn hơn nhiều). **Kết luận: KHÔNG sửa** (chưa có bằng chứng đo được trên thiết bị thật). Đề xuất để Reviewer quyết: đo `outputLatency` trên điện thoại của chủ dự án; nếu đáng kể thì hiển thị vạch tại `currentTime − outputLatency` (chỉ hiển thị, không đổi lịch phát).

## Lỗi #2 — Save/Play đang bật vẫn hiện tooltip (Codex, `MT-05V2-R20DE-VERIFY.md`, commit `48bc869`)

**Nguyên nhân.** Save, Play, mục menu... luôn gắn `data-tip-off` (lý do), kể cả khi đang bật; `applyTipPolicy` coi mọi control có `off` là loại A và giữ lại tiêu đề; `Tooltip.tsx` vẫn dựng phần tiêu đề.

**Sửa — một quy tắc ở một chỗ (`ui/tips.ts`).** `isLocked(element)`: nút/ô nhập/mục menu chỉ "bị khóa" khi `disabled`/`aria-disabled`/trong `fieldset:disabled`; huy hiệu không phải control (CLIP, Revoked, Out of range) bị coi là có lý do khi mang `data-tip-off`. `applyTipPolicy(info, locked)`:
1. đang khóa + có lý do → chỉ lý do (thêm giải thích nếu cũng là thuật ngữ B);
2. không khóa + thuật ngữ trong danh sách B → giải thích, KHÔNG có lý do;
3. còn lại → không hiện gì, kể cả tiêu đề (Save, Save As, Export, Play, Stop, Tempo, Record, Publish khi chưa đủ điều kiện được tính theo nhánh 1…).
Metronome, Count-in, Transpose, Loop: khóa → lý do; bật → giải thích. `Tooltip.tsx` chỉ vẽ dòng lý do khi có lý do (huy hiệu không có tiền tố "Not available:"). Ghi chú: bong bóng của control BỊ KHÓA vẫn có dòng tiêu đề (tên control) phía trên lý do vì `check-r17b-ux` kiểm `early.title === "Play"`; nếu Reviewer muốn bỏ cả tiêu đề thì cần đổi kỳ vọng đó (chưa tự đổi).

**Test.** `ui/tips.test.ts` (+5, tổng 16): ba nhánh, ca loại A+B, `isLocked`. `check-r17b-ux.mjs`: biến `saveTip` cũ thật ra hover Snap → bỏ và ghi chú; thêm assertion hover `save-project`, `play`, `transport-export`, `tempo` khi đang bật (chờ 1,2 s > độ trễ 0,4 s) → không có phần tử `role=tooltip`, không có `title`. Giữ ca Play bị khóa khi chưa có dự án → vẫn có lý do.

## Lỗi phụ (test) — "Saving the old project writes schema 2"

Bước này chờ cố định 800 ms rồi đọc kho nên thỉnh thoảng đọc trước khi Save xong. Sửa: chờ cho tới khi kho có dự án "Old R17 project" schema 2 với đủ 2 nốt (vòng đợi theo trạng thái, tối đa 10 s, không tăng timeout nào, không nới assertion). Lần thử đầu chờ theo thông báo "Saved … on this device" là SAI (thông báo cũ của bước sao chép còn trên màn hình → đọc sớm, `1 !== 2`), đã bỏ.

## Ghi chép các lượt kiểm thử (lệnh · log · exit)

Quy ước: chỉ các lượt SAU KHI mã và test đã chốt mới tính. Các lượt trước đó bị loại vì test đổi giữa các lượt.

**Lượt bị loại (test đổi giữa các lượt), `check-r18-multitrack`:** `$R/r20f-mt1.log` exit 1 (test mới đo 144 px: thao tác trước để lại vị trí tua); `r20f-mt2.log` exit 1 (thêm chẩn đoán); `r20f-mt3.log` exit 1 (cách chờ bước schema 2 sai); `r20f-mt4.log` exit 1 (lỗi 144 px như lượt 1); `r20f-mt5.log` exit 0 (37/37, nhưng trước khi sửa tooltip); `r20f-neg.log` exit 1 (đối chứng cố ý, xem trên). Đã chạy lại từ đầu bên dưới.
**Lượt bị loại ở `check-r17b-ux`:** `$R/r20f-attempts/ux-attempt1-FAIL.log` exit 1 — fail ở "Fixture Pop R07 Draft hidden from the Member" (`1 !== 0`, check-r17b-ux.mjs:340, trước phần tooltip). KHÔNG tìm ra nguyên nhân (nghi flaky như đã thấy ở R20D); không có thay đổi mã giữa lượt này và ba lượt sau. Một tiến trình thứ hai (lượt tiếp theo của vòng lặp) bị tôi dừng thủ công và xóa; không tính.

**Lượt tính (mã và test đã chốt):**

| Lượt | Lệnh | Log | Exit | Kết quả |
|---|---|---|---|---|
| tsc | `bash $R/run-all.sh r20f` | `$R/regress-r20f/tsc.log` | 0 | sạch |
| Vitest Module 5 | cùng | `regress-r20f/vitest-arranger.log` | 0 | 675 pass + 3 bỏ qua |
| Vitest đầy đủ | cùng | `regress-r20f/vitest-full.log` | 0 | 2.272 pass + 3 bỏ qua |
| build:sites / test:sites | cùng | `regress-r20f/build-sites.log`, `test-sites.log` | 0 / 0 | PASS |
| check-r17b-ux lượt 1 | `bash $R/run-ux.sh r20f-ux1 check-r17b-ux.mjs` | `$R/r20f-ux1.log` | 0 | 13/13 |
| check-r17b-ux lượt 2 | `… r20f-ux2 …` (không sửa gì giữa các lượt) | `$R/r20f-ux2.log` | 0 | 13/13 |
| check-r17b-ux lượt 3 | `… r20f-ux3 …` | `$R/r20f-ux3.log` | 0 | 13/13 |
| Hồi quy đầy đủ (32 mục) | `bash $R/run-all.sh r20f` | `regress-r20f/summary.txt` (kết thúc `FINISHED`, mọi dòng exit 0) | 0 | gồm: check-r18-multitrack 37/37, check-r18b-workflow 22/22, check-r17b-ux 13/13, check-r17c-defaults 9/9, check-r17d-ux 25/25 (kéo thả Section), check-r07, r08, r13, r16*, r17-ui, style-*, … |
| check-r18-multitrack (Personal) | `ARRANGER_TEST_PERSONAL=1 bash $R/run-ux.sh r20f-personal check-r18-multitrack.mjs` | `$R/r20f-personal.log` | 0 | 38/38 |
| check-r20b-studio | `bash $R/run-ux.sh r20f-r20b-studio check-r20b-studio.mjs` | `$R/r20f-r20b-studio.log` | 0 | 7/7 |
| check-r20b-storage | `bash $R/run-ux.sh r20f-r20b-storage check-r20b-storage.mjs` | `$R/r20f-r20b-storage.log` | 0 | 5/5 |

Ở mọi lượt tính: 0 lỗi console. Mỗi script chỉ có lượt đầu tiên của bộ "lượt tính" (không có retry nào trong các lượt này). `check-r17b-ux` còn chạy một lần trong hồi quy đầy đủ (13/13).

## Baseline mới (gợi ý cập nhật CLAUDE.md, chưa sửa vì ngoài phạm vi đầu ra của đợt này)
Vitest Module 5 675+3 · toàn bộ 2.272+3 · `check-r18-multitrack` 37 (Personal 38).

## Đã đổi
`studio/TrackArea.tsx`, `studio/ArrangerStudio.tsx`, `studio/studio.css`, `studio/timeline-geometry.ts` (+ test), `ui/tips.ts` (+ test), `ui/Tooltip.tsx`, `tools/check-r18-multitrack.mjs`, `tools/check-r17b-ux.mjs`.

## Chưa làm / giới hạn
- Không đo độ trễ đầu ra trên thiết bị thật; không nghe âm thanh.
- Phát hành staging V22 (verify R20D/R20E) KHÔNG nằm trong đợt này và chưa làm (thiếu quyền vào repo staging).
- Nguyên nhân lượt fail ngẫu nhiên của `check-r17b-ux` (bước "Draft hidden from the Member") chưa được xác định.
