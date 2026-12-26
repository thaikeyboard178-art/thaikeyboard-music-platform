# MT-05V2-R24B — Audit

Nhánh: `mt-05v2/r24b` (tách từ `mt-05v2-arranger-studio` @ 6f43ce1). Chỉ Module 5, không đổi `worker/*`, `db/schema`, migration, `package.json`, auth. **Không đổi cách Engine phát.** Không deploy.

## 1. Quy tắc CASM mà Engine dùng, và edit.ts đã khớp chưa
- Engine (`arrangement.ts` `isCasmEnabled`, `renderCasmNote`) dùng quy tắc (`rule`: `enabledRootBits`, `enabledChordBits`, vùng low/central/high với `noteLimit`) **lưu trên từng event của Section đang phát**. Một track im với hợp âm khi **mọi** quy tắc khác nhau của track đó trong Section ấy đều từ chối hợp âm.
- Trước R24B `edit.ts` (`ruleForTrack`) lấy quy tắc đầu tiên của track ở bất cứ Section nào → có thể sai Section. **Đã sửa**: `ruleForTrack(style, trackId, preferred?)` ưu tiên Section đang xem, `newEvent`/`addNote` truyền Section; nếu Section chưa có thì dùng quy tắc casm-note của Section khác (thứ tự `sectionTypes`). Không đụng Engine. Test: `style-editor/casm-info.test.ts` (quy tắc [19]: im với C, phát với C7, đối chiếu `buildStyleView` nốt thực 0 và >0; main-a hạn chế / main-b không; vẽ ở main-b nhận quy tắc main-b).
- Dữ liệu BossaNova 1 / Mambo / Funk Pop thật không có trong môi trường này; kiểm bằng Style có `enabledChordBits=[19]` (cùng dạng "Root" track của Yamaha) và Fixture Pop R18, trong đó có sẵn các track "Plays on m, m6, m7…" và "Plays only on chords rooted…".

## 2. Thay đổi
| Mục | Cách làm |
|---|---|
| Track im (1.2) | `casm-info.ts` tính từ quy tắc thật; `casm-ui.tsx` nhãn đầu track ("Chỉ phát với hợp âm 7" / "Plays on 7th chords only", danh sách dài cắt 5 + "…", tooltip đầy đủ), biểu tượng Lucide volume-x mờ + tooltip loại A "Track này không phát với hợp âm C. Chỉ phát với: C7, …". Dùng cùng chuỗi hợp âm với editor. Có ở Pattern, Piano Roll, Arrangement và nút chọn track. |
| Piano Roll sửa (1.3) | Thêm/di chuyển nốt vào track im → một dòng thông báo nhỏ trong khung Piano Roll (không popup, không chặn, không đổi dữ liệu), **một lần cho mỗi track + hợp âm**, đổi ngôn ngữ thì đổi chữ. Hàng cao độ ngoài note limit (dịch quãng tám) làm mờ bằng vạch, tooltip "Nốt ở vùng này sẽ được dịch quãng tám vào khoảng X–Y khi phát." Lớp "Thực tế" giữ nguyên. |
| Hướng dẫn (1.4) | Chủ đề `silent-tracks` EN/VI "Vì sao có track không phát?" trong `i18n-guide.ts`. |
| Độ dài đoạn nhạc (2) | Nút 4/8/12/16 thành một select (`SongLengthSelect`, TrackArea): "Độ dài đoạn nhạc: 12 ô ▾" / "Song length: 12 bars ▾"; dưới 1024 px chỉ còn "12 ô ▾" với aria-label đầy đủ; kiểu select R22C. Hành vi Loop Length giữ nguyên. |
| Cỡ chữ Transport (3) | Đo trước sửa: select Loop/Count-in 9/10/12 px so với Metronome 10,5/14/14 px ở 667/1024/1280+. Nay mọi giá trị 10/11/12 px, weight 400, cùng đường giữa (`--as-val-fs`). |
| Dịch EN/VI (4) | Thông báo Studio đóng khi đổi ngôn ngữ (không còn câu sai ngôn ngữ); thông báo CASM lưu dữ liệu và dịch lúc vẽ. Inspector, chi tiết nốt, nhãn nốt nguồn (CASM/Bass/Voicing…), vị trí "Ô · phách · bước", kết quả kiểm tra Style, lỗi sửa nốt, tên tiếng trống (Hi-hat đóng, Tom thấp, Conga…) có bản EN qua `localize()` + từ điển. |

## 3. Chuỗi đã dịch (thêm vào `i18n-dictionary.ts`, ~90 cặp)
Nguồn (pattern) / Thực tế (Engine) / theo hợp âm / dài / bản lặp của pattern ngắn / hợp âm / lặp lại; "CASM · nốt nguồn {pitch}", "Bass · bậc {degree}", "Nốt · bậc {degree}", Bass gốc/slash, Bass dẫn tới bass kế, Hợp âm rộng/gần, Strum xuống/lên, "Nốt MIDI {n}", "Ô {bar} · phách {beat} · bước {step}", "{section} đang trống.", "{section} không phát ra nốt nào…", "{section}: track không phát được với âm sắc đã chọn…", "Engine không dựng được nốt thực tế…", "Hợp lệ: Style dựng được trên mọi section có nốt.", "Style không còn section nào phát được.", "Style không hợp lệ.", mười ba lỗi sửa nốt (Chọn tiếng trống…, Không còn chỗ trong pattern…, Dữ liệu trống chỉ dán vào track trống…, …), 31 tên tiếng trống, "Song length", 9 câu CASM, "Track không phát", "Hợp âm của track". Tooltip mới (biểu tượng im, nhãn điều kiện) do brief yêu cầu, thuộc loại A (lý do khóa).

## 4. Kiểm thử (đều chạy lần đầu trên mã cuối, log ngoài Git trong `/tmp/claude-0/s/060944055288/scratchpad`)
| Lệnh | Log | Exit | Kết quả |
|---|---|---|---|
| `pnpm exec tsc --noEmit -p tsconfig.json` | r17b/regress-f1/tsc.log | 0 | sạch |
| `pnpm exec vitest run client/src/modules/arranger-studio` | r17b/regress-f1/vitest-arranger.log | 0 | **797 pass + 3 bỏ qua** (77 file) |
| `pnpm exec vitest run` | r17b/regress-f1/vitest-full.log | 0 | **2.394 pass + 3 bỏ qua** |
| Python 4 test | r17b/regress-f1/python.log | 0 | đạt |
| `pnpm build:sites`, `pnpm test:sites`, build-lab | r17b/regress-f1/{build-sites,test-sites,build-lab}.log | 0 | đạt |
| check-r24b (Chromium) | r24/b-f1-check-r24b.log | 0 | **14/14** |
| r07-studio 30 · r08 10 · r13 17 · r17-ui 14 · r17b-ux 14 · r17c 9 · r17d 25 · r18b-workflow 22 | r24/b-f1-<tên>.log, r24/batch-f1.txt | 0 | khớp baseline |
| r20n-ui 12 · r20n1-transport 2 · r20o-toolbar 9 · r22b-simple 5 · r22c-layout 1 · r20b-storage 5 · r20b-studio 7 · r16-ai 10 | r24/b-f1-<tên>.log | 0 | khớp baseline |
| r24-personal-edit | r24/b-f1-check-r24-personal-edit.log | 0 | 22/22 |
| r20m-harmony | r17b/f1-r20m.log | 0 | 11 |
| r20m1-long | r17b/f1m1.log | 0 | 5 |
| r18-multitrack / PERSONAL=1 | r24/b-f1-check-r18-multitrack.log, b-f1p-… | 0 | 38 / 39 |
| r16d 12 · r16e 11 · r16f 29 (có Lab dev server 4186) | r24/b-f1-<tên>.log | 0 | khớp baseline |
| style-manager, config-restore, r06-workflow, style-server, style-recovery (Lab dev server) | r17b/regress-f1b/*.log | 0 | đạt |
| check-r06b-admin, check-style-isolation | r17b/regress-f1/*.log | 0 | đạt |

Các lần chạy lỗi, ghi riêng và trung thực:
- Vòng đầu của nhóm style-manager/config-restore/r06-workflow/style-server/style-recovery: exit 1 vì **chưa bật Lab dev server cổng 4186** (`ERR_CONNECTION_REFUSED`), log giữ ở `r17b/regress-f1-attempt1-no-labserver/`. Bật server rồi chạy lại từ đầu → đạt (`regress-f1b`). Không đổi mã giữa hai lần.
- Hai tên check đoán sai (`check-r20n1-hold`, `check-r22b-hold`, không tồn tại) → chạy lại với `check-r20n1-transport`, `check-r22b-simple`.
- `check-r24b` được viết và sửa qua 19 lượt phát triển (`r24/x1…x19`); các lỗi là lỗi của chính script (project cũ ghim revision, project R20N không đổi được độ dài, tiến trình test bed còn sót, tooltip cần `data-tip`) và **một lỗi sản phẩm thật**: thông báo "Nốt đã thêm…" lưu chữ đã dịch nên giữ tiếng Anh sau khi đổi sang VI → sửa lưu dữ liệu, dịch lúc vẽ. Lượt tính điểm là lượt cuối (`b-f1-check-r24b`).
- WebKit **chưa chạy**: `playwright install webkit` bị chặn (403 tới cdn.playwright.dev, log `r24/webkit-install.log`). Codex chạy `R22C_WEBKIT=1` cho `check-r24b`, `check-r24-personal-edit`, `check-r22c-layout`.

Test mới: `style-editor/casm-info.test.ts` (8), `studio/r24b.test.tsx` (12: Style Editor EN không còn tiếng Việt cả xem và sửa, nhãn/biểu tượng C và C7 EN/VI, câu dựng từ dữ liệu có bản EN và giữ nguyên ở VI, tên tiếng trống, ô độ dài EN/VI, chủ đề hướng dẫn).

## 5. Test cũ phải đổi (hệ quả trực tiếp của quyết định chủ dự án, không để cho PASS)
- `revision-recovery.test.ts`: kiểm nguồn "Độ dài vòng lặp / aria-pressed" của nút độ dài → nay kiểm `t("Song length")` và `loop-length-select` (nút đã thành select, brief mục 2).
- `check-r18b-workflow.mjs`: bấm `loop-length-N` → `selectOption` trên `loop-length-select` (cùng lý do).
- `check-r24-personal-edit.mjs`: bỏ ngoại lệ "Hi-hat" khi quét tiếng Việt trên màn EN (tên tiếng trống đã dịch, brief mục 4).

## 6. check-r24b.mjs (Chromium) kiểm
Style Editor với track chỉ phát với hợp âm 7: C → nhãn, biểu tượng, tooltip lý do (hiện khi rê chuột); C7 → hết biểu tượng; VI; thêm nốt vào track im → một thông báo, không popup, chỉ một lần; đổi sang VI thì thông báo đổi chữ; select độ dài 4/8/12/16 và bố cục 667×375, 1920×1080 EN/VI (không cắt chữ, không chồng, tên ẩn dưới 1024 px); cỡ chữ Transport đồng nhất ở 667/1024/1920 EN/VI; thông báo đóng khi đổi ngôn ngữ; quét EN không còn tiếng Việt và VI không còn câu tiếng Anh đã biết trên Simple, Studio, Style Editor (3 chế độ), Mixer (loại trừ tên người dùng).

## 7. Ảnh chụp (ngoài Git)
`/tmp/claude-0/s/060944055288/scratchpad/r24/b-f1-check-r24b/chromium-01-style-editor-C.png` (C), `…-02-style-editor-C7.png` (C7), `…-01b-tooltip-C.png` (tooltip), `…-03-style-editor-C-vi.png`, `…-04-notice-silent-track.png`, `…-05-song-length-en-1440.png`, `…-06-song-length-{en,vi}-{667x375,1920x1080}.png`, `…-07-transport-*.png`.

## 8. Giới hạn và điểm Codex nên kiểm
- Dữ liệu Yamaha thật (BossaNova 1, Mambo, Funk Pop) chưa có trong môi trường: Codex nên mở các Style đó, xem nhãn "Chỉ phát với…" khớp ý nghĩa với việc nghe.
- Vùng mờ (fold) chỉ hiện khi note limit của track hẹp hơn bàn phím; Style thử nghiệm có note limit rộng nên check chỉ khẳng định "không có vùng" ở đó, vùng được kiểm bằng unit test (`foldZones`).
- Dịch: câu dựng từ dữ liệu đi qua `localize()`; câu mới ở nơi khác sẽ cần thêm cặp từ điển (`i18n.test.ts` bắt thiếu cặp cho `t("…")`, không bắt chuỗi dựng ghép).
- Thông báo Studio đóng khi đổi ngôn ngữ (không dịch lại): đơn giản, không câu nào sai ngôn ngữ.
- WebKit và âm thanh thật chưa kiểm (không nghe thử).
