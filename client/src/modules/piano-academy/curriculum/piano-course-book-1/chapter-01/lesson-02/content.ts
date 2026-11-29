import type { LessonMetadata } from "../../../../lesson-definition";
import { lessonOne } from "../lesson-01/content";

export const lessonTwo = {
  bookId: lessonOne.bookId,
  chapterId: lessonOne.chapterId,
  id: "lesson-02",
  title: "Làm quen với khuông nhạc",
  playerTitle: "Bài 02. Làm quen với khuông nhạc",
  homeTitle: "Bài 02 — Làm quen với khuông nhạc",
  tocLabel: "Bài 02 · Làm quen với khuông nhạc",
  visibility: "published",
  completionPolicy: { type: "all-pages" },
  plannedPageCount: 8,
  book: lessonOne.book,
  chapter: lessonOne.chapter,
  pages: [
    {
      id: "page-01",
      pageNumber: 1,
      title: "Làm quen với khuông nhạc",
      text: "Khám phá khuông nhạc, khóa Sol và vị trí nốt Đô giữa.",
      status: "available",
      completion: "exercise",
    },
  ],
} as const satisfies LessonMetadata;
