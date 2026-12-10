# MT-05 V2 — Style & Project Data Format

Định dạng đề xuất dùng JSON UTF-8 và số tick nguyên. Style, project và Sound Library có `schemaVersion` riêng. Mỗi style và sound pack có ID ổn định cùng revision bất biến. Project ghim chính xác revision để lần mở lại dùng cùng pattern và âm sắc. Tham chiếu thiếu hoặc phiên bản chưa hỗ trợ hiện thông báo có thể xử lý, kèm ID và revision cần có.

## Quy ước thời gian

- V1 dùng 960 tick/nốt đen. `barTicks = ppq × 4 × numerator / denominator`. Meter hợp lệ phải cho `barTicks` nguyên. `bar` và `tickInBar` đếm từ 0. Ô nhịp trong giao diện đếm từ 1.
- `tick` của pattern tính từ đầu section mẫu. `bar` của hợp âm thuộc `[0, bars)` và `tickInBar` thuộc `[0, barTicks)`. Mỗi vị trí có tối đa một hợp âm. Mỗi progression bắt đầu ở `{bar: 0, tickInBar: 0}`. Một hợp âm có hiệu lực đến vị trí đổi kế tiếp hoặc hết chu kỳ. Trật tự trường trong JSON không quyết định trật tự phát.
- `durationTicks` dương. Trường độ trong ví dụ là thời gian giữ nốt. Đuôi bản thu và release do instrument quy định. Sự kiện nằm gọn trong chu kỳ của track. Khi Main kết thúc giữa mô típ, bản phối cắt các sự kiện theo biên section.

## Style

| Trường | Hợp đồng |
| --- | --- |
| `id`, `revision`, `schemaVersion`, `title` | Nhận diện, ghi chú nhập phiên bản và hiển thị |
| `ppq`, `meter`, `defaultTempoBpm` | Lưới tick và tempo gợi ý cho project mới |
| `soundPack` | Cặp `{id, revision}` trong Sound Library chung |
| `tracks` | Danh sách động `{id, role, instrumentId, label?, range?, defaultMix?}`. ID duy nhất trong style, `role` là chuỗi do style khai báo, `label` có thể dùng thay ID khi hiển thị |
| `sections` | Style v2 có đủ `intro`, `main-a`, `main-b`, `fill-a`, `fill-b`, `outro`. Mỗi mục chứa `patternBars`, `events` và có thể có `trackPatternBars` |

Các sự kiện cùng `trackId` trong một section tạo thành pattern của track đó. `trackPatternBars` tùy chọn là từ điển từ track ID sang số ô nguyên dương, tối đa bằng `patternBars` của section. Nếu thiếu khóa, track dùng chu kỳ mặc định của section. Chu kỳ riêng có thể lặp nhiều lần trong một instance. Track vắng sự kiện sẽ nghỉ cả section. Section có thể để trống `events` nếu cần một đoạn im lặng có độ dài xác định.

Mỗi event có `trackId`, `tick`, `durationTicks`, `velocity` MIDI 1–127, `kind` và tùy chọn `articulation`. Validator kiểm tra track ID, chu kỳ, thời gian và quy tắc của sự kiện. Track phát nốt khai báo `range` bằng cặp MIDI `[low, high]`.

| `kind` | Quy tắc |
| --- | --- |
| `hit` | Chọn tiếng gõ bằng ID `hit` trong instrument của track. File SFF có thể kèm `rule` để áp mask nguồn. |
| `casm-note` | Nốt nhận từ SFF với `sourceMidi` và `rule` gồm kênh nguồn/đích, chord gốc, mask và ba vùng CASM. `fixedMidi` giữ nguyên cao độ của mẫu articulation có note-off. |
| `bass` | Chọn `root-or-slash`, `degree` hoặc `lead-to-next-bass`. Nốt dẫn dùng đích trên cùng track và có thể vắng khi hết đích |
| `voicing` | Xếp các bậc của hợp âm trong âm khu track với `shape` là `close` hoặc `open` |
| `degree` | Chọn một cao độ theo bậc tính từ gốc hợp âm, kể cả khi bè bass theo một nốt slash khác |
| `strum` | Chọn thế bấm từ `strings: {tuning, maxFret, maxSpan}` của track. `direction` quyết định chiều dây và `spacingTicks` đặt khoảng cách giữa các lần gảy |

Bậc có dấu biến đổi khớp đúng công thức hợp âm. Bậc không ghi dấu, như `3`, dùng biến thể có trong công thức, chẳng hạn `b3` của hợp âm thứ. Sound pack ánh xạ `instrumentId` sang danh sách mẫu và cấu hình nhả âm. Event yêu cầu articulation cụ thể dùng đúng mẫu mang tên đó. Hai track tham chiếu cùng instrument ID có thể dùng chung buffer và giữ hai luồng event riêng.

Event `degree` và `bass` với `choice: "degree"` có thể lưu `sourceMidi` trong âm khu của track. Trường này giữ register khi nhập một nốt, kể cả khi hai nốt cùng bậc xuất hiện ở các quãng tám khác nhau. Cao độ vẫn được chọn theo hợp âm hiện tại. Các event thiếu `sourceMidi` giữ cách chọn dựa vào nốt trước. [Style Import Pipeline](reference-import-stage2.md)

Với `strum`, mỗi dây có tối đa một cao độ thuộc hợp âm. `tuning` là MIDI của dây mở theo thứ tự quạt xuống. Các dây bấm nằm trong `maxFret` và `maxSpan`, tính khoảng cách giữa phím bấm thấp nhất và cao nhất, bỏ dây mở khi tính độ với. Khi hợp âm đổi trong lúc quạt, các lần gảy còn lại được giới hạn theo biên và thế bấm được giải lại theo hợp âm mới.

Style v2 giới hạn Intro, Fill A, Fill B và Outro đúng một ô mỗi phần. Intro chỉ nhận sự kiện `hit`. Compiler lưu `startTick` và `endTick` trên Song Timeline, cùng `harmonyStartTick` và `harmonyEndTick` trên Harmony Timeline. Intro giữ hai mốc hòa âm bằng nhau. Pattern vẫn dùng tick cục bộ trên từng track và section.

Style v1 của Acoustic Pop có `fill` và năm section. Project ghim revision song song với schema. Project cũ chạy với revision cũ, kể cả hòa âm của Intro v1. Để chọn revision sáu section, tạo project với bố cục và hòa âm thích hợp cho revision mới.

**Ví dụ cấu trúc v1 để đối chiếu project cũ.** Các event ngắn minh họa các kiểu dữ liệu. Revision và sound pack dưới đây là định danh minh họa.

```json
{
  "schemaVersion": 1,
  "id": "acoustic-pop-4-4",
  "revision": "draft-1",
  "title": "Acoustic Pop 4/4",
  "ppq": 960,
  "meter": { "numerator": 4, "denominator": 4 },
  "defaultTempoBpm": 84,
  "soundPack": { "id": "acoustic-pop-prototype", "revision": "draft-1" },
  "tracks": [
    { "id": "drums", "role": "drum", "instrumentId": "acoustic-kit" },
    { "id": "bass", "role": "bass", "instrumentId": "fingered-electric-bass", "range": [28, 43] },
    { "id": "piano", "role": "comp", "instrumentId": "acoustic-grand", "range": [48, 84] }
  ],
  "sections": {
    "intro": { "patternBars": 2, "events": [
      { "trackId": "piano", "tick": 0, "durationTicks": 960, "velocity": 58, "kind": "voicing", "shape": "close" }
    ] },
    "main-a": { "patternBars": 4, "trackPatternBars": { "drums": 1 }, "events": [
      { "trackId": "drums", "tick": 0, "durationTicks": 120, "velocity": 92, "kind": "hit", "hit": "kick" },
      { "trackId": "bass", "tick": 0, "durationTicks": 720, "velocity": 76, "kind": "bass", "choice": "root-or-slash" },
      { "trackId": "piano", "tick": 480, "durationTicks": 420, "velocity": 58, "kind": "voicing", "shape": "close" }
    ] },
    "main-b": { "patternBars": 4, "events": [
      { "trackId": "bass", "tick": 0, "durationTicks": 720, "velocity": 82, "kind": "bass", "choice": "root-or-slash" },
      { "trackId": "piano", "tick": 0, "durationTicks": 720, "velocity": 66, "kind": "voicing", "shape": "open" },
      { "trackId": "drums", "tick": 480, "durationTicks": 120, "velocity": 66, "kind": "hit", "hit": "hi-hat-closed" }
    ] },
    "fill": { "patternBars": 1, "events": [
      { "trackId": "drums", "tick": 2880, "durationTicks": 120, "velocity": 91, "kind": "hit", "hit": "snare" }
    ] },
    "outro": { "patternBars": 2, "events": [
      { "trackId": "piano", "tick": 3840, "durationTicks": 2880, "velocity": 55, "kind": "voicing", "shape": "open" }
    ] }
  }
}
```

Style dùng MIDI gốc của dự án làm đầu vào tùy chọn cho công cụ biên soạn. Người biên soạn khai báo track, ô cắt, harmonic role và articulation, sau đó đối chiếu event JSON. SMF truyền tải nốt, timing và controller, còn quy tắc hài hòa và biên section nằm trong style JSON. Dữ liệu pattern khai báo vai trò hòa âm thay cho một vòng hợp âm bắt buộc. [Standard MIDI Files](https://midi.org/standard-midi-files)

## Project

- `schemaVersion` theo cấu trúc tệp. `id`, `revision`, `title` thuộc project. `revision` tăng sau lần lưu thành công. `style` ghim ID, revision và meter được biên soạn. `tempoBpm` là số hữu hạn dương tính theo nốt đen. `transposeSemitones` nguyên và chỉ áp dụng cho cao độ có tính hòa âm và slash bass. Khi thêm điều khiển số chỉ nhịp, lựa chọn meter phải đi kèm style có pattern phù hợp.
- `sections` là danh sách `{id, type, bars?}` có thứ tự. Chỉ Main A và Main B có `bars`, mặc định theo độ dài mô típ nếu bỏ trường. Nhân bản tạo ID mới và sao chép hòa âm của bản gốc. Xóa section trong Mode B xóa hòa âm gắn với instance đó trong cùng thao tác lưu.
- `harmony` là union. Với `mode: "global"`, một `progression` lặp trên Harmony Timeline. Intro v2 dừng con trỏ hòa âm để tiếp tục đúng pha sau Intro. Bố cục chỉ có Intro chấp nhận progression rỗng. Với `mode: "section"`, `progressions` có đúng các khóa là instance ID có hòa âm. Intro v2 vắng trong từ điển. Mỗi tiến trình cục bộ dùng `fit: "exact"` và đủ số ô, hoặc `fit: "repeat"` để lặp đến cuối section.
- `mixer.tracks` là từ điển theo track ID của style. Mỗi kênh có `gainDb` hữu hạn, `pan` trong `[-1,1]`, `mute` và `solo`. Track vắng trong mixer dùng `defaultMix` của style hoặc cấu hình trung tính 0 dB, pan giữa, mute và solo tắt. Khi có track solo đang nghe được, chỉ phát các track solo đang bật. `loop` tùy chọn bằng vùng tick `[startTick,endTick)` tính từ đầu bài. Import hoặc chỉnh cấu trúc cần kiểm tra lại vùng loop nếu độ dài bài đổi.
- Nếu bổ sung biểu diễn, lưu event MIDI trong track riêng cùng mốc tick và thông tin instrument. Quy tắc vòng hòa âm của project lấy từ `harmony`. Thiết lập lưu trữ như ngày cập nhật có thể đặt trong bản ghi IndexedDB bao quanh payload.

**Ví dụ project ở Global Mode.**

```json
{
  "schemaVersion": 1,
  "id": "demo-global",
  "revision": 1,
  "title": "Ví dụ hai hợp âm trong một ô",
  "style": { "id": "acoustic-pop-4-4", "revision": "draft-1" },
  "tempoBpm": 84,
  "transposeSemitones": 0,
  "sections": [
    { "id": "opening", "type": "intro" },
    { "id": "verse", "type": "main-a", "bars": 4 },
    { "id": "transition", "type": "fill" },
    { "id": "chorus", "type": "main-b", "bars": 4 },
    { "id": "ending", "type": "outro" }
  ],
  "harmony": {
    "mode": "global",
    "progression": {
      "bars": 2,
      "changes": [
        { "bar": 0, "tickInBar": 0, "symbol": "Cmaj7" },
        { "bar": 0, "tickInBar": 1920, "symbol": "Am7" },
        { "bar": 1, "tickInBar": 0, "symbol": "F/A" },
        { "bar": 1, "tickInBar": 2880, "symbol": "G7" }
      ]
    }
  },
  "mixer": { "masterGainDb": -6, "tracks": { "piano": { "gainDb": -3, "pan": 0.15, "mute": false, "solo": false } } },
  "loop": { "startTick": 7680, "endTick": 42240 }
}
```

**Ví dụ `harmony` thay thế cho Section Mode** với cùng các instance. Lưu ý lặp `verse` hai lần trong bốn ô và phần `chorus` vào hòa âm của chính nó.

```json
{
  "mode": "section",
  "progressions": {
    "opening": { "bars": 2, "fit": "exact", "changes": [{ "bar": 0, "tickInBar": 0, "symbol": "Cmaj7" }] },
    "verse": { "bars": 2, "fit": "repeat", "changes": [{ "bar": 0, "tickInBar": 0, "symbol": "Fmaj7" }, { "bar": 1, "tickInBar": 0, "symbol": "G7" }] },
    "transition": { "bars": 1, "fit": "exact", "changes": [{ "bar": 0, "tickInBar": 0, "symbol": "F/A" }] },
    "chorus": { "bars": 4, "fit": "exact", "changes": [{ "bar": 0, "tickInBar": 0, "symbol": "Dm7" }, { "bar": 1, "tickInBar": 0, "symbol": "A7(b9)" }, { "bar": 2, "tickInBar": 0, "symbol": "Dm" }, { "bar": 3, "tickInBar": 0, "symbol": "Dm/F" }] },
    "ending": { "bars": 2, "fit": "exact", "changes": [{ "bar": 0, "tickInBar": 0, "symbol": "Cmaj7" }] }
  }
}
```

## Hợp đồng Chord Engine

Parser tạo `{rawSymbol, root, bass, degrees}`. Root và bass giữ cách viết cao độ cùng pitch class. `degrees` giữ số bậc và dấu biến đổi như `b9`, `#11`, kể cả khi nhiều bậc có pitch class trùng. Bass mặc định theo root. Slash bass có thể là một nốt nằm ngoài hợp âm, như `C/D`. Bè bass chơi D tại các vị trí yêu cầu slash bass. Bè hòa âm vẫn dùng hợp âm C.

| Nhóm ký hiệu | Quy ước đề xuất |
| --- | --- |
| `C`, `Cm`, `Cdim`, `Caug` | Phân biệt quãng ba và quãng năm của bốn triad |
| `Csus2`, `Csus4` | Thay bậc 3 bằng bậc 2 hoặc 4 tương ứng |
| `Cmaj7`, `Cm7`, `C7`, `Cm7b5` hoặc `Cø7` | Phân biệt bậc 7 và bậc 5 giáng. Half-diminished giữ `1 b3 b5 b7` |
| `C6`, `Cadd9`, `C9`, `C11`, `C13` | Tách sixth, added tone và extension. `add9` chỉ thêm bậc 9, còn `9/11/13` phải giữ ý nghĩa dominant nếu không ghi quality khác |
| `C7(b9)`, `C7(#5,b9)`, `Cmaj7(#11)` | Kiểm tra từng bậc tường minh. Ký hiệu `alt` mơ hồ cần người dùng chỉ rõ bậc biến đổi trong prototype |
| `F/A`, `C/D`, `C7/E` | Slash bass phân tích riêng. Dấu gạch chéo chỉ tới tên nốt bass trong cú pháp đề xuất |

Prototype ưu tiên các triad, suspensions, seventh, half-diminished, slash bass và `7(b9)` để kiểm chứng ca đổi hợp âm và nốt ngoài giọng. 6, 9, 11, 13 và tập đầy đủ altered cần khóa công thức và thẩm âm voicing ở mốc sau. Danh sách ký hiệu đã hỗ trợ phải đi cùng phiên bản parser. Giá trị ngoài danh sách trả lỗi chỉ rõ ô nhịp, tick và ký hiệu để người dùng sửa. Project lưu ký hiệu gốc để lần mở lại không thay đổi cách viết đã chọn.

## Vector kiểm chứng

- Style v2 với hai Intro, Main A ba ô, Fill A một ô và Main B hai ô có thể phát `— | C | G | Am | — | F | C | G`. Pha hòa âm tại hai ô Intro lần lượt là 0 và 3 ô. Sau Fill A, Main B quay về `C`. [Fixture sáu section](../../client/src/modules/arranger-studio/section-architecture.test.ts)
- Fixture tám track kiểm tra hai track dùng chung electric keys và hai chu kỳ 1 ô, 2 ô cùng phát trong Main A dài 5 ô. Main B mở tại tick 26.880 với các track nền và câu đáp riêng. Với cùng timeline, Global vào Main B bằng `G7` và Section vào bằng `F/A`. Sự kiện giữ track ID, instance ID, velocity và articulation xuyên qua compiler và lịch phát. [Fixture tám track](../../client/src/modules/arranger-studio/multi-track.test.ts)
- Bài mẫu dài 13 ô, 49.920 tick. Main B bắt đầu ở tick 26.880. Global Mode đang ở ô thứ hai của vòng nên hợp âm tại đây là `F/A`. Đổi sang `G7` tại tick 29.760. Section Mode mở Main B bằng `Dm7` vì đọc hòa âm từ instance `chorus`.
- `Cmaj7` đổi `Am7` tại tick 1.920 của bài. Trong vòng Global, hợp âm có thể đổi giữa ô mà không đổi section. Bè bass của `F/A` phải ưu tiên A ở phách cấu trúc, transpose +2 bán âm phải cho B ở bè bass và G ở root.
- Loop tick 7.680 đến 42.240 trả về pha đầu vòng ở mốc 7.680. Seek thẳng tới 26.880 phải nghe `F/A` giống playback chạy tới đó. Khi lặp một đoạn bắt đầu ở 26.880, mỗi lượt đều mở ở pha `F/A`.
- Chọn `bars: 5` cho `verse` vẫn lặp mô típ bốn ô rồi dùng một ô đầu của lần lặp kế, với hòa âm Global chạy theo tick của bài. Section Mode chỉ lặp vòng cục bộ của `verse` do khai báo `fit: "repeat"`.

## Vị trí hợp âm `@n` (MT-05V2.R02)

Trong văn bản vòng hòa âm, `@n` là vị trí thứ n tính theo đơn vị nốt của mẫu số chỉ nhịp: `unitTicks = 960 × 4 / denominator`, `tickInBar = (n − 1) × unitTicks`, n hợp lệ từ 1 đến `numerator` (số thập phân vẫn được nhận nếu ra tick nguyên). 4/4, 3/4 và 2/4 có vị trí 960 tick. 3/8, 6/8, 9/8 và 12/8 có vị trí 480 tick. Trong 6/8, `C, G@4` đổi hợp âm tại tick 1440.

Đơn vị này chỉ dùng để nhập và hiển thị hợp âm. Nó không phải phách chính, nhóm nhịp hay metronome accent. Dữ liệu `Progression` và Project lưu `tickInBar` theo tick nên không đổi. Cấu hình Style của Lab đã xuất trước R02 (`schemaVersion: 1`) tính `@n` theo nốt đen. Khi nạp, Lab đổi văn bản hợp âm sang đơn vị mới theo số chỉ nhịp của section đã map, hoặc từ chối nếu không khớp. Cấu hình mới xuất là `schemaVersion: 2`.
