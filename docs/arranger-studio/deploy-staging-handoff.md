# Bàn giao cho Codex: deploy staging Module 5 tại checkpoint R12

## Yêu cầu của chủ dự án

- Deploy staging Module 5 tại `3d2ea4715ef22da64c91cf80232aab5379b3085d`, nhánh `mt-05v2-arranger-studio`.
- Hoàn thiện ba điều kiện còn thiếu:
  1. Style API và database.
  2. 401 mẫu âm Core Sound Library 03D.
  3. Bộ phân tích SFF (SFF Parser) cho Admin Style Manager.
- Giữ nguyên hạ tầng hiện tại, không chuyển đổi công nghệ.
- Ưu tiên staging, có một đường dẫn HTTPS để chủ dự án tự dùng toàn bộ chức năng.
- **Giữ nguyên production V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`** cho tới khi staging được kiểm tra thành công.
- Không merge `main` khi chủ dự án chưa duyệt.

## Vì sao Claude Code không làm

- Hạ tầng là OpenAI Sites: `.openai/hosting.json` ghi `project_id: appgprj_6b022207e2108191a3d01569dff33240`, `d1: "DB"`, `r2: null`.
- Môi trường Claude Code không có công cụ, tài khoản hay quyền truy cập nào tới Sites. Mạng của phiên cũng không ra được ngoài danh sách host cho phép.
- Claude Code không tạo được project staging, không chạy được migration D1, không tải được mẫu lên, và không deploy được.

## Hiện trạng đã kiểm chứng trong mã (checkpoint R12)

### 1. Style API và database

- **Đã có trong mã:**
  - API ở `worker/styles.js`, được gắn trong `worker/index.js`;
  - schema ở `db/schema.ts`;
  - migration `drizzle/0006_style_library.sql`.
- **Migration 0006 chỉ thêm bảng và index, không `ALTER` hay `DROP` bảng cũ:** `styles`, `style_revisions`, `style_categories`, `style_catalog_meta`, `style_guard`, `style_sound_refs`, `style_audit`.
- **Cần làm trên staging:**
  - D1 riêng cho staging (binding `DB`);
  - áp các migration tới `0006`;
  - kiểm tra đăng nhập nền tảng thật với vai trò admin, teacher, student.
- Đặc tả API, mã lỗi và cách sao lưu / khôi phục: `docs/arranger-studio/style-library-api.md`.

### 2. 401 mẫu Core Sound Library 03D

- Bản dựng production đọc mẫu ở `${BASE_URL}assets/<tên tệp>`, tức `/assets/<tên tệp>` (`client/src/modules/arranger-studio/style-import-lab/sound-pack.ts`). Tên tệp và SHA-256 nằm trong manifest 03D.
- Bộ mẫu **không có trong Git**. Nguồn là ZIP do chủ dự án giữ (SHA-256 `88e8b787…bc5d6`); cách phục dựng ở `docs/arranger-studio/sound-library-delivery.md` §2.
- **Đã đo:**
  - mẫu: 24,5 MB thô, khoảng 32,6 MB sau base64;
  - Worker hiện tại: khoảng 3,9 MB nén.
  - `scripts/build-sites.mjs` nhúng toàn bộ `dist/client` vào Worker dưới dạng base64, nên **không thể nhúng 401 mẫu vào Worker**.
- **Đề xuất đã ghi từ R04**, `sound-library-delivery.md` §4, phương án A:
  - một R2 bucket riêng, khóa theo SHA-256;
  - Worker phục vụ `/assets/<tên tệp>` từ R2, có `ETag`, `Range` và cache `immutable`.
  - Phương án này cần đổi `.openai/hosting.json` (`r2`) và thêm route trong `worker/`. Đây vẫn là hạ tầng hiện tại (Sites + Workers + R2), không chuyển công nghệ.
- Nếu Sites có cách phục vụ tệp tĩnh lớn khác thì dùng cách đó; tham khảo phương án D của tài liệu.

### 3. SFF Parser cho Admin Style Manager

- Ở bản dựng production, Admin đọc file SFF **ngay trong trình duyệt** bằng Pyodide.
  - Xem `StyleImportLab.tsx`, nhánh `import.meta.env.PROD`, và `browser-parser.worker.ts`.
  - Mã này cần các tệp sau, đặt tương đối với `BASE_URL`:
    - `pyodide/pyodide.mjs` và các tệp runtime Pyodide khác trong `pyodide/`;
    - `style_midi.py`, `style_source.py`, `sff-lab-import.py`, `voice-catalog.json` (mã Python ở `client/src/modules/arranger-studio/tools/`);
    - `fixtures/lab-original-sff1.sty`, `lab-original-sff2.sty`, `lab-original-lantern-waltz.sty`.
- **Trong repo chưa có bước nào đưa các tệp này vào bản dựng của ứng dụng chính.**
  - Trong môi trường dev, Admin dùng `/__style-import-lab/analyze` (Python chạy trên máy dev).
  - Repo không có Pyodide, cũng không ghi phiên bản Pyodide.
- **Cần làm:**
  1. Chọn và ghim phiên bản Pyodide.
  2. Phục vụ Pyodide cùng origin. Runtime Pyodide nặng hàng MB (chưa đo), nên dùng cùng cách với mẫu âm (R2).
  3. Phục vụ bốn tệp parser và ba fixture ở các đường dẫn trên.
  4. Thử nhập một file SFF1 và một file SFF2 trên staging.

## Kiểm tra trước khi giao link cho chủ dự án

- **Bản dựng:** `pnpm build:sites` và `pnpm test:sites` (smoke 5/5).
- **Kiểm thử Chromium:** chạy lại theo `docs/arranger-studio/module5-handover-r12.md` §3. Các bài này chạy trên Worker + D1 thử tại máy, không thay được việc thử trên staging thật.
- **Trên staging HTTPS, đi đúng hành trình của tài liệu bàn giao §2:**
  1. Admin nhập SFF, nghe, Basic Mix, lưu, xuất bản.
  2. Học viên vào từ banner Trang chủ, chọn Style, viết hợp âm, phát.
  3. Ghi MIDI biểu diễn (Chrome / Edge, đàn MIDI).
  4. Thu micro (cần HTTPS).
  5. Lưu, tải lại.
  6. Xuất WAV / MP3 / MIDI.
- Xác nhận production V42 không đổi.

## Kết quả kiểm thử của checkpoint R12

- Xem `docs/arranger-studio/audits/MT-05V2-R12-AUDIT.md`.
- Mọi bài đạt.
- Full Vitest lượt đầu có một test Piano Academy hỏng khi chạy cả bộ; lượt chạy lại 1991/1991.
