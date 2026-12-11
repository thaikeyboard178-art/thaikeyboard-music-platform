import React, { useEffect, useState } from "react";
import { ArrowRight, Medal, Trophy } from "lucide-react";
import { Link } from "wouter";
import { AcademyIntroduction, AcademyBanner } from "@/modules/piano-academy/platform-entry";
import { ArrangerStudioBanner } from "@/modules/arranger-studio/platform/StudioEntry";
import { getTrainingModules } from "@/app/moduleRegistry";
import { TrainingHeader, TrainingFooter } from "@/app/TrainingShell";
import { loginUrl, useAccount } from "@/features/member/account";
import { readPracticeProgress } from "@/features/training/progress";

type LeaderboardRow = {
  rank: number;
  name: string;
  score: number;
  detail: Record<string, ExamLeaderboardDetail | { score: number; detail: Record<string, ExamLeaderboardDetail> }>;
};
type ExamLeaderboardDetail = { score: number; masteredLevels: number[]; levelScores: { level: number; masteryScore: number | null; mastered: boolean }[] };
type LeaderboardData = {
  leaderboardVersion: number;
  disclaimer: string;
  generatedAt: number;
  tabs: Record<string, LeaderboardRow[]>;
};
const leaderboardTabs = [
  ["overall", "Điểm tổng hợp"],
  ["note", "Note Reading"],
  ["rhythm", "Rhythm Training"],
  ["chord", "Chord Recognition"],
  ["pitch", "Pitch & Interval"],
] as const;
const examNames: Record<string, string> = {
  "note-reading": "Note Reading",
  "tap-rhythm": "Tap Rhythm",
  "rhythm-quiz": "Rhythm Quiz",
  "chord-visual": "Chord Visual",
  "chord-ear": "Chord Ear",
  "pitch-visual": "Pitch Visual",
  "pitch-ear": "Pitch Ear",
};

function levelDetails(row: LeaderboardRow) {
  const segments: string[] = [];
  for (const [key, value] of Object.entries(row.detail)) {
    const appendExam = (exam: string, detail: ExamLeaderboardDetail) => {
      const levels = detail.levelScores.filter(level => level.mastered && level.masteryScore !== null).map(level => `L${level.level} (${level.masteryScore}%)`).join(", ");
      segments.push(`${examNames[exam] ?? exam} · ${levels}`);
    };
    if ("masteredLevels" in value) appendExam(key, value);
    else for (const [exam, detail] of Object.entries(value.detail)) {
      appendExam(exam, detail);
    }
  }
  return segments.join("  ·  ");
}

function Leaderboard() {
  const account = useAccount();
  const [selected, setSelected] = useState("overall");
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/leaderboard", { credentials: "same-origin", cache: "no-cache" })
      .then(response => {
        if (!response.ok) throw new Error("unavailable");
        return response.json();
      })
      .then(result => { if (active) setData(result as LeaderboardData); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  const rows = data?.tabs[selected] ?? [];
  return (
    <section className="leaderboard-section" aria-labelledby="leaderboard-title">
      <div className="leaderboard-heading">
        <div><span className="leaderboard-kicker">THAIKEYBOARD · MUSIC TRAINING</span><h2 id="leaderboard-title">Bảng xếp hạng TOP 10</h2><p>{data?.disclaimer ?? "Điểm được tính từ các Level đã thành thạo, có trọng số tăng theo độ khó."}</p></div>
      </div>
      <label className="leaderboard-filter">
        <span>Bảng xếp hạng</span>
        <select value={selected} onChange={event => setSelected(event.target.value)}>
          {leaderboardTabs.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      <div aria-live="polite">
      {error ? <p className="leaderboard-empty" role="status">Bảng xếp hạng hiện chưa tải được. Hãy thử làm mới trang.</p> : !data ? <p className="leaderboard-empty" role="status">Đang tải bảng xếp hạng…</p> : rows.length === 0 ? <div className="leaderboard-empty leaderboard-empty-state">
        <Trophy aria-hidden="true" />
        <div><strong>Chưa có học viên đủ điều kiện</strong><p>Thi Scored để đạt Level thành thạo, sau đó bật tham gia và đặt tên công khai trong hồ sơ.</p>
        {account.status === "ready" && (account.user
          ? <Link href="/member/profile">Mở hồ sơ thành viên</Link>
          : <a href={loginUrl("/member/profile")} target="_top">Đăng nhập để tham gia</a>)}</div>
      </div> : (
        <>
        <div className="leaderboard-column-headings"><span>Học viên · Level đã thành thạo</span><strong>Điểm xếp hạng</strong></div>
        <ol className="leaderboard-list">
          {rows.map((row, index) => <li key={index} className={row.rank <= 3 ? `leaderboard-place place-${row.rank}` : "leaderboard-place"}>
            <span className="leaderboard-rank" aria-label={`Hạng ${row.rank}`}>{row.rank <= 3 && <Medal aria-hidden="true" />}{row.rank}</span>
            <span className="leaderboard-person"><strong>{row.name}</strong><small>{levelDetails(row)}</small></span>
            <strong className="leaderboard-score">{row.score.toFixed(2)}<small>/100</small></strong>
          </li>)}
        </ol>
        </>
      )}
      </div>
      {rows.length > 0 && account.user && <p className="leaderboard-opt-in-note">Quản lý tham gia trong <Link href="/member/profile">Hồ sơ thành viên</Link>.</p>}
    </section>
  );
}

export default function Home() {
  const account = useAccount();
  const progress = readPracticeProgress();
  const accuracy = progress.questionsAnswered ? Math.round(progress.correctAnswers / progress.questionsAnswered * 100) : 0;
  const modules = getTrainingModules();
  return (
    <div className="training-app landing-app">
      <TrainingHeader />
      <main className="landing-main">
        <section className="landing-hero">
          <div className="hero-copy">
            <h1>Học nhạc cùng <em>THAIKEYBOARD</em></h1>
            <p>Tập đọc nốt trên khuông, gõ tiết tấu theo nhịp và luyện tai nghe qua các bài nhận biết hợp âm, cao độ và quãng nhạc.</p>
            <AcademyIntroduction />
          </div>
          <div className="hero-notation" aria-hidden="true">

            <svg viewBox="0 0 520 270" role="presentation">
              <g className="hero-staff-lines"><line x1="22" y1="75" x2="485" y2="75" /><line x1="22" y1="99" x2="485" y2="99" /><line x1="22" y1="123" x2="485" y2="123" /><line x1="22" y1="147" x2="485" y2="147" /><line x1="22" y1="171" x2="485" y2="171" /></g>
              <text x="36" y="164" className="hero-treble-clef">𝄞</text>
              <ellipse cx="297" cy="171" rx="17" ry="12" transform="rotate(-18 297 171)" className="hero-notehead" />
              <line x1="312" y1="171" x2="312" y2="95" className="hero-stem" />
              <path d="M312 95 C350 97 360 121 342 138" className="hero-flag" />
              <circle cx="406" cy="112" r="6" className="hero-note-spark" /><circle cx="431" cy="94" r="3" className="hero-note-spark light" /><circle cx="442" cy="131" r="4" className="hero-note-spark light" />
              <text x="369" y="213" className="hero-note-name">Mi₄</text>
              <path d="M347 212 C379 231 427 230 448 204" className="hero-swoosh" />
            </svg>

          </div>
        </section>

        <Leaderboard />

        <section className="module-section" id="modules" aria-labelledby="modules-title">
          <h2 id="modules-title">Chọn một bài học</h2>
          {account.status === "ready" && !account.user && progress.questionsAnswered > 0 && (
            <div className="platform-progress" aria-label="Tiến trình luyện tập tổng hợp">
              <span>TIẾN TRÌNH LUYỆN TẬP CỦA BẠN</span><strong>{progress.questionsAnswered} <small>câu đã luyện</small></strong><small>{progress.sessionsCompleted} lượt hoàn thành · {accuracy}% câu trả lời đúng</small>
            </div>
          )}
          <div className="module-catalog">
            {modules.map(module => {
              const content = <>
                <span className="module-card-icon"><module.Icon size={26} aria-hidden="true" /></span>
                <div className="module-card-main">
                  <h3 id={module.id}>{module.name}</h3>
                  <p>{module.description}</p>
                </div>
              </>;
              return (
                <article key={module.id} aria-labelledby={module.id}>
                  {module.status === "active" ? (
                    <Link href={module.path} className="catalog-tile" aria-labelledby={module.id}>
                      {content}<ArrowRight size={18} aria-hidden="true" />
                    </Link>
                  ) : <div className="catalog-tile">{content}<small>Sắp ra mắt</small></div>}
                </article>
              );
            })}
          </div>
        </section>

        <AcademyBanner />
        <ArrangerStudioBanner />
        <TrainingFooter />
      </main>
    </div>
  );
}
