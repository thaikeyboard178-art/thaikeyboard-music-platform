import type { LessonMetadata } from "../../../../lesson-definition";
import { lessonOne } from "../lesson-01/content";

export const lessonTwo = {
  bookId: lessonOne.bookId,
  chapterId: lessonOne.chapterId,
  id: "lesson-02",
  title: "Đọc nốt nhạc trên khuông nhạc",
  playerTitle: "Bài 02. Đọc nốt nhạc trên khuông nhạc",
  homeTitle: "Bài 02 — Đọc nốt nhạc trên khuông nhạc",
  tocLabel: "Bài 02 — Đọc nốt nhạc trên khuông nhạc",
  visibility: "published",
  completionPolicy: { type: "all-pages" },
  plannedPageCount: 8,
  // Backlog Bài 02: luyện Random tay phải C4–G4. Chưa gán số trang.
  contentsTitles: {
    5: "Làm quen với khóa Fa",
    6: "Luyện đọc khóa Fa — Tay trái",
    7: "Luyện đọc hai khóa luân phiên",
    8: "Tổng kết Bài 02",
  },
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
    {
      id: "page-02",
      pageNumber: 2,
      title: "Bảy nốt nhạc trên khóa Sol",
      text: "Khám phá vị trí bảy nốt Đô, Rê, Mi, Fa, Sol, La, Si trên khuông nhạc và nghe âm thanh tương ứng trên đàn Piano.",
      status: "available",
      completion: "exercise",
    },
    {
      id: "page-03",
      pageNumber: 3,
      title: "Nốt đen, nốt trắng và bài tập đầu tiên",
      text: "Nghe hai trường độ và đọc bài Piano đầu tiên trong nhịp 2/4.",
      status: "available",
      completion: "exercise",
    },
    {
      id: "page-04",
      pageNumber: 4,
      title: "Luyện tập Piano — Tay phải",
      text: "Luyện đọc nốt nhạc và phối hợp các ngón tay phải thông qua ba bài tập bắt buộc. Bạn có thể luyện thêm với bài tập ngẫu nhiên.",
      status: "available",
      completion: "exercise",
    },
  ],
} as const satisfies LessonMetadata;
