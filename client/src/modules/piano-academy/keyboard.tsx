import React, { useEffect, useRef, useState } from "react";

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
const discoveryKeys = keys.filter(key => !key.black && key.midi < 72);

export function Keyboard({
  group,
  labels = false,
  silent = false,
  discovery = false,
  octave,
  full = false,
  teaching = false,
  selected = [],
  onChoose,
  volume = 1,
  enabled = true,
}: {
  group: number;
  labels?: boolean;
  silent?: boolean;
  discovery?: boolean;
  octave?: "practice" | "repeat";
  full?: boolean;
  teaching?: boolean;
  selected?: number[];
  onChoose?: (note: number) => void;
  volume?: number;
  enabled?: boolean;
}) {
  const [engine] = useState(() => new PianoAudio());
  const [active, setActive] = useState<number[]>([]);
  const [status, setStatus] = useState("");
  const requests = useRef(0);
  const notes = discovery ? discoveryKeys : octave ? keys.slice(0, octave === "repeat" ? 13 : 12) : full ? fullKeys : teaching ? teachingKeys : keys;
  const whiteCount = notes.filter(key => !key.black).length;
  useEffect(() => {
    engine.setVolume(volume);
  }, [engine, volume]);
  useEffect(() => {
    function silence() {
      engine.silence();
      setActive([]);
    }
    function visibility() {
      if (document.hidden) silence();
    }
    window.addEventListener("blur", silence);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", silence);
      document.removeEventListener("visibilitychange", visibility);
      requests.current++;
      engine.dispose();
    };
  }, [engine]);
  useEffect(() => {
    if (!enabled) {
      requests.current++;
      engine.silence();
      setActive([]);
      setStatus("");
    }
  }, [engine, enabled]);
  function stop(note: number) {
    engine.release(note);
    setActive(old => old.filter(n => n !== note));
  }
  function play(note: number) {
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
            : teaching
              ? "Bàn phím minh họa ba quãng tám"
              : discovery ? "Khám phá bảy phím trắng" : "Bàn phím hai quãng tám"
        }
      >
        {notes.map(k => {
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
          const label = discovery || (octave === "repeat" && !k.black) ? k.name.replace(/\d+$/, "") : labels ? k.name : "";
          return silent ? (
            <span key={k.midi} className={props.className} style={props.style}>
              {label}
            </span>
          ) : (
            <button
              key={k.midi}
              className={props.className}
              style={props.style}
              aria-label={discovery ? "Nghe " + k.name : k.name}
              aria-pressed={
                (discovery || octave === "practice" || (teaching && (k.black || selected.includes(k.midi))))
                  ? selected.includes(k.midi)
                  : undefined
              }
              onPointerDown={e => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                play(k.midi);
              }}
              onLostPointerCapture={() => stop(k.midi)}
              onPointerUp={() => stop(k.midi)}
              onPointerCancel={() => stop(k.midi)}
              onKeyDown={e => {
                if ([" ", "Enter"].includes(e.key)) {
                  e.preventDefault();
                  if (!e.repeat) play(k.midi);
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
