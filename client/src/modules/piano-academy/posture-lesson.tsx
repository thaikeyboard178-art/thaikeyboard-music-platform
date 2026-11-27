import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { LessonHeading } from "./lesson-heading";

type PostureIssue = "back" | "bench" | "feet";
type HandView = "side" | "top" | "flat" | "low" | "high";
type CheckId = "seat" | "relaxed" | "hand";

const postureIssues: { id: PostureIssue; label: string; hint: string }[] = [
  {
    id: "back",
    label: "Lưng và khoảng cách",
    hint: "Lùi ghế vừa đủ, ngồi phần trước ghế và đưa lưng về dáng thẳng tự nhiên.",
  },
  {
    id: "bench",
    label: "Độ cao ghế",
    hint: "Điều chỉnh ghế để cẳng tay gần ngang mặt phím mà vai vẫn thả lỏng.",
  },
  {
    id: "feet",
    label: "Điểm tựa chân",
    hint: "Dùng bục kê chắc chắn khi bàn chân chưa chạm sàn.",
  },
];

const handViews: { id: HandView; label: string; hint: string }[] = [
  {
    id: "side",
    label: "Đúng · Góc nghiêng",
    hint: "Cổ tay nối tự nhiên với cẳng tay, các khớp ngón cong mềm và có điểm tựa.",
  },
  {
    id: "top",
    label: "Đúng · Góc chéo cao",
    hint: "Các ngón mở tự nhiên trên mặt phím, bàn tay và cẳng tay không bị xoắn lệch.",
  },
  {
    id: "flat",
    label: "Ngón quá thẳng",
    hint: "Thả lỏng rồi nâng nhẹ vòm bàn tay để các ngón cong tự nhiên.",
  },
  {
    id: "low",
    label: "Cổ tay quá thấp",
    hint: "Đưa cổ tay về vị trí cân bằng, gần thẳng hàng với cẳng tay.",
  },
  {
    id: "high",
    label: "Cổ tay quá cao",
    hint: "Giảm căng và để cổ tay linh hoạt, không giữ cố định ở vị trí cao.",
  },
];

const checks: { id: CheckId; label: string }[] = [
  { id: "seat", label: "Tư thế ngồi thoải mái." },
  { id: "relaxed", label: "Cánh tay và vai thả lỏng." },
  { id: "hand", label: "Bàn tay cong tự nhiên." },
];

function PianoSide() {
  return (
    <g aria-hidden="true">
      <path className="posture-piano" d="M430 146h245v48H430z" />
      <path className="posture-piano-dark" d="M445 194h215v28H445z" />
      {Array.from({ length: 12 }, (_, index) => (
        <path
          key={index}
          className="posture-white-key"
          d={`M${448 + index * 17.5} 194h17.5v27h-17.5z`}
        />
      ))}
      {[1, 2, 4, 5, 6, 8, 9, 11].map(index => (
        <path
          key={index}
          className="posture-black-key"
          d={`M${443 + index * 17.5} 194h10v17h-10z`}
        />
      ))}
      <path className="posture-piano" d="M627 221h24v173h-24z" />
      <path className="posture-piano" d="M444 221h20v173h-20z" />
      <path className="posture-shadow" d="M423 394h251v13H423z" />
    </g>
  );
}

function Bench({ low = false }: { low?: boolean }) {
  const y = low ? 298 : 270;
  return (
    <g aria-hidden="true">
      <rect
        className="posture-bench-seat"
        x="105"
        y={y}
        width="142"
        height="20"
        rx="7"
      />
      <path
        className="posture-bench"
        d={`M120 ${y + 20}h18v${389 - y}h-18zM215 ${y + 20}h18v${389 - y}h-18z`}
      />
      <path className="posture-shadow" d="M95 394h154v13H95z" />
    </g>
  );
}

function Callout({
  x,
  y,
  toX,
  toY,
  children,
  align = "start",
}: {
  x: number;
  y: number;
  toX: number;
  toY: number;
  children: React.ReactNode;
  align?: "start" | "end";
}) {
  return (
    <g className="posture-callout">
      <path d={`M${x} ${y + 5}L${toX} ${toY}`} />
      <circle cx={toX} cy={toY} r="4" />
      <text x={x} y={y} textAnchor={align}>
        {children}
      </text>
    </g>
  );
}

function PostureFigure({ issue }: { issue: "correct" | PostureIssue }) {
  const correct = issue === "correct";
  const title = correct
    ? "Tư thế ngồi đúng nhìn từ bên"
    : issue === "back"
      ? "Tư thế gù lưng và ngồi quá sát đàn"
      : issue === "bench"
        ? "Ghế quá thấp khiến vai và cánh tay bị nâng"
        : "Bàn chân lơ lửng chưa có điểm tựa";
  return (
    <svg
      className="posture-illustration figure"
      viewBox="0 0 720 430"
      role="img"
      aria-label={title}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id={`shirt-${issue}`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ff8068" />
          <stop offset="1" stopColor="#e74729" />
        </linearGradient>
      </defs>
      <rect className="posture-canvas" width="720" height="430" rx="24" />
      <path className="posture-floor" d="M30 407h660" />
      <PianoSide />
      <Bench low={issue === "bench"} />

      {correct && (
        <>
          <circle className="posture-skin" cx="267" cy="82" r="38" />
          <path
            className="posture-hair"
            d="M233 80q1-43 39-42 32 1 37 31-20-11-45-9-2 18-23 31z"
          />
          <path className="posture-neck" d="M255 113v27h29v-34" />
          <path
            fill={`url(#shirt-${issue})`}
            d="M248 133q35-13 67 8l10 108-94 10 4-83q1-30 13-43z"
          />
          <path className="posture-body-line" d="M270 136q-4 50-2 112" />
          <path className="posture-leg" d="M243 252q31 5 66 42l22 86" />
          <path className="posture-leg" d="M253 250q43 13 80 49l44 82" />
          <path
            className="posture-shoe"
            d="M314 377q24 8 49 5l20 16h-71zM362 378q24 7 47 4l21 16h-69z"
          />
          <path className="posture-arm" d="M302 148q38 16 54 49" />
          <path className="posture-arm" d="M356 197q42 3 91 5" />
          <circle className="posture-joint" cx="356" cy="197" r="7" />
          <path
            className="posture-hand"
            d="M438 193q23-3 37 4l-4 13q-19-4-34 1z"
          />
          <path className="posture-guide" d="M267 44v210" />
          <path className="posture-guide" d="M353 197h92" />
          <Callout x={60} y={78} toX={267} toY={75}>
            Lưng thẳng tự nhiên
          </Callout>
          <Callout x={92} y={147} toX={299} toY={148}>
            Vai thả lỏng
          </Callout>
          <Callout x={545} y={118} toX={394} toY={199} align="end">
            Cẳng tay gần ngang
          </Callout>
          <Callout x={74} y={232} toX={238} toY={263}>
            Ngồi phần trước ghế
          </Callout>
          <Callout x={548} y={370} toX={382} toY={390} align="end">
            Chân có điểm tựa
          </Callout>
        </>
      )}

      {issue === "back" && (
        <>
          <circle className="posture-skin" cx="335" cy="102" r="37" />
          <path
            className="posture-hair"
            d="M301 99q4-39 36-39 31 3 35 31-18-10-43-7-3 14-19 27z"
          />
          <path className="posture-neck" d="M315 127l-8 25 28 10 11-32" />
          <path
            fill={`url(#shirt-${issue})`}
            d="M298 144q40-5 63 27l-16 90-100-6q9-78 53-111z"
          />
          <path
            className="posture-body-line posture-error-line"
            d="M329 146q-52 31-59 108"
          />
          <path className="posture-leg" d="M253 255q46 10 77 43l22 84" />
          <path className="posture-leg" d="M264 255q53 15 87 46l47 80" />
          <path
            className="posture-shoe"
            d="M335 378q26 7 50 3l18 17h-70zM384 378q25 7 48 3l20 17h-69z"
          />
          <path className="posture-arm" d="M344 167q24 18 35 41" />
          <path className="posture-arm" d="M379 208q31-4 66-5" />
          <path
            className="posture-hand"
            d="M439 194q22-3 37 4l-4 13q-19-4-34 1z"
          />
          <path
            className="posture-warning"
            d="M278 111q-24 67-13 136M360 176l52 1"
          />
          <Callout x={83} y={98} toX={291} toY={161}>
            Lưng đang gù
          </Callout>
          <Callout x={105} y={190} toX={365} toY={207}>
            Ngồi quá sát đàn
          </Callout>
        </>
      )}

      {issue === "bench" && (
        <>
          <circle className="posture-skin" cx="276" cy="104" r="38" />
          <path
            className="posture-hair"
            d="M242 101q2-42 38-41 31 2 36 30-20-10-43-8-3 16-22 29z"
          />
          <path className="posture-neck" d="M264 135v24h28v-31" />
          <path
            fill={`url(#shirt-${issue})`}
            d="M251 153q34-18 69 15l8 102-95 8 4-78q1-30 14-47z"
          />
          <path className="posture-leg" d="M246 273q37 9 71 39l20 70" />
          <path className="posture-leg" d="M258 273q43 13 80 42l40 67" />
          <path
            className="posture-shoe"
            d="M322 378q24 7 48 4l20 16h-70zM365 378q25 7 48 3l20 17h-69z"
          />
          <path className="posture-arm" d="M300 162q39-3 58 39" />
          <path className="posture-arm" d="M358 201q43-1 88 1" />
          <path
            className="posture-hand"
            d="M438 193q23-3 38 4l-4 13q-19-4-35 1z"
          />
          <path
            className="posture-warning"
            d="M291 153q18-20 39 6M358 201h87M120 286h113"
          />
          <Callout x={84} y={118} toX={304} toY={158}>
            Vai bị nhấc cao
          </Callout>
          <Callout x={97} y={254} toX={184} toY={298}>
            Ghế quá thấp
          </Callout>
          <Callout x={584} y={132} toX={400} toY={201} align="end">
            Nâng ghế vừa đủ
          </Callout>
        </>
      )}

      {issue === "feet" && (
        <>
          <circle className="posture-skin" cx="275" cy="92" r="35" />
          <path
            className="posture-hair"
            d="M244 89q2-38 35-37 29 2 34 28-18-9-40-7-2 14-20 27z"
          />
          <path className="posture-neck" d="M263 121v25h27v-31" />
          <path
            fill={`url(#shirt-${issue})`}
            d="M249 140q33-14 65 10l9 109-91 7 4-83q1-28 13-43z"
          />
          <path className="posture-leg" d="M246 259q42 15 58 53l5 50" />
          <path className="posture-leg" d="M260 259q46 18 68 54l11 49" />
          <path
            className="posture-shoe"
            d="M294 358q20 8 39 5l15 15h-57zM326 359q20 7 39 4l16 15h-57z"
          />
          <path className="posture-arm" d="M302 153q35 16 52 44" />
          <path className="posture-arm" d="M354 197q43 3 91 5" />
          <path
            className="posture-hand"
            d="M438 193q23-3 38 4l-4 13q-19-4-35 1z"
          />
          <path
            className="posture-warning"
            d="M291 387h104M313 363v23M342 364v22"
          />
          <path
            className="posture-footstool"
            d="M278 372h123v22H278zM291 394v13M388 394v13"
          />
          <Callout x={91} y={334} toX={325} toY={363}>
            Bàn chân đang lơ lửng
          </Callout>
          <Callout x={570} y={345} toX={380} toY={380} align="end">
            Thêm bục kê vững
          </Callout>
        </>
      )}
    </svg>
  );
}

function KeyboardBed({ top = false }: { top?: boolean }) {
  const y = top ? 112 : 231;
  const height = top ? 210 : 102;
  return (
    <g aria-hidden="true">
      <rect
        className="hand-keyboard"
        x="36"
        y={y}
        width="648"
        height={height}
        rx="12"
      />
      {Array.from({ length: 12 }, (_, index) => (
        <rect
          key={index}
          className="hand-white-key"
          x={44 + index * 52.5}
          y={y + 8}
          width="52.5"
          height={height - 16}
          rx="0 0 5 5"
        />
      ))}
      {[1, 2, 4, 5, 6, 8, 9, 11].map(index => (
        <rect
          key={index}
          className="hand-black-key"
          x={35 + index * 52.5}
          y={y + 8}
          width="31"
          height={height * 0.56}
          rx="0 0 4 4"
        />
      ))}
    </g>
  );
}

function HandFigure({ view }: { view: HandView }) {
  const label = handViews.find(item => item.id === view)?.label ?? "Bàn tay";
  const top = view === "top";
  const error = view === "flat" || view === "low" || view === "high";
  return (
    <svg
      className="hand-illustration figure"
      viewBox="0 0 720 350"
      role="img"
      aria-label={`Minh họa ${label.toLowerCase()} trên phím Piano`}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect className="posture-canvas" width="720" height="350" rx="24" />
      <KeyboardBed top={top} />
      {top ? (
        <>
          <path
            className="hand-forearm-top"
            d="M58 44q114 0 229 53l38 70-92 69Q142 164 58 146z"
          />
          <path
            className="hand-palm-top"
            d="M241 94q86-26 143 31l19 75q-74 45-151 9l-30-60z"
          />
          <path
            className="hand-finger-top"
            d="M368 125q62-39 112-28 24 6 17 25-8 17-39 16l-71 29"
          />
          <path
            className="hand-finger-top"
            d="M380 150q85-24 133-7 23 9 12 27-11 16-40 8l-94 11"
          />
          <path
            className="hand-finger-top"
            d="M379 178q83-4 122 19 19 12 5 27-14 13-38 0l-85-11"
          />
          <path
            className="hand-finger-top"
            d="M363 202q61 16 91 45 15 15-1 27-16 9-34-8l-69-33"
          />
          <path
            className="hand-thumb-top"
            d="M274 193q-12 47 28 73 22 14 34-3 8-15-12-32l-7-52"
          />
          <path className="hand-guide" d="M72 96q151 26 288 77" />
          <text className="hand-label" x="65" y="31">
            Cẳng tay và bàn tay cùng hướng tự nhiên
          </text>
          <text className="hand-label" x="492" y="66">
            Năm ngón mở vừa phải
          </text>
          <path className="hand-label-line" d="M583 72l-86 41" />
        </>
      ) : (
        <>
          {view === "side" && (
            <>
              <path
                className="hand-forearm"
                d="M35 111q147 4 270 58l13 54H35z"
              />
              <path
                className="hand-palm"
                d="M285 157q77-42 141 10l-13 65H306z"
              />
              <path
                className="hand-finger"
                d="M391 171q48-35 95-20 31 10 27 40-3 26-25 45"
              />
              <path
                className="hand-finger"
                d="M378 166q42-54 95-52 31 2 33 34 1 27-28 88"
              />
              <path
                className="hand-finger"
                d="M357 169q29-62 76-70 30-4 38 26 6 24-34 111"
              />
              <path
                className="hand-finger"
                d="M334 180q11-54 48-67 28-9 40 18 10 23-28 105"
              />
              <path
                className="hand-thumb"
                d="M313 182q-23 19-19 42 4 22 35 24l31-14"
              />
              <path className="hand-guide" d="M56 174q134 5 264 22" />
              <text className="hand-label" x="60" y="89">
                Cổ tay cân bằng và linh hoạt
              </text>
              <text className="hand-label" x="500" y="82">
                Khớp ngón cong mềm
              </text>
              <path className="hand-label-line" d="M579 88l-85 58" />
            </>
          )}
          {view === "flat" && (
            <>
              <path
                className="hand-forearm"
                d="M35 122q152 9 272 70l6 41H35z"
              />
              <path
                className="hand-palm"
                d="M286 177q79-18 132 15l-7 41H303z"
              />
              {[0, 1, 2, 3].map(index => (
                <path
                  key={index}
                  className="hand-finger error"
                  d={`M${367 + index * 10} ${194 + index * 2}L${513 + index * 23} 230`}
                />
              ))}
              <path className="hand-thumb error" d="M317 198l72 34" />
              <path
                className="hand-warning-line"
                d="M327 171q66-16 114 13M421 188l95 35"
              />
              <text className="hand-error-label" x="445" y="121">
                Ngón duỗi thẳng, khớp thiếu điểm tựa
              </text>
              <path className="hand-label-line error" d="M558 128l-66 76" />
            </>
          )}
          {view === "low" && (
            <>
              <path
                className="hand-forearm"
                d="M35 106q166 7 275 98l-4 38H35z"
              />
              <path className="hand-palm" d="M288 197q69-27 128 9l-9 35H300z" />
              <path
                className="hand-finger"
                d="M374 209q46-32 92-17 27 9 23 43"
              />
              <path
                className="hand-finger"
                d="M352 211q35-43 81-36 28 4 26 60"
              />
              <path
                className="hand-finger"
                d="M330 215q18-40 55-37 27 2 30 57"
              />
              <path className="hand-thumb" d="M309 215q-11 22 16 31l38-9" />
              <path className="hand-warning-line" d="M170 137q91 25 151 78" />
              <text className="hand-error-label" x="72" y="82">
                Cổ tay gập xuống quá thấp
              </text>
              <path className="hand-label-line error" d="M188 89l117 109" />
            </>
          )}
          {view === "high" && (
            <>
              <path
                className="hand-forearm"
                d="M35 170q151 1 276-61l23 35-23 65H35z"
              />
              <path className="hand-palm" d="M294 93q75-20 127 32l-8 88H307z" />
              <path
                className="hand-finger"
                d="M383 129q50-30 94-9 27 13 18 44l-18 72"
              />
              <path
                className="hand-finger"
                d="M361 121q42-39 86-19 28 12 13 69l-17 65"
              />
              <path
                className="hand-finger"
                d="M337 126q25-36 60-19 25 12 11 67l-10 62"
              />
              <path
                className="hand-thumb"
                d="M311 142q-24 25-10 52 10 20 46 28"
              />
              <path className="hand-warning-line" d="M190 177q76-7 126-57" />
              <text className="hand-error-label" x="65" y="111">
                Cổ tay nâng cao và đang căng
              </text>
              <path className="hand-label-line error" d="M220 118l90 10" />
            </>
          )}
        </>
      )}
      {error && <circle className="hand-error-mark" cx="655" cy="48" r="19" />}
      {error && (
        <path className="hand-error-cross" d="M646 39l18 18m0-18-18 18" />
      )}
    </svg>
  );
}

function PrincipleList({ items }: { items: string[] }) {
  return (
    <ul className="posture-principles">
      {items.map(item => (
        <li key={item}>
          <Check aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function PostureLesson({
  completed,
  onComplete,
}: {
  completed: boolean;
  onComplete: () => void;
}) {
  const [postureView, setPostureView] = useState<"correct" | "adjust">(
    "correct"
  );
  const [postureIssue, setPostureIssue] = useState<PostureIssue>("back");
  const [handView, setHandView] = useState<HandView>("side");
  const [confirmed, setConfirmed] = useState<CheckId[]>(
    completed ? checks.map(item => item.id) : []
  );
  const [finished, setFinished] = useState(completed);

  useEffect(() => {
    if (!completed) return;
    setConfirmed(checks.map(item => item.id));
    setFinished(true);
  }, [completed]);

  const currentPostureHint =
    postureView === "correct"
      ? "Dáng ngồi cân bằng giúp cơ thể di chuyển thoải mái đến mọi vùng bàn phím."
      : postureIssues.find(item => item.id === postureIssue)?.hint;
  const currentHandHint = handViews.find(item => item.id === handView)?.hint;
  const ready = confirmed.length === checks.length;

  return (
    <>
      <LessonHeading
        number={5}
        title="Tư thế ngồi và cách đặt bàn tay"
        intro="Tư thế thoải mái giúp đôi tay chuyển động tự nhiên khi chơi Piano."
      />

      <section className="posture-section" aria-labelledby="posture-seat-title">
        <div className="posture-section-heading">
          <div>
            <p className="posture-eyebrow">Tư thế toàn thân</p>
            <h2 id="posture-seat-title">Ngồi đúng tư thế</h2>
          </div>
          <div
            className="posture-segments"
            role="group"
            aria-label="Chọn hình tư thế ngồi"
          >
            <button
              type="button"
              aria-pressed={postureView === "correct"}
              onClick={() => setPostureView("correct")}
            >
              Đúng tư thế
            </button>
            <button
              type="button"
              aria-pressed={postureView === "adjust"}
              onClick={() => setPostureView("adjust")}
            >
              Cần điều chỉnh
            </button>
          </div>
        </div>
        {postureView === "adjust" && (
          <div
            className="posture-subsegments"
            role="group"
            aria-label="Chọn lỗi tư thế"
          >
            {postureIssues.map(item => (
              <button
                type="button"
                key={item.id}
                aria-pressed={postureIssue === item.id}
                onClick={() => setPostureIssue(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
        <div className="posture-visual-grid">
          <div className="posture-figure-wrap">
            <PostureFigure
              issue={postureView === "correct" ? "correct" : postureIssue}
            />
            <p className="posture-caption" aria-live="polite">
              {currentPostureHint}
            </p>
          </div>
          <PrincipleList
            items={[
              "Ngồi ở phần trước ghế, đối diện trung tâm bàn phím.",
              "Lưng thẳng tự nhiên, không gù hoặc ưỡn quá mức.",
              "Vai thả lỏng, không nhấc cao.",
              "Điều chỉnh ghế để cẳng tay gần ngang mặt phím, khuỷu tay thoải mái.",
              "Hai chân có điểm tựa vững; dùng bục kê phù hợp khi cần.",
            ]}
          />
        </div>
      </section>

      <section className="posture-section" aria-labelledby="posture-hand-title">
        <div className="posture-section-heading">
          <div>
            <p className="posture-eyebrow">Bàn tay và cổ tay</p>
            <h2 id="posture-hand-title">Đặt bàn tay tự nhiên</h2>
          </div>
        </div>
        <div
          className="hand-view-picker"
          role="group"
          aria-label="Chọn góc nhìn và lỗi bàn tay"
        >
          {handViews.map(item => (
            <button
              type="button"
              key={item.id}
              aria-pressed={handView === item.id}
              onClick={() => setHandView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="posture-visual-grid hand-grid">
          <div className="posture-figure-wrap">
            <HandFigure view={handView} />
            <p className="posture-caption" aria-live="polite">
              {currentHandHint}
            </p>
          </div>
          <PrincipleList
            items={[
              "Thả lỏng bàn tay và cổ tay.",
              "Các ngón cong nhẹ, không duỗi thẳng cứng.",
              "Giữ các khớp ngón không bị sụp khi ấn phím.",
              "Cổ tay ở vị trí tự nhiên, không gập quá cao hoặc quá thấp.",
              "Dùng đầu ngón hoặc phần đệm gần đầu ngón, không cố bấm bằng móng.",
            ]}
          />
        </div>
      </section>

      <section
        className="posture-section posture-check"
        aria-labelledby="posture-check-title"
      >
        <div className="posture-section-heading">
          <div>
            <p className="posture-eyebrow">Tự quan sát có hướng dẫn</p>
            <h2 id="posture-check-title">Em đã sẵn sàng chơi Piano chưa?</h2>
          </div>
          <p>
            Điều chỉnh ghế, thả lỏng vai và đặt tay lên phím. Sau đó tự xác nhận
            từng mục.
          </p>
        </div>
        <div className="posture-check-items">
          {checks.map(item => {
            const checked = confirmed.includes(item.id);
            return (
              <button
                type="button"
                key={item.id}
                aria-pressed={checked}
                onClick={() => {
                  if (finished) return;
                  setConfirmed(current =>
                    current.includes(item.id)
                      ? current.filter(id => id !== item.id)
                      : [...current, item.id]
                  );
                }}
              >
                <span className="posture-check-icon" aria-hidden="true">
                  {checked && <Check />}
                </span>
                {item.label}
              </button>
            );
          })}
        </div>
        <div className="posture-complete-row">
          <p aria-live="polite">
            {finished
              ? "Em đã sẵn sàng bắt đầu luyện tập!"
              : "Đây là hoạt động tự kiểm tra; hệ thống không dùng camera để chấm tư thế."}
          </p>
          <button
            type="button"
            disabled={!ready || finished}
            onClick={() => {
              setFinished(true);
              onComplete();
            }}
          >
            {finished ? "Đã hoàn tất kiểm tra" : "Hoàn tất kiểm tra tư thế"}
          </button>
        </div>
      </section>
    </>
  );
}
