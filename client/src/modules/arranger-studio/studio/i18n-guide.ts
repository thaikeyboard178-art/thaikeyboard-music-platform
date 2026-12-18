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
    en:["In Studio use 1 Select, 2 Range, 3 Split, 4 Glue, 5 Erase, 8 Draw. Drag across a MIDI lane to draw a clip. Shift-click to select several clips. Drag an edge to resize.","Double-click a recording to edit. Click empty piano roll space to add notes, drag across notes to select, drag their ends to resize or drag velocity bars. Snap applies while dragging. Q moves selected starts by the chosen percentage. T means triplets.","Select audio and press Trim. Extend edges to recover the take. Glue joins contiguous slices of one take with matching gain, mute and fades. Audio stays at the recorded tempo."],
    vi:["Trong Studio dùng 1 Chọn, 2 Chọn vùng, 3 Cắt, 4 Nối, 5 Xóa, 8 Vẽ. Kéo trên track MIDI để tạo clip. Shift và nhấp để chọn nhiều clip. Kéo mép để đổi độ dài.","Nhấp đúp bản thu để sửa. Nhấp ô trống để thêm nốt, kéo vùng để chọn, kéo đuôi nốt để đổi trường độ hoặc kéo thanh Velocity. Snap căn khi kéo. Q căn đầu nốt đã chọn theo phần trăm. T là liên ba.","Chọn vùng Audio rồi nhấn Trim. Kéo rộng mép để phục hồi. Nối các đoạn liền nhau cùng bản thu và cùng Gain, Mute, Fade. Audio giữ tempo lúc thu."]
  }},
  { id: "modes", picture: "modes",
    title: { en: "Simple and Studio", vi: "Simple và Studio" },
    body: {
      en: ["**Simple** is a backing-track player: choose a Style, enter chords, arrange Sections, press Play. It has the Timeline, the Arranger Mixer, Tempo, Transpose, Count-in, Loop and backing export, and no recording tools. **Loop Length** (4, 8, 12 or 16 bars) sets how long the loop is; it starts at 8 bars, Loop on, Count-in 1 bar.",
        "**Studio** is Simple plus MIDI Tracks, Audio Tracks, multitrack recording, the Track Inspector, Clips and a full mixdown.",
        "Switch with the Simple / Studio buttons at the top right (next to EN / VI and Light / Dark). Dark is the default; the language and theme are remembered. Switching never deletes anything: recorded tracks stay in the project while you are in Simple (they are just not shown, played or exported there)."],
      vi: ["**Simple** là máy phát nhạc đệm: chọn Style, nhập hợp âm, sắp xếp Section, bấm Play. Có Timeline, Arranger Mixer, Tempo, Transpose, Count-in, Loop và xuất nhạc đệm, không có công cụ thu âm. **Loop Length** (4, 8, 12 hoặc 16 ô nhịp) đặt độ dài vòng lặp; mặc định 8 ô nhịp, bật Loop, Count-in 1 ô nhịp.",
        "**Studio** gồm Simple cộng thêm MIDI Track, Audio Track, thu âm nhiều track, Track Inspector, Clip và xuất bản trộn đầy đủ.",
        "Đổi chế độ bằng hai nút Simple / Studio ở góc trên bên phải (cạnh EN / VI và Light / Dark). Mặc định là Dark; ngôn ngữ và giao diện sáng/tối được ghi nhớ. Đổi chế độ không bao giờ xóa dữ liệu: các track đã thu vẫn nằm trong dự án khi bạn ở Simple (chỉ là không hiện, không phát, không xuất ở đó)."],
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
    title: { en: "Global and Section Chords", vi: "Global Chords và Section Chords" },
    body: {
      en: ["**Global Chords**: one chord loop that runs through all Sections that follow the harmony.", "**Section Chords**: each Section has its own chord loop. Pick a Section first, then edit its chords. Switch between the two with the Global / Section buttons on the Chord Track.",
        "**Click a chord or a bar on the Chord Track**: a popup opens right there. Choose Root, Type and Slash Bass, the beat it starts on, add or delete chords of the bar, and Copy, Cut, Paste, Duplicate. You can also drag a chord to another beat. A chord that is only a repeat of the loop tells you that you are editing the source loop.",
        "Chords show on the **Chord Track** with their real length. Recorded MIDI and Audio are never transposed or changed when you change chords."],
      vi: ["**Global Chords**: một vòng hợp âm chạy xuyên suốt các Section theo hòa âm.", "**Section Chords**: mỗi Section có vòng hợp âm riêng. Chọn Section trước, rồi sửa hợp âm của nó. Đổi giữa hai chế độ bằng nút Global / Section ngay trên Chord Track.",
        "**Bấm vào một hợp âm hoặc một ô nhịp trên Chord Track**: một cửa sổ nhỏ mở ngay tại đó. Chọn Root, Type và Slash Bass, phách bắt đầu, thêm hoặc xóa hợp âm trong ô nhịp, và Copy, Cut, Paste, Duplicate. Bạn cũng có thể kéo một hợp âm sang phách khác. Hợp âm chỉ là bản lặp của vòng sẽ báo rằng bạn đang sửa vòng gốc.",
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
      en: ["The Mixer is the right-hand panel (View ▸ Mixer, key **X**). In Studio it has two tabs on the same audio: **Arranger Mixer** (the Style's own instruments, then the **Arranger Bus**) and **Project Mixer** (Arranger Bus, each MIDI track, each Audio track, **Master**). The Arranger Bus is one control shared by both tabs; Style instruments go through it, then the Bus and your tracks go to Master. Simple shows the Arranger Mixer, Bus and Master only.",
        "Volume, Pan, Mute, Solo and the level meters are real and apply to playback and to the mixdown. Master warns when the sound clips.",
        "**Reset to Style mix** returns the Arranger strips to the Style's own mix."],
      vi: ["Mixer là bảng bên phải (View ▸ Mixer, phím **X**). Trong Studio có hai tab trên cùng một âm thanh: **Arranger Mixer** (các nhạc cụ của Style, rồi **Arranger Bus**) và **Project Mixer** (Arranger Bus, từng MIDI track, từng Audio track, **Master**). Arranger Bus là một điều khiển chung của hai tab; nhạc cụ Style đi qua Bus, rồi Bus cùng các track của bạn đi vào Master. Simple chỉ có Arranger Mixer, Bus và Master.",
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
      en: ["The **Transport** at the bottom has three frames. **Left**: Tempo, Transpose, Chord, Position, Time. **Middle**: Play, Pause, Stop and Record. **Right**: Loop, Metronome, Count-in and Export. Hover a button to see what it does and its key.",
        "**Space** is always the Transport key, wherever the mouse is and whichever button has the focus (for example after pressing Mute or Solo). The only exception is a box where you type text (project name, Quick Entry…): there Space is a space. While a dialog is open, Space does nothing to the music behind it.",
        "**Edit ▸ Preferences ▸ Space key** chooses what Space does while the music plays: **Stop and return to the start** (default), or **Pause here**, so the next Space continues from the same place. This is saved on this device.",
        "**Shift+Space** always pauses and resumes. **Shift+Home** always stops and returns to the start (Home alone only moves the position). Both can be changed in **Edit ▸ Key Commands…**."],
      vi: ["**Transport** ở cuối màn hình có ba khung. **Trái**: Tempo, Transpose, Chord, Position, Time. **Giữa**: Play, Pause, Stop và Record. **Phải**: Loop, Metronome, Count-in và Export. Rê chuột lên nút để xem nút làm gì và phím tắt.",
        "**Space** luôn là phím Transport, dù chuột ở đâu và nút nào đang có tiêu điểm (ví dụ sau khi bấm Mute hoặc Solo). Ngoại lệ duy nhất là ô nhập chữ (tên dự án, Quick Entry…): ở đó Space là dấu cách. Khi đang mở hộp thoại, Space không điều khiển nhạc phía sau.",
        "**Edit ▸ Preferences ▸ Phím Space** chọn Space làm gì khi nhạc đang phát: **Dừng và về đầu bài** (mặc định), hoặc **Tạm dừng tại đây** để lần Space sau phát tiếp từ chỗ đó. Lưu trên thiết bị này.",
        "**Shift+Space** luôn là tạm dừng / tiếp tục. **Shift+Home** luôn là dừng và về đầu bài (Home một mình chỉ chuyển vị trí). Cả hai đổi được trong **Edit ▸ Key Commands…**."],
    } },
  { id: "keys", picture: "keys",
    title: { en: "Key Commands", vi: "Phím tắt (Key Commands)" },
    body: {
      en: ["**Edit ▸ Key Commands…** lists every shortcut. Search, press a new combination to change a key, Clear it, Reset one or Reset All. A key already in use is reported before it is taken.",
        "Defaults: Space Play/Stop (or Pause, see Preferences) · Shift+Space Pause/Resume · Shift+Home Stop and Return to Start · Home Return to Start · R Record · L Loop · C Metronome · X Mixer · M Mute · S Solo · G Snap · + / − Zoom · Ctrl/Cmd+S Save · Ctrl/Cmd+C/X/V Copy/Cut/Paste · Ctrl/Cmd+D Duplicate · Delete.",
        "Keys do nothing while you type in a box, enter chords, use an input method or have a dialog open. Ctrl/Cmd+Z Undo · Ctrl/Cmd+Shift+Z Redo · Ctrl+Y Redo."],
      vi: ["**Edit ▸ Key Commands…** liệt kê mọi phím tắt. Tìm kiếm, bấm tổ hợp mới để đổi phím, Clear để bỏ phím, Reset một lệnh hoặc Reset All. Phím đang được dùng sẽ được báo trước khi lấy.",
        "Mặc định: Space Play/Stop (hoặc Pause, xem Preferences) · Shift+Space Tạm dừng/Tiếp tục · Shift+Home Dừng và về đầu · Home Về đầu · R Record · L Loop · C Metronome · X Mixer · M Mute · S Solo · G Snap · + / − Zoom · Ctrl/Cmd+S Lưu · Ctrl/Cmd+C/X/V Copy/Cut/Paste · Ctrl/Cmd+D Nhân đôi · Delete.",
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
