import React from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";
import { lessonPath } from "./paths";
import { lessonRegistry } from "./lesson-registry";
import type { LessonMetadata } from "./lesson-definition";
import { getLessonCompletionStatus } from "./lesson-progress";
import {
  AcademyStorage,
  UnsavedProgress,
  useAcademyBookStorage,
} from "./academy-storage";
import { BookContents } from "./book-contents";
import { bookPageLink, bookPlan } from "./book-plan";
import "./academy-home.css";

const volumes = [1, 2, 3, 4] as const;

export default function AcademyHome() {
  return (
    <AcademyStorage>
      <AcademyHomeContent />
    </AcademyStorage>
  );
}

export function AcademyHomeContent({
  lessons = lessonRegistry.published,
}: { lessons?: readonly LessonMetadata[] } = {}) {
  const published = lessons.filter(lesson => lesson.visibility === "published");
  const books = new Map(published.map(lesson => [lesson.bookId, lesson.book]));
  return (
    <div className="academy-home">
      <header className="academy-mast">
        <span>
          <b>THAIKEYBOARD</b> / Piano Academy
        </span>
        <Link href="/">
          <ArrowLeft size={16} /> Trang chủ Music Platform
        </Link>
      </header>
      <main className="academy-shelf">
        {[...books.keys()].map(id => (
          <BookCover
            key={id}
            lessons={published.filter(lesson => lesson.bookId === id)}
          />
        ))}
        <div className="academy-upcoming">
          {volumes
            .filter(
              number =>
                ![...books.values()].some(book => book.number === number)
            )
            .map(volume => (
              <section key={volume}>
                <span aria-hidden="true" className="academy-book-spine">
                  {volume}
                </span>
                <div>
                  <h2>Piano Course Book {volume}</h2>
                  <p>Sắp ra mắt</p>
                </div>
              </section>
            ))}
        </div>
      </main>
    </div>
  );
}

function BookCover({ lessons }: { lessons: readonly LessonMetadata[] }) {
  const states = useAcademyBookStorage(lessons);
  const pages = bookPlan(lessons);
  const { book, bookId } = lessons[0];
  const targets = states
    .flatMap(({ lesson, stores, progress, quiz }) => {
      const status = getLessonCompletionStatus(lesson, progress, quiz.result);
      if (status === "completed") return [];
      const policy = lesson.completionPolicy;
      const quizPage =
        status === "quiz-required" && policy.type === "all-pages-and-quiz"
          ? policy.pageId
          : undefined;
      const last = progress.lastVisitedPageId;
      const pageId =
        quizPage ??
        (last && progress.pages[last]?.status === "in_progress"
          ? last
          : stores.progress.nextPage(progress));
      const page = pages.find(
        page =>
          page.lesson === lesson && page.pageId === pageId && page.available
      );
      if (!page) return [];
      return [
        {
          page,
          recent: progress.updatedAt ?? "",
          href: quizPage
            ? lessonPath(lesson) + "?review=quiz"
            : bookPageLink(page),
        },
      ];
    })
    .sort((a, b) => b.recent.localeCompare(a.recent));
  const target = targets[0];
  const first = pages.find(page => page.available);
  const contentsId = bookId + "-contents";
  return (
    <>
      <section className="academy-volume" aria-labelledby={bookId + "-title"}>
        <div className="academy-cover" aria-hidden="true">
          <small>THAIKEYBOARD</small>
          <strong>
            Piano
            <br />
            Course Book
          </strong>
          <b>{book.number}</b>
          <div className="academy-cover-keys" />
        </div>
        <div className="academy-volume-copy">
          <p className="academy-series">Piano Course Book {book.number}</p>
          <h1 id={bookId + "-title"}>{book.subtitle}</h1>
          <p>{book.description}</p>
          {states.some(
            ({ progress, quiz }) => !progress.saved || !quiz.saved
          ) && <UnsavedProgress />}
          <div className="academy-book-actions">
            {(target || first) && (
              <Link href={target?.href ?? bookPageLink(first!)}>
                {target ? "Tiếp tục học" : "Xem lại"}
              </Link>
            )}
            <a href={"#" + contentsId}>Mục lục</a>
          </div>
          {target?.recent && (
            <p className="academy-resume">
              Trang {String(target.page.bookPageNumber).padStart(2, "0")} ·{" "}
              {target.page.title}
            </p>
          )}
        </div>
      </section>
      <section
        id={contentsId}
        className="academy-book-contents"
        aria-labelledby={contentsId + "-title"}
      >
        <h2 id={contentsId + "-title"}>Mục lục</h2>
        <BookContents
          lessons={lessons}
          pages={pages}
          current={target?.recent ? target.page : undefined}
          accordion
        />
      </section>
    </>
  );
}
