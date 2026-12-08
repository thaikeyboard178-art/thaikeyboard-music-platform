import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Link } from "wouter";
import { useAcademyBookStorage } from "./academy-storage";
import type { BookPage } from "./book-plan";
import { bookPageLink } from "./book-plan";
import { lessonStorageKey, type LessonMetadata } from "./lesson-definition";
import "./book-contents.css";

const pageNumber = (number: number) => String(number).padStart(2, "0");

export function BookContents({
  lessons,
  pages,
  current,
  accordion = false,
  onPage,
}: {
  lessons: readonly LessonMetadata[];
  pages: readonly BookPage[];
  current?: BookPage;
  accordion?: boolean;
  onPage?: (page: BookPage) => void;
}) {
  const idPrefix = useId();
  const [openLesson, setOpenLesson] = useState<string | null>(null);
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
            .map(({ lesson, progress }) => {
              const lessonPages = pages.filter(page => page.lesson === lesson);
              const key = lessonStorageKey(lesson);
              const sectionId = idPrefix + key;
              const expanded = openLesson === key;
              const list = (
                <ul id={sectionId} hidden={accordion && !expanded}>
                  {lessonPages.map(page => {
                    const title = `Trang ${pageNumber(page.bookPageNumber)} — ${page.title}`;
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
                    const currentPage = current === page ? "page" : undefined;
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
                            aria-current={currentPage}
                            aria-label={label}
                            onClick={() => onPage(page)}
                          >
                            {content}
                          </button>
                        ) : (
                          <Link
                            className="entry"
                            href={bookPageLink(page)}
                            aria-current={currentPage}
                            aria-label={label}
                          >
                            {content}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              );
              if (!accordion)
                return (
                  <details
                    key={key}
                    open={lesson === (current?.lesson ?? lessons[0])}
                  >
                    <summary>{lesson.tocLabel}</summary>
                    {list}
                  </details>
                );
              const start = pageNumber(lessonPages[0].bookPageNumber);
              const end = pageNumber(
                lessonPages[lessonPages.length - 1].bookPageNumber
              );
              return (
                <div className="book-contents-group" key={key}>
                  <h4>
                    <button
                      type="button"
                      aria-controls={sectionId}
                      aria-expanded={expanded}
                      onClick={() => setOpenLesson(expanded ? null : key)}
                    >
                      <ChevronDown size={18} aria-hidden="true" />
                      {lesson.tocLabel} ({start}–{end})
                    </button>
                  </h4>
                  {list}
                </div>
              );
            })}
        </section>
      ))}
    </nav>
  );
}
