# Style Manager trong Admin Dashboard — tích hợp và môi trường thử (MT-05V2.R06B)

## Những gì đã thay đổi

| Phần | Thay đổi |
| --- | --- |
| Admin Dashboard (`client/src/features/admin/AdminPage.tsx`, `adminData.ts`) — **ba file dùng chung được phê duyệt** | Thêm mục điều hướng **Style Manager** (`/admin/styles`, biểu tượng `Music2`) giữa "Thống kê Module" và "Hệ thống"; `Section` có thêm `"styles"`; mục này **lazy-load** (`React.lazy`) nên mã Style Manager (~620 kB, 136 kB gzip) chỉ được tải khi mở mục. Không đổi Authentication, Authorization, Member, XP, Scoring hay trang quản trị nào khác. |
| `AdminPage.test.tsx` | 5 test mới: thứ tự mục điều hướng không đổi + mục mới; chunk chỉ tải khi mở mục và nhận `library="server"`; Student / Teacher / chưa đăng nhập không thấy mục và không chạm tới chunk, kể cả tại địa chỉ `/admin/styles`. |
| `StyleManager` (Module 5) | Prop `library="server"`: kho **máy chủ (Worker + D1, R04)** luôn được dùng, không cần `?library=server`, **không có đường lùi sang IndexedDB** (server không trả lời → báo lỗi, không tạo kho cục bộ). Prop `embedded`: trong Dashboard không lặp thẻ `main` và tiêu đề trang. Phiên bản Lab không đổi: không có prop thì URL quyết định như trước. |
| CSS Style Manager | Cả ba file (`styles.css`, `manager.css`, `workbench.css`) trước đây có luật toàn cục (`:root`, `body`, `*`, `button`, `input`, `select`, `h1/h2/p`, `summary`…) nên sẽ ghi đè trang Admin khác và các module học. Nay **mọi selector bắt đầu bằng `.style-manager`** (`:root/body → .style-manager`; `*` → `.style-manager, .style-manager *`). CSS được import từ `StyleManager.tsx` nên đi theo chunk lazy. Bố cục hai cột trước đây dựa vào `@media (min-width:1181px)` (chiều rộng cửa sổ); trong Dashboard thanh bên chiếm ~300 px nên nay đo **chiều rộng của chính Style Manager** (`data-wide`, ngưỡng 940 px). |
| Cảnh báo Mute trước Publish | Cả hai đường Publish (hộp thoại Lưu Style và "Kiểm tra xuất bản" trong Quản lý kho) hiện khung **"Track đang Mute"** nêu tên các track sẽ được xuất bản ở trạng thái TẮT, ngay phía trên nút Xuất bản. Cảnh báo **thông báo, không chặn**: Mute là một phần được lưu có chủ đích của Admin Style Mix (quyết định R06), và một check Chromium đã nghiệm thu từ R03 xuất bản Style có track Mute — bắt buộc tick xác nhận sẽ làm hỏng check đó; nếu chủ dự án muốn chặn cứng, cần sửa check cũ và có phê duyệt riêng. Solo vẫn không bao giờ được lưu; User Mixer không ghi ngược vào Admin Style Mix; thuật toán Basic Mix, Instrument Calibration, guitar/organ **không đổi**. |

## Chạy môi trường tích hợp (development, không phải production)

Cần: `pnpm install` đã chạy; `python3`; thư mục mẫu **Core Sound Library 03D** (24 preset, 401 mẫu — không nằm trong Git); `miniflare` cài ngoài repo (`mkdir ~/arranger-tools && cd ~/arranger-tools && npm i miniflare`).

```bash
ARRANGER_CORE_SOUND_ASSETS=/đường/dẫn/tới/sound-assets \
ARRANGER_MINIFLARE_DIR=~/arranger-tools \
bash client/src/modules/arranger-studio/style-manager/integrated-dev/run.sh
```

Script dựng Worker nếu chưa có (`pnpm build:sites`), chạy:

1. **Dev server tích hợp** (cổng 4187): chính ứng dụng `client/` (App → `/admin`) **cộng** hai thứ mà bản build tĩnh hiện chưa có — bộ phân tích SFF bằng Python (`/__style-import-lab/analyze`, `/fixture`) và các mẫu Core Sound Library 03D (`/__style-import-lab/assets/…`, kiểm SHA-256 theo manifest). Cấu hình nằm trong `style-manager/integrated-dev/vite.config.ts` (Module 5), không sửa `vite.config.ts` gốc.
2. **Test bed Worker + D1** (cổng 4197, đứng trước dev server): chạy Worker đã build trên workerd với D1 lưu trên đĩa, áp dụng các migration drizzle, giả lập đăng nhập nền tảng bằng cookie. `/api/*` đi tới Worker; mọi đường khác tới dev server — trang và API cùng một origin như production.

Mở **http://127.0.0.1:4197/dev/accounts**, chọn tài khoản thử:

| Tài khoản | Vai trò | Dùng để |
| --- | --- | --- |
| Quản trị A (`admin`), Quản trị B (`admin2`) | admin | Mở `/admin` → **Style Manager** |
| Thành viên B (`member`) | student | Không thấy mục Style Manager; xem Style đã xuất bản ở `/dev/member-style-library` |
| Giáo viên C (`teacher`) | teacher | Không thấy mục Style Manager |

Quy trình của chủ dự án: đăng nhập Admin thử → `/admin` → *Style Manager* → **Mở file style** (hoặc một Fixture) → ánh xạ Section/Voice/Drum → *Phát* / *Nghe liên tục* → **Basic Mix** (Đo mức → Áp dụng) → chỉnh Mixer → **Lưu Style…** → *Lưu bản nháp* → *Quản lý kho* → **Xuất bản** (đọc cảnh báo Mute) → đổi sang tài khoản Thành viên → `/dev/member-style-library`.

## Giới hạn phải nói rõ

- **Bộ phân tích SFF và mẫu âm chỉ chạy trong môi trường dev này.** Bản build tĩnh (`pnpm build:static`) có trang Admin + chunk Style Manager, nhưng **chưa có** Pyodide/parser và thư mục mẫu 03D để phục vụ; ở production, Import và Playback trong Admin **chưa hoạt động** cho tới khi chủ dự án quyết định cách phục vụ tài nguyên đó (nằm ngoài R06B: hạ tầng hosting). Không tuyên bố tích hợp production.
- Ứng dụng chính **chưa có màn hình Member cho Thư viện Style**. Để kiểm "Style hiển thị với tài khoản Member", môi trường dev có trang `/dev/member-style-library` (cùng component, vai trò Member chỉ thấy tab "Thư viện người dùng"). Trang này không thuộc ứng dụng và không được deploy.
- Rời khỏi mục Style Manager (bấm mục khác) khi đang soạn sẽ đóng editor; phần chưa lưu mất như khi tải lại trang. Chưa có cảnh báo "chưa lưu" khi chuyển mục (đề xuất cho vòng sau, không thuộc phạm vi R06B).
- Cổng/đường dẫn `/dev/*` chỉ tồn tại ở test bed và dev server tích hợp; test bed tin cookie `tk-test-user` — **chỉ để thử**.
