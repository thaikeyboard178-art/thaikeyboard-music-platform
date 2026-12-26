import "./test-react-global";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { funkPopRockFixture } from "../ai-style/fixtures";
import { parseChord } from "../chords";
import { styleSection, type PatternEvent, type StudioStyle } from "../model";
import type { Playback } from "../style-library/document";
import { drumName } from "../style-editor/drum-names";
import { defaultCasmRule } from "../style-editor/edit";
import type { EditApi } from "../style-editor/edit-context";
import { positionLabel } from "../style-editor/layout";
import { laneLabel } from "../style-editor/model";
import { StyleEditor } from "../style-editor/StyleEditor";
import { localize } from "../style-editor/words";
import { validateEditedStyle } from "../style-editor/validate";
import { SongLengthSelect } from "./TrackArea";
import { setLang, t, translate, type Lang } from "./i18n";
import { guide } from "./i18n-guide";

/** R24B · The language of the screens: nothing Vietnamese on an English screen, no known English sentence on a Vietnamese one. */
const vietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const none = () => undefined;
const base = funkPopRockFixture;
const playback = (style: StudioStyle): Playback => ({ meta: { name: style.title, meter: style.meter, defaultTempoBpm: style.defaultTempoBpm } as unknown as Playback["meta"], style, mixer: { masterGainDb: -9, tracks: {} }, defaultChords: "C | G | Am | F" });
/** The "GTR" track plays on 7th chords only in Main A (like the "Root" tracks of an imported Yamaha Style). */
const restricted: StudioStyle = (() => {
  const section = styleSection(base, "main-a")!;
  const rule = { ...defaultCasmRule(), enabledChordBits: [19] };
  const mine: PatternEvent[] = [0, 480].map(tick => ({ trackId: "GTR", tick, durationTicks: 240, velocity: 90, kind: "casm-note", sourceMidi: 60, rule }));
  return { ...base, sections: { ...base.sections, "main-a": { ...section, events: [...section.events.filter(event => event.trackId !== "GTR"), ...mine] } } };
})();
const api = (style: StudioStyle): EditApi => ({ level1: true, style, dirty: false, canUndo: false, canRedo: false, commit: none, undo: none, redo: none, reset: none, setInstrument: none, validate: () => ({ errors: [], warnings: [] }), instruments: [], drumSounds: () => [] });
const editor = (lang: Lang, style: StudioStyle, chords: string, withEdit: boolean, section = "main-a") => {
  setLang(lang);
  return renderToStaticMarkup(createElement(StyleEditor, { playback: { ...playback(style), defaultChords: chords }, styleId: "s", chords, instrumentName: id => id, busy: false, section: section as never, onPlaySection: none, onStop: none, tr: t,
    ...(withEdit ? { edit: api(style), editMode: true } : {}) }));
};
afterEach(() => setLang("en"));

describe("R24B · the Style Editor in English holds no Vietnamese", () => {
  for (const withEdit of [false, true]) {
    it(`${withEdit ? "editing" : "viewing"}: the page text, labels and tooltips`, () => {
      const html = editor("en", restricted, "C | C | C | C", withEdit);
      const found = [...html.matchAll(/(?:>|="|=')([^<>"']*[^\x00-\x7F][^<>"']*)/g)].map(match => match[1]).filter(text => vietnamese.test(text));
      expect(found).toEqual([]);
    });
  }
});

describe("R24B · a track that follows the chord type says so, and says why it is silent", () => {
  it("C: the label and the muted icon with the reason; C7: the label only", () => {
    const onC = editor("en", restricted, "C | C | C | C", false);
    expect(onC).toContain("Plays on 7th chords only");
    expect(onC).toMatch(/data-testid="vse-silent"[^>]*data-tip-off="This track does not play on chord C\. It only plays on: C7"/);
    const on7 = editor("en", restricted, "C7 | C7 | C7 | C7", false);
    expect(on7).toContain("Plays on 7th chords only");
    expect(on7).not.toContain('data-testid="vse-silent"');
  });
  it("in Vietnamese", () => {
    const html = editor("vi", restricted, "C | C | C | C", false);
    expect(html).toContain("Chỉ phát với hợp âm 7");
    expect(html).toContain("Track này không phát với hợp âm C. Chỉ phát với: C7");
    expect(html).not.toContain("Plays on 7th");
  });
  it("a Style without a chord rule shows nothing of this", () => {
    expect(editor("en", base, "C | C | C | C", false)).not.toContain('data-testid="vse-casm"');
  });
});

describe("R24B · sentences built from data are translated when drawn", () => {
  const samples = [
    "CASM · nốt nguồn C4", "Bass · gốc / slash", "Bass · dẫn tới bass kế", "Bass · bậc 5", "Hợp âm · rộng", "Hợp âm · gần", "Nốt · bậc 3", "Strum · xuống", "Strum · lên",
    "Nốt MIDI 36", positionLabel(480, 1920, 480, 120), "Main A đang trống.", "Main A không phát ra nốt nào với hợp âm hiện tại.",
    "Main A: track không phát được với âm sắc đã chọn (GTR).", "Style không còn section nào phát được.", "Style không hợp lệ.",
    "Chọn tiếng trống cho hit mới.", "Chọn cao độ cho nốt mới.", "Chọn độ chia để Quantize.", "Chọn track để dán.", "Chọn nốt cần nhân đôi.", "Hết chỗ trong pattern để nhân đôi.",
    "Không còn chỗ trong pattern để dán.", "Ô nguồn hoặc ô đích nằm ngoài pattern của track.", "Dữ liệu trống chỉ dán vào track trống.", "Dữ liệu nhạc cụ chỉ dán vào track nhạc cụ.",
    "Không sao chép lẫn trống và nhạc cụ giai điệu trong một lần.", "Track này chưa có âm khu nên chưa nhận nốt theo bậc hợp âm.", "Intro chỉ được dùng tiếng trống.",
  ];
  it("every one has an English form", () => {
    for (const text of samples) expect(vietnamese.test(localize((s, p) => translate("en", s, p), text)), text).toBe(false);
  });
  it("and keeps its Vietnamese form in Vietnamese", () => {
    for (const text of samples) expect(localize((s, p) => translate("vi", s, p), text), text).toBe(text);
  });
  it("the validation of an edited Style is worded from those sentences", () => {
    const result = validateEditedStyle(playback(base), { sources: [] } as never, "C | G", 100, undefined);
    for (const item of [...result.errors, ...result.warnings]) expect(vietnamese.test(localize((s, p) => translate("en", s, p), item)), item).toBe(false);
  });
  it("every drum sound has an English name", () => {
    for (const lane of ["kick", "hand-clap", "hi-hat-closed", "hi-hat-pedal", "hi-hat-open", "low-tom", "mid-tom", "high-tom", "high-bongo", "low-bongo", "muted-high-conga", "high-conga", "low-conga",
      "high-agogo", "low-agogo", "short-guiro", "long-guiro", "mute-triangle", "open-triangle", "high-woodblock", "low-woodblock", "high-timbale", "low-timbale", "note-36"]) {
      expect(vietnamese.test(localize((s, p) => translate("en", s, p), laneLabel(lane))), lane).toBe(false);
      expect(drumName(lane)).toBeTruthy();
    }
    expect(localize((s, p) => translate("en", s, p), drumName("hi-hat-closed"))).toBe("Closed hi-hat");
    expect(localize((s, p) => translate("vi", s, p), drumName("hi-hat-closed"))).toBe("Hi-hat đóng");
  });
});

describe("R24B · Simple: Song length is one select", () => {
  const html = (lang: Lang, bars = 12) => { setLang(lang); return renderToStaticMarkup(createElement(SongLengthSelect, { bars, options: [4, 8, 12, 16], onPick: none })); };
  it("EN: 'Song length', values '4 bars …', the current one selected", () => {
    const out = html("en");
    expect(out).toContain("Song length:");
    expect(out).toContain('aria-label="Song length"');
    expect(out).toMatch(/<select[^>]*data-testid="loop-length-select"/);
    for (const n of [4, 8, 12, 16]) expect(out).toContain(`>${n} bars</option>`);
    expect(out).toMatch(/<option[^>]*value="12"[^>]*selected|<option[^>]*selected[^>]*value="12"/);
    expect(out).not.toContain("<button");
  });
  it("VI: 'Độ dài đoạn nhạc', values '4 ô …'", () => {
    const out = html("vi", 8);
    expect(out).toContain("Độ dài đoạn nhạc:");
    for (const n of [4, 8, 12, 16]) expect(out).toContain(`>${n} ô</option>`);
    expect(out).not.toMatch(/\bbars\b/);
  });
});

describe("R24B · the User Guide explains silent tracks in both languages", () => {
  it("has the topic", () => {
    const topic = guide.find(item => item.id === "silent-tracks")!;
    expect(topic.title).toEqual({ en: "Why does a track not play?", vi: "Vì sao có track không phát?" });
    expect(topic.body.en.join(" ")).toMatch(/Plays on 7th chords only/);
    expect(topic.body.vi.join(" ")).toMatch(/Chỉ phát với hợp âm 7/);
    expect(vietnamese.test(topic.body.en.join(" "))).toBe(false);
  });
});
