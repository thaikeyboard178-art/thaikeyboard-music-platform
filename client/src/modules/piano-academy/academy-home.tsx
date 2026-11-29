import React, { useId } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { lessonPath } from "./paths";
import { lessonRegistry } from "./lesson-registry";
import type { LessonMetadata } from "./lesson-definition";
import { getLessonCompletionStatus } from "./lesson-progress";
import {
  AcademyStorage,
  UnsavedProgress,
  useAcademyStorage,
} from "./academy-storage";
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
        <h1>Hành trình học Piano của bạn</h1>
        {[...books].map(([bookId, book]) => (
          <section
            key={bookId}
            className="academy-volume"
            aria-labelledby={bookId + "-title"}
          >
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
              <h2 id={bookId + "-title"}>{book.subtitle}</h2>
              <p>{book.description}</p>
              {published
                .filter(lesson => lesson.bookId === bookId)
                .map(lesson => (
                  <LessonCard key={lessonPath(lesson)} lesson={lesson} />
                ))}
            </div>
          </section>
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

function LessonCard({ lesson }: { lesson: LessonMetadata }) {
  const titleId = useId();
  const { stores, progress, quiz } = useAcademyStorage(lesson);
  const storedStatus = getLessonCompletionStatus(lesson, progress, quiz.result);
  const pageCount = lesson.plannedPageCount ?? lesson.pages.length;
  const hasUnpublishedPages = lesson.pages.length < pageCount;
  const status =
    hasUnpublishedPages && storedStatus === "completed"
      ? "in-progress"
      : storedStatus;
  const resume = lesson.pages.find(
    page => page.id === stores.progress.nextPage(progress)
  );
  const path = lessonPath(lesson);
  const finishedAvailablePages =
    status === "in-progress" && !resume && hasUnpublishedPages;
  return (
    <section className="academy-lesson" aria-labelledby={titleId}>
      <small>{lesson.chapter.homeLabel}</small>
      <strong id={titleId}>{lesson.homeTitle}</strong>
      {(!progress.saved || !quiz.saved) && <UnsavedProgress />}
      {status !== "not-started" && (
        <p>
          {status === "completed" ? (
            "Đã hoàn thành"
          ) : (
            <>
              Đã học xong {stores.progress.completedCount(progress)}/{pageCount}{" "}
              trang
              {status === "quiz-required" && (
                <>
                  <br />
                  Tiếp tục với bài kiểm tra kiến thức cuối bài.
                </>
              )}
              {resume && (
                <>
                  <br />
                  Trang {resume.pageNumber} · {resume.title}
                </>
              )}
            </>
          )}
        </p>
      )}
      <div className="academy-lesson-actions">
        <Link
          href={
            status === "quiz-required"
              ? path + "?review=quiz"
              : status === "in-progress" && !finishedAvailablePages
                ? path + "?resume=1"
                : status === "not-started"
                  ? path
                  : path + "?start=1"
          }
        >
          {status === "not-started"
            ? "Bắt đầu học"
            : status === "completed" || finishedAvailablePages
              ? "Xem lại"
              : "Tiếp tục học"}
          <ArrowUpRight size={19} />
        </Link>
        {status !== "not-started" && !finishedAvailablePages && (
          <Link href={path + "?start=1"}>Học lại từ đầu</Link>
        )}
      </div>
    </section>
  );
}
