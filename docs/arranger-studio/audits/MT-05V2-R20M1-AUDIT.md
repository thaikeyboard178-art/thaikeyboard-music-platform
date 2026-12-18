# R20M1 · Audit — sửa lỗi chặn V25

Nguồn: `mt-05v2-arranger-studio @ a449e67` (đã có a77b6d4 và báo cáo Codex). Chỉ sửa Module 5, tài liệu, PROJECT_STATUS. Không deploy.
Log và ảnh nằm ngoài Git, trong `/tmp/claude-0/s/060944055288/scratchpad/` (viết tắt `SP`).

## 1. Lỗi và nguyên nhân
Project Section 1.035 ô: sau khi mở bằng R20M, nhạc vẫn phát theo Section còn Chord Track đọc dãy Global cũ (778/1.035 khối sai trong lần tái hiện của mình, 777/1.034 theo Codex). Nguyên nhân: giới hạn dãy 1.024 ô; bộ chuyển đổi giữ nguyên Section khi vượt giới hạn, trình biên dịch vẫn phát theo Section.

## 2. Quyết định và thay đổi
1. **Giới hạn dãy hợp âm là một hằng số** `maxBarsInProgression = maxSections × maxMainBars × maxRepeat = 256 × 64 × 16 = 262.144 ô` (`project.ts`). Đó chính là bài dài nhất mà các giới hạn sẵn có cho phép: trình đọc tệp từ chối hơn 256 Section, mỗi Section tối đa 64 ô, lặp tối đa 16 lần. Vì vậy mọi project app cũ tạo được đều vừa. Hằng số này dùng chung cho trình đọc tệp, Quick Entry (`textToBars`), nút chèn/nhân đôi ô của popup và bộ chuyển đổi. Không thêm giới hạn độ dài bài mới (không cần), nên việc tạo bài mới không đổi.
2. **Chuyển đổi luôn thành công** (`harmony-upgrade.ts`): bỏ nhánh "giữ Section" và bỏ việc rút về chu kỳ nhỏ nhất. Dãy luôn dài đúng bằng phần có hòa âm của bài, từng hợp âm một.
3. **Một nguồn hòa âm duy nhất**: `compileProject` không còn nhánh biên dịch theo Section; nó từ chối project còn ở chế độ Section ("còn giữ hợp âm theo từng đoạn…"). Chord Track, popup, Quick Entry, Transport và Export MIDI đều đọc/biên dịch từ `globalProgression`. Ứng dụng đổi lịch sử (hiện tại, Undo, Redo) ngay khi tải Style.
4. **Dữ liệu ngoài mọi giới hạn**: tệp sửa tay có hơn 256 Section, lặp, số ô ngoài khoảng bị `readProject` từ chối ngay (không mở, không ghi đè bản đã lưu). Nếu dãy sau chuyển đổi vẫn dài hơn hằng số (chỉ xảy ra khi Style có đoạn dài bất thường), Studio mở ở chế độ chỉ đọc: báo rõ, không phát, nút Save tắt, không đổi lịch sử (`harmonyTooLong`, `historyTooLong`; thông báo có EN/VI). Giới hạn của kiểm chứng: nhánh chỉ đọc này mình kiểm bằng Vitest (hàm thuần), chưa tái hiện được bằng Chromium vì cần Style có đoạn dài bất thường.
5. Mode Section còn lại duy nhất trong runtime: project chỉ đọc ở mục 4 (nó không phát, không sửa, không lưu).

## 3. Fixture mới và so sánh trước/sau
Golden "trước" được tạo lại bằng mã b0b3647 (đường biên dịch Section cũ còn nguyên) qua `R20M_WRITE_FIXTURES=1` — log `SP/r17b/r20m/fixtures-write-r20m1.log`, exit 0. 16 tệp fixture R20M cũ sinh lại **giống từng byte** (so bằng `cmp`). Golden lưu thêm danh sách sự kiện, đoạn hợp âm, MIDI (base64), hash vị trí từng phách, vòng Loop.

| Fixture | Mô tả | Kết quả |
|---|---|---|
| `long-1035` | 1.035 ô (Intro, Main A 64×16, Fill, Main A, Fill, Main B, Outro), đoạn kết phá chu kỳ (ca của Codex) | sự kiện (2.069), đoạn hợp âm, MIDI, vị trí từng phách giống mã cũ |
| `limit-exact` | 256 Section × 64 ô × 16 lần = 262.144 ô (bốn vòng khác nhau) | chuyển đổi đủ 262.144 ô; biên dịch và so với mã cũ: 524.288 sự kiện, MIDI, hash giống |
| vượt giới hạn | thêm Section thứ 257 | tệp bị `readProject` từ chối; trong bộ nhớ: `harmonyTooLong` = true, `historyTooLong` = true |

Với mỗi fixture (cả 16 cũ): (a) mỗi phách của mỗi ô có hòa âm, khối Chord Track (`barSources` + `chordBlocks`) = hợp âm trình biên dịch phát (`expectDisplayIsPlay`); (b) sửa một hợp âm giữa bài → Save → đọc lại → hiển thị = phát, độ dài bài không đổi; (c) trình biên dịch từ chối bản Section chưa chuyển. `limit-exact` mất khoảng 5 phút nên bộ test thường chỉ kiểm chuyển đổi; lượt đầy đủ chạy với `R20M1_FULL=1` (bảng dưới).

## 4. Đối chứng âm
Khôi phục nhánh cũ (`if (song.length > 1024) return project;`) trong `upgradeToSingleHarmony`: `harmony-upgrade.test.ts` **4 test FAIL** (long-1035, limit-exact, hai test giới hạn), exit 1; log `SP/r17b/r20m/r20m1-negative-control.log`. Đã trả mã (khớp bản sao gốc).
Đối chứng Chromium: chạy bài mới trên mã b0b3647 (có lỗi) → FAIL "778 of 1035 blocks differ from the chords that play" (`SP/r17b/r20m1-after-on-buggy-b0b3647.log`).

## 5. Chromium `tools/check-r20m1-long.mjs`
Project 1.035 ô dựng trên Style đã xuất bản "Fixture Pop R18" (Style này không có Intro/Outro nên mọi ô có hòa âm: Main A 64×16, Fill A, Main A 3, Fill B, Main B 6). "Trước" chạy trên b0b3647 (MIDI đúng): `SP/r17b/r20m1-before.log` exit 0, 296.840 byte. "Sau": `SP/r17b/r20m1-after.log` exit 0, 5 kiểm tra:
- Mở từ localStorage: "Saved", bản đã lưu vẫn dạng cũ; MIDI giống từng byte; 1.035 khối, 0 khối sai; Transport chord tại ô 1–4, 65–66, 520, 1000, 1025–1035 (đầu, giữa, cuối) đúng hợp âm của quy tắc Section cũ (F, G, Am, F … Bb, Em, Am, Dm, G7, C, Am, F, G7, C, Am). Tiếng phát = MIDI đã so.
- Save ghi `harmonyMode: global`, 1.035 ô, không còn hợp âm theo Section.
- Mở lại bản đã lưu: cùng hợp âm từng ô, cùng MIDI.
- Không lỗi console.
Lượt đầu và lượt hai của "after" lỗi do script của mình (đọc nhầm khóa lưu), log `r20m1-after-try1-FAILED.log`, `…try2-FAILED.log`; không tính.

## 6. Lệnh, log, exit (lượt cuối trên mã cuối)
| Lệnh / bài | Log | Exit |
|---|---|---|
| `pnpm exec tsc --noEmit -p tsconfig.json` | `SP/r17b/regress-r20m1/tsc.log` | 0 |
| Vitest Module 5 (715 pass, 3 skip) | `regress-r20m1/vitest-arranger.log` (lượt 3; lượt 1, 2 lỗi do test cũ cần đổi: `r20m/r20m1-vitest-arranger-try1-FAILED.log`, `…try2-FAILED.log`) | 0 |
| Vitest toàn bộ (2.312 pass, 3 skip) | `regress-r20m1/vitest-full.log` | 0 |
| `limit-exact` đầy đủ `R20M1_FULL=1` | `SP/r17b/r20m/r20m1-limit-full.log` (315 s) | 0 |
| `pnpm build:sites` / `pnpm test:sites` | `regress-r20m1/build-sites.log`, `test-sites.log` | 0 / 0 |
| check-r20m1-long (sau) | `SP/r17b/r20m1-after.log` | 0 |
| check-r20m-harmony (sau) | `SP/r17b/r20m1-r20m-after.log` | 0 (11/11) |
| check-r18-multitrack thường / Personal | `SP/r17b/r20m1-r18.log` / `r20m1-personal.log` | 0 (38/38) / 0 (39/39) |
| check-r17d-ux | `SP/r17b/r20m1-check-r17d-ux.log` | 0 (25/25) |
| check-r07-studio | `SP/r17b/r20m1-check-r07-studio.log` | 0 (30) |
| check-r18b-workflow | `SP/r17b/r20m1-r18b.log` | 0 (22/22) |
| **check-r17-ui** | `SP/r17b/r20m1-check-r17-ui.log` | **1** — xem dưới |

### check-r17-ui không đạt (không do R20M1)
Dừng ở dòng 418 "R18B: the Mixer panel exists in Simple Mode" (0 ≠ 1), sau khi đã qua dòng 381 mà Codex sửa. Chạy cùng bài trên a449e67 (chưa có R20M1) cho kết quả y hệt: `SP/r17b/r20m1-r17-ui-on-a449e67.log`, exit 1. Vì vậy lỗi có trước R20M1. Mình không sửa kỳ vọng trong lượt này (không có quyết định nào cho phép đổi); cần Codex hoặc Reviewer quyết.

## 7. Test đổi kỳ vọng
- `harmony-upgrade.test.ts`: bỏ so sánh với "đường Section cũ chạy lại" (không còn); thay bằng golden đủ danh sách từ mã cũ. Test "rút về chu kỳ / giữ Section" thành "luôn chuyển đổi đủ" (lý do: quyết định reviewer R20M1).
- `project.test.ts`: test "Section Mode" chạy sau `upgradeToSingleHarmony`; `progressionBar` tính trong dãy duy nhất (4, trước là 0).
- `ai-style/ai-style.test.ts`: ca Section Mode chạy sau chuyển đổi.
- Không nới ngưỡng, không tăng timeout (ngoại trừ timeout riêng cho fixture `limit-exact` mới, chỉ khi `R20M1_FULL=1`).
