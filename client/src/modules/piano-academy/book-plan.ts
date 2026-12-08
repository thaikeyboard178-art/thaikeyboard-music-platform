import type { LessonMetadata } from "./lesson-definition";
import { lessonPath } from "./paths";

export type BookPage = {
  lesson: LessonMetadata;
  pageId?: string;
  lessonPageIndex: number;
  bookPageNumber: number;
  title: string;
  available: boolean;
};

export function bookPlan(lessons: readonly LessonMetadata[]) {
  let offset = 0;
  return lessons.flatMap(lesson => {
    const count =
      lesson.plannedPageCount ??
      Math.max(...lesson.pages.map(page => page.pageNumber));
    const byNumber = new Map(lesson.pages.map(page => [page.pageNumber, page]));
    const pages = Array.from(
      { length: count },
      (_, lessonPageIndex): BookPage => {
        const number = lessonPageIndex + 1;
        const page = byNumber.get(number);
        return {
          lesson,
          pageId: page?.id,
          lessonPageIndex,
          bookPageNumber: offset + number,
          title:
            lesson.contentsTitles?.[number] ?? page?.title ?? "Chưa triển khai",
          available: page?.status === "available",
        };
      }
    );
    offset += count;
    return pages;
  });
}

export function bookPageLink(page: BookPage) {
  return lessonPath(page.lesson) + "?page=" + encodeURIComponent(page.pageId!);
}
