# MT-05V2-R22 · Gate 1 — Sẵn sàng production

**CHƯA SẴN SÀNG.** Chưa xuất và khôi phục được toàn bộ D1 do Sites quản lý. Bản sao Miniflare khớp nhưng không thay thế được bước này. Nhánh GitHub cũng thiếu đường phục vụ sample riêng của staging. Chưa chứng minh production có 401 mẫu Core hay toàn bộ thư viện hiện hành. Cần thống nhất quyền đối với bản học viên gửi duyệt trước khi phát hành. **R23 khả thi có điều kiện** trên Site public với Worker trả HTML theo mã và phục vụ MP3 theo chính sách riêng. V27 đang giới hạn người xem và chưa có route Share.

## Phạm vi và căn cứ

- Kiểm ngày 22/12/2026 UTC trên `mt-05v2-arranger-studio@df7922db9b0f2af1a5c10332db6c93a157d6be08`. GitHub main và merge-base 8d960db691aee07c9efff226f468ee6bff9ceb9b. Sites list_sites và list_site_versions xác nhận production V42 cùng SHA đó, public. Staging V27 a22204986393560aeb5cc3793a14bb42d0a5a875, custom.
- Production chỉ đọc metadata và cấu hình trong Git. Không HTTP tới production, không mở bảng, bucket hay log production. Không đổi quyền, code, test, migration hoặc cấu hình. Tất cả thao tác ghi thử ở máy cục bộ.
- Đường dẫn ngắn trong mục C tính từ client/src/modules/arranger-studio, trừ worker/ và client/. Hướng dẫn chính thức của Sites lấy trực tiếp từ mô tả công cụ Sites và get_capabilities (hosting.cloudflare, d1, r2). Sites cấp binding, không suy ra chủ dự án có tài khoản Cloudflare hoặc quyền quản trị nhà cung cấp.

## A · R23 Share

**A1 — HIGH · Phạm vi truy cập.** Sites update_site_access quy định public cho người có URL, custom theo danh sách cấp quyền, không có tham số theo route. V27, GET ẩn danh /listen/gate1, /arranger-studio, /api/styles/personal, /api/styles/submissions đều 401 text/html. Không thể dùng route Worker làm ngoại lệ vượt cổng này. V42 có audience public theo metadata. Chưa gọi thử V42. Đề xuất giữ V27 đóng, kiểm route trên môi trường public tách biệt được phê duyệt hoặc đưa vào Site public khi sẵn sàng. Giữ kiểm tra phiên độc lập ở mọi API riêng.

**A2 — HIGH · HTML.** worker/index.js:20–26,45–64 trả SPA cho trang học. GET /listen/gate1 có quyền xem staging trả 200, 727 byte, không có og:title hay twitter:card. Worker có thể trả Response HTML theo request nhưng hiện chưa dựng thẻ động. Cần sinh HTML UTF-8 ngay ở server, escape dữ liệu, URL tuyệt đối cho ảnh và canonical, chỉ dùng metadata đã cho phép chia sẻ. Mã ngẫu nhiên đủ mạnh, thu hồi/hết hạn, trả 404 cho mã không hợp lệ. Không nhúng dự án hoặc payload cá nhân. Thử crawler thật và cache sau thu hồi trước R23. [Workers Response](https://developers.cloudflare.com/workers/runtime-apis/response/).

**A3 — OK về Range, MEDIUM về chi phí.** Repo Sites V27 worker/arranger-staging-assets.js:3–47 nhận GET/HEAD theo manifest, kiểm ETag, If-Range, một khoảng byte, trả stream obj.body, 206/416. Với quyền đọc staging, GET /assets/bright-piano-GrandPno_Main_Sus_A2_v2_rr1.mp3, Range bytes=0-15 trả 206, 16 byte, Content-Range bytes 0-15/77653, Cache-Control private, max-age=31536000, immutable. Đây là sample tĩnh. Không dùng chính sách cache một năm cho link có thể thu hồi. R23 cần route kiểm mã trước khi đọc object, hỗ trợ seek, giới hạn kích thước, thời hạn và số lượt.

- [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) và [R2 limits](https://developers.cloudflare.com/r2/platform/limits/) công bố khoảng 4,995 GiB cho một lượt upload và 4,995 TiB cho multipart (dấu phẩy thập phân). [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) giới hạn request theo gói, response không có trần kích thước cố định của Workers. Sites nêu 128 MB mỗi isolate. Dùng streaming. Chưa biết hạn mức upload, lưu trữ, request, băng thông hoặc phí riêng của Sites.
- [Giá R2 Standard trực tiếp](https://developers.cloudflare.com/r2/pricing/) tham khảo tại ngày kiểm, 0,015 USD/GB-tháng, 4,50 USD/triệu Class A, 0,36 USD/triệu Class B, egress Internet miễn phí. Ví dụ 1.000 file × 5 MB và 100.000 GET/tháng, nếu còn trọn định mức 10 GB-tháng, 1 triệu A và 10 triệu B thì R2 khoảng 0 USD. Chưa tính Worker, domain, các lần seek, phí Sites hay thay đổi giá 2027. Không phải báo giá cho tài khoản này.

**A4 — OK có điều kiện.** Sites add_custom_domain hỗ trợ hostname cho Site đã publish, yêu cầu thiết lập DNS rồi refresh_custom_domain_status. Cần quyền DNS, kiểm TLS và chính sách audience. Tên miền riêng không tự mở quyền khách. Không gắn thử.

**A5 — HIGH.** Ưu tiên Worker trên Site public với API riêng vẫn khóa. Nếu cần cách ly, xin duyệt Site nghe nhạc public riêng, chỉ nhận bản mix và metadata được phép. Nếu Sites không đáp ứng quyền hoặc hạn mức, cân nhắc Worker và R2 bên ngoài theo giá A3, cần tài khoản và phê duyệt mới. Không đổi hosting ở Gate 1.

## B · Khôi phục

**B1 — BLOCKER.** Đối chiếu các cơ chế sau.

| Cơ chế | Phạm vi và giới hạn |
|---|---|
| Sites read_database_overview, read_database_table_rows | Staging 18 bảng. style_versions limit 10 trả 6 hàng, 6 giá trị cắt, next_offset 6. limit 1 tại offset 0 và 6 vẫn truncated_values=1. Không có tham số lấy đoạn tiếp theo của một ô. V27 đã ghi nhận cả 8 payload và 6 revision bị cắt. Không ghép được bản sao đầy đủ. |
| Backup web Factory | server/http.ts:246–250 và backup.ts:61,131. 6 bảng Factory, không có Personal. Tạo thêm audit khi tải. Không gọi trên staging đợt này. |
| tools/style-full-backup.mjs | Cần SQLite đầy đủ làm đầu vào. backup.ts:179–189,207–261 có payload và 11 bảng nội dung Style. Thiếu style_guard và 6 bảng nền tảng. Không lấy được DB từ binding từ xa. |
| [D1 export](https://developers.cloudflare.com/d1/best-practices/import-export-data/) | Lựa chọn ưu tiên nếu được cấp quyền. SQL đầy đủ gồm schema và dữ liệu. Thử import riêng, kiểm giới hạn 100.000 byte/câu SQL đối với payload dài. Nếu vượt cần phương thức nạp có tham số được hỗ trợ. |
| [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) | D1 hỗ trợ bookmark, 7 ngày Free hoặc 30 ngày Paid. Khôi phục tại chỗ có thể ghi đè thay đổi. Không tự cung cấp file so sánh. Không có công cụ bookmark/restore hoặc quyền thực thi trong phiên Sites này. |
| Worker vận hành riêng | Có thể xuất đầy đủ theo lô, chia cột dài theo byte, bảo toàn NULL, kiểu dữ liệu và BLOB, stream có checksum và snapshot nhất quán. Chưa có. Chỉ xem xét sau phê duyệt riêng, không cấp qua Admin web. |

**B2 — OK cục bộ, BLOCKER với D1 thật.** Sao chép thư mục D1 Miniflare 3.20250718.3 của ca Personal R20O vào thư mục riêng ngoài Git. Dùng Worker build R20O tại checkout df7922d (client R20O, commit cuối chỉ tài liệu), thêm tài khoản thử và giao dịch mục C. Dừng Miniflare trước khi đọc. Python sqlite3 mở nguồn mode=ro, `'\n'.join(source.iterdump())` → all.sql → `sqlite3.connect('blank.db').executescript(sql)`. Xuất 50.835 byte trong 11,02 ms, khôi phục 3,67 ms, đích 274.432 byte. Thời gian chỉ đo export/import cục bộ. SQLite schema khớp, integrity_check OK, foreign_key_check rỗng ở hai bên.

So trực tiếp SHA-256 đầy đủ của JSON gồm PRAGMA table_info và danh sách hàng SELECT * mã hóa từng hàng theo thứ tự cột, sắp xếp các chuỗi hàng, giữ bản trùng, NULL và kiểu, BLOB mã hex có nhãn. Hiển thị 12 ký tự đầu. Payload ba phiên bản tổng 24.840 byte hai bên. Bảng rỗng chỉ kiểm được cấu trúc và trạng thái rỗng.

| Bảng Miniflare | Trước | Sau | SHA-256 chung | Kết quả |
|---|---:|---:|---|---|
| admin_audit |0|0|78c9b347c9ac|Khớp|
| data_updates |1|1|eaa99526de52|Khớp|
| leaderboard_cache |0|0|3bb44ef392cb|Khớp|
| member_profiles |5|5|1761526256d9|Khớp|
| practice_sessions |0|0|a250240810bd|Khớp|
| scored_sessions |0|0|09d0151444d6|Khớp|
| style_audit |4|4|cd77074f57e7|Khớp|
| style_catalog_meta |1|1|2f429fcd61a2|Khớp|
| style_categories |9|9|471f9d938971|Khớp|
| style_guard |0|0|825e63929e56|Khớp|
| style_limits |0|0|a61c612492eb|Khớp|
| style_personal |2|2|ce303ea72af1|Khớp|
| style_revisions |1|1|b7c28baed979|Khớp|
| style_sound_refs |6|6|13da9e7b12eb|Khớp|
| style_stars |0|0|e381a6a81086|Khớp|
| style_submissions |1|1|5ea654f2b507|Khớp|
| style_versions |3|3|91da873579c6|Khớp|
| styles |1|1|c3a45335de3a|Khớp|
| _r04_applied (riêng test bed) |8|8|9b15d39a7e17|Khớp|

Đối chứng công cụ của dự án, từ root, G là thư mục riêng tạm thời. Ba lệnh exit 0, JSON 40.809 byte, fingerprint MATCH và integrity OK trong phạm vi 11 bảng.

```sh
tool=client/src/modules/arranger-studio/tools/style-full-backup.mjs
pnpm exec tsx "$tool" export "$G/blank.db" "$G/style.json"
pnpm exec tsx "$tool" restore "$G/eleven.db" "$G/style.json"
pnpm exec tsx "$tool" verify "$G/blank.db" "$G/eleven.db"
```

Đã xóa thư mục chứa bản sao Miniflare, all.sql, hai DB đích và JSON do Gate 1 tạo, kiểm tra thư mục không còn. Không lưu hàng staging xuống đĩa. Không xóa tài liệu hoặc bản sao lưu từ đợt trước.

**B3 — BLOCKER.** Chủ dự án yêu cầu bên quản trị Sites cấp export/snapshot đầy đủ của đúng D1 staging, quyền khôi phục cô lập cùng metadata migration, hoặc quyền D1 tương đương có phạm vi giới hạn. Không mặc định có tài khoản Cloudflare. Nếu không được cấp, cần duyệt riêng cơ chế vận hành như B1. Chưa có bằng chứng khôi phục được dữ liệu Sites thật thì không phát hành.

**B4 — BLOCKER · Quy trình đề xuất, chưa chạy production.**

1. Thử xong trên D1 staging thật. Xin duyệt riêng cho production trước khi đọc bảng, xuất, chặn ghi, migration hay khôi phục. Xác nhận project, binding, ID riêng, phiên bản Worker, nhật ký migration, thời gian bảo trì, người ra quyết định, mức mất dữ liệu và thời gian phục hồi chấp nhận được.
2. Dừng ghi theo quy trình được duyệt. Lấy bookmark, schema, danh mục bảng thực tế và fingerprint tại cùng thời điểm. Xuất mã hóa vào kho riêng, ví dụ `wrangler d1 export <DB> --remote --output=backup.sql` chỉ khi có quyền đúng DB. Ghi SHA-256, giới hạn người đọc và thời hạn lưu.
3. Nạp vào D1 trống cách ly, không dùng DB đang phục vụ. So toàn bộ schema, index, trigger, số dòng, SHA từng bảng mọi cột, khóa ngoại, payload giải nén, đọc lại phiên bản đã publish và Personal bằng quyền phù hợp. Thiếu một mục thì dừng.
4. Chụp điểm phục hồi lần cuối trước thay đổi. Áp theo D2, xác minh kể cả khi upload Worker lỗi. Chạy smoke phiên, quyền, sample, dự án và các module cũ trước mở ghi.
5. Nếu có sự cố, đóng ghi, giữ bản sau lỗi để đối soát và chờ phê duyệt. Ưu tiên sửa tiến hoặc bản tương thích schema mới, giữ bảng thêm. Chỉ khôi phục vào mốc cũ khi đã có phương án xử lý các lượt ghi mới và xác minh lại dữ liệu. Không tự rollback. IndexedDB v2 không lùi theo Worker hay D1, mã mở v1 có thể gặp VersionError. Không xóa kho trình duyệt. Thử trình duyệt đã nâng v2 trước mở lại.

## C · Phân quyền và an toàn dữ liệu

**Bằng chứng chạy mới.** Node 24, Miniflare 3, Worker đóng gói R20O đã có tại checkout, dữ liệu thử riêng. Vitest 9 file/122 ca và 9 file/97 ca đều đạt, exit 0. Chromium check-r20b-storage 5/5 và check-r20b-studio 7/7, exit 0. Studio ghi nhận 6 lỗi trình duyệt thuộc nhóm bỏ qua của script, không dùng làm bằng chứng phát đủ sample. Không kiểm thử xâm nhập trên hệ thống đang chạy.

```sh
A=client/src/modules/arranger-studio
pnpm exec vitest run "$A/style-library/server" "$A/studio/r20b-storage.test.ts" "$A/studio/project-storage.test.ts" "$A/style-authoring" --maxWorkers=1 --minWorkers=1 --testTimeout=30000 --reporter=verbose
pnpm exec vitest run "$A/studio/project.test.ts" "$A/style-manager" "$A/style-import" "$A/style-library/catalog.test.ts" --maxWorkers=1 --minWorkers=1 --testTimeout=30000 --reporter=verbose
node "$A/tools/check-r20b-storage.mjs" "$OUT/store"
node "$A/tools/check-r20b-studio.mjs" "$OUT/accounts"
```

**C1 — OK · Phạm vi sở hữu đã thử.** Worker local, guest, hai student riêng biệt A/B và Admin thử. Dòng thử cũ đã deleted=1, đọc trực tiếp trả 404 cả với chủ, submit 409. Do đó tạo Style mới bằng API của A (200) và bắt buộc có đối chứng dương A đọc 200. Với cùng ID và revision còn hoạt động, B GET /api/styles/{id} trả 404, POST /api/styles/personal cho rename, update, delete, submit đều 404, POST publish dưới /api/admin/styles trả 403. personal.ts:62–79,209–250,372–396 ràng buộc owner/head. style-api.test.ts:424–457 kiểm thêm revision, duplicate và tranh slot. Giữ kiểm thử đối chứng chủ sở hữu, kể cả sau nâng quyền.

**C2 — HIGH · Cần quyết định trước phát hành.** Admin GET trực tiếp Style riêng của A trả 404. GET /api/admin/styles/backup trả 200, không có ID đó. A/B nhận 403. r20b-backup.test.ts:69–105 xác nhận khôi phục Factory không mang nội dung Personal. Không thấy đường export riêng tư trực tiếp ở StyleCatalogAdmin.tsx:131–171.

Nhưng sau khi A chủ động gửi duyệt với consent publish-v1 (200), GET /api/styles/submissions/{ticket} của Admin trả 200 với meta, style.tracks, style.sections, mixer, defaultChords, soundRefs. Nút Nghe nhận dữ liệu có thể lưu lại. personal.ts:86–107,180–192,239–250 và StyleCatalogAdmin.tsx:110–116. Khi chấp nhận, server tạo Draft Factory riêng với quyền chưa xác nhận. Không có bằng chứng truy cập tùy ý Style chưa gửi. Đây là ngoại lệ thực tế với quy tắc tuyệt đối “Admin không tải nội dung học viên”. Cần duyệt rõ phạm vi đồng ý chia sẻ phiên bản đã gửi, thời hạn và quyền tải. Nếu cấm cả phiên bản đó, thay dữ liệu phối khí phía client bằng bản nghe render phía server và metadata tối thiểu. Không chỉ ẩn nút tải.

**C3 — OK trong các đường đã kiểm.** worker/index.js:25–26, worker/styles.js:10–23, server/http.ts:115–124,164–173 xác thực trước xử lý. Guest local POST update/delete/submit và GET backup đều 401. style-api.test.ts:62–89 kiểm khách và quyền ghi Admin. Không phát hiện ghi ẩn danh trong API Module 5 đã rà. Không gửi lệnh ghi lên Sites. Giữ ràng buộc với mọi route mới kể cả khi Share mở công khai.

**C4 — MEDIUM · Kiểm đầu vào.** style-api.test.ts:111–123,250–261 trả 400 cho JSON hỏng và mảng, 413 cho tên 20.000 ký tự ở route category, 422 cho tài liệu sai. Kiểm trực tiếp readProjectFile với văn bản không phải JSON, đối tượng rỗng và tiêu đề dài 121 ký tự đều bị từ chối. validateDraft từ chối tên 81 ký tự. Cả hai cho phép chuỗi vô hại `<b>QA & test</b>` nhưng React SSR với chính giá trị nhận được sinh `&lt;b&gt;QA &amp; test&lt;/b&gt;`. UI dùng text/value ở StyleCatalogAdmin.tsx:110,131 và studio/ArrangerStudio.tsx:1584,1660. Không thấy raw HTML sink khi rà TS/TSX. Chưa chứng minh mọi màn hình và định dạng import an toàn. Không chạy script độc hại. Giữ render text, escape riêng cho HTML/OG. ArrangerStudio.tsx:1069 đọc file.text() trước bước parse, project-storage.ts:191–202,237–246 parse thêm để giải PCM. Nên chặn dung lượng tệp, tổng PCM và thời lượng trước khi giải mã để tránh cạn bộ nhớ thiết bị.

**C5 — HIGH · Dung lượng.** style-library/api.ts:74–75 giới hạn request lớn 6 MiB, nhỏ 8 KiB. personal.ts:160–161 giới hạn 262.144 byte. validate.ts:31,68 giới hạn tài liệu 4 MiB, server/d1.ts:22–26 và personal.ts:340 giới hạn nén base64 1.500.000 ký tự. worker/member.js:95–109 đếm cả stream. Mặc định 5 Style đang hoạt động, hai lần tạo tranh slot cuối cho 200 và 409. Xóa đánh dấu deleted, revision cũ vẫn giữ. Không thấy giới hạn tốc độ, số phiên bản tích lũy hoặc tổng byte theo tài khoản trong đường xử lý này. Không xác minh rate limit của nền tảng. Rủi ro tăng D1 dù còn giới hạn 5 slot. Không thấy đường học viên ghi R2 của Module 5, Worker staging chỉ GET/HEAD sample. Đề xuất hạn mức ghi theo tài khoản, ngân sách byte và cảnh báo dung lượng, chính sách giữ lịch sử bảo vệ bản ghim. Chưa thử tải gây đầy kho. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/).

**C6 — LOW · Không phát hiện credential thật trong phạm vi quét.** Quét regex phần thêm trong `git log --full-history -m -p --format= HEAD` (271 commit reachable, checkout không shallow), đường dẫn theo lịch sử, bundle Sites cục bộ dist/server/index.js có client nhúng, 77 log cục bộ tại thời điểm quét. Tìm private key, PAT, token phổ biến, JWT và giá trị gán bí mật. Một chuỗi mẫu trong server/platform.test.ts:12 và một đoạn base64 của WebP tại bundle:93411, không xác định là bí mật. Tên file chỉ có .env.example trong nhóm env/pem/p12/key. Không kiểm mọi binary, chuỗi tùy biến, nhánh rời hoặc log production. server/http.ts:109 ghi message của lỗi không dự kiến. Nên lọc log theo mã lỗi, quét bí mật tự động trước phát hành và không ghi payload. Không thử xác thực bằng bất kỳ chuỗi nào tìm thấy.

**C7 — MEDIUM · CORS/CSRF.** worker/member.js:56–94 đọc header định danh do Sites cấp. style-library/http-store.ts:46–63 dùng same-origin, X-Member-Account, cache no-store. Kiểm cross-site và Origin khác 403, sai tài khoản 409, text/plain 415. Không thấy bật CORS wildcard trong route. Origin vắng không tự động bị từ chối, vẫn cần các điều kiện khác. Riêng GET backup cũng thêm bản ghi audit (server/http.ts:246–250), cần tính khi đối soát và hạn chế gọi lặp. Cần xác nhận phía nền tảng luôn loại header định danh do client tự cung cấp, cookie Secure/HttpOnly/SameSite và kiểm tra nguồn khi mở Site công khai. Chưa kiểm cookie thật, không khẳng định đã miễn nhiễm CSRF.

**C8 — OK trong giao diện.** studio/project-storage.ts:16–27 và take-storage.ts:9–17 tách localStorage/IndexedDB theo tài khoản. Chromium đổi tài khoản cùng profile, B không thấy Project/take của A và quay lại A thấy đúng các dự án. Bản trước R20B chưa có chủ tách riêng, sao chép có chủ đích, không tự nhận hoặc xóa. Đây không phải mã hóa hay cách ly hệ điều hành. Dùng profile trình duyệt riêng trên máy lớp học, hướng dẫn bảo vệ dữ liệu cũ.

## D · Khoảng cách đến production

**D1 — OK về danh mục GitHub.** `git diff --name-status 8d960db df7922d -- . ':!client/src/modules/arranger-studio/' ':!docs/arranger-studio/'` cho đúng 17 file. Đối chiếu CLAUDE.md:3–14, không thấy thay đổi mã ngoài ngoại lệ. Hai file quản trị không tính là ngoại lệ hạ tầng.

| Phạm vi | Đường dẫn và mục đích |
|---|---|
| Quản trị | CLAUDE.md, PROJECT_STATUS.md |
| R04/R20 | worker/index.js (+3 dòng), worker/styles.js (API), db/schema.ts (+178, bảng Style), drizzle/0006_style_library.sql, drizzle/0007_personal_styles.sql, drizzle/meta/0006_snapshot.json, drizzle/meta/0007_snapshot.json, drizzle/meta/_journal.json |
| R06B | client/src/features/admin/AdminPage.tsx (lazy Style Manager), client/src/features/admin/adminData.ts (styles), client/src/features/admin/AdminPage.test.tsx |
| R08 | client/src/App.tsx (route), client/src/pages/Home.tsx (banner) |
| R11 | package.json và pnpm-lock.yaml chỉ thêm @breezystack/lamejs 1.2.7 |

**D2 — HIGH · Add-only có điều kiện.** 0006:4–188 tạo 7 bảng mới (6 Factory và style_guard), index, trigger bất biến, seed meta và category. 0007:1–46 tạo 5 bảng Personal và index, liên kết category và revision từ 0006. Không ALTER/DROP bảng cũ, không cập nhật dữ liệu module khác. Không chạy lại tùy tiện vì CREATE/seed. Kiểm journal và schema thật trước, yêu cầu duyệt. Xác nhận 0000–0005, áp 0006 trước 0007, kiểm seed/index/trigger/FK, không tự bỏ qua xung đột. Sites get_capabilities.d1 nêu migration có thể chạy trước khi Worker tải thành công. Nếu lỗi cần kiểm trạng thái thật trước retry. Ưu tiên giữ phần thêm và sửa tiến. Chỉ phục hồi toàn DB theo B4 khi có duyệt, không tự chạy SQL ngược.

**D3 — BLOCKER · R2 và đường phát.** `git show 8d960db:.openai/hosting.json` khai báo DB và r2 null, nhánh không đổi cấu hình này. V27 dùng ARRANGER_ASSETS, có thêm worker/arranger-staging-assets.js và .json cùng hook worker/index.js:1,26–27 riêng repo Sites. Diff worker giữa hai checkout xác nhận chúng chưa đi cùng nhánh GitHub. Đối chiếu theo tên và SHA trong manifest V27 khớp 401/401 mục gốc 9ed54f3 (328 sampled + 73 synthesized), 2.442/2.442 mục hiện hành (330 + 73 + 1.872 + 167). Đây là đối chiếu manifest, chỉ thử truyền đoạn một MP3 ở A3. Không có công cụ Sites liệt kê object R2 production trong phiên. Không kết luận production có hoặc thiếu file vật lý. Cần duyệt riêng binding, cấu hình phục vụ, kiểm danh mục và checksum, test âm thanh trước phát hành. Không đưa sample vào Git.

**D4 — BLOCKER · Thứ tự trước merge**

1. Hoàn tất B3 trên D1 thật, khôi phục sang DB sạch và đối chiếu đầy đủ trước mọi phát hành.
2. Chốt phạm vi chia sẻ bản gửi duyệt C2 và giới hạn dung lượng C5. Xác nhận tin cậy header/cookie C7, xử lý hoặc có quyết định rủi ro rõ cho các mục còn lại.
3. Duyệt riêng tích hợp R2 và route tương đương staging, đối chiếu đủ thư viện và quyền sử dụng. Không sao chép project ID hoặc bí mật staging.
4. Diễn tập migration đúng thứ tự, phục hồi và xử lý IndexedDB v2 trên bản sao. Chạy lại hồi quy đầy đủ, đăng nhập thật theo vai, thử bản thu và phát lại với thiết bị thật trên môi trường được duyệt.
5. **Cần chủ dự án duyệt** trước mọi truy cập dữ liệu production kể cả chỉ đọc, kiểm schema/journal D1, quyền/cookie thật, nội dung R2, log vận hành, backup và diễn tập production. Trình kết quả cho quyết định merge và phát hành riêng. Gate này không cấp quyền đó.
