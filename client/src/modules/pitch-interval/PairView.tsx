import React, { useLayoutEffect, useRef } from "react";
import { Renderer, Stave, StaveNote, Formatter, Accidental } from "vexflow";
import { ChordPiano } from "../chord-recognition/components/ChordPiano";
import type { ChordPitch } from "../chord-recognition/types";
export function PairView({
  first,
  second,
  display,
  clef,
}: {
  first: ChordPitch;
  second: ChordPitch;
  display: string;
  clef: "treble" | "bass";
}) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!host.current) return;
    const root = host.current;
    root.replaceChildren();
    const base = clef === "treble" ? 30 : 18;
    const offsets = [first, second].map(
      p => (base - (p.octave * 7 + "CDEFGAB".indexOf(p.letter))) * 5
    );
    const y = Math.max(22, -Math.min(...offsets) - 30),
      height = Math.max(y + 128, y + 120 + Math.max(...offsets));
    const renderer = new Renderer(root, Renderer.Backends.SVG);
    renderer.resize(320, height);
    const ctx = renderer.getContext(),
      stave = new Stave(8, y, 300).addClef(clef).setContext(ctx);
    stave.draw();
    const notes = [first, second].map((p, i) => {
      const n = new StaveNote({
        keys: [p.letter.toLowerCase() + "/" + p.octave],
        clef,
        duration: "q",
        autoStem: true,
      });
      if (p.accidental)
        n.addModifier(
          new Accidental(
            p.accidental > 0
              ? "#".repeat(p.accidental)
              : "b".repeat(-p.accidental)
          ),
          0
        );
      else if (
        i &&
        first.letter === p.letter &&
        first.octave === p.octave &&
        first.accidental
      )
        n.addModifier(new Accidental("n"), 0);
      return n;
    });
    Formatter.FormatAndDraw(ctx, stave, notes);
    root.querySelector("svg")?.setAttribute("viewBox", `0 0 320 ${height}`);
  }, [first, second, display, clef]);
  return (
    <>
      {display !== "piano" && (
        <div
          className="interval-staff"
          role="img"
          aria-label="Hai nốt theo thứ tự A rồi B"
          ref={host}
        />
      )}
      {display !== "staff" && (
        <div className="interval-keys">
          <p>A = xanh · B = cam · A và B trùng phím = hai màu</p>
          <ChordPiano left={[first]} right={[second]} showLabels={false} />
        </div>
      )}
    </>
  );
}
