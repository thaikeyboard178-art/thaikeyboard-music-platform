import { useState } from "react";
import { auditionProgressions, auditionSequences, type AuditionSectionType, type AuditionSequenceId, type HarmonyChoice } from "./audition-scenarios";

export interface ContinuousRequest {
  readonly sequence: readonly AuditionSectionType[];
  readonly harmony: HarmonyChoice;
  readonly progressionText: string;
  readonly sectionTexts: Readonly<Record<number, string>>;
}

const labels: Readonly<Record<AuditionSectionType, string>> = { "main-a": "Main A", "main-b": "Main B", "fill-a": "Fill A", "fill-b": "Fill B" };

/**
 * R05 · Nghe liên tục. Plays several mapped sections one after another with the harmony laid over them, in Global or Section Mode.
 * Track solo, mute, volume and instrument stay in the mixer below: they apply to this playback too.
 */
export function ContinuousAudition({ mapped, ready, playing, onPlay, onStop, position }: {
  readonly mapped: readonly AuditionSectionType[];
  readonly ready: boolean;
  readonly playing: boolean;
  readonly onPlay: (request: ContinuousRequest) => void;
  readonly onStop: () => void;
  readonly position?: string;
}) {
  const [sequenceId, setSequenceId] = useState<AuditionSequenceId>("all");
  const [harmony, setHarmony] = useState<HarmonyChoice>("global");
  const [text, setText] = useState<string>(auditionProgressions[0].text);
  const [sectionTexts, setSectionTexts] = useState<Record<number, string>>({});
  const sequence: readonly AuditionSectionType[] = auditionSequences[sequenceId].steps;
  const missing = sequence.filter(type => !mapped.includes(type));
  const runnable = ready && !missing.length;
  const usableSequences = (Object.keys(auditionSequences) as AuditionSequenceId[]);
  return <section className="panel continuous-audition" aria-labelledby="continuous-heading" data-testid="continuous-audition">
    <header className="panel-heading"><div><h2 id="continuous-heading">Nghe liên tục</h2>
      <p>Phát nhiều section nối nhau trên một vòng hòa âm. Mixer bên dưới (solo, mute, volume, đổi âm sắc) áp dụng cho cả bản nghe này.</p></div></header>
    <div className="continuous-grid">
      <label><span>Chuỗi section</span>
        <select aria-label="Chuỗi section" value={sequenceId} disabled={playing} onChange={event => setSequenceId(event.target.value as AuditionSequenceId)}>
          {usableSequences.map(id => <option key={id} value={id}>{auditionSequences[id].label}</option>)}
        </select></label>
      <fieldset className="harmony-mode"><legend>Chế độ hòa âm</legend>
        <label><input type="radio" name="continuous-harmony" checked={harmony === "global"} disabled={playing} onChange={() => setHarmony("global")} /> Global Mode</label>
        <label><input type="radio" name="continuous-harmony" checked={harmony === "section"} disabled={playing} onChange={() => setHarmony("section")} /> Section Mode</label>
      </fieldset>
    </div>
    <div className="progression-presets" role="group" aria-label="Vòng hòa âm kiểm chứng">
      {auditionProgressions.map(item => <button key={item.id} type="button" className={text === item.text ? "chosen" : "subtle"} aria-pressed={text === item.text} disabled={playing}
        title={item.covers} onClick={() => setText(item.text)}>{item.id} · {item.text}</button>)}
    </div>
    <label className="continuous-chords"><span>{harmony === "global" ? "Vòng hòa âm chung" : "Vòng hòa âm mặc định cho từng section"}</span>
      <input type="text" spellCheck={false} aria-label="Vòng hòa âm nghe liên tục" value={text} disabled={playing} onChange={event => setText(event.target.value)} /></label>
    <p className="chord-help">{harmony === "global"
      ? "Một vòng chạy xuyên các section, đi tiếp qua từng ô."
      : "Mỗi Main nhận cả vòng (lặp nếu số ô khác nhau); mỗi Fill nhận ô cuối của vòng. Có thể gõ hợp âm riêng cho từng bước bên dưới."}</p>
    {harmony === "section" && <ol className="section-steps">
      {sequence.map((type, index) => <li key={`${index}-${type}`}><span>{index + 1}. {labels[type]}</span>
        <input type="text" spellCheck={false} aria-label={`Hợp âm riêng cho bước ${index + 1} ${labels[type]}`} placeholder="(theo quy tắc ở trên)" value={sectionTexts[index] ?? ""} disabled={playing}
          onChange={event => setSectionTexts(previous => ({ ...previous, [index]: event.target.value }))} /></li>)}
    </ol>}
    {missing.length > 0 && <p className="error" role="status">Chưa gán section nguồn cho: {[...new Set(missing)].map(type => labels[type]).join(", ")}.</p>}
    <div className="continuous-actions">
      <button type="button" className="primary" aria-label="Phát chuỗi section" disabled={!runnable || playing} onClick={() => onPlay({
        sequence, harmony, progressionText: text,
        sectionTexts: Object.fromEntries(Object.entries(sectionTexts).filter(([index, value]) => value.trim() && Number(index) < sequence.length).map(([index, value]) => [Number(index), value])),
      })}>▶ Phát chuỗi</button>
      <button type="button" className="stop" aria-label="Dừng nghe liên tục" disabled={!playing} onClick={onStop}>■ Dừng</button>
      <output data-testid="continuous-position">{position ?? ""}</output>
    </div>
  </section>;
}
