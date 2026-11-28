import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { PianoAudio } from "./piano-audio";

const names = [
  "Đô",
  "Đô♯",
  "Rê",
  "Rê♯",
  "Mi",
  "Fa",
  "Fa♯",
  "Sol",
  "Sol♯",
  "La",
  "La♯",
  "Si",
];
const black = [1, 3, 6, 8, 10];
function makeKeys(first: number, count: number) {
  let whites = 0;
  return Array.from({ length: count }, (_, index) => {
    const midi = first + index,
      tone = midi % 12;
    const isBlack = black.includes(tone),
      position = whites;
    if (!isBlack) whites++;
    return {
      midi,
      name: names[tone] + (Math.floor(midi / 12) - 1),
      black: isBlack,
      group: isBlack && midi !== 22 ? (tone < 4 ? 2 : 3) : 0,
      position,
    };
  });
}
export const keys = makeKeys(60, 24);
export const teachingKeys = makeKeys(48, 36);
export const fullKeys = makeKeys(21, 88);
export const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const repeatingKeys = makeKeys(48, 37);
export const PlayerKeyboardReleases = createContext<Set<() => void> | null>(
  null
);

export function Keyboard({
  group,
  labels = false,
  labeledNotes,
  selectable = false,
  silent = false,
  octave,
  octaveStart = 60,
  concealNoteNames = false,
  full = false,
  teaching = false,
  selected = [],
  onChoose,
  onPress,
  volume = 1,
  enabled = true,
}: {
  group: number;
  labels?: boolean;
  labeledNotes?: readonly number[];
  selectable?: boolean;
  silent?: boolean;
  octaveStart?: number;
  concealNoteNames?: boolean;
  octave?: "practice" | "repeat" | "discovery";
  full?: boolean;
  teaching?: boolean;
  selected?: number[];
  onChoose?: (note: number) => void;
  onPress?: (black: boolean, simultaneous: boolean) => void;
  volume?: number;
  enabled?: boolean;
}) {
  const [engine] = useState(() => new PianoAudio());
  const [active, setActive] = useState<number[]>([]);
  const [status, setStatus] = useState("");
  const requests = useRef(0);
  const held = useRef(new Set<number>());
  const releases = useContext(PlayerKeyboardReleases);
  const notes =
    octave === "discovery"
      ? makeKeys(octaveStart, 13)
      : octave === "repeat"
        ? repeatingKeys
        : octave === "practice"
          ? keys.slice(0, 12)
          : full
            ? fullKeys
            : teaching
              ? teachingKeys
              : keys;
  const whiteCount = notes.filter(key => !key.black).length;
  useLayoutEffect(() => {
    engine.setVolume(volume);
  }, [engine, volume]);
  const silence = useCallback(() => {
    requests.current++;
    engine.silence();
    held.current.clear();
    setActive(notes => (notes.length ? [] : notes));
    setStatus("");
  }, [engine]);
  useLayoutEffect(() => {
    if (silent) return;
    releases?.add(silence);
    return () => {
      releases?.delete(silence);
      requests.current++;
      engine.dispose();
    };
  }, [engine, releases, silence, silent]);
  useEffect(() => {
    if (silent) return;
    function visibility() {
      if (document.hidden) silence();
    }
    window.addEventListener("blur", silence);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", silence);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [silence, silent]);
  useLayoutEffect(() => {
    if (!enabled) silence();
  }, [enabled, silence]);
  function stop(note: number) {
    held.current.delete(note);
    engine.release(note);
    setActive(old => old.filter(n => n !== note));
  }
  function play(note: number, black: boolean) {
    if (!enabled) return;
    if (onPress && !held.current.has(note)) {
      held.current.add(note);
      onPress(black, held.current.size > 1);
    }
    const request = ++requests.current;
    onChoose?.(note);
    setActive(old => [...old.filter(n => n !== note), note]);
    void engine
      .press(note, () => setStatus("Đang tải mẫu Piano…"))
      .then(result => {
        if (requests.current === request)
          setStatus(
            result === "released"
              ? "Mẫu Piano đã sẵn sàng. Chạm lại để nghe."
              : ""
          );
      })
      .catch(() => {
        if (requests.current === request)
          setStatus(
            "Chưa phát được mẫu Piano. Hãy kiểm tra âm thanh và chạm lại."
          );
      });
  }
  return (
    <>
      <div
        className="pa-keys"
        aria-label={
          full
            ? "Bàn phím 88 phím từ A0 đến C8"
            : teaching || octave === "repeat"
              ? "Bàn phím minh họa ba quãng tám"
              : octave === "practice" || octave === "discovery"
                ? "Bàn phím một quãng tám"
                : "Bàn phím hai quãng tám"
        }
      >
        {notes.map((k, index) => {
          const props = {
            className:
              "pa-key " +
              (k.black ? "black " : "white ") +
              (group && k.group === group ? "marked " : "") +
              (selected.includes(k.midi) ? "chosen " : "") +
              (active.includes(k.midi) ? "down" : ""),
            style: {
              width: ((k.black ? 0.6 : 1) / whiteCount) * 100 + "%",
              left:
                ((k.position - (k.black ? 0.3 : 0)) / whiteCount) * 100 + "%",
            },
            key: k.midi,
          };
          const label = concealNoteNames
            ? ""
            : (octave === "repeat" || octave === "discovery") && !k.black
              ? k.name.replace(/\d+$/, "")
              : labeledNotes?.includes(k.midi)
                ? "C" + (Math.floor(k.midi / 12) - 1)
                : labels
                  ? k.name
                  : "";
          return silent ? (
            <span key={k.midi} className={props.className} style={props.style}>
              {label}
            </span>
          ) : (
            <button
              key={k.midi}
              className={props.className}
              style={props.style}
              aria-label={
                concealNoteNames
                  ? `Phím ${k.black ? "đen" : "trắng"} ${index + 1}`
                  : k.name
              }
              aria-pressed={
                selectable ||
                octave === "practice" ||
                (teaching && (k.black || selected.includes(k.midi)))
                  ? selected.includes(k.midi)
                  : undefined
              }
              onPointerDown={e => {
                if (e.button !== 0) return;
                if (onPress) e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                play(k.midi, k.black);
              }}
              onLostPointerCapture={() => stop(k.midi)}
              onPointerUp={() => stop(k.midi)}
              onPointerCancel={() => stop(k.midi)}
              onKeyDown={e => {
                if ([" ", "Enter"].includes(e.key)) {
                  e.preventDefault();
                  if (!e.repeat) play(k.midi, k.black);
                }
              }}
              onKeyUp={e => {
                if ([" ", "Enter"].includes(e.key)) stop(k.midi);
              }}
              onBlur={() => stop(k.midi)}
            >
              {label}
            </button>
          );
        })}
      </div>
      {status && <p role="status">{status}</p>}
    </>
  );
}
