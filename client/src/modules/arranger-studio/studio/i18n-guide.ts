/**
 * R18 · The User Guide (Help ▸ User Guide), in both languages. Only features that exist are described. Pictures are real screenshots of the
 * Studio, named `guide-images/<picture>-<en|vi>.png`; a topic without a picture file simply shows none.
 */
import type { Lang } from "./i18n";

export interface GuideTopic {
  readonly id: string;
  readonly picture?: string;
  readonly title: Readonly<Record<Lang, string>>;
  readonly body: Readonly<Record<Lang, readonly string[]>>;
}

export const guide: readonly GuideTopic[] = [
  {id:"recording-edits",title:{en:"Edit recordings",vi:"Chỉnh sửa bản thu"},body:{
    en:["In Studio the first six tools are Select, Range, Split, Glue, Erase and Draw (keys 1 to 5 and 8). Drag across a MIDI lane to draw a clip; double-click a clip to add notes. Shift-click to select several clips. Drag an edge to resize.","Double-click a recording to edit. Click empty piano roll space to add notes, drag across notes to select, drag their ends to resize or drag velocity bars. The magnet lights up when Snap is on. The third group is Quantize. Snap and the **Grid** next to it apply while you drag, split or draw clips and while you add, drag or resize notes. **Quantize** has its own grid (it starts at 1/16) and its own %: it moves the selected notes, or the notes of the selected MIDI clips, onto its grid (the grid counts from the start of the song, not from the clip). If a note has to move earlier than the clip start, Quantize pulls the clip start back to it, never before the start of the song; the other notes stay where they are. It is greyed out until something with MIDI notes is selected, and both values are remembered on this device. T means triplets.","Select audio and press Trim. Extend edges to recover the take. Glue joins contiguous slices of one take with matching gain, mute and fades. Audio stays at the recorded tempo."],
    vi:["Trong Studio, sáu công cụ đầu tiên là Chọn, Vùng, Tách, Nối, Tẩy và Vẽ (phím 1 đến 5 và 8). Kéo trên track MIDI để tạo clip; bấm đúp vào clip để thêm nốt. Shift và nhấp để chọn nhiều clip. Kéo mép để đổi độ dài.","Nhấp đúp bản thu để sửa. Nhấp ô trống để thêm nốt, kéo vùng để chọn, kéo đuôi nốt để đổi trường độ hoặc kéo thanh Velocity. Đèn nam châm sáng khi bật Snap. Quantize nằm ở nhóm thứ ba. Snap và **Lưới** (Grid) bên cạnh áp dụng khi bạn kéo, tách, vẽ clip và khi thêm, kéo, đổi độ dài nốt. **Quantize** có lưới riêng (mặc định 1/16) và % riêng: nó đưa các nốt đã chọn, hoặc nốt của các clip MIDI đã chọn, về đúng lưới của nó (lưới tính từ đầu bài, không phải từ đầu clip). Nếu một nốt phải lùi sớm hơn đầu clip, Quantize kéo đầu clip lùi theo nốt đó, không quá đầu bài; các nốt khác giữ nguyên vị trí. Nút bị mờ cho đến khi chọn thứ gì có nốt MIDI, và hai giá trị được nhớ trên thiết bị này. T là liên ba.","Chọn vùng Audio rồi nhấn Trim. Kéo rộng mép để phục hồi. Nối các đoạn liền nhau cùng bản thu và cùng Gain, Mute, Fade. Audio giữ tempo lúc thu."]
  }},
  { id: "modes", picture: "modes",
    title: { en: "Simple and Studio", vi: "Simple và Studio" },
    body: {
      en: ["**Simple** is a backing-track player: choose a Style, enter chords, arrange Sections, press Play. It has the Timeline, the Arranger Mixer, Tempo, Transpose, Count-in, Loop and local Save/Open for practice. Recording, MIDI/audio editing, file import/export, AI Style and Personal Style management require Studio. History keeps the 50 most recent versions, preserving submitted revisions. **Length** (4, 8, 12 or 16 bars) sets how long the loop is; it starts at 8 bars, Loop on, Count-in 1 bar.",
        "Only Save is orange. Active switches are underlined. Row two in Simple has Repeat (Length), coloured Section dots and Zoom on the right. Click or drag a Section by name. In Studio the track buttons shorten to + MIDI and + Audio on narrow screens. A dash (—) means no chord.",
        "**Studio** is Simple plus MIDI Tracks, Audio Tracks, multitrack recording, the Track Inspector, Clips and a full mixdown.",
        "Switch with the Simple / Studio buttons at the top right (next to EN / VI and Light / Dark). Dark is the default; the language and theme are remembered. Switching never deletes anything: recorded tracks stay in the project while you are in Simple (they are just not shown, played or exported there).",
        "In Studio the work area has two views, chosen in the **View** menu (a mark shows the active one): **Chords & Timeline** (the default) and **Pattern · Piano Roll · Arrangement**. Above the tracks, the first row holds the tools in groups — Select through Draw, the Snap magnet and Grid, Quantize, Undo and Redo, Zoom and Inspector — and the second row has + MIDI Track, + Audio Track and the Sections. On the **Arranger Track** the name column shows only the Style name; click it to load another Style. The time signature is shown in the Transport (Meter)."],
      vi: ["**Simple** là máy phát nhạc đệm: chọn Style, nhập hợp âm, sắp xếp Section, bấm Play. Có Timeline, Arranger Mixer, Tempo, Transpose, Count-in, Loop và lưu/mở dự án luyện tập trên máy. Chỉ Studio có thu âm, sửa MIDI/audio, nhập/xuất tệp, AI Style và quản lý Style cá nhân. Lịch sử giữ 50 phiên bản gần nhất, ưu tiên bảo vệ bản đã gửi duyệt. **Độ dài** (4, 8, 12 hoặc 16 ô nhịp) đặt độ dài vòng lặp; mặc định 8 ô nhịp, bật Loop, Count-in 1 ô nhịp.",
        "Chỉ Lưu có nền cam. Nút đang chọn có gạch dưới. Hàng hai ở Simple có nút lặp (Độ dài), các Section kèm chấm màu và Zoom bên phải. Bấm hoặc kéo tên Section để thêm. Ở Studio, nút thêm track rút thành + MIDI và + Audio khi hẹp. Dấu — nghĩa là chưa có hợp âm.",
        "**Studio** gồm Simple cộng thêm MIDI Track, Audio Track, thu âm nhiều track, Track Inspector, Clip và xuất bản trộn đầy đủ.",
        "Đổi chế độ bằng hai nút Simple / Studio ở góc trên bên phải (cạnh EN / VI và Light / Dark). Mặc định là Dark; ngôn ngữ và giao diện sáng/tối được ghi nhớ. Đổi chế độ không bao giờ xóa dữ liệu: các track đã thu vẫn nằm trong dự án khi bạn ở Simple (chỉ là không hiện, không phát, không xuất ở đó).",
        "Trong Studio, vùng làm việc có hai chế độ xem, chọn ở menu **View** (dấu chấm cho biết mục đang dùng): **Chords & Timeline** (mặc định) và **Pattern · Piano Roll · Arrangement**. Phía trên các track, hàng đầu chứa công cụ theo nhóm — Chọn đến Vẽ, nam châm Snap và Lưới, Quantize, Hoàn tác và Làm lại, Thu phóng và Inspector — còn hàng thứ hai có + MIDI Track, + Audio Track và các Section. Ở **Arranger Track**, cột tên chỉ hiện tên Style; bấm vào đó để nạp Style khác. Số chỉ nhịp hiện ở Transport (ô Nhịp)."],
    } },
  { id: "style", picture: "style",
    title: { en: "Load Style", vi: "Chọn Style (Load Style)" },
    body: {
      en: ["Open **File ▸ Load Style…**. Press Preview to listen, then Load Style on the one you want.",
        "Changing the Style later keeps your chords, Sections, mixer and recordings when the time signature matches."],
      vi: ["Mở **File ▸ Load Style…**. Bấm Preview để nghe thử, rồi bấm Load Style ở Style bạn muốn.",
        "Đổi Style sau này vẫn giữ hợp âm, Section, mixer và bản thu khi nhịp giống nhau."],
    } },
  { id: "chords", picture: "chords",
    title: { en: "Chords", vi: "Hợp âm" },
    body: {
      en: ["There is **one chord sequence for the whole song**. It runs on through every Section that follows the harmony (a drum-only Intro takes none). Projects saved earlier with separate chords per Section open with that sequence already built, bar for bar the same as you heard it.",
        "**Click a chord or a bar on the Chord Track**: a popup opens right there. Choose Root, Type and Slash Bass, the beat it starts on, add or delete chords of the bar, and Copy, Cut, Paste, Duplicate. You can also drag a chord to another beat. A chord that is only a repeat tells you that you are editing the source bar.",
        "Chords show on the **Chord Track** with their real length. Recorded MIDI and Audio are never transposed or changed when you change chords."],
      vi: ["Chỉ có **một chuỗi hợp âm cho cả bài**. Nó chạy tiếp qua mọi Section theo hòa âm (Intro chỉ có trống thì không dùng hợp âm). Dự án đã lưu trước đây với hợp âm riêng cho từng Section sẽ mở ra với chuỗi này đã dựng sẵn, từng ô nhịp giống hệt bản bạn đã nghe.",
        "**Bấm vào một hợp âm hoặc một ô nhịp trên Chord Track**: một cửa sổ nhỏ mở ngay tại đó. Chọn Root, Type và Slash Bass, phách bắt đầu, thêm hoặc xóa hợp âm trong ô nhịp, và Copy, Cut, Paste, Duplicate. Bạn cũng có thể kéo một hợp âm sang phách khác. Hợp âm chỉ là bản lặp sẽ báo rằng bạn đang sửa ô gốc.",
        "Hợp âm hiện trên **Chord Track** đúng độ dài thật. MIDI và Audio đã thu không bao giờ bị dịch giọng hay đổi khi bạn đổi hợp âm."],
    } },
  { id: "notation", picture: "notation",
    title: { en: "Several chords in a bar, and chord notation", vi: "Nhiều hợp âm trong một ô nhịp và cách gõ hợp âm" },
    body: {
      en: ["For a whole loop at once, open **Quick Entry** (a popup on the Chord Track) and type it. Bars are separated by `|`; chords in one bar by a comma.", "`C, G@3 | Am | F` puts C on beat 1 and G on beat 3 of the first bar. `@2`, `@3`, `@4` set the beat; without `@` the chords share the bar evenly when possible.",
        "`%` repeats the previous bar. A slash chord such as `C/E` plays the bass note E under C."],
      vi: ["Muốn nhập cả vòng một lần, mở **Quick Entry** (cửa sổ nhỏ trên Chord Track) và gõ. Các ô nhịp ngăn cách bằng `|`; các hợp âm trong một ô ngăn cách bằng dấu phẩy.", "`C, G@3 | Am | F` đặt C ở phách 1 và G ở phách 3 của ô đầu. `@2`, `@3`, `@4` chọn phách; không có `@` thì các hợp âm chia đều ô nhịp khi có thể.",
        "`%` lặp lại ô nhịp trước. Hợp âm đảo như `C/E` chơi nốt bass E dưới hợp âm C."],
    } },
  { id: "sections", picture: "sections",
    title: { en: "Arranging Sections", vi: "Sắp xếp Section" },
    body: {
      en: ["The **Arranger Track** shows the Sections of the song in colour. The **Available Sections** row above the Timeline offers the Sections this Style really has: click one to add it at the end, or drag it onto the Timeline (a marker shows where it will go). Drag blocks to reorder them.",
        "**Click a Section block**: a popup lets you change the bars of a Main (Intro, Fill and Outro keep the lengths the Style gives them), repeat, Duplicate or Delete it.",
        "Main A, Main B, Fill A, Fill B, Intro and Outro keep their names."],
      vi: ["**Arranger Track** hiện các Section của bài bằng màu. Hàng **Available Sections** phía trên Timeline chỉ có những Section mà Style này thật sự có: bấm để thêm vào cuối, hoặc kéo thả vào Timeline (có vạch báo chỗ sẽ chèn). Kéo các khối để đổi thứ tự.",
        "**Bấm vào một khối Section**: cửa sổ nhỏ cho phép đổi số ô nhịp của Main (Intro, Fill, Outro giữ độ dài của Style), lặp lại, Duplicate hoặc Delete.",
        "Main A, Main B, Fill A, Fill B, Intro và Outro giữ nguyên tên."],
    } },
  { id: "tracks", picture: "tracks",
    title: { en: "Add a MIDI or Audio Track", vi: "Thêm MIDI Track hoặc Audio Track" },
    body: {
      en: ["In Studio, press **＋ MIDI Track** or **＋ Audio Track**. A MIDI Track starts with **Grand Piano**.",
        "MIDI Track: click the **sound name** on the track to open the Sound Selector (search, groups, listen) and change the sound at any time; recorded notes are kept. Press **Record Arm** on the track: the browser asks for your MIDI keyboard or microphone right then, and a sentence on the track tells you what is missing. Choose a different device in **Tools ▸ MIDI Settings…** or in the Inspector.",
        "Rename (double-click the name), recolour, duplicate, delete and reorder tracks from the track list and its menu. The Inspector is slim, closed by default and opens from View ▸ Show Inspector."],
      vi: ["Trong Studio, bấm **＋ MIDI Track** hoặc **＋ Audio Track**. MIDI Track mới bắt đầu với âm **Grand Piano**.",
        "MIDI Track: bấm vào **tên âm sắc** trên track để mở bộ chọn âm (tìm kiếm, nhóm, nghe thử) và đổi âm bất cứ lúc nào; nốt đã thu được giữ nguyên. Bấm **Record Arm** trên track: trình duyệt sẽ hỏi quyền dùng đàn MIDI hoặc micro ngay lúc đó, và một câu ngay trên track cho biết còn thiếu gì. Muốn đổi thiết bị: **Tools ▸ MIDI Settings…** hoặc Inspector.",
        "Đổi tên (bấm đúp vào tên), đổi màu, nhân đôi, xóa và sắp xếp lại track ở danh sách track và menu của nó. Inspector gọn, mặc định đóng và mở bằng View ▸ Show Inspector."],
    } },
  { id: "record", picture: "record",
    title: { en: "Record Arm and the Record button", vi: "Record Arm và nút Record" },
    body: {
      en: ["There is one **Record** button in the Transport. It records into the tracks that are **armed** (the red circle on a track).",
        "You can arm one MIDI Track and one Audio Track at the same time and record both in one pass. Record stays locked, with the reason in a tooltip, until a track is armed; a missing keyboard or microphone is explained on the track itself."],
      vi: ["Trong Transport chỉ có **một** nút **Record**. Nó thu vào các track đang **armed** (vòng tròn đỏ trên track).",
        "Bạn có thể arm cùng lúc một MIDI Track và một Audio Track rồi thu cả hai trong một lượt. Nút Record bị khóa, kèm lý do trong tooltip, cho đến khi có track được arm; thiếu đàn hoặc micro thì có câu giải thích ngay trên track."],
    } },
  { id: "overdub", picture: "overdub",
    title: { en: "Multitrack recording and Overdub", vi: "Thu nhiều track và Overdub" },
    body: {
      en: ["While you record, the Arranger and every earlier track play, so you can record the next part over them (overdub). A new recording always becomes a **new Clip**; older Clips are never overwritten.",
        "Recording starts where the playhead is (click the ruler to place it). Count-in and Metronome apply. Press Stop to finish; what was recorded is kept even if a device disconnects.",
        "With Loop on, a recording is one pass: it stops at the end of the loop and says so. Audio is tied to the tempo it was recorded at: at another tempo it is silent and flagged (no time stretching)."],
      vi: ["Khi thu, Arranger và mọi track đã thu trước đó vẫn phát, để bạn thu phần tiếp theo chồng lên (overdub). Mỗi lần thu luôn thành một **Clip mới**; Clip cũ không bao giờ bị ghi đè.",
        "Việc thu bắt đầu tại vị trí con trỏ phát (bấm lên thước để đặt). Count-in và Metronome được áp dụng. Bấm Stop để kết thúc; phần đã thu được giữ lại kể cả khi thiết bị bị rút.",
        "Khi bật Loop, một lần thu chỉ chạy một lượt: dừng ở cuối vòng và có thông báo. Audio gắn với tempo lúc thu: ở tempo khác nó im lặng và được đánh dấu (không co giãn thời gian)."],
    } },
  { id: "clips", picture: "clips",
    title: { en: "Clips", vi: "Clip" },
    body: {
      en: ["A MIDI Clip shows its notes; an Audio Clip shows its real waveform. Click a Clip to select it, drag it to move it (it snaps to the beat when Snap is on), or use −10 ms / +10 ms in the Inspector for a fine nudge.",
        "Copy, Cut, Paste, Duplicate and Delete work on the selected Clip (Edit menu or keys). Playback and export follow the new position."],
      vi: ["MIDI Clip hiện các nốt; Audio Clip hiện dạng sóng thật. Bấm một Clip để chọn, kéo để di chuyển (bám theo phách khi bật Snap), hoặc dùng −10 ms / +10 ms trong Inspector để chỉnh nhỏ.",
        "Copy, Cut, Paste, Duplicate và Delete áp dụng cho Clip đang chọn (menu Edit hoặc phím). Phát và xuất sẽ theo vị trí mới."],
    } },
  { id: "mixer", picture: "mixer",
    title: { en: "Mixer", vi: "Mixer" },
    body: {
      en: ["Use landscape on phones and tablets. The three Transport groups stay on one row. Below 900 px tap Tempo or Transpose to adjust it. The vertical Mixer tab at the right edge opens a drawer below 1280 px or a column on larger screens (View ▸ Mixer, key **X**). In Studio it has two tabs on the same audio: **Arranger Mixer** (the Style's own instruments, then the **Arranger Bus**) and **Project Mixer** (Arranger Bus, each MIDI track, each Audio track, **Master**). The Arranger Bus is one control shared by both tabs; Style instruments go through it, then the Bus and your tracks go to Master. Simple shows the Arranger Mixer, Bus and Master only.",
        "Volume, Pan, Mute, Solo and the level meters are real and apply to playback and to the mixdown. Master warns when the sound clips.",
        "**Reset to Style mix** returns the Arranger strips to the Style's own mix."],
      vi: ["Điện thoại và máy tính bảng cần xoay ngang. Ba nhóm Transport luôn cùng hàng. Dưới 900 px, chạm giá trị Tempo hoặc Transpose để chỉnh. Tab Mixer dọc ở cạnh phải mở ngăn kéo dưới 1280 px hoặc mở cột trên màn hình lớn (View ▸ Mixer, phím **X**). Trong Studio có hai tab trên cùng một âm thanh: **Arranger Mixer** (các nhạc cụ của Style, rồi **Arranger Bus**) và **Project Mixer** (Arranger Bus, từng MIDI track, từng Audio track, **Master**). Arranger Bus là một điều khiển chung của hai tab; nhạc cụ Style đi qua Bus, rồi Bus cùng các track của bạn đi vào Master. Simple chỉ có Arranger Mixer, Bus và Master.",
        "Volume, Pan, Mute, Solo và đồng hồ mức là thật và áp dụng cho cả lúc phát lẫn bản trộn xuất ra. Master cảnh báo khi âm thanh bị méo (clipping).",
        "**Reset to Style mix** đưa các dải Arranger về mix riêng của Style."],
    } },
  { id: "save", picture: "save",
    title: { en: "Save and Open", vi: "Lưu và mở dự án" },
    body: {
      en: ["**File ▸ Save Project** keeps the project, with all tracks and Clips, on this device. Audio recordings are kept in this browser (IndexedDB).",
        "**Save Project As…** makes a copy. **Open Project…** lists the saved projects. Projects made in older versions open with their recordings turned into tracks and Clips.",
        "To move a project to another device use **Export Project** and **Import Project…**: the file contains the audio itself.",
        "Projects and recordings on this device are kept **per account**: on a shared classroom computer each student sees only their own. Projects saved before this change are under **Older projects on this device** in Open Project…; **Copy to my projects** copies one with its recordings and leaves the original. This keeps classmates' work apart in the app, but anyone using the same computer and browser can still reach its stored data with developer tools — export important projects and sign out when you leave."],
      vi: ["**File ▸ Save Project** lưu dự án, cùng mọi track và Clip, trên thiết bị này. Bản thu Audio được giữ trong trình duyệt này (IndexedDB).",
        "**Save Project As…** tạo một bản sao. **Open Project…** liệt kê các dự án đã lưu. Dự án tạo bằng phiên bản cũ mở ra với bản thu được chuyển thành track và Clip.",
        "Để chuyển dự án sang thiết bị khác dùng **Export Project** và **Import Project…**: tệp chứa luôn cả âm thanh.",
        "Dự án và bản thu trên máy này được giữ **theo từng tài khoản**: trên máy dùng chung ở lớp, mỗi học viên chỉ thấy dự án của mình. Dự án lưu trước thay đổi này nằm ở mục **Dự án cũ trên máy này** trong Open Project…; **Chép về dự án của tôi** chép kèm bản thu và giữ nguyên bản gốc. Việc này tách dữ liệu trong ứng dụng, nhưng người dùng cùng máy và cùng trình duyệt vẫn có thể xem dữ liệu đã lưu bằng công cụ dành cho nhà phát triển — hãy xuất dự án quan trọng và đăng xuất khi rời máy."],
    } },
  { id: "export", picture: "export",
    title: { en: "Export", vi: "Xuất file" },
    body: {
      en: ["**File ▸ Export Audio (WAV / MP3)…** offers the backing track, and in Studio the full mixdown: the Arranger plus every playable track, with Volume, Pan, Mute and Solo applied.",
        "**Export MIDI…** writes the Arranger and your MIDI tracks. Audio cannot be exported as MIDI, and the dialog says which tracks are left out."],
      vi: ["**File ▸ Export Audio (WAV / MP3)…** có nhạc đệm, và trong Studio có cả bản trộn đầy đủ: Arranger cộng mọi track phát được, đã áp dụng Volume, Pan, Mute và Solo.",
        "**Export MIDI…** ghi Arranger và các MIDI track của bạn. Audio không thể xuất thành MIDI, và hộp thoại nói rõ track nào bị bỏ ra."],
    } },
  { id: "transport", title: { en: "Transport and the Space key", vi: "Transport và phím Space" },
    body: {
      en: ["The **Transport** at the bottom has three frames. **Left**: Tempo, Transpose, Meter, Chord, Position, Time (each a label above a value box; the Meter only shows the time signature of the Style). Position reads “Bar 1035 : Beat 4”; on a narrow screen (under 1024 px) it becomes “Bar · Beat” above and “1035 · 4” below. The boxes keep the same width while the song plays. **Middle**: Play, Pause, Stop and Record. **Right**: Loop, Metronome, Count-in and Export. Hover a button to see what it does and its key.",
        "**Space** plays, pauses and resumes at the same position, even with a menu, sound selector or dialog open. In text fields it types a space.",
        "After **Pause**, **Play** counts in again according to the **Count-in** setting, in Simple and in Studio; with Count-in Off the song resumes at once.",
        "**Shift+Space** stops and returns to the start. Change either shortcut in **Edit ▸ Key Commands…**."],
      vi: ["**Transport** ở cuối màn hình có ba khung. **Trái**: Tempo, Transpose, Nhịp (Meter), Chord, Position, Time (mỗi mục là nhãn ở trên và ô giá trị ở dưới; ô Nhịp chỉ hiện số chỉ nhịp của Style). Position ghi “Ô nhịp 1035 : Phách 4”; trên màn hình hẹp (dưới 1024 px) thành “Ô nhịp · Phách” ở trên và “1035 · 4” ở dưới. Các ô giữ nguyên chiều rộng khi bài đang phát. **Giữa**: Play, Pause, Stop và Record. **Phải**: Loop, Metronome, Count-in và Export. Rê chuột lên nút để xem nút làm gì và phím tắt.",
        "**Space** phát, tạm dừng và phát tiếp tại vị trí vừa dừng, kể cả khi đang mở menu, bảng chọn âm sắc hoặc hộp thoại. Trong ô nhập chữ, phím này gõ dấu cách.",
        "Sau **Pause**, bấm **Play** sẽ đếm nhịp lại theo cài đặt **Count-in**, ở cả Simple và Studio; khi Count-in tắt, bài chạy tiếp ngay.",
        "**Shift+Space** dừng và về đầu bài. Đổi phím trong **Chỉnh sửa ▸ Phím tắt…**."],
    } },
  { id: "keys", picture: "keys",
    title: { en: "Key Commands", vi: "Phím tắt (Key Commands)" },
    body: {
      en: ["**Edit ▸ Key Commands…** lists every shortcut. Search, press a new combination to change a key, Clear it, Reset one or Reset All. A key already in use is reported before it is taken.",
        "Defaults: Space Play/Pause · Shift+Space Stop and Return to Start · Home Return to Start · R Record · L Loop · C Metronome · X Mixer · M Mute · S Solo · G Snap · + / − Zoom · Ctrl/Cmd+S Save · Ctrl/Cmd+C/X/V Copy/Cut/Paste · Ctrl/Cmd+D Duplicate · Delete.",
        "Keys do nothing while you type in a box, enter chords, use an input method or have a dialog open. Ctrl/Cmd+Z Undo · Ctrl/Cmd+Shift+Z Redo · Ctrl+Y Redo."],
      vi: ["**Edit ▸ Key Commands…** liệt kê mọi phím tắt. Tìm kiếm, bấm tổ hợp mới để đổi phím, Clear để bỏ phím, Reset một lệnh hoặc Reset All. Phím đang được dùng sẽ được báo trước khi lấy.",
        "Mặc định: Space Phát/Tạm dừng · Shift+Space Dừng và về đầu · Home Về đầu · R Record · L Loop · C Metronome · X Mixer · M Mute · S Solo · G Snap · + / − Zoom · Ctrl/Cmd+S Lưu · Ctrl/Cmd+C/X/V Copy/Cut/Paste · Ctrl/Cmd+D Nhân đôi · Delete.",
        "Phím không hoạt động khi bạn đang gõ vào ô, nhập hợp âm, dùng bộ gõ (IME) hoặc đang mở hộp thoại. Ctrl/Cmd+Z hoàn tác · Ctrl/Cmd+Shift+Z hoặc Ctrl+Y làm lại."],
    } },
  { id: "prefs", picture: "prefs",
    title: { en: "Preferences and language", vi: "Preferences và ngôn ngữ" },
    body: {
      en: ["The **EN / VI** button in the header (or **Edit ▸ Preferences…**) switches the language between English and Tiếng Việt at once, without reloading the project or interrupting playback or recording. The choice is remembered on this device.",
        "Style names, instrument names and your project names are not translated."],
      vi: ["Nút **EN / VI** ở thanh trên (hoặc **Edit ▸ Preferences…**) đổi ngôn ngữ giữa English và Tiếng Việt ngay lập tức, không tải lại dự án và không làm gián đoạn phát hay thu. Lựa chọn được nhớ trên thiết bị này.",
        "Tên Style, tên nhạc cụ và tên dự án của bạn không được dịch."],
    } },
];
