# THAIKEYBOARD Music Platform

GitHub `thaikeyboard178-art/thaikeyboard-music-platform` lưu mã nguồn chính thức. Bản phát hành production được build từ một commit đã kiểm chứng trên `main`.

## Phạm vi phát hành hợp nhất

- Music Training gồm Note Reading, Rhythm Training (Tap Rhythm và Rhythm Quiz), Chord Recognition (Visual và Ear) và Pitch & Interval Training (Interval Visual, Interval Ear và Absolute Pitch). Mã của bốn module lấy từ production V41 tại `b69e633172787488391ec70fd8a1f5a21161cc15`.
- Piano Academy Book 1 gồm Bài 01 — Khám phá đàn Piano (Trang 01–08) và Bài 02 — Đọc nốt nhạc trên khuông nhạc (Trang 09–16) theo bản PA-13E đã nghiệm thu tại `b039b0e37b50e7683f3720a0b05768a5e182a0c9`.
- Bài 03 PA-14.1 còn thiếu Trang 21. Mã đang phát triển được lưu tại `03a6e4e833d3d60a3d72c0d6c20415700abebf0c`. Tích hợp Cloud Exercise Storage PA-12B đang chờ xử lý riêng. Tiến độ Academy và các bài Random hiện lưu trong trình duyệt theo cơ chế của từng tính năng.
- Chủ dự án đã hủy MT-05 (Backing Track Studio). Nhánh phát hành chỉ gồm các module đã nghiệm thu.

## Arranger Studio V2 — MT-05V2.01

- **Nhánh phát triển** `mt-05v2-arranger-studio`, từ GitHub `main` và production V42 đã đối chiếu cùng commit `8d960db691aee07c9efff226f468ee6bff9ceb9b`.
- **Đã bàn giao** đặc tả sản phẩm, kiến trúc, định dạng style/project, so sánh kỹ thuật, sound engine, Master Style và lộ trình. Tài nguyên tham chiếu V42 có checksum và hướng dẫn khôi phục. [Tài liệu bàn giao](docs/arranger-studio/README.md)
- **Đã phê duyệt** đặc tả tại `866b53d1272f334c7284e963d6b12eb36a9aa681`, dùng làm nền cho MT-05V2.02.

## Arranger Studio V2 — MT-05V2.02

Đặc tả `866b53d1272f334c7284e963d6b12eb36a9aa681` đã được chủ dự án phê duyệt. Prototype nằm trên `mt-05v2-arranger-studio`, từ production V42.

- **Compiler `6d0c8b4`** — hợp đồng style/project, lưới 960 PPQ và kiểm tra section, track, trường độ.
- **Harmony Engine `ec39fee`** — phân tích ký hiệu, slash bass, transpose và voicing giữ bậc đặc trưng.
- **Timeline Engine `d9ebfc1`** — compiler chung cho hai chế độ, Acoustic Pop 84 BPM đủ năm section và event trace.
- **Sound Engine `aa01ed0`** — scheduler look-ahead, mixer và 29 bản thu có revision, checksum và lệnh khôi phục. [Manifest sample](docs/arranger-studio/asset-manifest.md)
- **Prototype UI `62accce`** — trang thử độc lập với trình sửa hòa âm, timeline, transport, loop và mixer.
- **Validation `9e3dd5f`** — bản nghe A–E ở cả hai chế độ, ba stem ca C Global, kiểm thử playback Chromium và hướng dẫn tái tạo. Safari trên iPhone thật chưa được thử. [Bàn giao và kết quả](docs/arranger-studio/prototype-handoff.md)

## Arranger Studio V2 — Addendum kiến trúc 6–8 track

Chủ dự án đồng ý tiếp tục hướng âm thanh của prototype và yêu cầu style hoàn chỉnh tổ chức 6–8 track độc lập. Checkpoint tiếp tục từ `9e3dd5f453835b423fb1e7c9fde4bbab4a606172` trên nhánh `mt-05v2-arranger-studio`.

- **Đã triển khai** vai trò, nhạc cụ, pattern và mix theo track ID. Chu kỳ riêng và track nghỉ theo từng section. Sound pack khai báo articulation, release và nhóm cắt đuôi. Player nạp mẫu của các nhạc cụ xuất hiện trong bản phối.
- **Đã kiểm chứng** fixture tám track ở cả hai mode và ca thêm track thứ chín. TypeScript, build ứng dụng, build Sites, build prototype, 1.638 regression test và 5 smoke test đạt. Mười project và mười trace của Acoustic Pop khớp `.02` từng byte, 13 WAV đối chiếu sai khác tối đa một đơn vị PCM16. [Kết quả kiểm chứng](docs/arranger-studio/validation-plan.md)
- **Các mốc tiếp theo** thẩm âm sound pack đủ track, đo tài nguyên theo thiết bị và triển khai MIDI/stem theo track ở mốc export. Acoustic Pop dùng lại 29 bản thu của prototype. [Đặc tả 6–8 track](docs/arranger-studio/product-specification.md) · [Kiến trúc](docs/arranger-studio/technical-architecture.md) · [Định dạng dữ liệu](docs/arranger-studio/data-formats.md)

## Arranger Studio V2 — MT-05V2.03A

Chủ dự án đã duyệt nguyên lý vận hành của MT-05V2.02 và Addendum. Nhánh `mt-05v2-arranger-studio` tiếp tục từ `af9ea5674d8a52204623a3e3d13bf792856b7491`. Bản đối chiếu năm section nằm tại `9e3dd5f453835b423fb1e7c9fde4bbab4a606172`.

- **Checkpoint `bc7133d`** có style v2 với Intro, Main A, Main B, Fill A, Fill B và Outro. Intro chỉ dùng trống và giữ pha hòa âm. Compiler kiểm tra revision để phát đúng project v1 hoặc v2.
- **Đã kiểm chứng** 1.645 regression test, gồm 53 ca Arranger Studio, TypeScript, build app/Sites/prototype, Sites smoke 5/5 và Developer Test Panel trong Chromium. [Fixture sáu section](client/src/modules/arranger-studio/section-architecture.test.ts)
- Ảnh Multiscale là tài liệu định hướng cho mockup MT-05V2.04A. [Đặc tả](docs/arranger-studio/product-specification.md) · [Manifest](docs/arranger-studio/asset-manifest.md)

## Arranger Studio V2 — MT-05V2.03B

- **Checkpoint `2219abb`** có Master Style `master-1` với Trống, Percussion, Bass, Piano, Guitar nylon và Viola. Main A dành khoảng trống cho giai điệu. Main B thêm nhịp shaker, bè dây và quạt guitar theo thế bấm. Hai Fill có câu trống khác nhau. Outro theo hợp âm đã nhập.
- **Bản thu** 29 mẫu của prototype và 32 mẫu từ FreePats, VCSL, VSCO 2 CE. Đã tái tạo và đối chiếu SHA-256 toàn bộ 32 WAV mới. [Nguồn và lệnh khôi phục](docs/arranger-studio/asset-manifest.md)
- **Đã dựng** 10 Full Mix, sáu stem ca C Global, hai bản so Fill và ba sound check. Có project và trace cho cả hai chế độ A–E. Bộ TypeScript, app/Sites/prototype build, 1.655 regression test và Sites smoke 5/5 đạt. Chromium chạy Developer Test Panel sáu track.
- **Technical Validation** đã đo đủ sáu nguồn sample trong 181,11 giây playback Chromium, 0 sự kiện bị bỏ và Stop về 0 voice. Bàn giao bản nghe và bản thử. Safari trên iPhone thật chưa kiểm thử. Chờ chủ dự án thẩm âm để chuyển sang MT-05V2.04A. [Bàn giao Master Style](docs/arranger-studio/master-style-handoff.md)

## Arranger Studio V2 — MT-05V2.03C

- **Nền đối chứng** `7c89e3131c0a9aa5e01aea5b5a8fb7d45c9934f9` trên `mt-05v2-arranger-studio`. Chủ dự án đã duyệt kỹ thuật của `.03` và yêu cầu soạn lại phần phối khí. Acoustic Pop, engine và sound bank của mốc đó vẫn là nguồn đối chứng.
- **Bản nghe chờ thẩm âm** Funk Pop Rock nguyên bản có sáu track khai báo, Main A và Main B dài bốn ô mỗi đoạn ở 95 BPM. Bàn giao hai đoạn Acoustic Pop cùng tempo và vòng hòa âm, hai đoạn Funk Pop Rock và sáu stem. Bản Yamaha chỉ được phân tích dữ liệu MIDI/CASM trong workspace nghiên cứu riêng. [Phân tích và cách tái tạo](docs/arranger-studio/musical-rework.md)
- **Điểm dừng** chờ chủ dự án duyệt hai Main trước khi soạn Intro, Fill A, Fill B hoặc Outro. MT-05V2.04A tiếp tục tạm dừng.

## Arranger Studio V2 — MT-05V2.03C Voice Matching

- **Chỉ đạo mới** dùng Yamaha Main B → Main A, Main C → Main B, Fill In BB → Fill A và Fill In CC → Fill B. `7c89e31` là baseline kỹ thuật, `076a90f` là lượt biên soạn nguyên bản trước chỉ đạo này.
- **Đã kiểm chứng** bốn marker, Bank/PC0, sáu voice Yamaha, kit key đặc thù và CASM trực tiếp trên file nguồn. 1.669 nốt giữ nguyên onset và gate khi đổi 1.920 → 960 PPQ. [Phân tích bốn đoạn](docs/arranger-studio/reference-voice-matching.md)
- **Stage 1 chờ thẩm âm** sáu đoạn thử dùng 64 mẫu, gồm guitar điện FSBS, mute Shinyguitar, Darkblack bass, Salamander, organ drawbar FreePats, Standard Kit 1 đối chiếu và sáu key Dance mô phỏng. Pack thử có revision, giấy phép và checksum. Stage 2 chờ xác minh quyền kết xuất dữ liệu Yamaha. Intro, Outro, Dynamic Harmony và MT-05V2.04A tiếp tục tạm dừng.

## Arranger Studio V2 — MT-05V2.03C Stage 2

- **Nền Stage 1** `a73d7bdafd7beee20aea297d1da83ebf922b2989`. Pipeline nhập SMF/SFF, mapping section/voice độc lập, kiểm tra khai báo quyền và biên dịch MIDI đã được cấp quyền sang Style v2. Mẫu Stage 1 và renderer dùng lại cùng engine. [Contract và kết quả](docs/arranger-studio/reference-import-stage2.md)
- **Kiểm chứng** đọc 15 section Yamaha, kiểm tra mapping bốn section, hai nguồn bass loại trừ ở đủ 408 tổ hợp mask mỗi section. Fixture MIDI nguyên bản 260 event giữ timing, gate, velocity, cao độ ở source chord và đã render qua Chromium.
- **Điểm dừng** chờ xác nhận quyền kết xuất/lưu nội bộ trước khi dựng bốn mix Yamaha và stem. Stage 3 và MT-05V2.04A tiếp tục tạm dừng.

## Arranger Studio V2 — MT-05V2.03C Stage 2B

- **Nền Stage 2** `e490cf1103b94a1c8b09818ae0664524f0a3b225`. Style Import Lab đọc SFF1/SFF2, cho xem section/voice, chọn mapping và nhạc cụ, nhập hợp âm, nghe bốn đoạn với mixer riêng. Dùng lại sound pack Stage 1.
- **Đã kiểm chứng** CASM Root/Chord Mask, Bass On và đổi nguồn bass theo kênh đích, NTR Root Transpose/Root Fixed, NTT Bypass/Melody/Chord trong scope đã ghi, High Key, Note Limit và RTR 0–4. Lịch phát hai fixture SFF1/SFF2 trùng nhau. PCM xác nhận hai nguồn bass tách ở mốc đổi hợp âm và có pitch shift trên cùng voice guitar. [Báo cáo](docs/arranger-studio/sff-playback-stage2b.md)
- **Điểm dừng** bàn giao Lab và bốn WAV từ fixture nguyên bản. FunkPopRock tiếp tục ở chế độ chỉ phân tích trong lúc chờ xác minh quyền kết xuất. Stage 3 và MT-05V2.04A tiếp tục tạm dừng.

## Arranger Studio V2 — MT-05V2.03D

- **Nền phát triển** `e9509beeb84c72832538b468135247bce27209a9`. Core Sound Library `@1` có 24 preset thuộc 12 họ âm sắc, asset/revision/giấy phép độc lập với Style. Lab nạp mẫu theo nhu cầu và nghe trực tiếp bằng Arranger Engine hiện tại.
- **Lab** chọn voice khác family cho track có cao độ, đổi kit và xử lý riêng từng drum key, mixer có pan, registry cục bộ và JSON cấu hình. Hai bộ fixture SFF nguyên bản dùng để kiểm chứng nhập và sửa mapping. [Danh mục, kiến trúc và kiểm thử](docs/arranger-studio/core-sound-library-stage03d.md)
- **Điểm dừng** chờ thẩm âm các preset và phối khí khi đổi voice. Admin Style Manager và AI Style Generator vẫn nằm trong lộ trình, chia sẻ Sound Library, Style Data Format và Arranger Engine khi triển khai.

## Arranger Studio V2 — MT-05V2.R02

Sửa hai lỗi nhạc lý trên `mt-05v2-arranger-studio`, tiếp tục từ `9ed54f3a95c2142af5ff060b3abf84dc8875506f`. Core Sound Library 03D giữ nguyên.

- **BUG-01** Slash bass chỉ áp cho event bass gốc (`root-or-slash`, bậc 1/8). Bậc 3, 5, 7 và nốt dẫn giữ chức năng. Nốt dẫn đi tới bass của hợp âm kế tiếp, kể cả slash. Đường CASM không đổi.
- **BUG-02** `@n` tính theo đơn vị mẫu số chỉ nhịp (`960 × 4 / denominator`, n từ 1 đến numerator). Project lưu tick nên không đổi. Cấu hình Style Lab `schemaVersion: 1` được đổi sang đơn vị mới khi nạp. Cấu hình xuất mới là `schemaVersion: 2`. [Định dạng](docs/arranger-studio/data-formats.md)
- **Kiểm thử** `music-theory-r02.test.ts` (29 ca) thất bại trên baseline và đạt sau sửa. Công cụ `tools/render-r02-listening.mjs` dựng năm bản nghe A–E kèm bảng note event. Chủ dự án chưa thẩm âm. R03 tạm dừng chờ nghiệm thu. [Audit](docs/arranger-studio/audits/MT-05V2-R02-AUDIT.md). Quy trình Post-Implementation Audit bắt buộc: xem `CLAUDE.md`.
- **Closeout** nạp cấu hình Style được xác thực toàn bộ trước khi đổi state, fixture 6/8 nguyên bản và kiểm Chromium 12 ca, gỡ `r02-full-branch.bundle` khỏi working tree. [Closeout Audit](docs/arranger-studio/audits/MT-05V2-R02-CLOSEOUT-AUDIT.md)

## Arranger Studio V2 — MT-05V2.R03

Quy trình Style Manager và kiến trúc Style Library trên `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R02 Closeout `175b210e8f4fe4010fc1848d4ddca470ad69814f`. Core Sound Library 03D, Arranger Engine và production V42 giữ nguyên.

- **Admin Style Manager** Editor (sáu section kèm cờ trống, mixer theo track, dòng thời gian hợp âm `@n`, thanh phát cố định đáy), hộp thoại Lưu Style (danh mục, quyền, đường dẫn logic) và các hành động độc lập: Lưu nháp, Xuất bản, Cập nhật revision, Lưu thành Style mới, Gỡ xuất bản, Xuất file. Mở lại Style đã lưu sau reload không cần file nguồn.
- **Style Library** Danh mục là dữ liệu (chín danh mục khởi tạo). Style ID, Revision (bản xuất bản bất biến, có băm nội dung) và Schema Version tách bạch. Thư viện người dùng chỉ thấy bản đã xuất bản; dự án ghim `styleId@revision`. [Mô hình dữ liệu](docs/arranger-studio/style-data-model.md)
- **Lưu trữ** R03 chỉ có **kho thử nghiệm cục bộ (IndexedDB), CHƯA lưu lên server**. Đề xuất production Worker + D1 (không R2) nằm trong [Persistence Architecture Spec](docs/arranger-studio/style-library-architecture.md); cần chủ dự án duyệt trước khi chạm hạ tầng dùng chung.
- **Kiểm thử** Arranger 166/166, Python 12/12, full regression 1758/1758, Sites smoke 5/5, Chromium Style Manager 32 ca, config-restore 12/12, 24 preset 24/24. Lượt cuối của Chromium Style Manager có 1 lỗi cuộc đua trong tập lệnh, đã sửa và chạy lại 3 lần đạt. [Audit](docs/arranger-studio/audits/MT-05V2-R03-AUDIT.md)
- **Điểm dừng** chờ chủ dự án nghiệm thu quy trình Style Manager và phê duyệt kiến trúc lưu trữ trước R04.

## Arranger Studio V2 — MT-05V2.R04

Style Library phía máy chủ trên `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R03 `0f5f552f68d6f01ea632840f43b708cabfec8106`. Core Sound Library 03D (24 preset, 401 mẫu, manifest, SHA-256), Arranger Engine và production V42 giữ nguyên. **Chưa merge `main`, chưa deploy, chưa áp migration lên D1 production.**

- **Lưu trữ** Worker hiện có + D1 hiện có, không R2. Admin lưu Style qua Worker vào D1; xuất bản; Member ở trình duyệt khác thấy và phát được mà không cần file nguồn, không build lại. Giao diện chỉ báo “Đã lưu lên server” sau khi Worker xác nhận; khi lỗi báo “Lỗi kết nối — dữ liệu CHƯA được lưu”, không tự rơi về IndexedDB. [Đặc tả API](docs/arranger-studio/style-library-api.md)
- **Hạ tầng dùng chung đã chạm (đúng bốn hạng mục được duyệt)** `worker/index.js` (+3 dòng), `worker/styles.js` (mới), `drizzle/0006_style_library.sql` (+ journal, snapshot), bảng `style_*` trong `db/schema.ts`. Không đổi xác thực, phân quyền, Admin Dashboard, hosting, binding hay bí mật.
- **Hành vi** Phiên bản/ETag chống ghi đè (409), xuất bản và con trỏ revision nguyên tử, thu hồi cứng (410), nhật ký riêng `style_audit` (chỉ thêm, trigger chặn sửa/xóa), danh mục Member có ETag + revalidate, sao lưu JSON do Admin tải và khôi phục vào D1 trống. Sửa lỗi Draft làm lộ tên/danh mục sang revision đã xuất bản (có test thất bại trước khi sửa).
- **Kiểm thử** Arranger 283/283, Python 12/12, full regression 1875/1875, Sites smoke 5/5, Chromium config-restore 12/12, Style Manager 32/32, 24 preset 24/24; **nghiệm thu hai trình duyệt (Admin A, Member B) trên Worker build thật + D1 bền vững: 23/23**; sao lưu → D1 mới → khôi phục → so sánh: 14/14; cô lập Draft/Revision trên IndexedDB trong Chromium: PASS. Chưa chạy production.
- **Sound Library** 401 mẫu không nhúng vào Worker và chưa có nơi phục vụ ở production. [Báo cáo phân phối](docs/arranger-studio/sound-library-delivery.md) kèm các phương án; lựa chọn (đề xuất R2) cần duyệt riêng. [Audit](docs/arranger-studio/audits/MT-05V2-R04-AUDIT.md)
- **Điểm dừng** chờ chủ dự án nghiệm thu R04 và quyết định về phân phối mẫu âm thanh, hạng mục hạ tầng còn lại và kế hoạch áp migration `0006` lên production.

## Arranger Studio V2 — MT-05V2.R05

Kiểm chứng chất lượng âm nhạc trên `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R04 `8389e60e58de8f473d27af3ccad5ba30a07c78eb`. Core Sound Library 03D, Arranger Engine, hạ tầng dùng chung và production V42 giữ nguyên. **Chưa merge `main`, chưa deploy, không migration production. Chất lượng âm nhạc chưa được nghiệm thu; chỉ chủ dự án nghe và quyết định.**

- **File tham chiếu** `FunkPopRock.T108.prs` do chủ dự án cấp lại (SHA-256 `00272bcd…6db` khớp). Đã kết xuất và đo trên file thật (Main B→A, Main C→B, Fill In BB→A, Fill In CC→B); file nguồn và WAV từ file **không nằm trong Git**. Lượt đầu trên fixture gốc chỉ là vật thay thế.
- **Đã làm** panel “Nghe liên tục” trong Style Import Lab (chuỗi Main/Fill, vòng hòa âm A–E, Global và Section Mode, tempo, solo/mute/volume, đổi âm sắc); công cụ kết xuất WAV Full Mix, stem, chuyển tiếp và A–E; [Voice Matching Report](docs/arranger-studio/voice-matching-r05.md); danh sách giới hạn thật trên file thật (nốt vượt âm vực của bass, guitar, organ; guitar nổi hơn bass ≈ 10 dB; mix nhỏ; cuối Main B thưa; khối OTSc/Auto Start/Ctb2/SysEx chưa phát).
- **Lỗi** sửa lỗi thông báo từ chối phát (nêu sai track); lỗi class trùng của chính R05 làm hỏng 2 kiểm tra Chromium cũ ở lượt đầu, đã sửa và chạy lại.
- **Kiểm thử** Arranger 290/290, Python 12/12, full regression 1882/1882, Sites smoke 5/5, Chromium config-restore 12/12, Style Manager 32/32, 24 preset 24/24, Audition Lab 7/7, hai trình duyệt Worker + D1 23/23, khôi phục 14/14, cô lập IndexedDB PASS. [Audit](docs/arranger-studio/audits/MT-05V2-R05-AUDIT.md)
- **Điểm dừng** chờ chủ dự án nghe và nghiệm thu chất lượng âm nhạc. Chưa bắt đầu R06.

## Arranger Studio V2 — MT-05V2.R05A

Hiệu chỉnh Instrument Gain và Style Mixer trên `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R05 `61179360e259db351b6847baff44f3c0c2435cbc`. Core Sound Library 03D, Arranger Engine, pattern, CASM, Harmony Engine, hạ tầng dùng chung và production V42 giữ nguyên. **Chưa merge `main`, chưa deploy, không migration production. Chưa có phương án mixing nào được chọn hay nghiệm thu; chỉ chủ dự án nghe và quyết định.**

- **Nguyên nhân gốc** sáu âm sắc FunkPopRock không có Instrument Gain; mẫu guitar lớn hơn bass 11,4 dB ở cùng velocity và mixer 0 dB, còn mixer mặc định suy từ CC7×CC11 của Yamaha không bù được. Bản R05 (A): guitar hơn bass 12,2 dB. Không phát hiện gain bị áp hai lần hay bỏ sót.
- **Đã làm** đo Instrument Gain của cả 24 âm sắc Core (peak, độ lớn K-weighted, transient, sustain, velocity, layer, key trống); phân tích đường đi gain; ba hồ sơ Style Mixer cho `FunkPopRock.T108.prs`: A (R05 nguyên trạng), B (Balanced), C (Groove-focused), cân độ lớn trong ±0,02 LU, master −9 dB cho cả ba; 15 WAV và trang HTML nghe A/B/C (giữ vị trí phát, nghe mù). Hồ sơ ở `docs/arranger-studio/mix-profiles/`. WAV và file Yamaha chỉ dùng nội bộ, không nằm trong Git.
- **Ba tầng** Instrument Gain / Style Mixer / User Mixer được tách bạch; 5 test chứng minh mixer lưu cùng Style và Revision, mở lại tái tạo đúng, User Mixer không ghi ngược.
- **Chưa áp dụng** thay đổi Instrument Gain toàn cục của Core (đề xuất guitar −11 dB, organ −9 dB kèm phân tích ảnh hưởng) — cần chủ dự án duyệt.
- **Kiểm thử** Arranger 306/306, Python 12/12, full regression 1898/1898 (lượt đầu 1897/1898: một test Piano Academy flaky, đạt khi chạy riêng và khi chạy lại; không có thay đổi ở Piano Academy), Sites smoke 5/5, Chromium config-restore 12/12, Style Manager 32/32, 24 preset 24/24, Audition Lab 7/7, R05A (nạp hồ sơ + trang nghe) PASS, hai trình duyệt Worker + D1 23/23, khôi phục 14/14, cô lập IndexedDB PASS. [Audit](docs/arranger-studio/audits/MT-05V2-R05A-AUDIT.md)
- **Điểm dừng** chờ chủ dự án nghe A/B/C và chọn phương án mixing; quyết định về Instrument Gain toàn cục. Chưa bắt đầu R06.

## Arranger Studio V2 — MT-05V2.R06

Admin Style Manager và quy trình mixing trên `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R05A `aa5a9d208de33699086f5d00de909d7d7a44f29f`. Core Sound Library 03D, Arranger Engine (đường tín hiệu), pattern, CASM, Harmony Engine, hạ tầng dùng chung và production V42 giữ nguyên. **Chưa merge `main`, chưa deploy, không migration production, không PR.**

- **Đã làm** quy trình Import → Mapping → Basic Mix → Audition → Manual Edit → Save Draft → Publish chạy trong giao diện (không JSON/commit/build): bố cục hai cột có cột studio dính (Playback, Nghe liên tục, Basic Mix, Mixer); Basic Mix tạo bản mix khởi điểm theo thể loại, vai trò track, Instrument Calibration, Source Mix và mức đo thật từng track (không AI); đồng hồ mức từng track + Master có cảnh báo clip; so sánh Trước/Sau; Reset/Giữ Source Mix. Bốn tầng mixing tách bạch: Instrument Calibration (chỉ đọc) / Basic Mix / Admin Style Mix (lưu cùng Revision) / User Mixer. **Solo không bao giờ được lưu**; Mute được lưu như trước.
- **Kiểm chứng** trên Worker + D1 thật, hai trình duyệt, ba nhóm thể loại bằng fixture nguyên bản (Pop 4/4, Waltz 3/4, Jazz 6/8): mở lại khôi phục đúng mixer, Member nhận đúng Admin Style Mix, Revision mới không làm đổi bản đang xuất bản (26/26).
- **Chưa đánh giá** chất lượng âm nhạc của Basic Mix; bảng mục tiêu theo thể loại là giá trị khởi điểm chưa ai nghe. Chưa áp dụng guitar −11 dB / organ −9 dB (chỉ đề xuất).
- **Chờ duyệt** tích hợp Admin Dashboard (`AdminPage.tsx`, `adminData.ts`): chưa sửa file dùng chung nào; phương án phục vụ nhập Yamaha và Sound Library ở production chưa quyết.
- **Kiểm thử** Arranger 334/334, Python 12/12, full regression 1926/1926, Sites smoke 5/5, Chromium config-restore 12/12, Style Manager 32/32 (lượt đầu FAIL ở kiểm tra 19 do cuộc đua của kịch bản cũ; chạy lại đạt 32/32), 24 preset 24/24, Audition Lab 7/7, R05A PASS, workflow R06 26/26, hai trình duyệt Worker + D1 23/23, khôi phục 14/14, cô lập IndexedDB PASS. [Audit](docs/arranger-studio/audits/MT-05V2-R06-AUDIT.md)
- **Điểm dừng** chờ chủ dự án nghe Source ↔ Basic Mix, quyết định tích hợp Admin Dashboard, Mute, Instrument Calibration. Chưa bắt đầu R07.

## Arranger Studio V2 — MT-05V2.R06B

Tích hợp Style Manager vào Admin Dashboard trên `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R06 `7bed54cc80ac2cb2adaf66dfa31c40ffa794915b`. Chỉ ba file dùng chung được phê duyệt bị sửa (`AdminPage.tsx`, `adminData.ts`, `AdminPage.test.tsx`). Core Sound Library 03D, Arranger Engine, Style Library/D1, Authentication, Authorization, hosting và production V42 giữ nguyên. **Chưa merge `main`, chưa deploy, không migration production, không PR.**

- **Đã làm** mục "Style Manager" trong Admin Dashboard (`/admin/styles`), lazy-load, tái sử dụng Style Manager hiện có; mặc định kho máy chủ R04 (không `?library=server`, không fallback IndexedDB, chỉ báo lưu khi server xác nhận); Member/Teacher không thấy mục và không tải chunk; CSS Style Manager được scope `.style-manager` (đã kiểm computed style 9 trang, có đối chứng âm); cảnh báo nêu tên track Mute trước Publish (không chặn); môi trường dev tích hợp `style-manager/integrated-dev/run.sh` (ứng dụng chính + parser Python + mẫu 03D + Worker/D1 thử, `/dev/accounts`).
- **Kiểm chứng** từ Dashboard bằng Chromium (27/27): đăng nhập Admin thử → Import → Mapping → nghe → Basic Mix → Mixer → Lưu Draft → Publish → Member thấy Style; Category, Revision History, Duplicate, Unpublish, Hard Revoke.
- **Chưa làm / nói rõ**: Import và Playback **chỉ chạy trong môi trường dev tích hợp**; bản build production chưa phục vụ parser Python và mẫu 03D (cần quyết định hạ tầng). Ứng dụng chính chưa có màn hình Member cho Thư viện Style (có trang dev `/dev/member-style-library`). Chất lượng âm nhạc của Basic Mix vẫn chưa đánh giá; không đổi thuật toán Basic Mix, Instrument Calibration, guitar/organ.
- **Kiểm thử** Arranger 345/345, Python 12/12, full regression 1942/1942, Sites smoke 5/5, Chromium config-restore 12/12, Style Manager 32/32 (hai lượt đầu FAIL vì lỗi của R06B — chặn Mute và lề `body` của Lab — đã sửa; kịch bản cũ không bị sửa ngoài bước chờ async đã được cho phép), 24 preset 24/24, Audition Lab 7/7, R05A PASS, workflow R06 26/26, Worker + D1 23/23, khôi phục 14/14, cô lập IndexedDB PASS, Dashboard tích hợp 27/27. [Audit](docs/arranger-studio/audits/MT-05V2-R06B-AUDIT.md) · [Hướng dẫn chạy](docs/arranger-studio/admin-integration-r06b.md)
- **Điểm dừng** chờ chủ dự án chạy môi trường tích hợp, nghe Source ↔ Basic Mix, quyết định phương án phục vụ parser/mẫu cho production và có chặn cứng Mute hay không. Chưa bắt đầu R07.

## Arranger Studio V2 — MT-05V2.R07

User Arranger Studio (màn hình học viên) trên `mt-05v2-arranger-studio`, tiếp tục từ checkpoint R06B `899bb353d8bf646c31fa9d0d9b517e0cd4ecdd0a`. Chỉ sửa trong Module 5, không file dùng chung nào bị sửa. Core Sound Library 03D, Importer, Style Library/D1 và hợp đồng API R04, Basic Mix, Instrument Calibration, Authentication, Authorization, App Router, Home, Navigation, hosting và production V42 giữ nguyên. **Chưa merge `main`, chưa deploy, không migration production, không PR.**

- **Đã làm** Arranger Studio cho học viên, chạy trong môi trường dev tích hợp tại `/dev/arranger-studio`.
  - Bàn làm việc gồm Thư viện Style, Hòa âm, Cấu trúc bài, Mixer và thanh phát cố định; tablet dùng ngăn kéo, điện thoại dùng tab.
  - Thư viện Style lấy từ máy chủ (R04), chỉ có Style đã xuất bản.
  - Trình soạn hợp âm theo ô: nhiều hợp âm một ô, hợp âm chéo, Dịch giọng, nhập nhanh tùy chọn.
  - Hòa âm Global hoặc Section trên cùng engine.
  - Cấu trúc 6 loại đoạn, chỉ những đoạn Style có.
  - Mixer riêng khởi tạo từ Admin Style Mix, không ghi ngược, Solo không lưu.
  - Lặp, metronome, đếm vào.
  - Dự án lưu trên thiết bị, có ghi rõ "chưa lưu lên máy chủ"; tệp dự án; xuất WAV và MIDI nhạc đệm.
  - Xử lý bản ghim khi Admin ra bản mới, gỡ xuất bản hoặc thu hồi cứng.
- **Kiểm chứng** E2E hai trình duyệt trên Worker + D1 (30/30). Admin xuất bản Pop 4/4, Waltz 3/4 và Jazz 6/8 từ Dashboard; Member đi trọn quy trình chọn Style → hòa âm → cấu trúc → Phát → mixer → Dừng → lưu → mở lại. Các trường hợp được kiểm: hợp âm chéo, nhiều hợp âm một ô, cả hai chế độ, Member không sửa được Admin Mix, bản đã gỡ và bản đã thu hồi.
- **Chưa làm / nói rõ**
  - Route trong ứng dụng chính đang chờ phê duyệt (`App.tsx`, `Home.tsx`, có thể cả `TrainingShell.tsx` và `manus-routes.json`).
  - Production chưa có Style API và mẫu 03D.
  - Chưa lưu dự án trên máy chủ.
  - Chưa có MP3, thu âm micro, thu MIDI biểu diễn (không có nút giả).
  - Hợp âm làm một track vượt âm vực mà Admin chưa cho phép kéo giãn: chỉ track đó bị tạm tắt, có thông báo.
  - Chất lượng âm nhạc chưa được nghe đánh giá.
- **Kiểm thử** Arranger 360/360, Python 12/12, full regression 1957/1957, Sites smoke 5/5, Chromium config-restore 12/12, Style Manager 32/32, 24 preset 24/24, Audition Lab 7/7, R05A PASS, workflow R06 26/26, Worker + D1 23/23, khôi phục 14/14, cô lập IndexedDB PASS, Dashboard R06B 27/27, User Studio 30/30. Tất cả đạt ngay lượt đầu trên mã cuối. Commit mã nguồn `a3010a75782aad719e6a01d6e825ac3fef2be9f0`. [Audit](docs/arranger-studio/audits/MT-05V2-R07-AUDIT.md) · [Tài liệu Studio](docs/arranger-studio/user-studio-r07.md)
- **Điểm dừng:** chờ chủ dự án nghiệm thu giao diện và chức năng, phê duyệt các file dùng chung để gắn route, và quyết định về hosting, chính sách âm vực và phạm vi ghi âm. Chưa bắt đầu R08.

## Arranger Studio V2 — MT-05V2.R08

Tích hợp Arranger Studio vào ứng dụng chính, tiếp tục từ checkpoint R07 `0e2d0752de8a920aedeb4fa9b9870f8ee4a1f076`. Bản xem thử (Preview) theo yêu cầu trước đã được rút lại theo chỉ đạo mới; commit Preview chưa từng được push. **Chưa merge `main`, chưa deploy, không migration production, không PR.**

- **Đã làm** route `/arranger-studio` (nạp lười, chunk riêng) và banner "Arranger Studio — Đệm theo Style" trên Trang chủ (ngoài danh mục module, không XP/Level/Scoring). Chưa đăng nhập: thông báo và link đăng nhập nền tảng trả về Studio. Máy chủ không trả lời: báo rõ, có Thử lại. Nút "← Trang chủ" hỏi khi còn thay đổi chưa lưu; rời trang thì mọi âm thanh dừng. Deep link chạy trên bản dựng mà không cần `manus-routes.json`.
- **File dùng chung đã sửa:** `client/src/App.tsx` (+3 dòng), `client/src/pages/Home.tsx` (+2 dòng). Không sửa `TrainingShell.tsx`, `manus-routes.json`, test cũ.
- **Kiểm thử** Arranger 364/364, full regression 1961/1961, Python 12/12, Sites smoke 5/5, các bài Chromium trước đều giữ nguyên kết quả, tích hợp R08 10/10. Tất cả đạt ngay lượt đầu trên mã cuối. [Audit](docs/arranger-studio/audits/MT-05V2-R08-AUDIT.md) · [Tài liệu](docs/arranger-studio/main-app-integration-r08.md)
- **Trước khi merge `main`** cần quyết định hosting Style API và mẫu âm 03D cho production.
- **Tiếp theo** (không dừng chờ nghiệm thu từng bước, theo chỉ đạo): thu MIDI biểu diễn, thu micro/audio interface, xuất MP3 (đã được phép dùng lamejs), rồi tích hợp tổng thể và bàn giao.

## Arranger Studio V2 — MT-05V2.R09

Ghi phần biểu diễn MIDI trong Arranger Studio, tiếp tục từ checkpoint R08 `60b200371acce8d44c6f7f183e2a3356a2a299f5`. **Chưa merge `main`, chưa deploy, không migration production, không PR.**

- **Đã làm** bảng "Biểu diễn (MIDI)": kết nối đàn qua Web MIDI (chỉ hỏi quyền khi bấm), ghi cùng nhạc đệm thành track riêng "Biểu diễn" (âm sắc có cao độ của Core 03D, cùng engine), nghe ngay khi chơi, pedal giữ, punch-in, bù trễ theo thiết bị, ±10 ms, dải mixer riêng, lưu trong dự án. Xuất: nhạc đệm (như R07) / nhạc đệm + biểu diễn / chỉ biểu diễn, cả WAV và MIDI. **Phần biểu diễn không điều khiển hợp âm.** Trình duyệt không có Web MIDI được báo rõ, không có nút giả.
- **File dùng chung:** không sửa. Không thêm dependency.
- **Kiểm thử** Arranger 378/378, full regression 1975/1975, Python 12/12, Sites smoke 5/5, các bài Chromium trước giữ nguyên kết quả, ghi MIDI R09 12/12. Tất cả đạt ngay lượt đầu trên mã cuối. [Audit](docs/arranger-studio/audits/MT-05V2-R09-AUDIT.md) · [Tài liệu](docs/arranger-studio/midi-performance-r09.md)
- **Tiếp theo:** thu micro/audio interface (R10), xuất MP3 (R11), tích hợp tổng thể và bàn giao (R12).

## Arranger Studio V2 — MT-05V2.R10

Thu âm micro / audio interface trong Arranger Studio, tiếp tục từ checkpoint R09 `e7749191feaabebae9276e7a2625467dbe354e71`. **Chưa merge `main`, chưa deploy, không migration production, không PR.**

- **Đã làm** bảng "Thu âm (micro / audio interface)": cho phép micro khi bấm, chọn thiết bị thu, thu cùng nhạc đệm thành track âm thanh riêng "Bản thu" (cùng engine, cùng scheduler kể cả vòng lặp), đồng hồ mức vào, bù trễ (đầu ra + đầu vào + thủ công), ±10 ms, dải mixer riêng, một bản thu mỗi dự án. Âm thanh lưu trong IndexedDB trên thiết bị (không lên máy chủ, không trong tệp dự án), tự dọn khi không còn dự án dùng. Bản thu chỉ phát ở tempo đã thu, báo rõ khi tempo đổi. Xuất thêm WAV toàn bộ và WAV chỉ bản thu; các nút xuất R07/R09 giữ nguyên. **Bản thu không đụng hòa âm.**
- **File dùng chung:** không sửa. Không thêm dependency.
- **Kiểm thử** Arranger 389/389, full regression 1986/1986, Python 12/12, Sites smoke 5/5, các bài Chromium trước giữ nguyên kết quả, thu âm micro R10 12/12. [Audit](docs/arranger-studio/audits/MT-05V2-R10-AUDIT.md) · [Tài liệu](docs/arranger-studio/audio-recording-r10.md)
- **Tiếp theo:** xuất MP3 (R11), tích hợp tổng thể và bàn giao (R12).

## Arranger Studio V2 — MT-05V2.R11

Xuất MP3 trong Arranger Studio, tiếp tục từ checkpoint R10 `35f4f9b7a198b976e2f9265754603e18df42bef8`. **Chưa merge `main`, chưa deploy, không migration production, không PR.**

- **Đã làm** phần "Định dạng âm thanh" trong hộp Xuất: WAV (mặc định, như R07) hoặc MP3 192 kbps, áp dụng cho mọi nút âm thanh (nhạc đệm, biểu diễn, bản thu, toàn bộ). MP3 là đúng bản render của WAV, mã hóa bằng LAME (`@breezystack/lamejs`, LGPL-3.0), tải riêng chỉ khi xuất MP3 lần đầu, có tiến độ mã hóa và dòng ghi công LAME. MIDI và tệp dự án không đổi.
- **File dùng chung:** `package.json` và `pnpm-lock.yaml` thêm một dependency `@breezystack/lamejs` `^1.2.7`, đã được chủ dự án duyệt. Không sửa file dùng chung nào khác.
- **Kiểm thử** Arranger 394/394, full regression 1991/1991, Python 12/12, Sites smoke 5/5, các bài Chromium trước giữ nguyên kết quả, xuất MP3 R11 8/8. [Audit](docs/arranger-studio/audits/MT-05V2-R11-AUDIT.md) · [Tài liệu](docs/arranger-studio/export-mp3-r11.md)
- **Tiếp theo:** tích hợp tổng thể và bàn giao (R12).

## Arranger Studio V2 — MT-05V2.R12 (bàn giao Module 5 để nghiệm thu)

Tích hợp tổng thể và bàn giao Module 5, tiếp tục từ checkpoint R11 `2c967b6c1c17f5161d022cfa4dba8ff74c4622a0`. **Chưa merge `main`, chưa deploy, không migration production, không PR.** Production vẫn là V42 `8d960db691aee07c9efff226f468ee6bff9ceb9b`.

- **Module 5 đã đủ chức năng theo phạm vi đã thống nhất:** Admin Style Manager (nhập, ánh xạ, nghe, mix, xuất bản, thư viện Worker + D1) và Arranger Studio của học viên (thư viện Style, hòa âm, cấu trúc, phát, mixer, dự án, biểu diễn MIDI, thu âm micro, xuất WAV / MP3 / MIDI), vào từ banner Trang chủ.
- **R12 không đổi mã sản phẩm.** Thêm bài Chromium hành trình trọn vẹn (một dự án dùng mọi chức năng, giao diện điện thoại, bản dựng) và tài liệu bàn giao.
- **Kiểm thử** Arranger 394/394, Python 12/12, Sites smoke 5/5, mọi bài Chromium của Module 5, hành trình trọn vẹn R12 10/10. Full regression lượt đầu 1990/1991: một test Piano Academy (`treble-notes-lesson.test.tsx`, ngoài Module 5, không đổi) hỏng khi chạy cả bộ, đạt 5/5 khi chạy riêng; lượt chạy lại 1991/1991. Test không bị sửa. [Bàn giao để nghiệm thu](docs/arranger-studio/module5-handover-r12.md) · [Audit](docs/arranger-studio/audits/MT-05V2-R12-AUDIT.md)
- **Chờ chủ dự án:** nghiệm thu Module 5; quyết định hosting Style API (Worker + D1), phục vụ mẫu âm 03D, bộ phân tích SFF trên production, rồi mới merge `main` và triển khai.

## Arranger Studio V2 — MT-05V2.R13 (đơn giản hóa Admin Style Manager)

Tiếp tục từ checkpoint R12/handoff `050e855`. **Chưa merge `main`, chưa deploy, không PR.** Production vẫn V42.

- Quy trình Tải Style → tự xử lý → nghe thử → Lưu/Xuất bản chạy cho SFF1 và SFF2 mà không mở "Nâng cao". Ba vùng (thông tin, nghe thử, Nhạc cụ & Mixer); mọi thông số kỹ thuật vào vùng Nâng cao đóng sẵn; fixture chỉ ở dev. Nốt ngoài âm vực phát bằng nội suy mẫu, giữ quãng tám.
- Không xóa chức năng nào. Kiểm thử: Arranger 401/401, full 1998/1998, Python 12, Chromium r13-simple 17/17; `check-style-manager` lượt đầu lỗi móc UI, thử lại 32/32. Xem [Audit R13](docs/arranger-studio/audits/MT-05V2-R13-AUDIT.md).

## Arranger Studio V2 — MT-05V2.R16B (sửa chất lượng âm nhạc)

Tiếp tục từ R16 `e21ac66` (chủ dự án **không chấp nhận R15 và R16** trên staging). **Chưa merge `main`, chưa deploy, không PR.** Production vẫn V42. Không có commit Codex nào trên nhánh khi fetch.

- **Auto Voice Mapping:** nguyên nhân "nhiều track Piano" là `decideRegisters` đổi chéo họ sang preset có âm vực rộng nhất (mô phỏng: 69/118 lần đổi sang Piano). Nay **không rời nhóm âm sắc**, điểm chức năng theo chương trình GM + nhóm; Distortion→distortion-guitar, Acoustic Bass→bass đôi; không dùng Piano làm fallback. Giới hạn thật: chương trình 47 và 120–127 chưa có âm sắc (báo, tắt tiếng có thông báo).
- **Sample Mapping:** `chooseSample` dùng lớp velocity gần nhất + dời cao độ cho mọi preset (cả runtime lẫn lúc dựng); Knight Upright lớp duy nhất 1–127; test 126 preset × velocity 1–127 × phím/hit.
- **Intro/Outro:** ưu tiên section một ô nhịp của file; Intro/Ending dài lấy trọn ô nhịp có nhạc cuối làm section dẫn xuất (không cắt tùy tiện). Funk Pop Rock phát đủ 6 section.
- **Bộ sinh Style:** viết lại theo câu nhạc và vai nhạc cụ (trống/bass/guitar quét/stab/pad), kiểm tra bằng `musicalChecks`; vẫn là bộ luật, **không phải AI**, biến thể khiêm tốn (Funk Pop Rock 0,03/0,07/0,09). Đề xuất LLM/thư viện mô-típ ở Audit R16B mục 5, **chưa làm, chờ phê duyệt**.
- Kiểm thử lượt đầu, không retry: Arranger 510 (+3 bỏ qua), toàn bộ 2107 (+3 bỏ qua), mọi Chromium đạt (r16-ai 10). **Chưa nghe bằng tai.** Test cũ mã hóa thiết kế cũ được nêu ở mục 7 của [Audit R16B](docs/arranger-studio/audits/MT-05V2-R16B-AUDIT.md).

## Arranger Studio V2 — MT-05V2.R16 (AI Style Generator)

Tiếp tục từ R15 `916a29b`. **Chưa merge `main`, chưa deploy, không PR.** Production vẫn V42.

- Nút AI cạnh Style: biến thể của chính Style đang dùng (Nhẹ / Vừa / Cao), nghe thử không ngắt nhạc, Sử dụng / Sinh lại / Hủy / Về Style gốc; lưu trong dự án cá nhân, không ghi đè Style gốc, không đưa lên thư viện chung. Dữ liệu Style tương thích engine hiện có (hợp âm, transpose, tempo, Mixer, xuất MIDI/WAV/MP3).
- **Bộ soạn hiện tại là bộ soạn cục bộ theo luật (có phối hợp trống–bass–hòa âm), không phải mô hình ngôn ngữ:** nền tảng chưa có AI binding hay route LLM. Phương án LLM phía máy chủ, chi phí và yêu cầu phê duyệt nằm ở mục 3 của [Audit R16](docs/arranger-studio/audits/MT-05V2-R16-AUDIT.md); chưa làm.
- Kiểm thử lượt đầu, không retry: Arranger 485 (+2 bỏ qua), toàn bộ 2082 (+2 bỏ qua), mọi Chromium đạt, `check-r16-ai` 10. **Chưa nghe bằng tai.**
- Theo quyết định R15: Folk Harp và Đàn tranh chuyển khỏi Guitar Nylon (nhóm `plucked-strings`); Sound Library không mở rộng. Trang ghi công CC-BY vẫn cần dựng trước phát hành.

## Arranger Studio V2 — MT-05V2.R15 (mở rộng Core Sound Library)

- Core Sound Library 24 → 126 preset (87 thu âm thật CC0/CC-BY/Unlicense + 15 tổng hợp của dự án); 24 preset 03D và 401 mẫu không đổi. Metadata đầy đủ (nhóm, chương trình GM, vai trò, đặc tính, nguồn, giấy phép); auto mapping chọn theo chức năng; bỏ thay thế khác chức năng (Ride không rơi về Hi-hat); ngưỡng 70% chỉ cảnh báo.
- Kiểm thử: Arranger 445 (+1 bỏ qua), toàn bộ 2042 (+1 bỏ qua), mọi bài Chromium đạt ở lần chạy đầu; Core Sound check và live24 chạy cả 126 preset. Một số test R14 mã hóa chính sách cũ đã đổi và nêu rõ trong [Audit R15](docs/arranger-studio/audits/MT-05V2-R15-AUDIT.md).
- **Chưa nghe bằng tai.** Accordion và overdrive là tổng hợp; guitar nylon mới chỉ có 2 preset; sample ngoài Git trong gói giao hàng 57 MB. Cần owner quyết định 4 mục ở mục 12 của Audit.

## Arranger Studio V2 — MT-05V2.R14 (độ phủ Style: kit, phím trống, voice)

Tiếp tục từ R13 `dd25687`. **Chưa merge `main`, chưa deploy, không PR.** Production vẫn V42.

- Sửa tận gốc họ lỗi `MIDI N chưa có drum mapping`: nhận diện kit theo MSB 127/126, một bảng phím GM + extra (`drum-key-map.ts`) với alias sang thư viện, thay thế cùng họ có kiểm soát, chính sách lỗi theo cả track (ngưỡng 70%, phát một phần có cảnh báo), báo cáo preflight gộp, họ nhạc cụ theo chương trình với mọi LSB.
- Đo trên Style tổng hợp (không phải dữ liệu owner): track trống map được 7/15 → 15/15, nốt phát được 31% → 87%, voice-set có họ 8/93 → 93/93. File thật nội bộ: 89,1% → 99,9%. **8 file của owner chưa được đo** (không có trong môi trường); lệnh chạy local nằm trong Audit.
- Kiểm thử: Arranger 432 (+1 bỏ qua), toàn bộ 2029 (+1 bỏ qua), mọi bài Chromium đạt, không sửa test cũ. Xem [Audit R14](docs/arranger-studio/audits/MT-05V2-R14-AUDIT.md).
- **Chờ chủ dự án:** 4 quyết định ở mục 7 của Audit R14 (ngưỡng chặn, phím extra, bảng thay thế/ride, kit lạ) và chạy công cụ đo trên 8 file thật.

## Điểm khôi phục

GitHub `main` trước hợp nhất ở `591995a9dc326d18ee76f64f6af11b9e5e247475`. Bản sao Git trước hợp nhất có cả hai lịch sử, bản production V41 và các mốc staging của Piano Academy. [Bản sao và hướng dẫn khôi phục trên Drive riêng](https://drive.google.com/drive/folders/1gciaj1ZJP80Ut6culGei4k8wF4o9KA-4)

Để khôi phục production, chọn bản V41 đã lưu trong project Sites production tại `appgprj_6b022207e2108191a3d01569dff33240~appgver_9bc3c3fa98cc81918ce35ec6baafccc3`. Bản phát hành hợp nhất sử dụng binding `DB` và giữ các migration của V41.

## Quy trình phát hành

1. Phát triển trên nhánh riêng. Ghi baseline, cập nhật tệp này và push các commit checkpoint lên GitHub.
2. Chạy kiểm tra TypeScript, toàn bộ regression, build ứng dụng, build Sites và smoke. Xác minh route, phân quyền, XP, audio và bố cục desktop/mobile trên bản build.
3. Merge sau nghiệm thu. Xác minh commit thực tế trên `main` trước khi build và phát hành từ commit đó. Ghi lại commit và version đã chạy, kiểm tra production sau triển khai.

## Arranger Studio V2 — MT-05V2.R16C (nghiên cứu AI Style Composer)

- Chỉ nghiên cứu và thử nghiệm, **không đổi hành vi sản phẩm**; checkpoint R16B giữ nguyên. Thêm `ai-style/dna.ts` (Style DNA Analyzer, thuần dữ liệu) + test.
- Thử nghiệm Funk Pop Rock: LLM soạn thủ công Main A/B qua Validator hiện tại: khác 0,60, backbeat 100%, bass–kick 0,99, thích ứng hòa âm/tempo/transpose đúng. **Chưa nghe bằng tai.**
- Chưa API trả phí, chưa tích hợp UI, chưa deploy. Đề xuất và câu hỏi phê duyệt: [Audit R16C](docs/arranger-studio/audits/MT-05V2-R16C-AUDIT.md).

## Arranger Studio V2 — MT-05V2.R16D (Visual Style Editor)

- Style Editor **chỉ xem** trong Admin Style Manager (khi mở Style từ kho): Pattern, Piano Roll, Arrangement; đọc dữ liệu thật từ Engine; phân biệt pattern nguồn và nốt thực tế sau hợp âm; tên âm trống; zoom/cuộn; con trỏ phát đồng bộ. Mã trong `style-editor/`, một tệp hiện có được sửa (`SavedStyleEditor.tsx`). Chưa gắn vào Import Lab, chưa chỉnh sửa/AI/API trả phí.
- Kiểm thử: Arranger 522 (+3 bỏ qua), full 2119 (+3 bỏ qua), Chromium R16D 12. Hồi quy lần đầu có 2 lỗi nghi flake (piano-academy progress-integrity, check-r07-studio); chạy lại đều đạt. Xem [Audit R16D](docs/arranger-studio/audits/MT-05V2-R16D-AUDIT.md).
- **R16E:** Style Editor đã tích hợp vào Style Import Lab (mặc định thu gọn), dùng chung bộ phát/mixer/transport của Lab, đồng bộ section, track, hợp âm, con trỏ. Chromium `tools/check-r16e-lab-editor.mjs`. Hồi quy đầy đủ: mọi bước đạt trừ `check-r07-studio` chập chờn (lỗi ở lần chạy đầu, đạt 30/30 khi chạy lại; nguyên nhân gốc chưa xác định, xem Audit).

## Arranger Studio V2 — MT-05V2.R16F (MIDI Style Editor)

- Style Editor sửa được dữ liệu MIDI trong Admin Style Manager (Style mở từ kho, bật ✎ Chỉnh sửa): Piano Roll (chọn, kéo, resize, Velocity, thêm/xóa, Copy/Cut/Paste/Duplicate, Undo/Redo, Snap, Quantize gồm triplet), Pattern trống (bật/tắt bước, thêm tiếng, sao chép ô), quản lý track (thêm/xóa/nhân bản/đổi tên, 126 preset) và sao chép pattern giữa Section. Sửa pattern nguồn nên Style vẫn đổi theo hợp âm/tempo/transpose. Lưu qua hộp thoại hiện có, không ghi đè bản đã xuất bản. Import Lab vẫn chỉ xem.
- Kiểm thử: Arranger 534 (+3 bỏ qua), full 2131 (+3 bỏ qua), Chromium R16F (`tools/check-r16f-midi-editor.mjs`); hồi quy lần đầu đạt toàn bộ. Xem [Audit R16F](docs/arranger-studio/audits/MT-05V2-R16F-AUDIT.md). Không AI/API trả phí.

## Arranger Studio V2 — MT-05V2.R17 (UI Workstation)
- Giao diện Studio mới: Studio Mode (ba cột: thư viện/dự án, trung tâm hòa âm + Pattern/Piano Roll/Arrangement, Mixer gọn) và Simple Mode (sáu Section, hòa âm, Mixer thu gọn, thu MIDI/Audio). Hai chế độ dùng chung một state và một Engine nên đổi chế độ không làm mất dữ liệu hay dừng phát. Light/Dark theo thiết bị, màu #FF583B, màu track nhất quán, transport cố định (Tempo, Transpose, Global/Section, REC MIDI/Audio, Xuất).
- Không đổi logic âm nhạc, không đổi file ngoài Module 5, không AI/API trả phí. Chưa có "Style cá nhân" (dữ liệu chưa có khái niệm này).
- Kiểm thử: Arranger 534 (+3 bỏ qua), full 2131 (+3 bỏ qua), Chromium R17 (`tools/check-r17-ui.mjs`) 14; hồi quy lần đầu 5 bước lỗi do chuyển panel thu âm sang tab riêng (đã sửa sản phẩm) và một test cũ r07 mã hóa thiết kế cũ (sửa một dòng); lần hai 31/31 đạt. Xem [Audit R17](docs/arranger-studio/audits/MT-05V2-R17-AUDIT.md).

## Arranger Studio V2 — MT-05V2.R17B (Workstation UX Polish)
- Thanh menu File/Edit/View/Tools/Help chỉ có chức năng thật; Transport chia nhóm có khung (CHORD, POSITION, TIME, Tempo, Transpose, Loop, Metronome, Count-in, Recording, Export); REC MIDI / REC AUDIO có bốn trạng thái và thời gian thật; Global Chords / Section Chords có giải thích tiếng Việt, mặc định Global cho dự án mới. Một Tooltip dùng chung (`ui/Tooltip.tsx`, `ui/tips.ts`) cho Studio, Admin và Import Lab: tiêu đề tiếng Anh, giải thích tiếng Việt, lý do khi nút bị tắt, bàn phím và nhấn giữ trên cảm ứng.
- Không đổi Engine, Sound Library, Recording Engine, dữ liệu. Không có Undo/Redo (Studio chưa có lịch sử); chưa có "Style cá nhân". Không AI/API trả phí.
- Kiểm thử: Arranger 538 (+3 bỏ qua), full 2135 (+3 bỏ qua), Chromium `tools/check-r17b-ux.mjs` 13. Hồi quy lần đầu 2 lỗi (một test Piano Academy chập chờn, chưa rõ nguyên nhân; một test r07 mã hóa thiết kế cũ); chạy lại đều đạt. Xem [Audit R17B](docs/arranger-studio/audits/MT-05V2-R17B-AUDIT.md).

## Arranger Studio V2 — MT-05V2.R17C (Cấu hình mặc định)
- Simple: Count-in 1 ô, Loop bật, Main A 3 · Fill A 1 · Main B 3 · Fill B 1 = 8 ô, không Intro/Outro. Studio: Count-in tắt, Loop tắt, Intro 1 · Main A 3 · Fill A 1 · Main A 3 · Fill B 1 · Main B 4 · Outro 1 = 14 ô, tự dừng sau Outro. Chỉ là giá trị khởi tạo, vẫn sửa được.
- Dự án đã lưu không bị đổi; đổi chế độ chỉ chuyển dự án vừa tạo và chưa sửa. Count-in chỉ chạy lúc bấm Play, không lặp theo Loop. Style thiếu Section nào thì bỏ Section đó.
- Kiểm thử: Arranger 543 (+3 bỏ qua), full 2140 (+3 bỏ qua), Chromium `tools/check-r17c-defaults.mjs` 9. Hồi quy lần đầu 1 lỗi (test r07 mã hóa mặc định cũ, đã sửa, chạy lại 30/30). Xem [Audit R17C](docs/arranger-studio/audits/MT-05V2-R17C-AUDIT.md).

## Arranger Studio V2 — MT-05V2.R17D (Timeline kéo thả, Load Style, header)
- Một Timeline Editor dùng chung cho Simple và Studio: Section có màu, rộng theo số ô, kéo thả bằng chuột và cảm ứng (chèn đầu/giữa/cuối, đổi thứ tự, vạch chèn), thêm/xóa/đổi số ô; dữ liệu lưu, thứ tự phát và MIDI xuất đều đi theo. Mặc định Simple (R17C) và Studio không đổi.
- Bỏ cột Style Library: File ▸ Load Style mở hộp chọn Style (dùng lại thư viện cũ). Header: menu trái, tên dự án giữa, Save + Simple/Studio phải; menu dựng bằng Portal nên không bị che. Giao diện Studio dùng tiếng Anh; giải thích/cảnh báo giữ tiếng Việt; bỏ các banner và đoạn giải thích dài (hợp âm giải thích qua tooltip).
- Kiểm thử: Arranger 545 (+3 bỏ qua), full 2142 (+3 bỏ qua), Chromium `tools/check-r17d-ux.mjs` 24. Hồi quy lần đầu: 10 test Chromium cũ rớt vì nhãn/cột Style đổi (đã cập nhật theo thiết kế mới, ghi trong Audit); sau đó 34/34. Xem [Audit R17D](docs/arranger-studio/audits/MT-05V2-R17D-AUDIT.md).

## Arranger Studio V2 — MT-05V2.R18 (Thu âm nhiều track & Studio Workspace)
- Studio có MIDI Track, Audio Track, một nút Record chung, Overdub, Clip (nốt thật / dạng sóng thật, di chuyển, nhân đôi, xóa, Snap, Zoom), Track Inspector, Mixer nhiều track, xuất WAV/MP3/MIDI/Backing. Simple giữ nguyên là máy phát nhạc nền; đổi Simple⇄Studio không mất dữ liệu. Schema v2 (mở được dự án R17), âm thanh nhúng vào tệp dự án.
- Phím tắt (Edit ▸ Key Commands, gán lại/trùng/Reset), Preferences English/Tiếng Việt đổi tức thì, Help ▸ User Guide song ngữ 14 chủ đề + 28 ảnh. Không có Undo/Redo, không làm công cụ R19.
- Kiểm thử: Arranger 588 (+3 bỏ qua), full 2185 (+3 bỏ qua), Chromium `tools/check-r18-multitrack.mjs` 24 — **thiết bị MIDI/mic GIẢ LẬP, chưa thử phần cứng thật**. Hồi quy lần đầu: 9 check Chromium cũ rớt do thiết kế cũ (đã cập nhật; r09–r12 thay bằng r18); sau đó xanh toàn bộ. Xem [Audit R18](docs/arranger-studio/audits/MT-05V2-R18-AUDIT.md).

## Arranger Studio V2 — MT-05V2-R18B (Tinh chỉnh không gian làm việc và quy trình)
- Header toàn bề rộng, Dark mặc định, EN/VI + Light/Dark sát phải; nhãn Transport luôn hiện. Chord Track sửa trực tiếp bằng popup (bỏ panel Chords); hàng Available Sections + popup Section (bỏ danh sách Arranger Sections); MIDI Track mặc định Grand Piano + Sound Selector; Tools ▸ MIDI Settings; Inspector gọn. Simple dựng trên Timeline với Loop Length 4/8/12/16 (không xóa dữ liệu). Mixer hai tab (Arranger / Project) cùng một đồ thị âm thanh, có Arranger Bus; View ▸ Mixer phím X (F3 bị trình duyệt giữ).
- Kiểm thử: Arranger 613 (+3 bỏ qua), full 2210 (+3 bỏ qua), Chromium `tools/check-r18b-workflow.mjs` 19; hồi quy đầy đủ xanh lần đầu. **Thiết bị MIDI/mic vẫn GIẢ LẬP.** Lỗi Header lúc mở lần đầu **không tái hiện được, không kết luận nguyên nhân**. Xem [Audit R18B](docs/arranger-studio/audits/MT-05V2-R18B-AUDIT.md).

## Arranger Studio V2 — MT-05V2-R18C (Simple và Sound Library)
- Global → Sections chia hợp âm theo Timeline, giữ hợp âm giữa ô, phách giữ, slash chord và cấu hình riêng đã chỉnh. Simple giữ đúng 4/8/12/16 ô. Project Studio có cấu trúc ngoài phạm vi Simple giữ nguyên bản gốc khi tạo bản luyện tập.
- Dance Kit bổ sung sáu sample Kick/Snare. Bốn preset Brass/Sax thu thật nâng Sound Library lên 130 preset, giữ ID của 126 preset trước.
- Kết quả kỹ thuật và dữ liệu bàn giao nằm trong [Audit R18C](docs/arranger-studio/audits/MT-05V2-R18C-AUDIT.md). Chất lượng âm sắc chờ chủ dự án nghe nghiệm thu.
- Staging hiện tại đã lên Sites V16 (R18C). Đã xác minh SHA-256 của 70 tệp mới trên R2, lưu dữ liệu D1 và quyền truy cập hiện có. Production V42 giữ nguyên. [Arranger Studio](https://thaikeyboard-module5-staging.glassypigeon4.chatgpt.site/arranger-studio)

## Arranger Studio V2 — R18C Dance Kit sample replacement
- Thay Kick và Snare tự tổng hợp trong Dance Kit bằng cặp Zome_7 của Dolfeus (CC0). Giữ preset `dance`, mapping GM, nốt 32 của Style cũ và phiên bản tương thích của preset. [Audit Dance Kit](docs/arranger-studio/audits/MT-05V2-R18C-DANCE-KIT-FIX.md)
- Đã phát hành trên staging Sites V18. Chromium kiểm tra trực tiếp bundle đang triển khai và xác nhận hai sample mới cho các nốt GM và nốt 32. Regression Arranger Studio 622 đạt, 3 ca bỏ qua sẵn có. Production V42.

## Arranger Studio V2 — R19
- Mã nguồn trên mt-05v2-arranger-studio tại c82afd9626b5ad145afbad7b6cfe2a3641ff39e7. Studio có công cụ sửa clip, Piano Roll bản thu, chỉnh audio không phá hủy và Undo/Redo. Không thay đổi Simple hoặc Sound Library.
- TypeScript, Sites build, smoke 5/5 và Chromium 27/27 đạt với MIDI và micro giả lập. Hồi quy có 2.226 ca đạt qua các lượt chạy, 3 bỏ qua. Hai ca Piano Academy chưa ổn định khi chạy toàn bộ đều đạt khi kiểm tra lại riêng. Chưa kiểm chứng thiết bị vật lý.
- [Audit R19](docs/arranger-studio/audits/MT-05V2-R19-AUDIT.md). Mục tiêu triển khai là staging Module 5 hiện có. Dừng tại R19 để nghiệm thu.

## Arranger Studio V2 — R20
- Branch mt-05v2-arranger-studio. R19 baseline fdddfc6. R20 specification c8d2468, storage 7c7fa8f, UI and reviewed migration 1cc5a19, expanded checks 1fd3e84 and 9d4dc3a.
- Factory, My Styles, Favorites, account quota, immutable versions, consent and Admin review implemented. [R20 Audit](docs/arranger-studio/audits/MT-05V2-R20-AUDIT.md) records the workflow, commands and limitations.
- TypeScript, Sites build, 5 smoke checks and dedicated Chromium library workflow passed. Full regression 2,227 passed and 3 skipped. Expanded Style API 25/25. Supplemental multitrack keyboard test incomplete.
- Sites staging V20 deployed from 9e10615 (GitHub code 63a47ea). Owner confirmed Style export, D1 migration 0007 added five tables and existing table projections matched. Anonymous access blocked. Post-deploy isolated Style API passed 25/25. Live signed-in role and five-slot checks remain unverified. See Audit for backup and test limits.
- Production V42 and GitHub main unchanged. No R2 changes. R21 paused.

## Arranger Studio V2 — R20B (Data Safety)
- Nền `2d8a833`. Đặc tả [MT-05V2-R20B](docs/arranger-studio/MT-05V2-R20B.md) theo quyết định của chủ dự án ngày 17/12: máy lớp dùng chung → Project/bản thu cục bộ tách theo tài khoản; dữ liệu cũ chỉ tự chép, không tự gán chủ; Admin không tải được Personal Style của học viên.
- Sửa: Save không để lại nội dung dở dang, danh sách project tự đối chiếu (kể cả khi hỏng); dọn bản thu không xóa bản thu của tab khác/project đọc lỗi (đăng ký liên tab + ân hạn 24 giờ); kho cục bộ theo tài khoản + mục "Dự án cũ trên máy này"; backup Admin ghi rõ chỉ Factory, thêm backup/restore đầy đủ 11 bảng qua công cụ vận hành `tools/style-full-backup.mjs`; test preset không khóa 126.
- Kiểm thử: TypeScript PASS; Module 5 641 (+3 bỏ qua); full regression 2.240 PASS, 2 fail Piano Academy có sẵn (baseline cùng môi trường cũng fail đúng hai ca, chạy riêng PASS); Sites build và smoke 5/5; Chromium R20B storage 5/5 và Studio dùng chung máy 7/7; backup đầy đủ export → restore → verify khớp. R18 multitrack và MP3 workflow **chưa chạy trọn** vì môi trường thiếu 401 sample Core 03D. [Audit R20B](docs/arranger-studio/audits/MT-05V2-R20B-AUDIT.md)
- Chưa deploy staging, production V42 và `main` giữ nguyên. R20 vẫn chờ nghiệm thu bằng tài khoản thật. R21 tạm dừng. Yêu cầu mới "Admin xem xét bản thu audio" đã ghi nhận, chưa đặc tả.

- R20B được reviewer duyệt lên staging 17/12; deploy V21; chờ chủ dự án nghiệm thu R20 + R20B bằng tài khoản thật
- R20C (bảo trì công cụ kiểm thử, không đổi mã ứng dụng): `check-r17c-defaults` và `check-r17d-ux` cập nhật theo luật Simple 4/8/12/16, không Intro/Outro, bản luyện tập riêng (R18C) — retry PASS 9/9 và 25/25; `check-r09/r10/r11/r12` đánh dấu HISTORICAL (bỏ qua mã 0 nếu không đặt `ARRANGER_RUN_HISTORICAL=1`); `CLAUDE.md` mục baseline viết lại. Xem [Audit R20C](docs/arranger-studio/audits/MT-05V2-R20C-TESTS-AUDIT.md).
- R20D (ghi âm dùng được ngay + tooltip chỉ khi cần; theo nghiệm thu staging V21 17/12): bấm Arm là cú bấm xin quyền đàn MIDI / micro; thiếu đàn hoặc bị chặn thì có một câu hướng dẫn ngay tại track (đúng câu «Chưa thấy đàn MIDI. Cắm đàn qua USB rồi bấm Thử lại.»); tooltip chỉ còn lý do bị khóa và thuật ngữ trong danh sách duyệt. Kiểm thử: tsc sạch, Module 5 663 (+3 bỏ qua), toàn bộ 2.260, hồi quy 33 bước xanh, `check-r18-multitrack` 32 / bản Personal 33 (thiết bị giả lập), `check-r17b-ux` 12 (cập nhật kỳ vọng tooltip). [Audit](docs/arranger-studio/audits/MT-05V2-R20D-AUDIT.md)
- R20E (nối tiếp R20D, quyết định Reviewer): mọi nút chỉ có biểu tượng trong Studio có chữ hiện sẵn (EN/VI), bỏ `title` gốc (lý do bị khóa đi qua `data-tip-off`), cắm đàn sau khi Arm thì câu báo tự biến mất; thanh công cụ Recording Editor xuống dòng, không tràn ở 1440/1024/390 px. Kiểm thử: tsc sạch, Module 5 665 (+3 bỏ qua), toàn bộ 2.262, hồi quy xanh, `check-r18-multitrack` 34 / Personal 35 (thiết bị giả lập). [Audit](docs/arranger-studio/audits/MT-05V2-R20E-AUDIT.md)
- R20F (sửa lỗi chủ dự án báo + Codex): vạch chạy không còn lệch ở điện thoại/máy tính bảng/cửa sổ hẹp — chiều rộng cột tên track chỉ còn một nguồn là biến CSS `--as-head-w` (JS đọc từ cột đang hiển thị), đo 0 px ở 1800/1440/1024/900/768/720/390 px, đối chứng code cũ lệch 58 px; Save/Play/Export/Tempo đang bật không còn bong bóng (một quy tắc `applyTipPolicy(info, locked)`); test bước "Saving the old project" chờ theo trạng thái; độ trễ đầu ra chưa đo được trên thiết bị thật nên chưa đổi mã. Vitest Module 5 675+3, đầy đủ 2.272+3; check-r17b-ux 3/3 lượt liên tiếp, r18-multitrack 37 (Personal 38). Audit: `docs/arranger-studio/audits/MT-05V2-R20F-AUDIT.md`.
- R20G (theo yêu cầu chủ dự án 17/12): thanh transport còn một hàng ≈ 56 px ở màn ≥ 1280 px (nhãn cạnh nút, «Metro», Transpose giữ nguyên); tên Style chuyển vào cột tên của Arranger Track (nút «♪ tên Style», bấm để nạp Style khác) và bỏ thanh ngang; nút AI tạm thời vào menu Tools ▸ «AI Style…». 5 kỳ vọng test đổi theo quyết định này (nêu trong Audit). Hồi quy đầy đủ 32/32 chạy foreground, check-r17b-ux 3/3 liên tiếp, r18-multitrack 37 (Personal 38), r20b-studio 7, r20b-storage 5; còn lại: màn 900–1279 px và điện thoại chưa gọn một hàng, nhãn «TEMPO» bị cắt vài px ở 1440 px. Audit: `docs/arranger-studio/audits/MT-05V2-R20G-AUDIT.md`.
- R20H (chủ dự án đổi nguyên tắc nhãn 18/12): chỉ biểu tượng khó hiểu mới có chữ. Bỏ chữ (giữ aria-label EN/VI) ở Record ●, Export ⤓, ▶ ■ ❚❚, Undo ↶ / Redo ↷, ✂ Cắt, ✎ Vẽ, ⋯ menu track, ↻ làm mới, ↑ ↓ (Admin), ☀ ☾, ✕ đóng; giữ chữ ở Arm, Chọn, Vùng, Nối, Xóa, Mute, Solo, Thu phóng, ô cài đặt Transport. Nút chỉ biểu tượng ≥ 32 px (40 px trên điện thoại/cảm ứng), không có tooltip; sửa nhãn "TEMPO" bị cắt ở 1440 px. Audit `docs/arranger-studio/audits/MT-05V2-R20H-AUDIT.md`.

- 18/12/2026 · R20H 135c835 · Dừng trước V22 vì tooltip che các mục Edit. Xem [biên bản kiểm chứng](docs/arranger-studio/audits/MT-05V2-R20H-STAGING.md).
- R20I (Codex chặn V22): trong mọi menu (File, Edit, View, Tools, Help, menu ⋯ của track, danh sách thả xuống) không bao giờ có tooltip — cả lý do khóa lẫn giải thích thuật ngữ; mục bị khóa chỉ hiện mờ; khi có menu đang mở thì không tooltip nào hiện trên trang (`isInMenu` / `isMenuOpen` trong `ui/tips.ts`, `Tooltip.tsx`). Test Vitest + Chromium rê từng mục (Edit: 8 mục khóa). Audit `docs/arranger-studio/audits/MT-05V2-R20I-AUDIT.md`.

- R20I (18/12/2026) — đã deploy Sites staging V22 (387cd10) từ f035256, kiểm live và D1 đạt theo ngoại lệ reviewer. Chờ chủ dự án mở Style kiểm payload bằng tài khoản thật. Xem docs/arranger-studio/audits/MT-05V2-R20I-STAGING.md.
- R20J (18/12/2026) — theo phản hồi V22 của chủ dự án: Recording Editor có chữ + tooltip công dụng; Transport chia 3 khung (Metronome đầy đủ); Space luôn là transport (trừ ô gõ chữ), tùy chọn Space dừng/tạm dừng, phím riêng Pause (Shift+Space) và Stop (Shift+Home). Xem docs/arranger-studio/MT-05V2-R20J.md và audits/MT-05V2-R20J-AUDIT.md.
- 18/12/2026 — Chủ dự án nghiệm thu V22, mở đủ Personal Style và xác nhận vạch chạy điện thoại khớp tiếng. R20J 6a68f4d đã phát hành staging V23 (15e7d69), kiểm live và D1 đạt theo phạm vi V22. Chờ nghiệm thu V23. Xem docs/arranger-studio/audits/MT-05V2-R20J-STAGING.md.
- 18/12/2026 — R20K đã kiểm thử Space phát/tạm dừng và Shift+Space về đầu. V24 chờ bản sao lưu Factory mới từ staging V23.
- Đối chiếu R20K — Chủ dự án báo V24 đã triển khai. Sites vẫn trả V23 15e7d69, chưa xác minh được commit staging, kiểm live và D1 của V24.
- 18/12/2026 — R20L 20d6244 gộp R20K lên Sites staging V24 1c109cb. Kiểm live và 18 bảng D1 đạt theo phạm vi duyệt, chờ nghiệm thu trên thiết bị thật. Giới hạn 667×375 ghi trong Audit.
- 19/12/2026 — R20M (code, chưa deploy): bỏ Section Chords, chỉ còn một dãy hợp âm; dự án cũ tự đổi trong bộ nhớ, 16 fixture trước/sau giống từng sự kiện và từng byte MIDI. Transport thành một cụm căn giữa, Record tròn, Export có nhãn. Hai bài Chromium lỗi thời r07 và r17-ui đã đỏ sẵn ở d15360b; giới hạn 667×375 ghi trong Audit.
- 18/12/2026 — R20M1 sửa lỗi chặn V25: bỏ hẳn đường quay về Section (giới hạn dãy 262.144 ô = 256×64×16, một hằng số), chuyển đổi luôn thành công, Chord Track/Transport/MIDI cùng một nguồn; bài 1.035 ô khớp từng ô, đối chứng âm FAIL đúng. check-r17-ui vẫn đỏ ở a449e67 (ghi trong Audit).
- R20M + R20M1 f41d9f3, test e8fe149 — Sites staging V25 8613b7b đã kiểm live, 18 bảng khớp trong phạm vi duyệt, chờ nghiệm thu tài khoản thật và payload Personal Style. Production V42 giữ nguyên.
- 21/12/2026 — R20N (viết mã, chưa deploy): hai hàng công cụ trên track (Clip · Snap/Lưới · Quantize riêng · Undo/Redo · Zoom · Inspector), hàng thẻ chuyển vào menu View, Arranger Track chỉ tên Style, Transport Tempo·Transpose·Meter·Chord·Position·Time cùng định dạng, bỏ mọi `title` gốc ở màn hình Admin, sửa test R17B chập chờn (chờ theo trạng thái); xem `docs/arranger-studio/MT-05V2-R20N.md` và `audits/MT-05V2-R20N-AUDIT.md`.
- 21/12/2026 — R20N1 (sửa lỗi chặn V26, chưa deploy): Transport có bề rộng ô cố định theo cỡ màn hình, Position đầy đủ từ 1024 px và dạng gọn dưới đó, Time h:mm:ss, Chord tự co chữ. Ma trận 6 cỡ × EN/VI × ngắn/dài nhất/ca Codex: 36 tổ hợp, 0 lỗi; đối chứng âm trên 3e8ed7b FAIL đúng ca 667×375. Hai kỳ vọng đổi (nút Chat ở 1024; tổng Time dưới 1600) chờ Reviewer xác nhận — xem MT-05V2-R20N1-AUDIT.md.
- 21/12/2026 — R20N2 (sửa lỗi chặn V26, A3, chưa deploy): Quantize tính đích theo vị trí tuyệt đối và kéo đầu clip lùi khi cần (clip 987, nốt 0/441/858 → 960/1440/1920; nốt không chọn, độ dài, velocity, mép phải giữ nguyên; một bước Undo; Piano Roll và chọn clip). Mô hình cho phép clip chồng nên không chặn ở clip trước. Vitest 10 ca mới, đối chứng âm FAIL 8/10, Chromium đọc dự án đã lưu — xem MT-05V2-R20N2-AUDIT.md.
- R20N2 47a3a48 + test 724d64d — Sites staging V26 b24b12d đã kiểm live, 18 bảng khớp trong phạm vi duyệt, chờ nghiệm thu bằng tài khoản thật.
- R20O · d7b51a7 → Sites staging V27 a222049, 18 bảng khớp trong phạm vi duyệt. Chờ nghiệm thu Studio và Admin trên tài khoản thật.
- R22 Gate 1 · Kiểm df7922d, chưa sẵn sàng production. Cần khôi phục toàn bộ D1 thật, xác minh R2 và chốt quyền bản gửi duyệt. R23 khả thi có điều kiện. Xem docs/arranger-studio/audits/MT-05V2-R22-GATE1.md.

- R22B · 22/12/2026 · GitHub d7aceea, Sites staging V28 12dc9c7. Simple live, quyền duyệt và giới hạn Personal. Khôi phục cách ly khớp 18 bảng ứng dụng + 1 bảng migration, đã tắt ops và xóa bản thử. Chờ nghiệm thu, production V42 giữ nguyên.
- R22C · 23/12/2026 · 227ddbb, Sites staging V29 f7a4ed0. Chromium và WebKit 24/24 mỗi bên, D1 đối chiếu đạt trong phạm vi snapshot. Chờ nghiệm thu trên iPhone và tài khoản thật.
- R24 · 23/12/2026 · Học viên sửa nốt trong Personal Style (Mức 1), server kiểm cấu trúc so với revision cha. Chromium 22/22, Vitest Module 5 777, toàn bộ 2.374. Chưa chạy WebKit, chưa deploy (chờ Codex V30).
- R24 VERIFY · cb50408 · BLOCKED V30, staging giữ V29. Chromium/WebKit sửa nốt 22/22 mỗi engine, full retry 2374 đạt + 3 bỏ qua. Còn thiếu bằng chứng B/C, xem MT-05V2-R24-VERIFY.md.
- R24 VERIFY 26/12 · HTTP Miniflare đạt, staging V30 e7288f7 từ cb50408. Factory restore 0 lỗi, D1 18 bảng khớp phần quan sát được. Chờ nghiệm thu tài khoản thật.
- R24B · 26/12/2026 · nhánh `mt-05v2/r24b`. Style Editor giải thích track im theo hợp âm (nhãn, biểu tượng, thông báo, vùng dịch quãng tám), ô "Độ dài đoạn nhạc", cỡ chữ Transport thống nhất, thông báo đổi theo ngôn ngữ, Style Editor EN đã dịch hết. Chromium `check-r24b` 14/14, Vitest Module 5 797, toàn bộ 2.394. Chưa chạy WebKit, chưa deploy (chờ Codex).
