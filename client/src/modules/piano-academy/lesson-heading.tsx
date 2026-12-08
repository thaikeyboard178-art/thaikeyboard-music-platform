import React from "react";

export function LessonHeading({
  number,
  title,
  intro,
}: {
  number: number;
  title: string;
  intro: string;
}) {
  return (
    <header className="book-heading">
      <div className="book-kicker">Piano Course Book 1 / Chương I</div>
      <h1>
        <em aria-hidden="true">{String(number).padStart(2, "0")}.</em> {title}
      </h1>
      {intro && <p className="book-intro">{intro}</p>}
    </header>
  );
}
