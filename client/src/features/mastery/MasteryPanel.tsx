import React, { useState } from "react";
import "./mastery.css";
import { exams, type ExamId } from "@shared/scoring/v1.js";

type Level = {
  level: number;
  count: number;
  score: number | null;
  confidence: "insufficient" | "evaluating" | "sufficient";
  status: "mastered" | "solid" | "developing" | "reinforce" | null;
  trend: "improving" | "attention" | "stable" | null;
  trendDelta: number | null;
  history: { date: number; evidence: number }[];
};
export type MasteryReport = {
  version: number;
  exams: {
    exam: ExamId;
    highestMasteredLevel: number;
    continuousMasteredLevel: number;
    hasMasteredLevel: boolean;
    leaderboardScore: number;
    levels: Level[];
  }[];
};
const moduleNames = [
  ["note-reading", "Đọc nốt nhạc"],
  ["rhythm-training", "Luyện tiết tấu"],
  ["chord-recognition", "Nhận diện hợp âm"],
  ["pitch-interval", "Cao độ và quãng nhạc"],
];
const confidence = {
  insufficient: "Chưa đủ dữ liệu",
  evaluating: "Đang đánh giá",
  sufficient: "Đủ dữ liệu",
};
const status = {
  mastered: "Thành thạo",
  solid: "Khá vững",
  developing: "Đang phát triển",
  reinforce: "Cần củng cố",
};
const trend = {
  improving: "Đang tiến bộ",
  attention: "Cần chú ý",
  stable: "Ổn định",
};
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});
const pct = (value: number) => number.format(value) + "%";

function EvidenceChart({ level }: { level: Level }) {
  const history = [...level.history].reverse();
  if (!history.length) return null;
  const xy = (index: number, evidence: number) => [
    40 + (282 * index) / (history.length - 1),
    116 - 100 * evidence,
  ];
  return (
    <details>
      <summary>Chi tiết {history.length} phiên gần nhất</summary>
      {history.length >= 3 && (
        <figure style={{ margin: "12px 0" }}>
          <svg
            viewBox="0 0 340 145"
            width="100%"
            style={{ maxWidth: 600 }}
            role="img"
            aria-label="Điểm từng phiên theo thứ tự từ cũ đến mới, thang 0 đến 100 phần trăm"
          >
            {[0, 50, 100].map(tick => (
              <g key={tick}>
                <text x="0" y={120 - tick} fontSize="11" fill="currentColor">
                  {tick}%
                </text>
                <line
                  x1="40"
                  x2="323"
                  y1={116 - tick}
                  y2={116 - tick}
                  stroke="#9aadb7"
                />
              </g>
            ))}
            <polyline
              fill="none"
              stroke="#c63d26"
              strokeWidth="2.5"
              points={history
                .map((row, i) => xy(i, row.evidence).join(","))
                .join(" ")}
            />
            {history.map((row, i) => {
              const [cx, cy] = xy(i, row.evidence);
              return (
                <circle key={i} cx={cx} cy={cy} r="3.5" fill="#c63d26">
                  <title>
                    {date.format(row.date)} · {pct(row.evidence * 100)}
                  </title>
                </circle>
              );
            })}
            <text x="40" y="137" fontSize="11" fill="currentColor">
              Phiên cũ nhất
            </text>
            <text
              x="322"
              y="137"
              textAnchor="end"
              fontSize="11"
              fill="currentColor"
            >
              Phiên mới nhất
            </text>
          </svg>
          <figcaption>Điểm dùng để đánh giá từng phiên</figcaption>
        </figure>
      )}
      <ol>
        {history.map((row, i) => (
          <li key={i}>
            {date.format(row.date)} · {pct(row.evidence * 100)}
          </li>
        ))}
      </ol>
    </details>
  );
}

function Skill({ profile }: { profile: MasteryReport["exams"][number] }) {
  const [view, setView] = useState(1);
  const level = profile.levels[view - 1];
  return (
    <article className="mastery-card">
      <h4>{exams[profile.exam].label}</h4>
      <p>
        Highest Mastered Level · {profile.highestMasteredLevel || "Chưa có"}
      </p>
      <p>
        Continuous Mastered Level ·{" "}
        {profile.continuousMasteredLevel || "Chưa có"}
      </p>
      <p>
        LeaderboardScore · Điểm xếp hạng ·{" "}
        <strong>{number.format(profile.leaderboardScore)}/100</strong>
      </p>
      <label>
        Level đang xem{" "}
        <select
          aria-label={exams[profile.exam].label + " · Level đang xem"}
          value={view}
          onChange={event => setView(Number(event.target.value))}
        >
          {profile.levels.map(item => (
            <option key={item.level} value={item.level}>
              Level {item.level}
            </option>
          ))}
        </select>
      </label>
      <p>
        {confidence[level.confidence]} · {level.count} phiên hợp lệ
      </p>
      {level.score !== null && (
        <p>
          MasteryScore <strong>{pct(level.score)}</strong>
          {level.count < 5 ? " (tạm tính)" : ""}
        </p>
      )}
      {level.status && <p>{status[level.status]}</p>}
      {level.trend && level.trendDelta !== null && (
        <p>
          {trend[level.trend]} · {level.trendDelta > 0 ? "+" : ""}
          {number.format(level.trendDelta)} điểm phần trăm
        </p>
      )}
      <EvidenceChart key={view} level={level} />
    </article>
  );
}

export function MasteryPanel({ report }: { report: MasteryReport }) {
  return (
    <section>
      <h2>Năng lực âm nhạc · Learning Mastery</h2>
      <p>
        Đánh giá theo từng bài và Level, từ tối đa 5 phiên Chấm điểm đã xác
        minh. Công thức V{report.version}.
      </p>
      {!report.exams.some(profile =>
        profile.levels.some(level => level.count)
      ) && (
        <p>
          Chưa có đủ dữ liệu đánh giá. Hãy hoàn thành các bài Chấm điểm để xây
          dựng hồ sơ năng lực.
        </p>
      )}
      {moduleNames.map(([id, label]) => (
        <section key={id}>
          <h3>{label}</h3>
          <div className="mastery-grid">
            {report.exams
              .filter(profile => exams[profile.exam].module === id)
              .map(profile => (
                <Skill key={profile.exam} profile={profile} />
              ))}
          </div>
        </section>
      ))}
    </section>
  );
}
