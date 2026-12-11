import { useState } from "react";
import { auditionProgressions, auditionSequences, type AuditionSectionType, type AuditionSequenceId, type HarmonyChoice } from "./audition-scenarios";

export interface ContinuousRequest {
  readonly sequence: readonly AuditionSectionType[];
  readonly harmony: HarmonyChoice;
  readonly progressionText: string;
  readonly sectionTexts: Readonly<Record<number, string>>;
}

const labels: Readonly<Record<AuditionSectionType, string>> = { "main-a": "Main A", "main-b": "Main B", "fill-a": "Fill A", "fill-b": "Fill B" };
/** "auto" plays whatever the file really holds, in the order a drummer would use it: no section has to be mapped by hand. */
type SequenceChoice = AuditionSequenceId | "auto";

/**
 * R05 · Nghe liên tục, merged into the audition area in R13. One button plays the sections the file has, one after another, over the
 * chord loop the audition already shows. The scenarios (fixed sequences, Global or Section Mode, per-step chords) sit under "Tùy chọn nghe
 * liên tục", closed by default. Track solo, mute, volume and timbre stay in the mixer: they apply to this playback too.
 */
export function ContinuousAudition(props: {
  readonly mapped: readonly AuditionSectionType[];
  readonly ready: boolean;
  readonly playing: boolean;
  readonly onPlay: (request: ContinuousRequest) => void;
  readonly onStop: () => void;
  readonly position?: string;
  /** The chord loop shared with the section buttons. */
  readonly text?: string;
  readonly onText?: (value: string) => void;
}) {
  // Without a shared chord loop (the saved-Style editor) the component keeps its own, as before R13.
  const [ownText, setOwnText] = useState<string>(auditionProgressions[0].text);
  const shared = props.text !== undefined && props.onText !== undefined;
  const text = props.text ?? ownText;
  const onText = props.onText ?? setOwnText;
  const { mapped, ready, playing, onPlay, onStop, position } = props;
  const [sequenceId, setSequenceId] = useState<SequenceChoice>("auto");
  const [harmony, setHarmony] = useState<HarmonyChoice>("global");
  const [sectionTexts, setSectionTexts] = useState<Record<number, string>>({});
  const sequence: readonly AuditionSectionType[] = sequenceId === "auto"
    ? auditionSequences.all.steps.filter(type => mapped.includes(type))
    : auditionSequences[sequenceId].steps;
  const missing = sequenceId === "auto" ? [] : sequence.filter(type => !mapped.includes(type));
  const runnable = ready && sequence.length > 0 && !missing.length;
  const usableSequences = (Object.keys(auditionSequences) as AuditionSequenceId[]);
  return <div className="continuous-audition" aria-label="Nghe liên tục" data-testid="continuous-audition">
    <div className="continuous-actions">
      <button type="button" className="primary" aria-label="Phát chuỗi section" disabled={!runnable || playing} onClick={() => onPlay({
        sequence, harmony, progressionText: text,
        sectionTexts: Object.fromEntries(Object.entries(sectionTexts).filter(([index, value]) => value.trim() && Number(index) < sequence.length).map(([index, value]) => [Number(index), value])),
      })}>▶ Nghe liên tục</button>
      <button type="button" className="stop" aria-label="Dừng nghe liên tục" disabled={!playing} onClick={onStop}>■ Dừng</button>
      <output data-testid="continuous-position">{position ?? ""}</output>
    </div>
    <details className="listen-options">
      <summary>Tùy chọn nghe liên tục</summary>
      <div className="continuous-grid">
        <label><span>Chuỗi section</span>
          <select aria-label="Chuỗi section" value={sequenceId} disabled={playing} onChange={event => setSequenceId(event.target.value as SequenceChoice)}>
            <option value="auto">Tự động theo các section có sẵn</option>
            {usableSequences.map(id => <option key={id} value={id}>{auditionSequences[id].label}</option>)}
          </select></label>
        <fieldset className="harmony-mode"><legend>Chế độ hòa âm</legend>
          <label><input type="radio" name="continuous-harmony" checked={harmony === "global"} disabled={playing} onChange={() => setHarmony("global")} /> Global Mode</label>
          <label><input type="radio" name="continuous-harmony" checked={harmony === "section"} disabled={playing} onChange={() => setHarmony("section")} /> Section Mode</label>
        </fieldset>
      </div>
      <div className="progression-presets" role="group" aria-label="Vòng hòa âm kiểm chứng">
        {auditionProgressions.map(item => <button key={item.id} type="button" className={text === item.text ? "chosen" : "subtle"} aria-pressed={text === item.text} disabled={playing}
          title={item.covers} onClick={() => onText(item.text)}>{item.id} · {item.text}</button>)}
      </div>
      {!shared && <label className="continuous-chords"><span>Vòng hòa âm</span>
        <input type="text" spellCheck={false} aria-label="Vòng hòa âm nghe liên tục" value={text} disabled={playing} onChange={event => onText(event.target.value)} /></label>}
      <p className="chord-help">{harmony === "global"
        ? "Một vòng hợp âm chạy xuyên các section, đi tiếp qua từng ô."
        : "Mỗi Main nhận cả vòng (lặp nếu số ô khác nhau); mỗi Fill nhận ô cuối của vòng. Có thể gõ hợp âm riêng cho từng bước."}</p>
      {harmony === "section" && <ol className="section-steps">
        {sequence.map((type, index) => <li key={`${index}-${type}`}><span>{index + 1}. {labels[type]}</span>
          <input type="text" spellCheck={false} aria-label={`Hợp âm riêng cho bước ${index + 1} ${labels[type]}`} placeholder="(theo quy tắc ở trên)" value={sectionTexts[index] ?? ""} disabled={playing}
            onChange={event => setSectionTexts(previous => ({ ...previous, [index]: event.target.value }))} /></li>)}
      </ol>}
    </details>
    {missing.length > 0 && <p className="error" role="status">Chưa gán section nguồn cho: {[...new Set(missing)].map(type => labels[type]).join(", ")}.</p>}
  </div>;
}
