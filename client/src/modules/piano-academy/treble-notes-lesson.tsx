import React, {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { PageRendererProps } from "./lesson-definition";
import { Keyboard, PlayerKeyboardReleases } from "./keyboard";
import { LessonHeading } from "./lesson-heading";
import { navigateLessonTabs } from "./lesson-tabs";
import { rotateGuideMedia } from "./lesson-screen";
import { PianoAudio } from "./piano-audio";
import { StaffNotation } from "./staff-notation";
import { MetronomeTransportContext } from "./tempo-metronome";
import "./treble-notes-lesson.css";

const notes = [
  {
    name: "Đô",
    pitch: "C4",
    midi: 60,
    step: -2,
    x: 82,
    place: "dòng kẻ phụ đầu tiên bên dưới khuông",
  },
  {
    name: "Rê",
    pitch: "D4",
    midi: 62,
    step: -1,
    x: 124,
    place: "khoảng ngay dưới dòng dưới cùng",
  },
  {
    name: "Mi",
    pitch: "E4",
    midi: 64,
    step: 0,
    x: 166,
    place: "dòng dưới cùng",
  },
  { name: "Fa", pitch: "F4", midi: 65, step: 1, x: 208, place: "khe thứ nhất" },
  {
    name: "Sol",
    pitch: "G4",
    midi: 67,
    step: 2,
    x: 250,
    place: "dòng thứ hai",
  },
  { name: "La", pitch: "A4", midi: 69, step: 3, x: 292, place: "khe thứ hai" },
  { name: "Si", pitch: "B4", midi: 71, step: 4, x: 334, place: "dòng thứ ba" },
] as const;
type NaturalNote = (typeof notes)[number];

const tabs = [
  { id: "explore", label: "Khám phá 7 nốt" },
  { id: "name", label: "Tìm tên nốt" },
  { id: "position", label: "Tìm vị trí nốt" },
] as const;

const questionOrder = {
  name: [0, 3, 6, 1, 4, 2, 5],
  position: [3, 0, 5, 2, 6, 4, 1],
} as const;
type PracticeMode = keyof typeof questionOrder;
type Round = { index: number; chosen: NaturalNote | null };
const freshRound: Round = { index: 0, chosen: null };
const explorationHelp = "Vì sao các nốt nằm xen kẽ trên dòng và khe?";
const label = (note: NaturalNote) => note.name + " · " + note.pitch;

function useStaffAudition(enabled: boolean, volume: number) {
  const [sample] = useState(() => new PianoAudio());
  const [status, setStatus] = useState("");
  const pending = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const releases = useContext(PlayerKeyboardReleases);

  const silence = useCallback(() => {
    pending.current++;
    clearTimeout(timer.current);
    sample.silence();
    setStatus("");
  }, [sample]);

  useLayoutEffect(() => sample.setVolume(volume), [sample, volume]);
  useLayoutEffect(() => {
    releases?.add(silence);
    return () => {
      releases?.delete(silence);
      pending.current++;
      clearTimeout(timer.current);
      sample.dispose();
    };
  }, [releases, sample, silence]);

  useLayoutEffect(() => {
    if (!enabled) silence();
  }, [enabled, silence]);

  useEffect(() => {
    function visibility() {
      if (document.hidden) silence();
    }
    window.addEventListener("blur", silence);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", silence);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [silence]);

  function play(midi: number) {
    if (!enabled) return;
    silence();
    const request = pending.current;
    void sample
      .press(midi, () => setStatus("Đang tải mẫu Piano…"))
      .then(result => {
        if (request !== pending.current) return;
        setStatus("");
        if (result === "playing")
          timer.current = setTimeout(() => sample.release(midi), 600);
      })
      .catch(() => {
        if (request === pending.current)
          setStatus("Chưa phát được mẫu Piano. Hãy chạm lại.");
      });
  }

  return { play, silence, status };
}

function Practice({
  mode,
  round,
  setRound,
  play,
  silence,
  onCompleted,
  explain,
}: {
  mode: PracticeMode;
  round: Round;
  setRound: (round: Round) => void;
  play: (midi: number) => void;
  silence: () => void;
  onCompleted: () => void;
  explain: (note: NaturalNote, button: HTMLButtonElement) => void;
}) {
  const askingName = mode === "name";
  const answer = notes[questionOrder[mode][round.index]];
  const correct = round.chosen === answer;
  const last = round.index === notes.length - 1;
  const prompt = useRef<HTMLHeadingElement>(null);

  function choose(note: NaturalNote) {
    if (correct) return;
    setRound({ ...round, chosen: note });
    if (note !== answer) return;
    play(note.midi);
    if (last) onCompleted();
  }

  function advance() {
    silence();
    setRound(last ? freshRound : { index: round.index + 1, chosen: null });
    prompt.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <StaffNotation
        clef
        notes={
          askingName
            ? [{ step: answer.step }]
            : correct
              ? [{ step: answer.step, x: answer.x, active: true }]
              : []
        }
        notationLabel={
          askingName
            ? "Khuông khóa Sol có một nốt"
            : "Chọn một vị trí trên khuông khóa Sol"
        }
        stepTargets={askingName ? undefined : notes}
        selectedStep={askingName ? null : round.chosen?.step}
        onSelectStep={
          askingName
            ? undefined
            : step => {
                const note = notes.find(item => item.step === step);
                if (note) choose(note);
              }
        }
      />
      <div className="treble-practice-controls">
        <h2 ref={prompt} tabIndex={-1}>
          Câu {round.index + 1}/{notes.length} ·{" "}
          {askingName
            ? "Nốt trên khuông tên gì?"
            : `Chọn vị trí nốt ${answer.name} (${answer.pitch}).`}
        </h2>
        {askingName && (
          <div className="staff-intro-actions treble-name-answers">
            {notes.map(note => (
              <button
                key={note.midi}
                type="button"
                aria-pressed={round.chosen === note}
                onClick={() => choose(note)}
              >
                {note.name}
              </button>
            ))}
          </div>
        )}
        {round.chosen && (
          <div className="staff-intro-actions treble-feedback-actions">
            <p
              className="staff-intro-feedback"
              role="status"
              data-correct={correct}
            >
              {correct
                ? last
                  ? "Đã trả lời đúng cả 7 câu."
                  : "Đúng rồi!"
                : "Chưa đúng. Bạn thử lại nhé."}
            </p>
            {correct ? (
              <button type="button" onClick={advance}>
                {last ? "Luyện lại" : "Câu tiếp theo"}
              </button>
            ) : (
              <button
                type="button"
                onClick={event => explain(answer, event.currentTarget)}
              >
                Vì sao?
              </button>
            )}
          </div>
        )}
      </div>
      {!askingName && correct && (
        <div
          className="treble-result-keyboard"
          role="img"
          aria-label={`Phím ${label(answer)} đang sáng`}
        >
          <Keyboard
            group={0}
            octave="practice"
            silent
            selected={[answer.midi]}
          />
        </div>
      )}
    </>
  );
}

export function TrebleNotesLesson({
  page,
  bookPageNumber = page.pageNumber,
  active,
  volume,
  progress,
  onPass,
}: PageRendererProps) {
  const id = useId();
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("explore");
  const [labels, setLabels] = useState(true);
  const [selected, setSelected] = useState<NaturalNote>();
  const [explored, setExplored] = useState<number[]>([]);
  const [rounds, setRounds] = useState({
    name: freshRound,
    position: freshRound,
  });
  const [passed, setPassed] = useState({ name: false, position: false });
  const [help, setHelp] = useState<{ note?: NaturalNote } | null>(null);
  const shown = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const metronome = useContext(MetronomeTransportContext);
  const releases = useContext(PlayerKeyboardReleases);
  const audition = useStaffAudition(active && !help, volume);

  const complete = progress.passedExercisePageIds.includes(page.id);
  useEffect(() => {
    if (
      active &&
      !complete &&
      explored.length === notes.length &&
      passed.name &&
      passed.position
    )
      onPass();
  }, [active, complete, explored.length, onPass, passed]);

  useLayoutEffect(() => {
    const dialog = shown.current;
    if (!dialog) return;
    if (help && active) {
      if (!dialog.open) dialog.showModal();
      close.current?.focus({ preventScroll: true });
    } else {
      if (dialog.open) dialog.close();
      if (active) opener.current?.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [active, help]);

  useEffect(() => {
    if (!help) return;
    if (!active) {
      setHelp(null);
      return;
    }
    const landscape = window.matchMedia?.(rotateGuideMedia);
    const dismiss = () => setHelp(null);
    const onRotate = () => {
      if (landscape?.matches) dismiss();
    };
    landscape?.addEventListener?.("change", onRotate);
    window.addEventListener("pagehide", dismiss);
    return () => {
      landscape?.removeEventListener?.("change", onRotate);
      window.removeEventListener("pagehide", dismiss);
    };
  }, [active, help]);

  function openHelp(button: HTMLButtonElement, note?: NaturalNote) {
    for (const release of releases ?? []) release();
    metronome?.stop();
    opener.current = button;
    setHelp({ note });
  }

  function selectNote(midi: number) {
    const note = notes.find(item => item.midi === midi);
    setSelected(note);
    if (note) {
      setExplored(previous =>
        previous.includes(midi) ? previous : [...previous, midi]
      );
    }
    audition.play(midi);
  }

  return (
    <section className="staff-intro treble-notes">
      <div className="staff-intro-heading">
        <LessonHeading
          number={bookPageNumber}
          title={page.title}
          intro={page.text}
        />
      </div>
      <div
        className="staff-intro-tabs"
        role="tablist"
        aria-label="Nội dung bảy nốt trên khóa Sol"
        onKeyDown={navigateLessonTabs}
      >
        {tabs.map(({ id: key, label }) => (
          <button
            key={key}
            id={`${id}-${key}`}
            role="tab"
            type="button"
            aria-selected={tab === key}
            tabIndex={tab === key ? 0 : -1}
            aria-controls={id + "-panel"}
            onClick={() => {
              if (tab !== key) audition.silence();
              setTab(key);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        id={id + "-panel"}
        role="tabpanel"
        aria-labelledby={`${id}-${tab}`}
        className="treble-notes-panel"
        data-activity={tab}
      >
        {tab === "explore" ? (
          <>
            <p className="treble-principle">
              Các nốt nhạc được viết lần lượt trên dòng kẻ và trong khe. Đi lên
              một vị trí trên khuông nhạc tương ứng với đi lên một bậc tên nốt.
            </p>
            <StaffNotation
              clef
              notationLabel="Bảy nốt tự nhiên trên khóa Sol"
              notes={notes.map((note, index) => ({
                ...note,
                active: selected === note,
                caption: labels ? label(note) : undefined,
                label: labels ? label(note) : `Nốt trên khuông ${index + 1}`,
                onSelect: () => selectNote(note.midi),
              }))}
            />
            <div className="treble-explore-keyboard">
              <Keyboard
                group={0}
                octave="practice"
                enabled={active && !help}
                onAudition={selectNote}
                selected={selected ? [selected.midi] : []}
              />
            </div>
            <div className="treble-explore-controls">
              <p role="status">
                {selected ? label(selected) + " · " : ""}Đã khám phá{" "}
                {complete ? notes.length : explored.length}/7 nốt
              </p>
              <div className="staff-intro-actions">
                <button
                  type="button"
                  aria-pressed={labels}
                  onClick={() => setLabels(value => !value)}
                >
                  Tên trên khuông
                </button>
                <button
                  className="treble-explanation-trigger"
                  type="button"
                  onClick={event => openHelp(event.currentTarget)}
                >
                  {explorationHelp}
                </button>
              </div>
            </div>
          </>
        ) : (
          <Practice
            key={tab}
            mode={tab}
            round={rounds[tab]}
            setRound={round =>
              setRounds(previous => ({ ...previous, [tab]: round }))
            }
            play={audition.play}
            silence={audition.silence}
            onCompleted={() =>
              setPassed(previous => ({ ...previous, [tab]: true }))
            }
            explain={(note, button) => openHelp(button, note)}
          />
        )}
      </div>
      {audition.status && (
        <p className="treble-audio-status" role="status">
          {audition.status}
        </p>
      )}
      {complete && (
        <p className="staff-intro-complete" role="status">
          Bạn đã hoàn thành trang này.
        </p>
      )}
      <dialog
        ref={shown}
        className="panel middle staff-intro-dialog"
        aria-labelledby={id + "-help"}
        onCancel={event => {
          event.preventDefault();
          setHelp(null);
        }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setHelp(null);
          }
        }}
      >
        <header>
          <h2 id={id + "-help"}>
            {help?.note ? label(help.note) + " trên khóa Sol" : explorationHelp}
          </h2>
          <div className="panel-actions">
            <button type="button" ref={close} onClick={() => setHelp(null)}>
              Đóng
            </button>
          </div>
        </header>
        {help && (
          <div className="panel-body">
            <p>
              {help.note
                ? `Nốt ${label(help.note)} nằm ở ${help.note.place}.`
                : "Khi đi lên hoặc xuống một bậc tên nốt, vị trí ký âm cũng dịch lên hoặc xuống một bậc: từ dòng sang khe, hoặc từ khe sang dòng."}
            </p>
            <StaffNotation
              clef
              notationLabel={
                help.note
                  ? `${label(help.note)} ở ${help.note.place}`
                  : "Đô C4, Rê D4 và Mi E4"
              }
              notes={
                help.note
                  ? [
                      {
                        step: help.note.step,
                        x: 195,
                        caption: label(help.note),
                      },
                    ]
                  : notes.slice(0, 3).map((note, index) => ({
                      step: note.step,
                      x: 115 + index * 86,
                      caption: label(note),
                    }))
              }
            />
          </div>
        )}
      </dialog>
    </section>
  );
}
