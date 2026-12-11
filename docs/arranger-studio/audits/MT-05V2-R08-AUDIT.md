# MT-05V2.R08 — Audit: Arranger Studio trong ứng dụng chính

- **Nhánh:** `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R07 `0e2d0752de8a920aedeb4fa9b9870f8ee4a1f076`.
- **Không đổi:**
  - production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b` và `main`;
  - Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256, ID);
  - Engine, Importer, Style Library / D1, hợp đồng API R04, Database;
  - Authentication, Authorization, Member Management, XP, Scoring;
  - Navigation (`TrainingShell.tsx`), `moduleRegistry`, `manus-routes.json`, `package.json`, hosting, build/deploy;
  - Module 1–4, Piano Academy;
  - Basic Mix, Instrument Calibration, cảnh báo Mute.
- **Không làm:** merge, deploy, migration production, PR.

## 0. Rút lại bản xem thử tương tác (theo chỉ đạo mới của chủ dự án)

- Chủ dự án đã hủy yêu cầu bắt buộc "Interactive Preview Delivery": môi trường không có Preview Link thì bỏ qua, và không xây Artifact, ứng dụng độc lập hay cơ chế tương thích chỉ để có Preview.
- Commit Preview `490214e` **chưa từng được push**. Nhánh trên GitHub vẫn ở checkpoint R07 `0e2d075`.
- Nhánh làm việc đã trở về `0e2d075`. Bản vá của commit đó được lưu ngoài working tree để tra cứu.
- Hệ quả:
  - CLAUDE.md không có mục Preview;
  - không còn mã Preview (`preview/`, `file-saver.ts`, các biến `VITE_ARRANGER_*`, `check-r07-preview.mjs`, `stage-r07-preview.py`);
  - mã và kết quả R07 giữ nguyên.
- Thay đổi `onversionchange` trong `backends.ts` **không giữ lại**. Lỗi chỉ xuất hiện trong bản Preview, nơi nhiều đối tượng IndexedDB cùng mở một kho. Mã sản phẩm chỉ tạo một đối tượng (`catalog-instance.ts`). Tab thứ hai vẫn nhận thông báo rõ ràng như R03 ("Đóng các tab khác…").
- Artifact Preview riêng tư (`83774c0d-…`) không được cập nhật nữa. Artifact chỉ chủ dự án xem được, và có thể xóa khi chủ dự án yêu cầu.

## 1. Kết luận ngắn

- **Arranger Studio đã có địa chỉ `/arranger-studio` trong ứng dụng chính**, nạp lười (lazy): mã Studio là một chunk riêng, chỉ tải khi mở route.
- **Trang chủ có banner** "Arranger Studio — Đệm theo Style", đặt sau banner Piano Academy.
  - Banner không phải thẻ module và không nằm trong `moduleRegistry`: không XP, Level hay Scoring.
  - Bốn thẻ module luyện tập và sáu link điều hướng giữ nguyên.
- **Đăng nhập:**
  - Chưa đăng nhập: Studio báo cần đăng nhập và đưa nút "Đăng nhập" của nền tảng, `return_to=/arranger-studio`, nên quay lại đúng Studio.
  - Máy chủ Style không trả lời: Studio báo rõ lỗi, có "Thử lại" và không hiện nút đăng nhập sai chỗ.
- **Rời Studio** bằng "← Trang chủ": nếu có thay đổi chưa lưu thì hỏi trước. Khi rời, mọi AudioContext đóng.
- **Deep link:** Worker của bản dựng trả trang ứng dụng cho `/arranger-studio`. Không cần sửa `manus-routes.json`.
- **Chỉ hai file dùng chung bị sửa:** `client/src/App.tsx` (+3 dòng) và `client/src/pages/Home.tsx` (+2 dòng), đúng mục 1 và 2 đã đề xuất ở R07 Audit §9. Mục 3 (link điều hướng) và mục 5 (`manus-routes.json`) không làm; lý do ở §3.
- **Trước khi merge `main`** cần quyết định hosting Style API và mẫu âm cho production (§6).

## 2. Kết quả kiểm thử

| Hạng mục | Baseline R07 | **R08** |
| --- | --- | --- |
| TypeScript | PASS | **PASS** |
| Build `build:static` / `build:sites` / Lab | PASS | **PASS** |
| Arranger Studio (Vitest) | 360/360 | **364/364** (34 file; +4) |
| Python | 12/12 | **12/12** |
| Full regression | 1957/1957 | **1961/1961** (176 file; +4) |
| Sites smoke | 5/5 | **5/5** |
| Chromium config-restore | 12/12 | **12/12** |
| Chromium Style Manager | 32/32 | **32/32** |
| Chromium Core Sound / 24 preset / Audition Lab / cô lập IndexedDB / R05A | exit 0 / 24/24 / 7/7 / PASS / PASS | **exit 0 / 24/24 / 7/7 / PASS / PASS** |
| Worker + D1, hai trình duyệt | 23/23 | **23/23** |
| Sao lưu / khôi phục | 14/14 | **14/14** |
| Workflow R06 | 26/26 | **26/26** |
| Admin Dashboard tích hợp R06B | 27/27 | **27/27** |
| User Arranger Studio R07 | 30/30 | **30/30** |
| **Mới:** tích hợp ứng dụng chính (`check-r08-integration.mjs`) | — | **10/10**, 0 lỗi console |

**Lượt hồi quy đầu trên mã cuối (`regress-r08a`): tất cả hạng mục đạt, không cần chạy lại.** Bộ chạy là `$SP/r08/run-all.sh`: mọi hạng mục của R07 cộng `check-r08-integration.mjs`. Sau lượt chạy, mã nguồn không đổi; chỉ tài liệu được sửa.

### Test mới

- **Vitest** (`platform/integration.test.tsx`, jsdom, +4):
  - banner dẫn tới `/arranger-studio` và nằm ngoài danh mục module, ngoài `moduleRegistry`;
  - Trang chủ → banner → Studio (lazy) → 401 → link đăng nhập trả về Studio → "Về trang chủ", tiêu đề tab đặt rồi trả lại;
  - máy chủ không trả lời: báo lỗi, có "Thử lại", không có link đăng nhập;
  - Trang chủ không import mã Studio, và `App.tsx` chỉ import Studio qua `React.lazy`.
- **Chromium** (`tools/check-r08-integration.mjs`), 10 kiểm tra:
  - bản dựng (deep link, chunk riêng);
  - khách chưa đăng nhập;
  - Admin xuất bản fixture Pop 4/4;
  - Thành viên: Trang chủ → banner → chọn Style → Phát → "← Trang chủ" (đồng ý: AudioContext `closed`, không voice mới; từ chối: ở lại);
  - vào thẳng route và tải lại trang;
  - Giáo viên và Admin;
  - Trang chủ trên điện thoại 390 px;
  - 0 lỗi console.

**Không test cũ nào bị sửa hay bỏ.** Ràng buộc này quyết định hai lựa chọn thiết kế:

1. **Banner là `section`, không phải thẻ `article`.** `TrainingRouter.test.tsx` kiểm tra Trang chủ có đúng 4 `article`. Banner `section` cũng là cách banner Piano Academy được làm.
2. **Không thêm link điều hướng.** `academy-home.test.tsx` kiểm tra đúng danh sách sáu link.

Ghi chú lỗi trong quá trình phát triển (trước lượt hồi quy cuối):

- **Lần chạy Vitest đầu:** `ReferenceError: React is not defined`. Vitest biên dịch JSX theo kiểu cổ điển, nên `ArrangerStudioPage.tsx` cần `import React` khi chạy trong test. Đã sửa.
- **Fixture 401 ban đầu sai hình dạng.** Đã đổi theo đúng phản hồi của `style-library/server/http.ts`: `{ error, code }`.
- **Ba lượt chạy Chromium đầu dừng vì lỗi của chính kịch bản mới:**
  - thiếu bước nhập hợp âm Admin trước khi đánh dấu ngoài âm vực;
  - kiểm tra thanh điều hướng trên điện thoại, nơi menu bị thu gọn;
  - Phát khi dự án chưa có hợp âm. Play bị khóa đúng như thiết kế R07.

## 3. File dùng chung và quyết định

| File | Đã sửa? | Nội dung |
|---|---|---|
| `client/src/App.tsx` | **Có** | `import { arrangerStudioPath }`, `const ArrangerStudioPage = React.lazy(...)`, `<Route path={arrangerStudioPath}>` trong `Suspense`, đặt trước `/404` |
| `client/src/pages/Home.tsx` | **Có** | `import { ArrangerStudioBanner }` và `<ArrangerStudioBanner />` sau `<AcademyBanner />` |
| `client/src/app/TrainingShell.tsx` | Không | Mục 3 là tùy chọn, và thêm link sẽ phá kỳ vọng của test cũ `academy-home.test.tsx` |
| `client/public/manus-routes.json` | Không | Deep link đã chạy nhờ Worker (kiểm chứng trên bản dựng). Manifest bị hai test cũ ràng buộc chỉ gồm module luyện tập |
| `Home.test.tsx`, `TrainingRouter.test.tsx` | Không | Test mới nằm trong Module 5 (`platform/integration.test.tsx`), nên không phải sửa test dùng chung |

Module 5 dùng `loginUrl` của `@/features/member/account` (chỉ đọc), để link đăng nhập giống hệt cách Trang chủ tạo link.

## 4. Đối chiếu yêu cầu

| Yêu cầu | Kết quả |
|---|---|
| Tích hợp Arranger Studio vào ứng dụng chính | **Đạt:** route, banner, đăng nhập, deep link, rời trang an toàn |
| Chỉ sửa file dùng chung đã đề xuất, nêu rõ file, thay đổi và tác động | **Đạt** (§3) |
| Không đưa vào registry XP/Scoring | **Đạt** |
| Không sửa test cũ để PASS | **Đạt** |
| Không merge `main`, không deploy | **Đạt** |
| Preview: chỉ cung cấp khi môi trường có Preview Link | Môi trường Claude Code cloud không có Preview Link, nên bỏ qua. Không xây cơ chế thay thế |

## 5. Ảnh và bằng chứng

- `evidence/r08/r08-integration-report.json`: danh sách kiểm tra của lượt hồi quy cuối.
- Ảnh chụp nằm trong gói bàn giao, ngoài working tree:
  - Trang chủ (desktop);
  - banner trên điện thoại;
  - trang chưa đăng nhập;
  - Studio đang phát;
  - Studio mở bằng đường dẫn trực tiếp.

## 6. Còn lại

- **Production:** V42 chưa có Style API (Worker + D1) và chưa phục vụ 401 mẫu 03D. Merge nhánh này khi chưa có hai thứ đó thì banner vẫn hiện, nhưng Studio sẽ báo "máy chủ chưa trả lời". Cần chủ dự án quyết định hosting trước khi merge.
- **Nút Back của trình duyệt** khi đang có thay đổi chưa lưu: chuyển trang trong ứng dụng không qua được `beforeunload`, nên chỉ nút "← Trang chủ" hỏi trước. Dự án chưa lưu sẽ mất khi bấm Back. Giới hạn này ghi lại, chưa xử lý.
- **Chức năng Module 5 còn thiếu**, theo thứ tự sẽ làm:
  1. thu MIDI biểu diễn (track riêng, không điều khiển hòa âm);
  2. thu micro / audio interface;
  3. xuất MP3: cần thêm thư viện encoder vào `package.json`, tức là file dùng chung, nên phải xin phê duyệt riêng.
