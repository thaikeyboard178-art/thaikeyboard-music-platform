import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { book } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { Keyboard } from "./keyboard";
import { LessonHeading } from "./lesson-heading";
import { PianoAudio } from "./piano-audio";
import { useTempoMetronome } from "./tempo-metronome";
import "./tempo-lesson.css";

const page = book.chapters[0].lessons[0].pages[6];
const modes = ["Nghe phách đều", "Điều chỉnh tốc độ", "Thực hành năm nốt"];
const drills = {
  up: { label: "Đi lên", order: [0, 1, 2, 3, 4] },
  down: { label: "Đi xuống", order: [4, 3, 2, 1, 0] },
  both: { label: "Lên và xuống", order: [0, 1, 2, 3, 4, 3, 2, 1, 0] },
} as const;
const notes = [
  { name: "Đô", offset: 0 },
  { name: "Rê", offset: 2 },
  { name: "Mi", offset: 4 },
  { name: "Fa", offset: 5 },
  { name: "Sol", offset: 7 },
];

function BpmControl({
  bpm,
  onChange,
}: {
  bpm: number;
  onChange: (bpm: number) => void;
}) {
  return (
    <div className="tempo-bpm">
      <button
        type="button"
        aria-label="Giảm 5 BPM"
        disabled={bpm === 60}
        onClick={() => onChange(bpm - 5)}
      >
        −
      </button>
      <input
        aria-label="Tốc độ (BPM)"
        type="range"
        min={60}
        max={100}
        step={5}
        value={bpm}
        onChange={event => onChange(event.currentTarget.valueAsNumber)}
      />
      <button
        type="button"
        aria-label="Tăng 5 BPM"
        disabled={bpm === 100}
        onClick={() => onChange(bpm + 5)}
      >
        +
      </button>
      <span className="tempo-bpm-value">{bpm} BPM</span>
    </div>
  );
}

function BeatCount({ beat }: { beat: number | null }) {
  return (
    <ol className="tempo-count" aria-label="Đếm phách đều từ 1 đến 4">
      {[1, 2, 3, 4].map(number => (
        <li
          key={number}
          data-beat={number}
          aria-current={
            beat !== null && beat % 4 === number - 1 ? "step" : undefined
          }
        >
          {number}
        </li>
      ))}
    </ol>
  );
}

export function TempoLesson({
  active,
  volume,
  practiceOnly = false,
}: {
  active: boolean;
  volume: number;
  practiceOnly?: boolean;
}) {
  const [mode, setMode] = useState(practiceOnly ? 2 : 0);
  const [bpm, setBpm] = useState(60);
  const [hand, setHand] = useState<"right" | "left">("right");
  const [drill, setDrill] = useState<keyof typeof drills>("up");
  const [loop, setLoop] = useState(true);
  const [finished, setFinished] = useState(false);
  const [sample] = useState(() => new PianoAudio());
  const sampleRun = useRef<object | null>(null);
  const [sampleError, setSampleError] = useState(false);
  const practice = mode === 2;
  const firstNote = hand === "right" ? 60 : 48;
  const targets = drills[drill].order.map(index => ({
    ...notes[index],
    finger: hand === "right" ? index + 1 : 5 - index,
    midi: firstNote + notes[index].offset,
  }));
  const combined = drill === "both";
  const oneShot = combined && !loop;
  const slots = combined ? targets : [...targets, null, null, null];
  // The returning C in the guide is also the beginning of the next loop.
  const playback = combined && loop ? slots.slice(0, -1) : slots;

  useLayoutEffect(() => sample.setVolume(volume), [sample, volume]);
  useEffect(
    () => () => {
      sampleRun.current = null;
      sample.dispose();
    },
    [sample]
  );

  function prepareSample() {
    sampleRun.current = {};
    setSampleError(false);
    setFinished(false);
    return Promise.allSettled(
      notes.map(note => {
        const midi = firstNote + note.offset;
        // Release before decoding finishes: warm the existing sample cache
        // without playing a note before the metronome starts.
        const pending = sample.press(midi, () => {});
        sample.release(midi);
        return pending;
      })
    );
  }

  const clock = useTempoMetronome({
    active,
    bpm,
    volume,
    beats: practice && oneShot ? playback.length : undefined,
    onEnd: () => setFinished(true),
    onBeat: practice
      ? index => {
          const run = sampleRun.current;
          if (!run) return;
          sample.silence();
          const note = playback[index % playback.length];
          if (note) {
            void sample
              .press(note.midi, () => {})
              .then(result => {
                if (sampleRun.current === run && result === "playing")
                  setSampleError(false);
              })
              .catch(() => {
                if (sampleRun.current === run) setSampleError(true);
              });
          }
        }
      : undefined,
    onStop: () => {
      sampleRun.current = null;
      sample.silence();
    },
  });
  const step = clock.beat === null ? null : clock.beat % playback.length;
  const expected = step === null ? null : playback[step];
  const sharedBeat =
    combined && loop && clock.beat !== null && clock.beat > 0 && step === 0;

  function resetPractice() {
    clock.stop();
    setSampleError(false);
    setFinished(false);
  }

  function chooseMode(next: number) {
    if ((next === 2) !== practice) {
      resetPractice();
    }
    setMode(next);
  }

  const play = (
    <button
      className="tempo-play"
      type="button"
      onClick={() => {
        if (clock.playing) {
          clock.stop();
        } else {
          void clock.start(practice ? prepareSample : undefined);
        }
      }}
    >
      {clock.playing ? "Dừng" : practice ? "Bắt đầu" : "Phát"}
    </button>
  );

  return (
    <>
      {!practiceOnly && (
        <LessonHeading number={7} title={page.title} intro={page.text} />
      )}
      <section className="tempo-work">
        {!practiceOnly && (
          <div
            className="tempo-modes"
            role="tablist"
            aria-label="Hoạt động luyện nhịp"
          >
            {modes.map((label, index) => (
              <button
                key={label}
                id={`tempo-tab-${index}`}
                type="button"
                role="tab"
                aria-selected={mode === index}
                aria-controls="tempo-activity"
                tabIndex={mode === index ? 0 : -1}
                onClick={() => chooseMode(index)}
                onKeyDown={event => {
                  const next =
                    event.key === "ArrowRight"
                      ? (index + 1) % modes.length
                      : event.key === "ArrowLeft"
                        ? (index + modes.length - 1) % modes.length
                        : event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? modes.length - 1
                            : null;
                  if (next === null) return;
                  event.preventDefault();
                  chooseMode(next);
                  event.currentTarget.parentElement
                    ?.querySelectorAll("button")
                    [next]?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div
          id={practiceOnly ? undefined : "tempo-activity"}
          role={practiceOnly ? undefined : "tabpanel"}
          aria-labelledby={practiceOnly ? undefined : `tempo-tab-${mode}`}
        >
          {practice ? (
            <div className="tempo-practice">
              <div className="tempo-intro">
                <h2>Chơi năm nốt theo phách</h2>
                <p>
                  Mỗi tiếng phách, hãy chơi một nốt.{" "}
                  <strong>{hand === "right" ? "C4–G4" : "C3–G3"}</strong>
                </p>
                {combined && (
                  <label className="tempo-loop">
                    <input
                      type="checkbox"
                      checked={loop}
                      onChange={event => {
                        resetPractice();
                        setLoop(event.currentTarget.checked);
                      }}
                    />
                    Loop
                  </label>
                )}
              </div>
              <div className="tempo-practice-controls">
                <div className="tempo-options">
                  <div
                    className="tempo-hands"
                    role="group"
                    aria-label="Chọn tay luyện"
                  >
                    {(["right", "left"] as const).map(side => (
                      <button
                        key={side}
                        type="button"
                        aria-pressed={hand === side}
                        onClick={() => {
                          if (side === hand) return;
                          resetPractice();
                          setHand(side);
                        }}
                      >
                        {side === "right" ? "Tay phải" : "Tay trái"}
                      </button>
                    ))}
                  </div>
                  <label className="tempo-drill">
                    Bài tập
                    <select
                      value={drill}
                      onChange={event => {
                        resetPractice();
                        setDrill(
                          event.currentTarget.value as keyof typeof drills
                        );
                      }}
                    >
                      {Object.entries(drills).map(([value, { label }]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="tempo-transport">
                  {play}
                  <BpmControl bpm={bpm} onChange={setBpm} />
                </div>
              </div>
              <div className="tempo-sequence-row">
                <ol
                  className="tempo-sequence"
                  aria-label="Nốt, số ngón và phách nghỉ theo thứ tự"
                >
                  {slots.map((note, index) =>
                    note ? (
                      <li
                        key={index}
                        className="tempo-note"
                        data-midi={note.midi}
                        data-finger={note.finger}
                        aria-current={step === index ? "step" : undefined}
                      >
                        {combined && index === slots.length - 1
                          ? `(${note.name})`
                          : note.name}
                        <b aria-label={`Ngón ${note.finger}`}>{note.finger}</b>
                      </li>
                    ) : (
                      <li
                        key={index}
                        className="tempo-rest"
                        aria-current={step === index ? "step" : undefined}
                      >
                        Nghỉ
                      </li>
                    )
                  )}
                </ol>
                <BeatCount beat={clock.beat} />
              </div>
              <div className="tempo-keyboard">
                <Keyboard
                  key={hand}
                  group={0}
                  octave="discovery"
                  octaveStart={firstNote}
                  selected={expected ? [expected.midi] : []}
                  volume={volume}
                  enabled={active}
                />
              </div>
            </div>
          ) : (
            <div className="tempo-listening">
              <div className="tempo-intro">
                <h2>
                  {mode === 0 ? "Cảm nhận phách đều" : "Chậm trước, nhanh sau"}
                </h2>
                <p>
                  {mode === 0
                    ? "Hãy nghe và đếm đều theo từng tiếng phách: 1 – 2 – 3 – 4."
                    : "BPM cho biết số phách trong một phút. Hãy bắt đầu chậm và tăng tốc khi đã chơi đều."}
                </p>
              </div>
              <BeatCount beat={clock.beat} />
              <div className="tempo-transport">
                {play}
                {mode === 0 ? (
                  <span className="tempo-bpm-value">{bpm} BPM</span>
                ) : (
                  <BpmControl bpm={bpm} onChange={setBpm} />
                )}
              </div>
            </div>
          )}
          <p className="tempo-feedback" role="status">
            {clock.error ??
              (practice && sampleError
                ? "Chưa phát được mẫu Piano."
                : practice && finished
                  ? "Đã hết lượt luyện."
                  : practice && sharedBeat
                    ? "Đô kết vòng trước và mở vòng mới."
                    : "")}
          </p>
        </div>
      </section>
    </>
  );
}
