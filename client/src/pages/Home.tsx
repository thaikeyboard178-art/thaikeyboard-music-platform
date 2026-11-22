import React from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { getTrainingModules } from "@/app/moduleRegistry";
import { TrainingHeader, TrainingFooter } from "@/app/TrainingShell";
import { useAccount } from "@/features/member/account";
import { readPracticeProgress } from "@/features/training/progress";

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

        <TrainingFooter />
      </main>
    </div>
  );
}
