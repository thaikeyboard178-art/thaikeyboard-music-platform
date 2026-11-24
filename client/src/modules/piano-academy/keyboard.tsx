import React, { useEffect, useRef, useState } from "react";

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
export const fullKeys = makeKeys(21, 88);
export const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export function Keyboard({
  group,
  labels = false,
  silent = false,
  full = false,
  volume = 1,
}: {
  group: number;
  labels?: boolean;
  silent?: boolean;
  full?: boolean;
  volume?: number;
}) {
  const context = useRef<AudioContext | null>(null);
  const master = useRef<GainNode | null>(null);
  const whiteCount = full ? 52 : 14;
  useEffect(() => {
    if (master.current && context.current)
      master.current.gain.setTargetAtTime(
        volume,
        context.current.currentTime,
        0.015
      );
  }, [volume]);
  const voices = useRef(new Map<number, OscillatorNode>());
  const [active, setActive] = useState<number[]>([]);
  const [error, setError] = useState(false);
  useEffect(
    () => () => {
      const ctx = context.current;
      context.current = null;
      master.current = null;
      voices.current.clear();
      if (ctx) void ctx.close().catch(() => {});
    },
    []
  );
  function stop(note: number) {
    const voice = voices.current.get(note);
    if (voice) {
      voice.stop();
      voices.current.delete(note);
    }
    setActive(old => old.filter(n => n !== note));
  }
  function play(note: number) {
    if (voices.current.has(note)) return;
    try {
      const ctx = (context.current ??= new AudioContext());
      void ctx.resume().catch(() => setError(true));
      const osc = ctx.createOscillator(),
        gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = frequency(note);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.23, ctx.currentTime + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.2);
      if (full && !master.current) {
        master.current = ctx.createGain();
        master.current.gain.value = volume;
        master.current.connect(ctx.destination);
      }
      osc.connect(gain).connect(master.current ?? ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start();
      voices.current.set(note, osc);
      setActive(old => [...old, note]);
    } catch {
      setError(true);
    }
  }
  return (
    <>
      <div
        className="pa-keys"
        aria-label={
          full ? "Bàn phím 88 phím từ A0 đến C8" : "Bàn phím hai quãng tám"
        }
      >
        {(full ? fullKeys : keys).map(k => {
          const props = {
            className:
              "pa-key " +
              (k.black ? "black " : "white ") +
              (group && k.group === group ? "marked " : "") +
              (active.includes(k.midi) ? "down" : ""),
            style: {
              width: full
                ? ((k.black ? 0.6 : 1) / whiteCount) * 100 + "%"
                : undefined,
              left:
                ((k.position - (k.black ? 0.3 : 0)) / whiteCount) * 100 + "%",
            },
            key: k.midi,
          };
          const label = labels ? k.name : "";
          return silent ? (
            <span key={k.midi} className={props.className} style={props.style}>
              {label}
            </span>
          ) : (
            <button
              key={k.midi}
              className={props.className}
              style={props.style}
              aria-label={k.name}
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
      {error && <p role="alert">Trình duyệt chưa phát được âm thanh.</p>}
    </>
  );
}
