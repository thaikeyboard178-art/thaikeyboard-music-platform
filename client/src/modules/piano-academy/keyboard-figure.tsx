import React, { useId } from "react";
import { keys } from "./keyboard";

/** One octave, or a close view centred on C between B and D. */
export function KeyboardFigure({ detail = false }: { detail?: boolean }) {
  const id = useId().replace(/:/g, "");
  const notes = detail
    ? ["Si", "Đô", "Rê", "Mi"]
    : keys
        .slice(0, 12)
        .filter(k => !k.black)
        .map(k => k.name.slice(0, -1));
  const width = notes.length * 64;
  const boundaries = detail
    ? [2, 3]
    : keys
        .slice(0, 12)
        .filter(k => k.black)
        .map(k => k.position);
  return (
    <svg
      className={"figure " + (detail ? "detail" : "")}
      viewBox={`0 0 ${width} 112`}
      role="img"
      aria-label={
        detail
          ? "Nốt Đô trên phím trắng bên trái hai phím đen"
          : "Bảy phím trắng từ Đô đến Si, xen kẽ nhóm hai và nhóm ba phím đen"
      }
    >
      <defs>
        {[
          ["ivory", "#eae6e0", "#fffdf8"],
          ["c", "#ffd4ae", "#ffe6cf"],
          ["ebony", "#363434", "#181818"],
        ].map(([key, top, bottom]) => (
          <linearGradient key={key} id={id + key} x2="0" y2="1">
            <stop stopColor={top} />
            <stop offset="1" stopColor={bottom} />
          </linearGradient>
        ))}
      </defs>
      {notes.map((n, i) => (
        <g key={i}>
          <rect
            x={64 * i + 1}
            y="-2"
            width="63"
            height="113"
            rx="4"
            fill={`url(#${id}${n === "Đô" ? "c" : "ivory"})`}
            stroke="#635b53"
          />
          {(!detail || n === "Đô") && (
            <text
              x={64 * i + 32}
              y="88"
              textAnchor="middle"
              fill={n === "Đô" ? "#ad3a15" : "#333"}
              fontSize="18"
              fontWeight="700"
            >
              {n}
              <tspan x={64 * i + 32} dy="16" fontSize="12">
                ({detail ? "C" : "CDEFGAB"[i]})
              </tspan>
            </text>
          )}
        </g>
      ))}
      {boundaries.map(n => (
        <g key={n}>
          <rect
            x={n * 64 - 18}
            y="-3"
            width="36"
            height="68"
            rx="3"
            fill={`url(#${id}ebony)`}
          />
          <path d={`M${n * 64 - 15} 58h30`} stroke="#555" />
        </g>
      ))}
    </svg>
  );
}
