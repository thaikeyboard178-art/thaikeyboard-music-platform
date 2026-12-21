import React, { useEffect, useMemo, useRef, useState } from "react";
import { acousticPopMaster as acousticPop } from "../acoustic-pop-master";
import { compileArrangement, positionAt, type Arrangement } from "../arrangement";
import { demoMixer, demoProject, musicCases, type MusicCase } from "../demo-projects";
import { isMain, mixForTrack, PPQ, sectionTypes, styleSection, usesHarmony, type Harmony, type SectionInstance, type SectionType, type StudioSectionType, type StyleTrack, type TrackMix } from "../model";
import { ArrangerPlayer } from "../player";
import { progressionText, readProgressionText } from "../progression-text";
import { resolvePrototypeSoundPack } from "./sound-pack";

const barTicks = 4 * PPQ;
const positionTicks = PPQ; // the prototype style is 4/4: chord positions are quarter notes
const sectionLabels: Record<SectionType, string> = {
  intro: "Intro", "main-a": "Main A", "main-b": "Main B", fill: "Fill", "fill-a": "Fill A", "fill-b": "Fill B", outro: "Outro",
};
const phaseLabels = { stopped: "Dừng", loading: "Đang nạp bản thu…", playing: "Đang phát", paused: "Tạm dừng" };
type LoopMode = "off" | "song" | "region";

interface SectionDraft extends SectionInstance {
  text: string;
  repeat: boolean;
}

function demoDraft(key: MusicCase) {
  const { harmony: global } = demoProject(key, "global", false, acousticPop);
  const { harmony: local, sections } = demoProject(key, "section", false, acousticPop);
  if (global.mode !== "global" || local.mode !== "section") throw new Error("Bài thử không hợp lệ.");
  return {
    globalText: progressionText(global.progression, positionTicks),
    sections: sections.map(section => ({
      ...section, text: usesHarmony(acousticPop, section.type) ? progressionText(local.progressions[section.id], positionTicks) : "", repeat: false,
    })),
  };
}

function barsInScore(score: Arrangement) {
  let nextChange = 0;
  return Array.from({ length: score.durationTicks / score.barTicks }, (_, i) => {
    const start = i * score.barTicks;
    const { section, chord } = positionAt(score, start);
    const labels = chord ? [chord.symbol] : [];
    while (nextChange < score.chords.length && score.chords[nextChange].startTick < start + score.barTicks) {
      const change = score.chords[nextChange++];
      if (change.startTick > start) labels.push(change.chord.symbol);
    }
    return { start, section, labels };
  });
}

export function App() {
  const [preset, setPreset] = useState<MusicCase>("A");
  const [mode, setMode] = useState<Harmony["mode"]>("global");
  const [draft, setDraft] = useState(() => demoDraft("A"));
  const [nextSection, setNextSection] = useState<StudioSectionType>("main-a");
  const counter = useRef(1);
  const [tempo, setTempo] = useState(String(acousticPop.defaultTempoBpm));
  const [transpose, setTranspose] = useState("0");
  const [mix, setMix] = useState(() => demoMixer(acousticPop));
  const [loopMode, setLoopMode] = useState<LoopMode>("off");
  const [firstBar, setFirstBar] = useState(3);
  const [lastBar, setLastBar] = useState(11);
  const [snapshot, setSnapshot] = useState<ReturnType<ArrangerPlayer["snapshot"]>>({ phase: "stopped", tick: 0, error: "" });
  const [player] = useState(() => {
    const playback = new ArrangerPlayer(() => setSnapshot(playback.snapshot()), resolvePrototypeSoundPack);
    return playback;
  });
  const locked = snapshot.phase !== "stopped";
  const tempoBpm = Number(tempo);
  const validTempo = Number.isFinite(tempoBpm) && tempoBpm > 0;
  const hasHarmony = draft.sections.some(section => usesHarmony(acousticPop, section.type));

  const compilation = useMemo(() => {
    try {
      const base = demoProject(preset, mode, false, acousticPop);
      const harmony: Harmony = mode === "global" ? {
        mode, progression: hasHarmony ? readProgressionText(draft.globalText, barTicks, positionTicks) : { bars: 0, changes: [] },
      } : {
        mode,
        progressions: Object.fromEntries(draft.sections.flatMap((section, index) => {
          if (!usesHarmony(acousticPop, section.type)) return [];
          try {
            return [[section.id, { ...readProgressionText(section.text, barTicks, positionTicks), fit: section.repeat ? "repeat" : "exact" }]];
          } catch (error) {
            throw new Error(`${sectionLabels[section.type]} ${index + 1} · ${(error as Error).message}`);
          }
        })),
      };
      if (!transpose.trim()) throw new Error("Nhập số bán âm cần dịch giọng.");
      const sections = draft.sections.map(({ id, type, bars }) => ({ id, type, bars }));
      return { score: compileArrangement(acousticPop, { ...base, sections, harmony, transposeSemitones: Number(transpose) }), error: "" };
    } catch (error) {
      return { score: undefined, error: (error as Error).message };
    }
  }, [draft, hasHarmony, mode, preset, transpose]);
  const score = compilation.score;
  const bars = useMemo(() => score ? barsInScore(score) : [], [score]);
  const current = score ? positionAt(score, snapshot.tick) : undefined;
  const first = Math.min(bars.length || 1, firstBar);
  const last = Math.min(bars.length || 1, Math.max(first, lastBar));
  const loop = useMemo(() => score && loopMode !== "off" ? {
    startTick: loopMode === "song" ? 0 : (first - 1) * score.barTicks,
    endTick: loopMode === "song" ? score.durationTicks : last * score.barTicks,
  } : undefined, [score, loopMode, first, last]);

  useEffect(() => {
    player.setLoop(loop);
  }, [player, loop]);

  useEffect(() => {
    if (snapshot.phase !== "playing") return;
    const frame = setInterval(() => setSnapshot(player.snapshot()), 40);
    return () => clearInterval(frame);
  }, [player, snapshot.phase]);

  useEffect(() => {
    const visibility = () => { if (document.hidden) player.pause(); };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      player.dispose();
    };
  }, [player]);

  function replaceSections(sections: SectionDraft[]) {
    setDraft(previous => ({ ...previous, sections }));
    player.seek(0);
  }

  function changeSection(id: string, edit: Partial<SectionDraft>) {
    replaceSections(draft.sections.map(section => section.id === id ? { ...section, ...edit } : section));
  }

  function move(index: number, offset: number) {
    const sections = [...draft.sections];
    const [section] = sections.splice(index, 1);
    sections.splice(index + offset, 0, section);
    replaceSections(sections);
  }

  function uniqueId(type: SectionType) { return `${type}-${counter.current++}`; }

  function duplicate(index: number) {
    const sections = [...draft.sections];
    const section = sections[index];
    sections.splice(index + 1, 0, { ...section, id: uniqueId(section.type) });
    replaceSections(sections);
  }

  function changeMix(track: StyleTrack, edit: Partial<TrackMix>) {
    const updated = { ...mix, tracks: { ...mix.tracks, [track.id]: { ...mixForTrack(mix, track), ...edit } } };
    setMix(updated);
    player.setMix(updated);
  }

  return <main className="studio">
    <header className="studio-heading">
      <div><p className="style-name">THAIKEYBOARD</p><h1>Arranger Studio</h1></div>
      <span>{acousticPop.title} · 4/4</span>
    </header>

    <section className="transport" aria-label="Trình phát">
      <div className="readout">
        <div><small>Section</small><strong data-testid="now-section">{current ? sectionLabels[current.section.type] : "—"}</strong></div>
        <div><small>Ô nhịp</small><strong data-testid="now-bar">{current?.bar ?? "—"}</strong></div>
        <div><small>Vị trí</small><strong data-testid="now-beat">{current?.beat ?? "—"}</strong></div>
        <div><small>Hợp âm</small><strong data-testid="now-chord">{current?.chord?.symbol ?? "—"}</strong></div>
      </div>
      <div className="transport-row">
        <div className="play-buttons">
          <button className="primary" type="button" disabled={!score || !validTempo || snapshot.phase === "playing" || snapshot.phase === "loading"}
            onClick={() => { if (score) void player.play(score, tempoBpm, mix, loop); }}>Phát</button>
          <button type="button" disabled={snapshot.phase !== "playing"} onClick={() => player.pause()}>Tạm dừng</button>
          <button type="button" disabled={!locked && snapshot.tick === 0} onClick={() => player.stop()}>Dừng</button>
        </div>
        <div className="transport-fields">
          <label>Tempo (BPM)<input type="number" min="1" step="1" value={tempo} onChange={event => {
            const value = event.target.value;
            setTempo(value);
            player.setTempo(Number(value));
          }} /></label>
          <label>Dịch giọng (bán âm)<input disabled={locked} type="number" step="1" value={transpose} onChange={event => setTranspose(event.target.value)} /></label>
          <label>Lặp<select value={loopMode} onChange={event => setLoopMode(event.target.value as LoopMode)}>
            <option value="off">Tắt</option><option value="song">Toàn bài</option><option value="region">Theo ô</option>
          </select></label>
          {loopMode === "region" && <div className="loop-range">
            <label>Từ ô<input type="number" min="1" max={bars.length || 1} step="1" value={first} onChange={event => setFirstBar(Math.max(1, Math.floor(Number(event.target.value))))} /></label>
            <label>Đến ô<input type="number" min={first} max={bars.length || 1} step="1" value={last} onChange={event => setLastBar(Math.max(first, Math.floor(Number(event.target.value))))} /></label>
          </div>}
        </div>
      </div>
      <label className="seek">Vị trí<input type="range" min="0" max={score?.durationTicks ?? 0} step={PPQ / 4} disabled={!score}
        value={Math.min(snapshot.tick, score?.durationTicks ?? 0)} onChange={event => player.seek(Number(event.target.value))} /></label>
      <p role="status" className="player-status">{snapshot.error || phaseLabels[snapshot.phase]}{locked && snapshot.phase !== "loading" ? " · Bấm Dừng để sửa hòa âm hoặc cấu trúc." : ""}</p>
    </section>

    {bars.length > 0 && <section className="bars panel" aria-label="Ô nhịp trong bài">
      <h2>Ô nhịp</h2>
      <div className="bar-list">{bars.map((bar, i) =>
        <button key={bar.start} type="button" aria-label={sectionLabels[bar.section.type]} aria-current={i + 1 === current?.bar ? "true" : undefined}
          onClick={() => player.seek(bar.start)}><span>{i + 1}</span><b>{bar.labels.join(" · ") || "—"}</b></button>
      )}</div>
    </section>}

    <div className="editors">
      <section className="panel harmony" aria-labelledby="harmony-title">
        <h2 id="harmony-title">Hòa âm</h2>
        <div className="harmony-controls">
          <label>Bài thử<select value={preset} disabled={locked} onChange={event => {
            const key = event.target.value as MusicCase;
            setPreset(key);
            setDraft(demoDraft(key));
            player.seek(0);
          }}>{Object.entries(musicCases).map(([key, item]) => <option value={key} key={key}>{key} · {item.title}</option>)}</select></label>
          <fieldset disabled={locked}><legend>Cách nhập hòa âm</legend>
            <label><input type="radio" name="harmony-mode" checked={mode === "global"} onChange={() => setMode("global")} /> Global</label>
            <label><input type="radio" name="harmony-mode" checked={mode === "section"} onChange={() => setMode("section")} /> Section</label>
          </fieldset>
        </div>
        {hasHarmony && <p className="input-help">Dùng <code>|</code> để ngăn ô. Dùng dấu phẩy cho nhiều hợp âm, ví dụ <code>C | Dm7, G7@3</code>.</p>}
        {hasHarmony && (mode === "global" ? <label>Vòng hòa âm chung<textarea rows={3} spellCheck={false} disabled={locked} value={draft.globalText}
          onChange={event => setDraft(previous => ({ ...previous, globalText: event.target.value }))} /></label>
          : <p className="input-help">Nhập hòa âm dưới từng section. Bật lặp nếu vòng ngắn hơn section.</p>)}
        {(compilation.error || !validTempo) && <p className="error" role="alert">{compilation.error || "Tempo phải lớn hơn 0."}</p>}
      </section>

      <section className="panel structure" aria-labelledby="structure-title">
        <div className="panel-heading"><h2 id="structure-title">Cấu trúc bài</h2>
          <div className="add-section"><select aria-label="Loại section mới" disabled={locked} value={nextSection} onChange={event => setNextSection(event.target.value as StudioSectionType)}>
            {sectionTypes.map(type => <option key={type} value={type}>{sectionLabels[type]}</option>)}
          </select><button type="button" disabled={locked} onClick={() => replaceSections([...draft.sections, { id: uniqueId(nextSection), type: nextSection, text: "C", repeat: true }])}>Thêm</button></div>
        </div>
        <ol className="sections">{draft.sections.map((section, index) => {
          const label = sectionLabels[section.type];
          const span = score?.sections[index];
          return <li className="section-item" key={section.id} data-section-id={section.id}>
            <div className="section-row">
              <div className="section-name"><strong>{label}</strong>{span && <small>Ô {span.startTick / barTicks + 1}–{span.endTick / barTicks}</small>}</div>
              {isMain(section.type) ? <label className="main-bars"><span>Ô</span><input type="number" min="1" step="1" disabled={locked} aria-label={`Số ô ${label} ${index + 1}`}
                value={Number.isNaN(section.bars) ? "" : section.bars ?? styleSection(acousticPop, section.type)!.patternBars}
                onChange={event => changeSection(section.id, { bars: event.target.valueAsNumber })} /></label>
                : <span className="fixed-bars">{section.type === "intro" ? "Trống · 1 ô" : "1 ô"}</span>}
              <div className="section-actions">
                <button type="button" style={{ minWidth: 32, minHeight: 32 }} disabled={locked || index === 0} aria-label={`Đưa ${label} ${index + 1} lên`} onClick={() => move(index, -1)}><span aria-hidden="true">↑</span></button>
                <button type="button" style={{ minWidth: 32, minHeight: 32 }} disabled={locked || index === draft.sections.length - 1} aria-label={`Đưa ${label} ${index + 1} xuống`} onClick={() => move(index, 1)}><span aria-hidden="true">↓</span></button>
                <button type="button" disabled={locked} aria-label={`Nhân bản ${label} ${index + 1}`} onClick={() => duplicate(index)}>Nhân bản</button>
                <button type="button" disabled={locked} aria-label={`Xóa ${label} ${index + 1}`} onClick={() => replaceSections(draft.sections.filter(s => s.id !== section.id))}>Xóa</button>
              </div>
            </div>
            {mode === "section" && usesHarmony(acousticPop, section.type) && <div className="section-harmony">
              <label>Hòa âm<textarea aria-label={`Hòa âm ${label} ${index + 1}`} rows={2} spellCheck={false} disabled={locked} value={section.text}
                onChange={event => changeSection(section.id, { text: event.target.value })} /></label>
              <label className="repeat"><input type="checkbox" disabled={locked} checked={section.repeat} onChange={event => changeSection(section.id, { repeat: event.target.checked })} /> Lặp trong section</label>
            </div>}
          </li>;
        })}</ol>
      </section>
    </div>

    <section className="panel" aria-labelledby="mixer-title">
      <h2 id="mixer-title">Mixer</h2>
      <div className="mixer">{acousticPop.tracks.map(track => {
        const settings = mixForTrack(mix, track);
        const label = track.label ?? track.id;
        return <fieldset className="track" key={track.id}><legend>{label}</legend>
          <label>Âm lượng <output>{settings.gainDb} dB</output><input type="range" min="-36" max="6" step="1" aria-label={`Âm lượng ${label}`}
            value={settings.gainDb} onChange={event => changeMix(track, { gainDb: Number(event.target.value) })} /></label>
          <label>Pan <output>{Math.round(settings.pan * 100)}</output><input type="range" min="-1" max="1" step="0.01" aria-label={`Pan ${label}`}
            value={settings.pan} onChange={event => changeMix(track, { pan: Number(event.target.value) })} /></label>
          <div className="mix-toggles"><button type="button" aria-label={`Mute ${label}`} aria-pressed={settings.mute} onClick={() => changeMix(track, { mute: !settings.mute })}>Mute</button>
            <button type="button" aria-label={`Solo ${label}`} aria-pressed={settings.solo} onClick={() => changeMix(track, { solo: !settings.solo })}>Solo</button></div>
        </fieldset>;
      })}</div>
    </section>

    <footer className="credits">Bản thu <a href="https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html">Finger Bass YR</a>
      {" của Andrea Biasior ("}<a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>{"), "}
      <a href="https://freepats.zenvoid.org/Percussion/acoustic-drum-kit.html">MuldjordKit</a>{" của Lars Muldjord, bản FreePats đã cắt đầu và đuôi ("}
      <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>{"), và "}
      <a href="https://github.com/Tonejs/audio/tree/master/salamander">Salamander Grand Piano</a>{" của Alexander Holm ("}
      <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>{")."}</footer>
  </main>;
}
