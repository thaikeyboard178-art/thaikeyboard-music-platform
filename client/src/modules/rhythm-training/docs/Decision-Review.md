# Decision Review — THAIKEYBOARD Rhythm Training V1


## Latest owner-approved supersession — 2026-11-12 (active; APPROVED)

**APPROVED — latest owner decision.** This is the current controlling policy and supersedes conflicting earlier active-policy summaries below, including prior dated supersession blocks, only where they differ. Earlier Phase 1–5 and Phase 4A.2 technical approvals remain in force; this entry does not reopen or revise matching, clock, collection/drain, technical-validity, or marker policies. The Tap per-question point reward is the explicit scoring change stated below; it replaces the former fixed Tap award only. Other callers retain their existing scoring. Historical text remains for audit and must not be treated as current where superseded here.

### Curriculum mapping

| Curriculum unit | Approved mapping |
|---|---|
| Level 1 | Basic notes and rests |
| Level 2 | Eighth notes/rests and binary subdivision |
| Level 3 | Merge the former simple-meter content with dotted notes, ties, and mixed durations |
| Level 4 | Sixteenth notes and subdivision |
| Level 5 | Controlled complex combinations of the learned rhythmic material |
| Level 6 | 3/8, 6/8, and 9/8 |
| Optional Bonus | 2/2; unchanged and optional |

No quota, count, or allocation is changed by this approval. Preserve every existing approved quota as-is; where a quota remains unapproved, retain that status rather than inventing or reclassifying one.

### Meter, group boundaries, and BPM

For 3/8, 6/8, and 9/8, one eighth note (240 ticks) is one technical pulse for BPM/counting, giving respectively 3, 6, and 9 pulses per bar. Keep the established bar capacities and serialized meter schema unchanged. Technical pulse semantics are distinct from musical grouping, strong/medium/weak accent hierarchy, and beam presentation: retain 3/8 `Sww`, 6/8 `3+3` / `Sww|Mww`, and 9/8 `3+3+3` / `Sww|Mww|Mww`; the existing eighth-note beam rules remain unchanged. Preserve the already approved X/8 default tempo values. The global Tap BPM range is **30–300**.

In 6/8, each of the two groups is exactly three eighths = 720 ticks; in 9/8, each of the three groups is exactly three eighths = 720 ticks. No individual note, rest, or tie component may cross a group boundary. If sound sustains across a boundary, represent it as valid adjacent tied note components, each wholly within its own group; the tie chain may sustain across groups. Each group and the complete bar must have exact duration. Do not alter meter serialization or pulse mathematics.

### Tap controls, activity selection, and Quiz

Tap BPM may change only while the Tap engine is idle and before Play. Lock BPM controls throughout countdown, collection, and delayed-event drain. An idle tempo change retimes the same canonical written exercise; it does not regenerate or alter its notation. Do not revise approved Timing Accuracy or any Formula B/matching threshold as a consequence.

The activity chooser is a separate screen from setup: Tap Rhythm proceeds to Tap setup; Rhythm Quiz proceeds to its separate setup. Quiz is visual-only (no audio), selects fresh eligible questions by stable unique `questionID` for each run, never inserts duplicate fillers, and presents four real answer options labeled A–D mapped through canonical `optionID`s. If eligible unique questions are insufficient, do not duplicate to fill a requested count; preserve the existing quota status and use the approved existing shortfall behavior.

Mode is selected in setup and locked after leaving setup. A retry/replay after a graded attempt is idle, practice-only, and cannot submit or score again. Preserve the visible original mode/result as already approved; require explicit Play before replay and do not autoplay or count in.

### Tap award, cumulative session, Skip, and protected contracts

A completed graded Tap attempt with valid Timing Accuracy earns the separate integer Tap award `roundHalfUp(10 × TimingAccuracyPercent / 100)`, in the range 0–10, with exact half values rounded up. This reward formula does not alter Formula B or Timing Accuracy. Use one shared cumulative, in-memory Tap session total across continues and skips; reset it only when a new run starts, and do not persist it. Do not create a shadow balance or second score/session subsystem. Practice, replay/retry, Skip, technical abort, and attempts with no applicable accuracy award no positive points.

A graded Skip requires confirmation, applies `−5` at most once, and clamps the cumulative total at zero; the skipped question earns no award and is a Skip event, not an answer (wrong or otherwise) or a technical abort. Practice/replay Skip has no penalty. A technical abort is neither an answer nor a Skip and changes no points. Other platform scoring callers, Rhythm Quiz, and Note Reading retain their existing `+10/+0` contract; Chord Recognition remains unchanged.

The approved primary and supplemental matching rules, Formula B/T2-B and all approved α/β/caps, Wpass/Wassoc, primary DP, clock confidence/bridge, capture, collection/drain, marker and classification policies remain exactly as approved. Do not adjust matching policy or thresholds in this documentation update.

**Status boundary:** these are approved requirements, not evidence of implementation, test completion, release, or physical listening. Human browser/device/headphone listening has not been performed.

> **Presentation APPROVED — 2026-11-11 lúc 03:04:52 +07:00:** chủ sản phẩm đã chốt P-01/P-02/P-03. Quyết định nhạc lý trước đó giữ nguyên; không cần hỏi lại và không cấp quyền triển khai runtime.

**Ngày quyết định owner:** 2026-11-11
**Phạm vi:** music semantics của 3/8, 6/8, 9/8 và ba quyết định presentation liên quan.
**Tính chất:** documentation-only; chưa triển khai source, test, runtime, UI, audio hoặc schema.

## Owner-approved supersession — 2026-11-12

**APPROVED.** This supersedes conflicting curriculum, product-flow, and technical pulse/BPM clauses in prior records, including D-07/D-08 where recorded; those decisions remain historical audit trail, not deleted or silently rewritten. Active product flow is Tap Rhythm at Levels 1–6 plus Bonus 2/2 and a separate visual-only Rhythm Quiz; no Lesson, Listen & Identify, or Count the Beat user flow. The Quiz requires neither audio nor tapping. Tap vocabulary is fixed: L1 quarter/half/whole notes and quarter rest; L2 eighth notes/rests and basic subdivision; L3 2/4, 3/4, 4/4; L4 dotted rhythms and ties; L5 sixteenth rhythms and complex combinations; L6 3/8, 6/8, 9/8; Bonus 2/2.

| Meter | Active canonical pulse | Pulses/bar | Default BPM |
|---|---|---:|---:|
| 2/4 | Quarter | 2 | 100 |
| 3/4 | Quarter | 3 | 100 |
| 4/4 | Quarter | 4 | 100 |
| 3/8 | Eighth | 3 | 180 |
| 6/8 | Eighth | 6 | 180 |
| 9/8 | Eighth | 9 | 180 |
| 2/2 | Half | 2 | 100 |

Tempo is globally 30–300 BPM, measured in the meter's canonical pulse unit. Preserve 6/8 grouping `3+3`/`Sww|Mww`, 9/8 grouping `3+3+3`/`Sww|Mww|Mww`, and 3/8 `Sww`. Formula B, T2-B, primary ordered DP, strict shared `+10/+0`, clock policy, count-in and reference policy remain unchanged. The approved bounded residual midpoint association runs only after primary DP is locked: it can label a residual far pair Early/Late, never TP; remaining surplus taps are Extra. Approved idle Practice replay preserves the visible original mode and original grade/result, does not autoplay or start count-in, and cannot create a second shared answer or score. Quiz question count, effectiveness claims, and quota changes are not approved; quota statuses remain as recorded. No runtime implementation is asserted.

## 1. Trạng thái và nguyên tắc đọc

- **APPROVED OWNER DECISION:** quyết định đã được chủ sản phẩm chốt và là contract nội dung cho review/implementation planning sau này.
- **SUPERSEDED:** cách diễn đạt cũ chỉ được trích dẫn để ghi lịch sử; không còn là semantic hoặc presentation đang chờ xác nhận.
- **PENDING TECHNICAL DETAIL:** chi tiết chưa đủ để triển khai, không được dùng để mở lại quyết định đã APPROVED.

Không sử dụng phương án accent hierarchy Manus/ChatGPT trước đây. Tài liệu này không tự nhận teacher expert signoff, educator signoff, pilot result, test pass hoặc runtime approval.

## 2. Decision log — music semantics đã chốt

| ID | Quyết định | Trạng thái | Hệ quả bắt buộc |
|---|---|---|---|
| D-01 | `3/8` là **Simple Triple** gồm **3 phách đơn** độc lập. Mỗi phách là một móc đơn/eighth 240 ticks; không dựng một phách phức/compound parent. | **APPROVED OWNER DECISION** | Bar có 3 technical pulses; không diễn giải thành một phách 720 ticks. |
| D-02 | `6/8` là **Compound Duple** gồm **2 phách phức**. Mỗi phách phức là một dotted-quarter 720 ticks và gồm 3 phách đơn/eighth subdivisions. | **APPROVED OWNER DECISION** | Compound beats là `0, 720`; không đọc thành sáu phách phức hoặc sáu quarter-like pulses. |
| D-03 | `9/8` là **Compound Triple** gồm **3 phách phức**. Mỗi phách phức là một dotted-quarter 720 ticks và gồm 3 phách đơn/eighth subdivisions. | **APPROVED OWNER DECISION** | Compound beats là `0, 720, 1440`; không gộp cả bar thành một pulse. |
| D-04 | Tách rõ **subdivision/phách đơn**, **compound beat/phách phức** và accent ở cấp ô nhịp. Trong compound, mỗi eighth là một phách đơn/subdivision; trong `3/8`, mỗi eighth là một phách đơn độc lập. | **APPROVED OWNER DECISION** | Cấu trúc teaching grouping không được làm đổi meter identity hoặc pulse semantics. |
| D-05 | Hierarchy là **Mạnh > Vừa > Nhẹ**. `S` = Mạnh, `M` = Vừa, `w` = Nhẹ. `S` là bar-level accent ở đầu ô; `M` là secondary beat accent ở đầu các phách phức sau; không coi mọi đầu nhóm ngang Mạnh. | **APPROVED OWNER DECISION** | Accent structural tách khỏi explicit note articulation. Không tự suy diễn gain/velocity/numerical runtime. |
| D-06 | Chuỗi chính xác: `3/8 = Sww`; `6/8 = Sww\|Mww`; `9/8 = Sww\|Mww\|Mww`. Pulse-level: `6/8 = S-M`; `9/8 = S-M-M`. | **APPROVED OWNER DECISION** | Các chuỗi này là shorthand structural accent, không phải yêu cầu sửa binary `segment.accent`. |
| D-07 | Multiple Choice tiếp tục là exercise kind cốt lõi cho notation, note/rest values và theory, nhưng không đủ cho practical rhythm training; Tap Rhythm bắt đầu từ Level 3 theo progression đã duyệt. | **APPROVED OWNER DECISION — HISTORICAL; curriculum/activity clauses superseded 2026-11-12** | Giữ nguyên làm audit trail; không dùng placement/activity clauses cũ làm policy hiện hành. Xem supersession ở đầu tài liệu. |

### 2.1. Historical semantics and timing record (2026-11-11)

The technical pulse values in this dated historical table are superseded by the active canonical pulse contract immediately below. Meter identity and the 3+3 / 3+3+3 musical groupings remain; do not interpret historical dotted-quarter grouping beats as the active 6/8 or 9/8 metronome/BPM pulse.

| Meter | Loại | Bar | Đơn vị phách kỹ thuật | Phách/phách phức | Pulse starts |
|---|---|---:|---|---|---|
| `3/8` | Simple Triple | `720` ticks | eighth/móc đơn = `240` ticks | `3` phách đơn độc lập; `Sww` | `[0, 240, 480]` |
| `6/8` | Compound Duple | `1440` ticks | dotted-quarter/phách phức = `720` ticks | `2` phách phức, mỗi phách gồm `3` phách đơn; `Sww\|Mww` | compound `[0, 720]` |
| `9/8` | Compound Triple | `2160` ticks | dotted-quarter/phách phức = `720` ticks | `3` phách phức, mỗi phách gồm `3` phách đơn; `Sww\|Mww\|Mww` | compound `[0, 720, 1440]` |

PPQ giữ nguyên là `480`; eighth giữ nguyên là `240`; dotted-quarter giữ nguyên là `720`. Các quyết định này không thay đổi duration, attack, tie, rest, onset-only matching hoặc scoring `+10/+0`.

#### Active canonical pulse and default tempo — APPROVED 2026-11-12

| Meter | Canonical pulse unit | Pulses/bar | Default BPM |
|---|---|---:|---:|
| `2/4` | quarter = `480` ticks | `2` | `100` |
| `3/4` | quarter = `480` ticks | `3` | `100` |
| `4/4` | quarter = `480` ticks | `4` | `100` |
| `3/8` | eighth = `240` ticks | `3` | `180` |
| `6/8` | eighth = `240` ticks | `6` | `180` |
| `9/8` | eighth = `240` ticks | `9` | `180` |
| `2/2` | half = `960` ticks | `2` | `100` |

Tempo is globally `30–300 BPM`; BPM counts the canonical pulse unit. Accent/grouping remains `3/8 Sww`, `6/8 3+3 / Sww|Mww`, `9/8 3+3+3 / Sww|Mww|Mww`.

### 2.2. D-07 — historical progression of Multiple Choice and Tap Rhythm

This was an approved owner decision when recorded on 2026-11-11. Its Tap-from-Level-3 placement and four-exercise-kind/user-flow clauses are superseded by the 2026-11-12 approval above; the passage below is retained as historical audit trail only.

**Nguồn quyết định:** latest owner **Curriculum Decision Update**, received **2026-11-11 14:14 +07**. Đây là quyết định nội dung đã được duyệt; không cấp runtime/implementation approval.

Multiple Choice giữ vai trò cốt lõi để học rhythmic notation, nhận diện note/rest values, hiểu rhythmic structures và củng cố theory, nhưng một mình không đủ cho practical rhythm training. Tap Rhythm là một trong **bốn exercise kinds hiện có** — Multiple Choice, Tap Rhythm, Listen & Identify, Count the Beat — không phải kind thứ năm. Giữ nguyên sáu Level chính + Bonus optional và cấu trúc Lessons, Practice, Assessment.

| Mục | Curriculum content | Exercise direction đã duyệt |
|---|---|---|
| Level 1 | Basic notes: quarter note, half note, whole note; quarter rest | Multiple Choice + Listen & Identify |
| Level 2 | Eighth notes, eighth rests, binary subdivision | Multiple Choice + Listen & Identify |
| Level 3 | 2/4, 3/4, 4/4 | Lần đầu đưa vào practical Tap Rhythm |
| Level 4 | Dotted notes và ties | Tap Rhythm + Multiple Choice |
| Level 5 | Sixteenth notes và advanced rhythmic combinations | Advanced Tap Rhythm |
| Level 6 | Một learning unit gồm 3/8, 6/8, 9/8 | Tap Rhythm theo simple và compound pulse structures; không tách Level 6 thành ba khóa |
| Bonus | 2/2 Alla Breve | Optional Tap Rhythm progression |

Không có Tap exercises, Tap worked examples hoặc Tap assessments trước Level 3. Counting có thể xuất hiện như conceptual activity ở Level 1/2, nhưng không tạo thêm compulsory exercise kind. Không tạo level mới hoặc làm thay đổi cấu trúc Lessons/Practice/Assessment đã có. D-07 không thay đổi bảy meter đã duyệt, PPQ 480, duration/pulse semantics, accent hierarchy, beam rules, English-default app voice counting, visual counting hoặc metronome tick semantics.

Tap Rhythm là practical performance exercise: người học xem rhythmic pattern, theo metronome/reference timing của exercise và tap tại intended rhythmic onsets. Đánh giá phải dùng **actual tap timestamps** so với **expected onset timestamps**, nhận biết early/late taps, matched/missing/extra taps và thực hiện **ordered one-to-one tap-to-onset matching**. Tap Rhythm không phải multiple-choice question; số tap bằng số onset dự kiến không đủ để kết luận đúng.

Tap cần **Timing Accuracy (%)** riêng biệt với **Exercise Points**. Exercise Points giữ contract hiện có: correct exercise completion `+10`, incorrect `+0`; không thay đổi shared scoring, shared accuracy hoặc average-response handling. Công thức phần trăm cuối, giá trị matching windows/tolerances và performance grades đều **PENDING TECHNICAL DETAIL**; các matching-window/calibration hypotheses hiện có không phải công thức hoặc ngưỡng đã duyệt. Cũng pending: metronome có tiếp tục phát trong toàn bộ mọi Tap exercise hay không; việc bỏ continuous metronome guidance ở advanced exercises; giới hạn count-in/replay; có separate reference performance trong từng exercise hay không; device-latency compensation và calibration policy. Các chi tiết pending này không chặn curriculum placement đã duyệt.

## 3. Lịch sử bị thay thế

| Nội dung cũ | Trạng thái | Cách ghi trong review |
|---|---|---|
| Chuỗi accent kiểu cũ coi mọi đầu group là `S`, ví dụ `Sww\|Sww` và `Sww\|Sww\|Sww` | **SUPERSEDED** | Chỉ quoting lịch sử; không dùng làm hierarchy hiện tại. Chuỗi approved hiện tại dùng `M` cho compound beat sau đầu ô. |
| Quote “3/8 phách chính: 1” hoặc cách hiểu `3/8 = 1 phách` | **SUPERSEDED** | Chỉ quoting lịch sử; contract hiện tại là 3 phách đơn/eighth pulses, mỗi pulse 240 ticks. |
| Ba presentation proposal P-01/P-02/P-03 trước đây | **SUPERSEDED** | Lịch sử proposal; các ID được giữ để truy vết nhưng không còn active. Quyết định owner mới ở mục 4 là bản hiện hành. |
| Phương án accent hierarchy Manus/ChatGPT trước đây | **SUPERSEDED** | Không dùng, không phục hồi và không làm cơ sở cho implementation. |

Các quote lịch sử không được chuyển thành status pending hoặc dùng để hỏi lại quy ước đã chốt.

## 4. Ba quyết định presentation đã được owner APPROVED

Ba ID P-01/P-02/P-03 được giữ nguyên cho history, nhưng trạng thái hiện hành của cả ba là **APPROVED OWNER DECISION**. Đây là quyết định về cách trình bày, không tự cấp runtime/implementation approval.

### P-01 — Beam notation

| Nội dung | Quyết định đã chốt |
|---|---|
| `3/8` | 3/8 beam 3 móc đơn liền nhau thành **một nhóm** theo chuẩn sách giáo khoa; vẫn đếm và nghe rõ 3 phách đơn độc lập (Mạnh – Nhẹ – Nhẹ) *(quyết định chủ sản phẩm 2026-12-24, thay quy tắc flag riêng ngày 2026-11-11)*. |
| `6/8` | Beam theo nhóm `3+3`, không beam xuyên ranh giới hai phách phức. |
| `9/8` | Beam theo nhóm `3+3+3`, không beam xuyên ranh giới các phách phức. |
| Sixteenths, rests, mixed-duration | Tuân theo notation rules phù hợp, giữ ranh giới phách/phách phức. Các secondary-beam case chưa quy định là **PENDING TECHNICAL DETAIL**, không reopen approved eighth rule. |
| Trạng thái | **APPROVED OWNER DECISION**; chưa phải runtime approval. |

### P-02 — Counting presentation

| Phương thức | Quyết định đã chốt |
|---|---|
| **App Voice Counting** | App tự đọc số tiếng Anh mặc định: `One, Two, Three...`. Đây là voice mặc định, không phải yêu cầu Vietnamese-first. |
| **Visual Counting** | Hiện con số tương ứng tại vị trí đếm; người học tự đếm bằng ngôn ngữ họ muốn, không ép tiếng Anh. Không đồng nhất numeric display với ngôn ngữ voice. |
| **Metronome TICK** | Âm tick, tick, tick... theo contract metronome hiện có; không cần số hoặc syllable, không thay technical pulse/subdivision. |
| Trạng thái | **APPROVED OWNER DECISION**; đây là ba phương thức trình bày, không phải ba exercise/session modes. |

Không chốt mandatory default cho syllable `Một-và-a`, `la-li` hoặc voice Vietnamese. Detailed compound spoken mapping, speech scheduling và các giọng bổ sung ngoài request hiện vẫn chưa được quy định; không tự chốt thêm.

### P-03 — Accent presentation

| Hình thức | Quyết định đã chốt |
|---|---|
| **Text-based** | Dùng `Mạnh–Vừa–Nhẹ` hoặc `Mạnh–Nhẹ–Nhẹ` tùy meter; có thể dùng font weight/độ đậm và group boundary như hỗ trợ thị giác. |
| **Symbol-based** | Có thể dùng gạch nối, gạch dưới hoặc đồ họa; được phép dùng màu để phân biệt. |
| Quy tắc accessibility | Không bắt buộc kết hợp chữ + ký hiệu + màu. Nếu dùng màu, phải đủ contrast và khả năng nhận biết; không áp dụng blanket rule “không color-only”. |
| Trạng thái | **APPROVED OWNER DECISION**; structural accent không thay explicit note articulation và không đổi schema `segment.accent` binary. |

Các nhãn vẫn giữ nguyên: `Strong = Mạnh`, `Medium = Vừa`, `Weak = Nhẹ`; hierarchy là **Mạnh > Vừa > Nhẹ**. Chuỗi chính xác vẫn là `3/8 = Sww`, `6/8 = Sww|Mww`, `9/8 = Sww|Mww|Mww`.

## 5. Các việc còn pending hoặc chưa triển khai

| Hạng mục | Trạng thái thực tế và ranh giới |
|---|---|
| Secondary beam cases | **PENDING TECHNICAL DETAIL** cho sixteenths và các tổ hợp phức tạp; không mở lại quy tắc eighth đã APPROVED. |
| Spoken counting mở rộng | Chưa quy định detailed compound mapping, speech scheduling hoặc các voice bổ sung ngoài request; không biến thành yêu cầu Vietnamese-first. |
| Tempo and defaults | **APPROVED 2026-11-12:** canonical pulse units, defaults, and global 30–300 BPM range are stated at the start of this record. |
| Quota, assessment density and pilot | **PENDING** as previously recorded; no quota status is changed by this supersession, and no pilot/effectiveness claim is made. |
| Tap Rhythm timing and device details | Formula B, T2-B, primary ordered DP, strict gate, clock policy, count-in and reference policy are **APPROVED** in the owner-decision record; bounded residual midpoint association is additionally approved as stated above. Runtime implementation remains separate. |
| Curriculum placement and product flow | Tap at Levels 1–6 + Bonus and visual Rhythm Quiz-only product flow are **APPROVED 2026-11-12**; conflicting D-07 placement/activity language is historical. |
| Runtime/implementation | Chưa được cấp. Baseline hiện tại vẫn có **8 legacy levels** và generator với **four-meter policies**; **seven-meter canonical-to-SVG gate** đã được implement và tested previously, nhưng điều đó không chứng minh generator/curriculum/Tap/audio/UI đã được triển khai. Tap, audio và UI chưa active. Không có test mới hoặc test-pass claim trong review này. |

Không có claim về teacher expert signoff, educator signoff, pilot completion, test pass hoặc runtime approval. Không sửa code, test, runtime, UI activation, audio, metronome, MIDI, microphone, database, shared architecture, Note Reading hoặc production/deploy trong review này.

## 6. Ranh giới giữa structural accent và code/schema

Structural accent trong review này mô tả quan hệ nhạc lý và cách dạy: Mạnh, Vừa, Nhẹ; nó không phải explicit note articulation. Không thay schema `segment.accent` binary, không đặt numerical gain, velocity, amplitude hoặc runtime threshold, và không yêu cầu sửa code trong tài liệu này.

Các contract kỹ thuật không liên quan vẫn giữ nguyên: duration arithmetic với PPQ 480; rest tiêu thụ duration nhưng không tạo onset; tie continuation không tạo attack mới; Tap matching là onset-only và theo ordered one-to-one matching; whole-exercise scoring `+10/+0`; shared accuracy/average-response handling hiện có; cùng các timing, `currentTime`/clock mapping, abort/ungraded và technical-interruption policies đã có. Matching-window parameters, Tap count-in/replay limits và latency-calibration hypotheses không phải approved final parameters.

## 7. Kết luận

Owner decisions ngày 2026-11-11 giữ nguyên meter identity, hierarchy và group accents; active technical pulse units/defaults ngày 2026-11-12 là eighth-note pulses for 3/8, 6/8 and 9/8 (3, 6 and 9 per bar respectively), quarter pulses for X/4, and half-note pulses for 2/2. The fixed curriculum and two-activity product flow, bounded residual matching addition, and idle Practice replay policy are recorded above.

P-01 beam, P-02 counting và P-03 accent presentation đều đã **APPROVED OWNER DECISION** theo nội dung mục 4. Các proposal cũ chỉ còn là history **SUPERSEDED**; các chi tiết kỹ thuật chưa quy định vẫn pending và không reopen ba quyết định đã chốt. Đây là decision review documentation-only; implementation/runtime approval vẫn là cổng riêng.
