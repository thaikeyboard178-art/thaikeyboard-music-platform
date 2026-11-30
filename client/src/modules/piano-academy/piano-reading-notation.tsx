import React from "react";
import { staffSpace, staffY, TREBLE_PATH } from "./staff-notation";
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
  type ReadingHand,
} from "./piano-reading-scores";

const scale = staffSpace / 250;
const headTransform = `scale(${scale} ${-scale}) translate(-147.5 0)`;
const hollowBackground = halfHead.split("ZM")[0] + "Z";
const scoreHeight = 191;
const firstBar = 17;
const barWidth = (98 - firstBar) / 4;
const notePosition = (note: ReadingNote) =>
  firstBar +
  barWidth *
    ((note.bar % 4) +
      (note.beats === 2 ? 0.5 : note.offset === 0 ? 0.26 : 0.72));
const percent = (number: number) => `${number}%`;
const lines = [0, 2, 4, 6, 8];

function NoteHead({
  beats,
  stemDown = false,
}: {
  beats: NoteBeats;
  stemDown?: boolean;
}) {
  const stemX = stemDown ? -8.5 : 8.5;
  return (
    <g data-note-value={beats === 1 ? "quarter" : "half"}>
      <line
        className="reading-stem"
        x1={stemX}
        x2={stemX}
        y1={stemDown ? 2 : -2}
        y2={stemDown ? 51 : -51}
      />
      {beats === 2 && (
        <path
          className="reading-note-paper"
          d={hollowBackground}
          transform={headTransform}
        />
      )}
      <path
        className="reading-note-head"
        d={beats === 1 ? quarterHead : halfHead}
        transform={headTransform}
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
        <NoteHead beats={beats} />
      </g>
    </svg>
  );
}

function Glyph({
  x,
  y,
  path,
  size = scale,
  center = 0,
}: {
  x: string | number;
  y: number;
  path: string;
  size?: number;
  center?: number;
}) {
  return (
    <svg x={x} width="1" height={scoreHeight} overflow="visible">
      <path
        d={path}
        transform={`translate(0 ${y}) scale(${size} ${-size}) translate(${-center} 0)`}
      />
    </svg>
  );
}

export function ReadingSystem({
  system,
  current,
  notes,
  selected,
  playing,
  showFingering,
  onChoose,
  hand = "right",
}: {
  system: 0 | 1;
  current: boolean;
  notes: readonly ReadingNote[];
  selected: ReadingNote | null;
  playing: ReadingNote | null;
  showFingering: boolean;
  onChoose: (note: ReadingNote) => void;
  hand?: ReadingHand;
}) {
  const left = hand === "left";
  const upper = left ? 87 : 92;
  const lower = left ? 178 : 184;
  const fingeringBaseline = left ? 190 : staffY(8, upper) - 7;
  const noteY = (item: ReadingNote) =>
    staffY(
      left && item.pitch === "C4" ? 10 : readingPitches[item.pitch].step,
      left ? lower : upper
    );
  const start = system * 4;
  const bars = [0, 1, 2, 3];
  const visible = notes.filter(
    item => item.bar >= start && item.bar < start + 4
  );
  const playingBar =
    playing && playing.bar >= start && playing.bar < start + 4
      ? playing.bar % 4
      : -1;
  return (
    <div
      className="reading-system"
      data-system={system + 1}
      data-current={current}
      role="group"
      aria-label={`Ô nhịp ${start + 1} đến ${start + 4}, khóa Sol và khóa Fa`}
    >
      <svg
        className="figure reading-staves"
        aria-hidden="true"
        width="100%"
        height={scoreHeight}
      >
        {playingBar >= 0 && (
          <rect
            className="reading-playing-bar"
            data-playing-bar={start + playingBar + 1}
            x={percent(firstBar + barWidth * playingBar)}
            y={12}
            width={percent(barWidth)}
            height={176}
          />
        )}
        {[upper, lower].map((baseline, i) => (
          <g key={baseline} data-clef={i === 0 ? "treble" : "bass"}>
            {lines.map(step => (
              <line
                className="reading-staff-line"
                key={step}
                x1="2.8%"
                x2="98%"
                y1={staffY(step, baseline)}
                y2={staffY(step, baseline)}
              />
            ))}
            <Glyph
              x="3.5%"
              y={staffY(i === 0 ? 2 : 6, baseline)}
              path={i === 0 ? TREBLE_PATH : bassClef}
            />
            <g data-meter="2/4">
              <Glyph
                x="12.5%"
                y={staffY(6, baseline)}
                path={timeTwo}
                center={225}
              />
              <Glyph
                x="12.5%"
                y={staffY(2, baseline)}
                path={timeFour}
                center={235}
              />
            </g>
            {i === (left ? 1 : 0) &&
              visible.map(item => (
                <svg
                  key={item.id}
                  x={percent(notePosition(item))}
                  width="1"
                  height={scoreHeight}
                  overflow="visible"
                >
                  <g
                    className="reading-engraved-note"
                    transform={`translate(0 ${noteY(item)})`}
                    data-score-note={item.id}
                    data-pitch={item.pitch}
                    data-beats={item.beats}
                    data-selected={selected?.id === item.id}
                    data-playing={playing?.id === item.id}
                  >
                    {item.pitch === "C4" && (
                      <line
                        className="reading-ledger"
                        data-ledger="C4"
                        x1={-16}
                        x2={16}
                        y1={0}
                        y2={0}
                      />
                    )}
                    <NoteHead beats={item.beats} stemDown={left} />
                  </g>
                  {showFingering && (
                    <text
                      className="reading-finger"
                      x={0}
                      y={fingeringBaseline}
                    >
                      {readingPitches[item.pitch].finger}
                    </text>
                  )}
                </svg>
              ))}
          </g>
        ))}
        <Glyph
          x="0.6%"
          y={lower}
          path={brace}
          size={(lower - staffY(8, upper) + 4) / 997}
        />
        <line
          className="reading-barline"
          x1="2.8%"
          x2="2.8%"
          y1={staffY(8, upper)}
          y2={lower}
        />
        {bars.map(bar => {
          const x = percent(firstBar + barWidth * (bar + 1));
          const final = system === 1 && bar === 3;
          return (
            <React.Fragment key={bar}>
              <line
                className={final ? "reading-final-barline" : "reading-barline"}
                data-bar={start + bar + 1}
                x1={x}
                x2={x}
                y1={staffY(8, upper)}
                y2={lower}
              />
              {final && (
                <svg x={x} width="1" height={scoreHeight} overflow="visible">
                  <line
                    className="reading-barline"
                    x1={-6}
                    x2={-6}
                    y1={staffY(8, upper)}
                    y2={lower}
                  />
                </svg>
              )}
            </React.Fragment>
          );
        })}
      </svg>
      {visible.map(item => (
        <button
          key={item.id}
          type="button"
          className="reading-note-hit"
          style={{
            left: percent(notePosition(item)),
            top: noteY(item),
          }}
          aria-label={`Ô ${item.bar + 1}, nốt ${item.offset + 1}: ${item.pitch}, ${item.beats} phách`}
          aria-description={
            showFingering
              ? `Tay ${left ? "trái" : "phải"}, ngón ${readingPitches[item.pitch].finger}`
              : undefined
          }
          aria-pressed={selected?.id === item.id}
          onClick={() => onChoose(item)}
        />
      ))}
    </div>
  );
}
