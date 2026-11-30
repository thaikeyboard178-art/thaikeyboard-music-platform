import React, { useLayoutEffect, useRef, useState } from "react";
import { staffSpace, TREBLE_PATH } from "./staff-notation";
import {
  bassClef,
  brace,
  halfHead,
  quarterHead,
  timeFour,
  timeTwo,
} from "./reading-glyphs";
import {
  readingPitches,
  type NoteBeats,
  type ReadingNote,
} from "./piano-reading-scores";

const hollowBackground = halfHead.split("ZM")[0] + "Z";
const lines = [0, 2, 4, 6, 8];

function NoteHead({
  beats,
  space,
  stemDown = false,
}: {
  beats: NoteBeats;
  space: number;
  stemDown?: boolean;
}) {
  const stemX = (stemDown ? -1 : 1) * space * (8.5 / 16);
  const stemDirection = stemDown ? 1 : -1;
  const scale = space / 250;
  const transform = `scale(${scale} ${-scale}) translate(-147.5 0)`;
  return (
    <g data-note-value={beats === 1 ? "quarter" : "half"}>
      <line
        className="reading-stem"
        x1={stemX}
        x2={stemX}
        y1={(stemDirection * space) / 8}
        y2={stemDirection * space * (51 / 16)}
      />
      {beats === 2 && (
        <path
          className="reading-note-paper"
          d={hollowBackground}
          transform={transform}
        />
      )}
      <path
        className="reading-note-head"
        d={beats === 1 ? quarterHead : halfHead}
        transform={transform}
      />
    </g>
  );
}

export function ReadingNoteSymbol({ beats }: { beats: NoteBeats }) {
  return (
    <svg
      className="figure reading-symbol"
      aria-hidden="true"
      width="29"
      height="59"
      viewBox="0 0 29 63"
    >
      <g transform="translate(13 54)">
        <NoteHead beats={beats} space={staffSpace} />
      </g>
    </svg>
  );
}

function Glyph({
  x,
  y,
  path,
  size,
  center = 0,
  marker,
}: {
  x: number;
  y: number;
  path: string;
  size: number;
  center?: number;
  marker?: "treble" | "bass";
}) {
  return (
    <path
      d={path}
      data-staff-clef={marker}
      transform={`translate(${x} ${y}) scale(${size} ${-size}) translate(${-center} 0)`}
    />
  );
}

export function ReadingSystem({
  notes,
  selected,
  playing,
  showFingering,
  onChoose,
}: {
  notes: readonly ReadingNote[];
  selected: ReadingNote | null;
  playing: ReadingNote | null;
  showFingering: boolean;
  onChoose: (note: ReadingNote) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(700);
  useLayoutEffect(() => {
    const element = container.current;
    if (!element) return;
    function measure() {
      const next = element?.clientWidth;
      if (next) setWidth(next);
    }
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Keep staff spaces and noteheads readable in the supported landscape widths.
  const space = Math.min(staffSpace, Math.max(12, 12 + (width - 720) / 75));
  const scale = space / 250;
  const height = Math.ceil(14.55 * space);
  const upper = 6 * space;
  const lower = 12.9 * space;
  const lineStart = 1.45 * space;
  const start = lineStart + 5.2 * space;
  const end = width - space;
  const y = (step: number, baseline: number) => baseline - (step * space) / 2;
  const noteY = (note: ReadingNote) =>
    y(
      note.pitch === "C4" && note.staff === "bass"
        ? 10
        : readingPitches[note.pitch].step,
      note.staff === "bass" ? lower : upper
    );

  const bars = Array.from({ length: 8 }, () => [] as ReadingNote[]);
  for (const note of notes) bars[note.bar].push(note);
  const weights = bars.map(bar => (bar.length === 2 ? 1.45 : 1));
  const unit =
    Math.max(0, end - start) / weights.reduce((sum, weight) => sum + weight, 0);
  let edge = start;
  const measures = bars.map((bar, index) => {
    const left = edge;
    const barWidth = weights[index] * unit;
    edge += barWidth;
    const spacing = barWidth / bar.length;
    return {
      left,
      right: edge,
      notes: bar.map((note, index) => ({
        note,
        x: left + spacing * (index + 0.5),
        hitWidth: Math.max(1, Math.min(44, spacing - 3)),
      })),
    };
  });
  const positioned = measures.flatMap(measure => measure.notes);
  const currentMeasure = playing && measures[playing.bar];
  const highlightTop = playing?.staff === "bass" ? y(11.4, lower) : 0;
  const highlightBottom = playing?.staff === "bass" ? height : y(-3, upper);

  return (
    <div
      ref={container}
      className="reading-system"
      data-system="1"
      role="group"
      aria-label="Ô nhịp 1 đến 8, khóa Sol và khóa Fa"
    >
      <svg
        className="figure reading-staves"
        aria-hidden="true"
        width="100%"
        style={{ height }}
        viewBox={`0 0 ${width} ${height}`}
        data-staff-space={space}
      >
        {currentMeasure && (
          <rect
            className="reading-playing-bar"
            data-playing-bar={playing.bar + 1}
            data-playing-staff={playing.staff}
            data-playing-hand={playing.hand}
            x={currentMeasure.left}
            y={highlightTop}
            width={currentMeasure.right - currentMeasure.left}
            height={highlightBottom - highlightTop}
          />
        )}
        {(["treble", "bass"] as const).map(staff => {
          const bass = staff === "bass";
          const baseline = bass ? lower : upper;
          return (
            <g key={staff} data-clef={staff}>
              {lines.map(step => (
                <line
                  className="reading-staff-line"
                  key={step}
                  x1={lineStart}
                  x2={end}
                  y1={y(step, baseline)}
                  y2={y(step, baseline)}
                />
              ))}
              <Glyph
                marker={staff}
                x={lineStart + space * 0.33}
                y={y(bass ? 6 : 2, baseline)}
                path={bass ? bassClef : TREBLE_PATH}
                size={scale}
              />
              <g data-meter="2/4">
                <Glyph
                  x={lineStart + 4.05 * space}
                  y={y(6, baseline)}
                  path={timeTwo}
                  center={225}
                  size={scale}
                />
                <Glyph
                  x={lineStart + 4.05 * space}
                  y={y(2, baseline)}
                  path={timeFour}
                  center={235}
                  size={scale}
                />
              </g>
              {positioned
                .filter(({ note }) => note.staff === staff)
                .map(({ note, x }) => (
                  <g key={note.id} transform={`translate(${x} 0)`}>
                    <g
                      className="reading-engraved-note"
                      transform={`translate(0 ${noteY(note)})`}
                      data-score-note={note.id}
                      data-pitch={note.pitch}
                      data-beats={note.beats}
                      data-hand={note.hand}
                      data-selected={selected?.id === note.id}
                      data-playing={playing?.id === note.id}
                    >
                      {note.pitch === "C4" && (
                        <line
                          className="reading-ledger"
                          data-ledger="C4"
                          x1={-space}
                          x2={space}
                          y1={0}
                          y2={0}
                        />
                      )}
                      <NoteHead
                        beats={note.beats}
                        space={space}
                        stemDown={bass}
                      />
                    </g>
                    {showFingering && (
                      <text
                        className="reading-finger"
                        y={bass ? lower + 1.25 * space : y(8, upper) - 3.5}
                      >
                        {readingPitches[note.pitch].finger}
                      </text>
                    )}
                  </g>
                ))}
            </g>
          );
        })}
        <Glyph
          x={space * 0.32}
          y={lower}
          path={brace}
          size={(lower - y(8, upper) + space * 0.25) / 997}
        />
        <line
          className="reading-barline"
          x1={lineStart}
          x2={lineStart}
          y1={y(8, upper)}
          y2={lower}
        />
        {measures.map((measure, index) => {
          const final = index === measures.length - 1;
          const x = final ? end : measure.right;
          return (
            <React.Fragment key={index}>
              <line
                className={final ? "reading-final-barline" : "reading-barline"}
                data-bar={index + 1}
                x1={x}
                x2={x}
                y1={y(8, upper)}
                y2={lower}
              />
              {final && (
                <line
                  className="reading-barline"
                  x1={x - 5}
                  x2={x - 5}
                  y1={y(8, upper)}
                  y2={lower}
                />
              )}
            </React.Fragment>
          );
        })}
      </svg>
      {positioned.map(({ note, x, hitWidth }) => (
        <button
          key={note.id}
          type="button"
          className="reading-note-hit"
          style={{ left: x, top: noteY(note), width: hitWidth }}
          aria-label={`Ô ${note.bar + 1}, nốt ${note.offset + 1}: ${note.pitch}, ${note.beats} phách`}
          aria-description={
            showFingering
              ? `Tay ${note.hand === "left" ? "trái" : "phải"}, ngón ${readingPitches[note.pitch].finger}`
              : undefined
          }
          aria-pressed={selected?.id === note.id}
          onClick={() => onChoose(note)}
        />
      ))}
    </div>
  );
}
