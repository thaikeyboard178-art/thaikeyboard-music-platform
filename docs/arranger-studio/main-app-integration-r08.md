# MT-05V2.R08 — Arranger Studio trong ứng dụng chính

Arranger Studio (R07) nay có địa chỉ `/arranger-studio` trong ứng dụng chính và một banner trên Trang chủ. Đây là các thay đổi file dùng chung đã đề xuất ở R07 Audit §9, mục 1, 2 và 4. Mục 3 và 5 không làm; lý do ở §3.

## 1. Người dùng thấy gì

- **Trang chủ:** dưới banner Piano Academy có thêm banner "Arranger Studio — Đệm theo Style", nút "Mở Arranger Studio".
  - Đây là một `section` riêng, giống banner Piano Academy.
  - Banner không nằm trong danh mục "Chọn một bài học". Bốn thẻ module luyện tập giữ nguyên.
- **`/arranger-studio`, đã đăng nhập** (Thành viên, Giáo viên hoặc Admin): mở Studio của R07 với Thư viện Style trên máy chủ.
  - Thanh công cụ có thêm nút "← Trang chủ".
  - Nếu dự án có thay đổi chưa lưu, nút này hỏi trước khi rời trang. Chọn "Hủy" thì ở lại Studio.
  - Khi rời trang, mọi âm thanh dừng: AudioContext đóng (đã có từ R07, R08 kiểm lại qua nút này).
- **`/arranger-studio`, chưa đăng nhập:** trang báo "Hãy đăng nhập để dùng Thư viện Style.", với ba lựa chọn:
  - "Đăng nhập": đăng nhập của nền tảng, `return_to=/arranger-studio`, nên quay lại đúng Studio;
  - "Thử lại";
  - "Về trang chủ".
- **Máy chủ Style không trả lời:** trang báo "Thư viện Style trên máy chủ chưa trả lời", kèm "Thử lại" và "Về trang chủ". Không có nút Đăng nhập, vì lỗi này không phải do chưa đăng nhập.
- **Tiêu đề tab:** "Arranger Studio — THAIKEYBOARD". Tiêu đề cũ trở lại khi rời Studio.

## 2. File đã sửa

| File | Loại | Thay đổi |
|---|---|---|
| `client/src/App.tsx` | **Dùng chung** | Thêm `React.lazy(() => import("@/modules/arranger-studio/studio/ArrangerStudioPage"))` và `<Route path="/arranger-studio">` trong `Suspense`, đặt trước `/404` và `NotFound`. Các route khác giữ nguyên |
| `client/src/pages/Home.tsx` | **Dùng chung** | Thêm 1 import và `<ArrangerStudioBanner />` sau `<AcademyBanner />`. Không đổi nội dung nào khác |
| `$M/platform/paths.ts` | Module 5, mới | Hằng số `arrangerStudioPath = "/arranger-studio"` |
| `$M/platform/StudioEntry.tsx`, `studio-entry.css` | Module 5, mới | Banner Trang chủ. CSS chỉ nằm dưới `.arranger-entry-banner`. File chỉ import `react`, `wouter`, `lucide-react`, `paths` và CSS của nó, nên Trang chủ không tải mã Studio |
| `$M/platform/integration.test.tsx` | Module 5, mới | 4 test Vitest (jsdom): banner và link; Trang chủ → Studio → đăng nhập → Trang chủ; máy chủ không trả lời; Studio không nằm trong bundle Trang chủ |
| `$M/studio/ArrangerStudioPage.tsx` | Module 5 | Phân biệt "chưa đăng nhập" với "máy chủ không trả lời"; link đăng nhập nền tảng; "Về trang chủ"; tiêu đề tab; truyền `homeHref` |
| `$M/studio/ArrangerStudio.tsx`, `studio.css` | Module 5 | Prop tùy chọn `homeHref`, nút "← Trang chủ" có hỏi khi còn thay đổi chưa lưu |
| `$M/tools/check-r08-integration.mjs` | Module 5, mới | Kiểm thử Chromium (§4) |

`$M` = `client/src/modules/arranger-studio`.

Không đụng: Modules 1–4, Piano Academy, Authentication, Authorization, XP, Scoring, User Management, DB dùng chung, Shared Components, `TrainingShell.tsx`, `moduleRegistry`, `manus-routes.json`, `package.json`, build/deploy.

## 3. Không làm và lý do

| Đề xuất R07 | Quyết định | Lý do |
|---|---|---|
| #3 Liên kết "Arranger" trên thanh điều hướng (`TrainingShell.tsx`, tùy chọn) | **Không làm** | Test cũ của Piano Academy (`academy-home.test.tsx`) kiểm tra đúng danh sách sáu link điều hướng. Thêm link sẽ phải sửa test cũ, trái quy tắc. Lối vào là banner Trang chủ và địa chỉ trực tiếp |
| #5 `/arranger-studio` trong `manus-routes.json` | **Không làm** | Không cần cho deep link. Worker đã trả trang ứng dụng cho mọi đường dẫn không phải tệp; `/member` và `/piano-academy` cũng không khai báo ở đó. R08 kiểm chứng trên bản dựng: `/arranger-studio` và `/arranger-studio/` trả đúng `index.html`. Ngoài ra `moduleRegistry.test.ts` và `rhythm-training/tests/scope.test.ts` yêu cầu manifest chỉ gồm module luyện tập |
| Đưa Studio vào `moduleRegistry` | **Không làm** (như R07) | Registry dành cho module có XP, Level, Scoring và thống kê |

## 4. Kiểm thử Chromium (`tools/check-r08-integration.mjs`)

Chạy trên môi trường dev tích hợp R06B: client chính thật, Worker và D1 thử nghiệm cùng một origin, D1 mới. Kiểm thêm bản dựng `dist/server/index.js`.

1. **Bản dựng:**
   - Worker trả trang ứng dụng cho `/arranger-studio` và `/arranger-studio/`.
   - Banner nằm trong chunk vào (entry).
   - Studio là chunk riêng `ArrangerStudioPage-*.js`, chỉ tải khi mở route.
2. **Khách chưa đăng nhập:**
   - Trang chủ chưa tải mã Studio nào.
   - Banner → `/arranger-studio` trong ứng dụng, mã Studio chỉ tải lúc này.
   - Thông báo đăng nhập; link `/signin-with-chatgpt?return_to=%2Farranger-studio`; "Về trang chủ" quay lại.
3. **Admin** (trình duyệt A): Import fixture Pop 4/4 nguyên bản → Mapping → Lưu nháp → Xuất bản.
4. **Thành viên** (trình duyệt B):
   - Trang chủ → banner → Studio → chọn Style → nhập hợp âm → Phát.
   - "← Trang chủ" hỏi về thay đổi chưa lưu, chấp nhận, rồi về Trang chủ: mọi AudioContext ở trạng thái `closed`, không voice nào bắt đầu sau đó.
   - Từ chối câu hỏi thì ở lại Studio, dự án vẫn mở.
   - Vào thẳng `/arranger-studio` và tải lại trang: Studio mở với thư viện máy chủ.
5. **Giáo viên và Admin** cùng mở được Studio với thư viện đã xuất bản.
6. **Điện thoại 390 px:** banner vừa màn hình, không cuộn ngang.
7. **Không có lỗi console.** Chỉ bỏ qua ghi chú mạng: 401 khi chưa đăng nhập, socket của máy chủ dev.

Ở mỗi bước, Trang chủ vẫn có đúng bốn thẻ module, và thanh điều hướng giữ nguyên sáu link.

```bash
pnpm build:sites
ARRANGER_CORE_SOUND_ASSETS=<thư mục 401 mẫu 03D> ARRANGER_MINIFLARE_DIR=<thư mục có node_modules/miniflare> \
ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=<chromium> \
node client/src/modules/arranger-studio/tools/check-r08-integration.mjs <thư mục kết quả ngoài repo>
```

Chạy tay: `bash client/src/modules/arranger-studio/style-manager/integrated-dev/run.sh`, chọn tài khoản tại `/dev/accounts`, rồi mở `/` hoặc `/arranger-studio` trên cổng 4197 của máy chạy lệnh.

## 5. Điều kiện trước khi merge `main` hoặc lên production (chưa làm, cần chủ dự án quyết định)

- Production V42 chưa có Style API (Worker + D1) và chưa phục vụ 401 mẫu âm Core Sound Library 03D (R04, R06B).
- Nếu merge nhánh này mà chưa có hai thứ đó, banner vẫn hiện. Khi mở Studio, học viên sẽ thấy "Thư viện Style trên máy chủ chưa trả lời", chứ không phải một trang hỏng. Dù vậy, cũng không nên để vậy trên production.
- Cần quyết định về hosting Style API và mẫu âm trước khi merge. Nhánh này không merge `main` và không triển khai production.
