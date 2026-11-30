import React, { type MouseEvent } from "react";
import { bassClef } from "./reading-glyphs";

export type StaffNote = {
  /** Diatonic steps relative to the bottom line. C4 in treble clef is −2. */
  step: number;
  x?: number;
  active?: boolean;
  label?: string;
  caption?: string;
  symbol?: string;
  onSelect?: () => void;
};

const WIDTH = 360;
const STEPS = Array.from({ length: 9 }, (_, step) => step);
const LINES = STEPS.filter(step => step % 2 === 0);
export const staffSpace = 16;
const halfSpace = staffSpace / 2;
const bottom = 102;
const height = 140;
export const staffY = (step: number, baseline = bottom) =>
  baseline - step * halfSpace;
const staffX = (x: number) => `${(x / WIDTH) * 100}%`;
const rowX = (step: number) =>
  (step % 2 === 0 ? 23 : 57) + (Math.floor(step / 2) % 3) * 8;

// Bravura's SMuFL treble clef (U+E050), from the font bundled with VexFlow.
// Copyright © 2021 Steinberg Media Technologies GmbH, SIL Open Font License 1.1.
// The glyph origin sits on the G line; 250 font units equal one staff space.
export const TREBLE_PATH =
  "M376 415Q375 424 376 427Q378 430 382 434Q465 510 518 605Q570 700 572 815Q572 881 555 942Q538 1002 507 1048Q495 1066 480 1081Q464 1097 455 1098Q444 1097 425 1082Q406 1067 390 1050Q335 987 313 903Q291 819 292 739Q292 695 296 651Q301 607 306 575Q308 567 307 562Q306 558 297 551Q184 463 95 350Q5 237 0 87Q0 -48 90 -148Q180 -247 364 -252Q382 -252 400 -250Q418 -249 433 -246Q441 -244 444 -245Q447 -246 448 -255Q458 -307 466 -363Q474 -419 475 -456Q471 -563 418 -594Q365 -625 316 -622Q276 -621 256 -612Q236 -603 236 -593Q236 -588 243 -584Q251 -581 268 -576Q293 -570 313 -547Q334 -525 335 -482Q335 -440 310 -410Q285 -381 239 -380Q188 -381 160 -414Q132 -447 132 -495Q130 -548 170 -601Q211 -654 322 -658Q378 -661 446 -622Q513 -582 519 -458Q518 -413 509 -353Q499 -293 490 -244Q488 -236 491 -233Q493 -231 503 -227Q580 -196 625 -135Q670 -74 671 11Q670 110 606 180Q542 249 430 252Q411 251 407 254Q402 257 401 270ZM470 943Q495 943 512 923Q529 902 530 861Q527 778 473 710Q419 643 356 591Q351 586 348 588Q344 589 343 599Q340 619 339 643Q337 667 337 691Q340 809 381 876Q422 942 470 943ZM361 262Q364 249 361 245Q359 242 346 238Q279 214 241 162Q202 109 201 44Q202 -24 233 -70Q264 -115 316 -133Q322 -135 330 -137Q337 -139 343 -139Q349 -139 352 -136Q355 -133 355 -128Q355 -123 350 -120Q346 -117 340 -115Q308 -101 288 -72Q269 -43 268 -8Q269 35 295 66Q322 96 368 109Q380 112 383 111Q387 109 388 101L438 -197Q440 -205 437 -207Q435 -209 424 -211Q412 -213 398 -215Q383 -216 368 -216Q235 -214 158 -150Q82 -86 80 20Q78 64 95 123Q113 181 173 252Q218 301 254 334Q291 366 326 394Q333 400 336 399Q339 398 340 390ZM430 103Q428 112 430 115Q432 118 441 117Q503 110 545 66Q587 21 589 -46Q588 -94 563 -130Q538 -167 495 -188Q486 -193 483 -192Q480 -191 479 -182Z";

export function staffStepLabel(step: number) {
  return step % 2 === 0
    ? `Dòng kẻ số ${step / 2 + 1}`
    : `Khe số ${(step + 1) / 2}`;
}

function ledgerSteps(step: number) {
  const slots: number[] = [];
  for (let ledger = -2; ledger >= step; ledger -= 2) slots.push(ledger);
  for (let ledger = 10; ledger <= step; ledger += 2) slots.push(ledger);
  return slots;
}

export function StaffNotation({
  clef = false,
  notes = [],
  selectedStep = null,
  onSelectStep,
  stepTargets,
  showGuides = !!onSelectStep && !stepTargets,
  notationLabel = "Khuông nhạc năm dòng",
}: {
  clef?: boolean | "treble" | "bass";
  notes?: readonly StaffNote[];
  selectedStep?: number | null;
  onSelectStep?: (step: number) => void;
  stepTargets?: readonly { step: number; x: number }[];
  showGuides?: boolean;
  notationLabel?: string;
}) {
  const interactive = !!onSelectStep || notes.some(note => note.onSelect);
  const clefScale = staffSpace / 250;
  const bass = clef === "bass";

  function pickRow(event: MouseEvent<SVGSVGElement>) {
    const position =
      event.clientY - event.currentTarget.getBoundingClientRect().top;
    const step = Math.round((bottom - position) / halfSpace);
    if (
      stepTargets
        ? stepTargets.some(target => target.step === step)
        : STEPS.includes(step)
    )
      onSelectStep?.(step);
  }

  return (
    <div
      className={onSelectStep ? "pa-staff pa-staff-rows" : "pa-staff"}
      style={{ height }}
      role={interactive ? "group" : undefined}
      aria-label={interactive ? notationLabel : undefined}
    >
      <svg
        className="pa-staff-svg figure"
        data-staff
        width="100%"
        height={height}
        aria-hidden={interactive || undefined}
        aria-label={interactive ? undefined : notationLabel}
        role={interactive ? undefined : "img"}
        onClick={onSelectStep ? pickRow : undefined}
      >
        {onSelectStep && (
          <rect width="100%" height={height} fill="transparent" />
        )}
        {!stepTargets && selectedStep !== null && selectedStep % 2 === 1 && (
          <rect
            className="pa-staff-space-selected"
            x="2%"
            y={staffY(selectedStep) - halfSpace}
            width="96%"
            height={staffSpace}
          />
        )}
        {LINES.map(step => (
          <line
            key={step}
            className={
              !stepTargets && selectedStep === step
                ? "pa-staff-selected"
                : undefined
            }
            data-staff-line={step / 2 + 1}
            x1="2%"
            x2="98%"
            y1={staffY(step)}
            y2={staffY(step)}
          />
        ))}
        {clef && (
          <svg x="5%" width="1" height={height} overflow="visible">
            <path
              data-staff-clef={bass ? "bass" : "treble"}
              d={bass ? bassClef : TREBLE_PATH}
              transform={`translate(0 ${staffY(bass ? 6 : 2)}) scale(${clefScale} ${-clefScale})`}
            />
          </svg>
        )}
        {notes.map(({ step, x = 180, active, caption }, i) => (
          <svg
            key={i}
            x={staffX(x)}
            width="1"
            height={height}
            overflow="visible"
          >
            <g className={active ? "pa-staff-note-active" : undefined}>
              {ledgerSteps(step).map(ledger => (
                <line
                  key={ledger}
                  data-staff-ledger={ledger}
                  x1={-18}
                  x2={18}
                  y1={staffY(ledger)}
                  y2={staffY(ledger)}
                />
              ))}
              <ellipse
                data-staff-note={step}
                cx={0}
                cy={staffY(step)}
                rx={10.4}
                ry={7.1}
                transform={`rotate(-18 0 ${staffY(step)})`}
              />
            </g>
            {caption && (
              <text className="pa-staff-caption" x={0} y={height - 2}>
                {caption}
              </text>
            )}
          </svg>
        ))}
        {showGuides && (
          <>
            <text className="pa-staff-legend" x="31%" y="18">
              Dòng kẻ
            </text>
            <text className="pa-staff-legend" x="65%" y="18">
              Khe
            </text>
            {STEPS.map(step => (
              <svg
                key={step}
                x={`${rowX(step)}%`}
                width="1"
                height={height}
                overflow="visible"
              >
                <ellipse
                  className={`pa-staff-guide ${step % 2 === 0 ? "guide-line" : "guide-space"}`}
                  data-staff-guide={step}
                  cx={0}
                  cy={staffY(step)}
                  rx={12}
                  ry={9}
                />
                <text className="pa-staff-guide-number" x={0} y={staffY(step)}>
                  {Math.floor(step / 2) + 1}
                </text>
              </svg>
            ))}
          </>
        )}
      </svg>
      {onSelectStep &&
        (
          stepTargets ??
          STEPS.map(step => ({ step, x: (rowX(step) * WIDTH) / 100 }))
        ).map(({ step, x }, index) => (
          <button
            key={step}
            className="pa-staff-row-hit"
            type="button"
            data-staff-step={step}
            aria-label={
              showGuides
                ? staffStepLabel(step)
                : `Vị trí trên khuông ${String.fromCharCode(65 + index)}`
            }
            aria-pressed={selectedStep === step}
            style={{ left: staffX(x), top: staffY(step) }}
            onClick={() => onSelectStep(step)}
          >
            {stepTargets && (
              <span className="pa-staff-target" aria-hidden="true" />
            )}
          </button>
        ))}
      {notes.map(
        ({ step, x = 180, label, symbol, onSelect, active = false }, i) =>
          onSelect && (
            <button
              key={symbol ?? label ?? i}
              className={
                symbol
                  ? "pa-staff-note-hit pa-staff-note-choice"
                  : "pa-staff-note-hit"
              }
              type="button"
              aria-label={label ?? symbol}
              aria-pressed={active}
              style={{
                left: staffX(x),
                top: symbol ? 0 : staffY(step),
              }}
              onClick={onSelect}
            >
              {symbol && <span aria-hidden="true">{symbol}</span>}
            </button>
          )
      )}
    </div>
  );
}
