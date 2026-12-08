import React from "react";
import { Check } from "lucide-react";
import { Keyboard } from "./keyboard";
import { LessonHeading } from "./lesson-heading";
import type { DiscoveryTask } from "./lesson-progress";
import { lessonOne as lesson } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";

const tasks = [
  ["white", "Chạm một phím trắng."],
  ["black", "Chạm một phím đen."],
  ["chord", "Chơi ít nhất hai nốt đồng thời."],
] as const;

export function DiscoveryLesson({
  volume,
  completed,
  record,
  next,
}: {
  volume: number;
  completed: DiscoveryTask[];
  record: (task: DiscoveryTask, chord: boolean) => void;
  next: () => void;
}) {
  const page = lesson.pages[0];
  return (
    <>
      <LessonHeading number={1} title={page.title} intro={page.text} />
      <section className="teaching-card">
        <h2>Chạm phím để nghe tiếng Piano</h2>
        <Keyboard
          group={0}
          volume={volume}
          onPress={(black, chord) => record(black ? "black" : "white", chord)}
        />
      </section>
      <section className="discovery-challenge">
        <h2>Thử chơi đàn Piano</h2>
        <ul>
          {tasks.map(([id, label]) => {
            const done = completed.includes(id);
            return (
              <li key={id} data-completed={done}>
                {done && (
                  <>
                    <Check aria-hidden="true" />
                    <span className="sr-only">Đã hoàn thành. </span>
                  </>
                )}
                {label}
              </li>
            );
          })}
        </ul>
        <div className="discovery-next">
          <p aria-live="polite">
            {completed.length === tasks.length &&
              "Bạn đã khám phá những âm thanh đầu tiên trên đàn Piano!"}
          </p>
          <div className="task-actions">
            <button type="button" onClick={next}>
              Tiếp tục — Cấu tạo bàn phím
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
