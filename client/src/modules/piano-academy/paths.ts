import type { LessonMetadata } from "./lesson-definition";

export const academyPath = "/piano-academy";
export const academyLessonRoute =
  academyPath + "/:bookRoute/:chapterId/:lessonId";
export const firstLessonPath = academyPath + "/book-1/chapter-01/lesson-01";

export function lessonPath(lesson: LessonMetadata) {
  return [academyPath, lesson.book.route, lesson.chapterId, lesson.id].join(
    "/"
  );
}
