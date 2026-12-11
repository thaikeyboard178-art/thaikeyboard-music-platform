# MT-05V2.R12 — Audit: tích hợp tổng thể và bàn giao Module 5

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R11 `2c967b6c1c17f5161d022cfa4dba8ff74c4622a0`.
- **Không đổi:**
  - production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b` và `main`;
  - **toàn bộ mã sản phẩm**: R12 không sửa file nào trong `client/src` ngoài một kịch bản kiểm thử mới;
  - Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID);
  - `package.json`, hosting, build/deploy, Database.
- **Không làm:** merge, deploy, migration production, PR.

## 1. Kết luận ngắn

- Module 5 đã đủ chức năng theo phạm vi đã thống nhất. Các chức năng còn thiếu mà chủ dự án nêu đều đã làm:
  - thu MIDI biểu diễn (R09);
  - thu âm micro / audio interface (R10);
  - xuất MP3 (R11).
- **Tích hợp tổng thể đã kiểm chứng** bằng một bài Chromium mới (`check-r12-journey.mjs`). Bài này đi trọn hành trình trong **một dự án**:
  - Admin xuất bản Style;
  - học viên vào từ banner Trang chủ, viết hợp âm, chỉnh tempo và dịch giọng;
  - ghi phần biểu diễn MIDI và thu một bản thu micro (mỗi bản ghi khóa bản kia);
  - chỉnh mixer, lưu, tải lại;
  - xuất WAV và MP3 toàn bộ (MP3 khớp WAV) và MIDI kèm biểu diễn;
  - dùng giao diện điện thoại;
  - rời Studio: âm thanh, micro và đàn được nhả;
  - kiểm tra bản dựng: Studio và bộ mã hóa MP3 là hai chunk riêng, nạp lười.
- **Tài liệu bàn giao:** [`module5-handover-r12.md`](../module5-handover-r12.md).
  - Module 5 có gì, theo phạm vi.
  - Cách tự chạy và thử.
  - Bằng chứng kiểm thử.
  - Giới hạn.
  - Danh sách file ngoài thư mục Module 5 đã đổi so với production V42, đã đối chiếu bằng `git diff`.
  - Các quyết định cần trước khi merge / lên production.
- README của `docs/arranger-studio` được cập nhật trạng thái và bổ sung chỉ mục các tài liệu R05–R06B còn thiếu. `user-studio-r07.md` có ghi chú trỏ tới R09–R11.

## 2. Kết quả kiểm thử

**Lượt hồi quy cuối `regress-r12a`** (bộ chạy `$SP/r12/run-all.sh`: mọi hạng mục của R11 cộng `check-r12-journey.mjs`):

- **Lượt đầu:** mọi hạng mục đạt, **trừ một test của Piano Academy** trong full Vitest: `client/src/modules/piano-academy/treble-notes-lesson.test.tsx`, "discovers C4–B4 …". Kết quả 1990/1991; lỗi là `expected "spy" to be called 1 times, but got 0 times`.
  - Test này nằm ngoài Module 5. File test và mã Piano Academy không đổi trên nhánh này.
  - Test này đạt ở các lượt hồi quy R08–R11 trên cùng mã Piano Academy.
  - Chạy riêng 5 lần liên tiếp: đạt cả 5.
  - Lỗi chỉ xuất hiện khi cả bộ test chạy song song và máy đang tải nặng. Có thể đây là lỗi phụ thuộc thời gian, cùng loại với lần sửa trước của Piano Academy (`86909af Wait for scheduled audition in Piano Academy progress test`).
  - **Không sửa test**, theo quy tắc không sửa test cũ chỉ để đạt và không sửa module khác.
- **Lượt chạy lại (chỉ full Vitest, một lần):** 1991/1991 (180 file).
- Mọi hạng mục khác (tsc, Vitest Arranger, Python, ba bản build, Sites smoke và toàn bộ bài Chromium kể cả R12) đạt ngay lượt đầu.
- Sau lượt chạy, không có mã nào đổi; chỉ tài liệu được sửa.

Đề xuất (ngoài phạm vi Module 5, cần chủ dự án quyết định): giao một nhiệm vụ riêng cho Piano Academy để làm test này không phụ thuộc thời gian.

| Hạng mục | Baseline R11 | **R12** |
| --- | --- | --- |
| TypeScript | PASS | **PASS** |
| Build `build:static` / `build:sites` / Lab | PASS | **PASS** |
| Arranger Studio (Vitest) | 394/394 | **394/394** (38 file) |
| Python | 12/12 | **12/12** |
| Full regression | 1991/1991 | **1990/1991 lượt đầu (1 test Piano Academy, xem trên); 1991/1991 lượt chạy lại** |
| Sites smoke | 5/5 | **5/5** |
| Chromium config-restore | 12/12 | **12/12** |
| Chromium Style Manager | 32/32 | **32/32** |
| Chromium Core Sound / 24 preset / Audition Lab / cô lập IndexedDB / R05A | exit 0 / 24/24 / 7/7 / PASS / PASS | **exit 0 / 24/24 / 7/7 / PASS / PASS** |
| Worker + D1, hai trình duyệt | 23/23 | **23/23** |
| Sao lưu / khôi phục | 14/14 | **14/14** |
| Workflow R06 | 26/26 | **26/26** |
| Admin Dashboard tích hợp R06B | 27/27 | **27/27** |
| User Arranger Studio R07 | 30/30 | **30/30** |
| Tích hợp ứng dụng chính R08 | 10/10 | **10/10** |
| Ghi MIDI biểu diễn R09 | 12/12 | **12/12** |
| Thu âm micro R10 | 12/12 | **12/12** |
| Xuất MP3 R11 | 8/8 | **8/8** |
| **Mới:** hành trình trọn vẹn (`check-r12-journey.mjs`) | — | **10/10**, 0 lỗi console |

### Bài mới: `tools/check-r12-journey.mjs` (10 kiểm tra)

Chạy trên môi trường dev tích hợp (client chính thật, Worker + D1 thử, D1 mới) và trên bản dựng Worker. Thiết bị giả:
- đàn MIDI giả ở tầng Web MIDI, như R09;
- micro giả có sẵn của Chromium, như R10.

Các kiểm tra:

1. **Bản dựng:**
   - Worker trả `/arranger-studio` là trang ứng dụng;
   - Studio là chunk nạp lười;
   - bộ mã hóa LAME là chunk riêng nữa, chỉ được Studio gọi bằng `import()` động; không nằm trong chunk đầu hay chunk Studio.
2. Môi trường tích hợp.
3. Admin xuất bản Style mẫu.
4. Học viên: banner Trang chủ → Studio → Style; hợp âm `C | Am | F | G`; tempo 90; dịch giọng −1.
5. **MIDI và micro trong cùng dự án:**
   - 4 nốt biểu diễn ở ô 2–3, trong đó có hợp âm Mi thứ trên ô viết F;
   - bản thu ô 2–3;
   - khi một bên đang ghi, nút ghi của bên kia tắt;
   - cả hai có dải mixer.
6. **Lưu và tải lại** giữ nguyên:
   - hợp âm (bàn phím không đổi hòa âm);
   - dịch giọng, tempo;
   - phần biểu diễn, bản thu và âm lượng đã chỉnh của bản thu.
7. **Xuất:**
   - WAV toàn bộ và MP3 toàn bộ; MP3 giải mã khớp WAV, tương quan 0,9997;
   - MIDI nhạc đệm + biểu diễn có track "Biểu diễn" với 4 nốt, không có bản thu.
8. **Điện thoại (390 px):**
   - thẻ Hòa âm có hai bảng MIDI và Thu âm;
   - thẻ Mixer có hai dải mới;
   - thanh phát luôn trên màn hình;
   - không cuộn ngang.
9. **Rời Studio:**
   - mọi AudioContext đóng;
   - micro được nhả;
   - phím bấm sau đó không tới đâu.
10. 0 lỗi console.

**Không test cũ nào bị sửa.**

### Ghi chú trong quá trình phát triển (trước lượt hồi quy cuối)

Các lượt chạy đầu của bài mới chỉ hỏng vì chính kịch bản; mã Studio không phải sửa.

- **Dấu hiệu nhận ra bộ mã hóa trong bản dựng.** Kịch bản dùng tên `Mp3Encoder` làm dấu hiệu, nhưng tên này cũng có trong chunk Studio (`mp3.ts` gọi `new lame.Mp3Encoder`). Nay kịch bản dùng một chuỗi chỉ có trong mã LAME.
- **Thời điểm gửi nốt MIDI.** Kịch bản bắt đầu ghi ở ô 2 rồi gửi nốt ngay lập tức, trước khi nhạc thật sự phát. Nay kịch bản ghi từ đầu bài và chơi ở ô 2–3, như R09.
- **Bước "rời Studio" không thực sự kiểm tra micro.** Sau khi tải lại trang, micro chưa mở lại, nên điều kiện "micro được nhả" đúng mà không kiểm tra gì. Nay kịch bản mở lại micro và đàn trước khi rời, và đòi có ít nhất một track micro đã dừng.
- **Ảnh chụp giao diện điện thoại.** Kịch bản chờ màu thẻ chuyển xong rồi mới chụp.

## 3. Rà soát tổng thể

| Hạng mục | Kết quả |
|---|---|
| Phạm vi | Đủ chức năng đã thống nhất (bảng ở `module5-handover-r12.md` §1). Không làm Live Arranger, nhận dạng hợp âm, Keyboard Split, XP/Level/Scoring, AI Style |
| Hòa âm | Biểu diễn MIDI và bản thu không điều khiển hợp âm: kiểm chứng ở R09 và lại ở R12 |
| Một engine | Nhạc đệm, biểu diễn, bản thu, nghe thử, xuất WAV / MP3 dùng chung `ArrangerPlayer` / `Sampler` / `renderAudition` |
| Không nút giả | Trình duyệt thiếu Web MIDI / getUserMedia, quyền bị từ chối, âm thanh bản thu không có trên thiết bị, tempo đổi: báo rõ, không có nút giả (R09–R11) |
| File ngoài Module 5 | Đối chiếu `git diff` với production V42: chỉ các file đã được duyệt (R04, R06B, R08, R11) cộng `CLAUDE.md` và `PROJECT_STATUS.md` |
| Tài sản | R08–R12 không thêm mẫu âm, ZIP, WAV hay MP3 nào vào Git (đối chiếu `git log` từ R08). Mẫu Core Sound Library 03D (401 mẫu) không nằm trong Git và không đổi. Trong Git chỉ có 48 WAV nhỏ của prototype MT-05V2.02/.03 (`audio-assets/`, khoảng 18 MB, thêm ngày 09/12/2026, xuất xứ trong `asset-manifest.md`), thuộc các mốc trước đã nghiệm thu |
| Dữ liệu tham chiếu Yamaha | Chỉ dùng nội bộ để đo (R05, R05A), không nằm trong Git |
| Bảo mật / riêng tư | Micro và MIDI chỉ mở khi học viên bấm. Âm thanh bản thu không rời thiết bị. Bộ mã hóa MP3 không gọi mạng |

## 4. Còn lại — cần chủ dự án

- **Nghiệm thu Module 5** theo `module5-handover-r12.md` §2.
- **Trước khi merge `main` / lên production** (§5 của tài liệu bàn giao):
  - hosting Style API (Worker + D1);
  - phục vụ mẫu âm 03D;
  - bộ phân tích SFF cho Admin Import trên production;
  - xác nhận dependency lamejs khi merge;
  - kế hoạch kiểm tra production.
- Nhánh này không merge và không deploy cho tới khi chủ dự án phê duyệt.

## 5. Bằng chứng

- `evidence/r12/r12-journey-report.json`: danh sách kiểm tra và số đo của lượt hồi quy cuối.
- `evidence/r12/test-summary.md`.
- Ảnh chụp (dự án đầy đủ trên máy tính, thẻ Hòa âm và Mixer trên điện thoại) nằm trong gói bàn giao, ngoài working tree.
