import React from "react";
import { Link } from "wouter";
import { useAcademyBookStorage } from "./academy-storage";
import type { BookPage } from "./book-plan";
import { bookPageLink } from "./book-plan";
import type { LessonMetadata } from "./lesson-definition";
import "./book-contents.css";

export function BookContents({
  lessons,
  pages,
  current,
  defaultLesson = current?.lesson,
  onPage,
}: {
  lessons: readonly LessonMetadata[];
  pages: readonly BookPage[];
  current?: BookPage;
  defaultLesson?: LessonMetadata;
  onPage?: (page: BookPage) => void;
}) {
  const states = useAcademyBookStorage(lessons);
  const chapters = new Map(
    lessons.map(lesson => [lesson.chapterId, lesson.chapter])
  );
  return (
    <nav className="book-contents" aria-label="Mục lục sách">
      {[...chapters].map(([id, chapter]) => (
        <section key={id}>
          <h3>{chapter.tocLabel}</h3>
          {states
            .filter(({ lesson }) => lesson.chapterId === id)
            .map(({ lesson, progress }) => (
              <details
                key={lesson.id}
                open={lesson === (defaultLesson ?? lessons[0])}
              >
                <summary>{lesson.tocLabel}</summary>
                <ul>
                  {pages
                    .filter(page => page.lesson === lesson)
                    .map(page => {
                      const title = `Trang ${String(page.bookPageNumber).padStart(2, "0")} — ${page.title}`;
                      const status =
                        page.available && page.pageId
                          ? progress.pages[page.pageId]?.status
                          : undefined;
                      const symbol =
                        status === "completed"
                          ? "✓"
                          : status === "skipped"
                            ? "✕"
                            : null;
                      const description =
                        status === "completed" ? "đã học xong" : "đã bỏ qua";
                      const label = symbol ? `${title}, ${description}` : title;
                      const content = (
                        <>
                          <span>{title}</span>
                          {symbol && (
                            <span
                              aria-hidden="true"
                              className="lesson-page-symbol"
                              data-status={status}
                            >
                              {symbol}
                            </span>
                          )}
                        </>
                      );
                      return (
                        <li key={page.bookPageNumber}>
                          {!page.available ? (
                            <span className="entry" aria-disabled="true">
                              {content}
                              <small>Chưa triển khai</small>
                            </span>
                          ) : onPage ? (
                            <button
                              type="button"
                              className="entry"
                              aria-current={
                                current === page ? "page" : undefined
                              }
                              aria-label={label}
                              onClick={() => onPage(page)}
                            >
                              {content}
                            </button>
                          ) : (
                            <Link
                              className="entry"
                              href={bookPageLink(page)}
                              aria-label={label}
                            >
                              {content}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                </ul>
              </details>
            ))}
        </section>
      ))}
    </nav>
  );
}
