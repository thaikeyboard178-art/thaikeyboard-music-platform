import type { LessonMetadata } from "../../../../lesson-definition";
import { lessonOneQuiz } from "./quiz";

export const book = {
  id: "piano-course-book-1",
  title: "Piano Course Book 1 — Tập 1: Căn bản nhập môn",
  chapters: [
    {
      id: "chapter-01",
      title: "Làm quen với Piano",
      lessons: [
        {
          id: "lesson-01",
          title: "Khám phá đàn Piano",
          pages: [
            {
              id: "page-01",
              pageNumber: 1,
              status: "available",
              component: "introduction",
              title: "Khám phá đàn Piano",
              text: "Làm quen với bàn phím và khám phá những âm thanh đầu tiên.",
            },
            {
              id: "page-02",
              pageNumber: 2,
              status: "available",
              component: "keyboard",
              title: "Cấu tạo bàn phím Piano",
              text: "Các phím đen xuất hiện luân phiên theo nhóm hai và nhóm ba.",
            },
            {
              id: "page-03",
              pageNumber: 3,
              status: "available",
              component: "natural-notes",
              title: "Bảy nốt nhạc và quy luật lặp lại",
              text: "Bảy tên nốt nhạc lặp lại theo cùng một thứ tự trên bàn phím Piano.",
            },
            {
              id: "page-04",
              pageNumber: 4,
              status: "available",
              component: "octave-c",
              title: "Các nốt nhạc trên bàn phím Piano",
              text: "Khám phá các nốt Đô ở nhiều âm vực và tìm những nốt khác từ vị trí Đô.",
            },
            {
              id: "page-05",
              pageNumber: 5,
              status: "available",
              component: "posture",
              title: "Tư thế ngồi và cách đặt bàn tay",
              text: "Tư thế thoải mái giúp đôi tay chuyển động tự nhiên khi chơi Piano.",
            },
            {
              id: "page-06",
              pageNumber: 6,
              status: "available",
              component: "fingering",
              title: "Số ngón tay và vị trí đặt tay ban đầu",
              text: "Nhận biết số ngón tay và vị trí đặt hai tay trên bàn phím.",
            },
            {
              id: "page-07",
              pageNumber: 7,
              status: "available",
              component: "tempo",
              title: "Nhịp và tốc độ luyện tập",
              text: "Nghe phách đều và chơi năm nốt ở tốc độ phù hợp.",
            },
            {
              id: "page-08",
              pageNumber: 8,
              title: "Tổng kết bài học",
              status: "available",
              component: "review",
              text: "Cùng nhìn lại những gì bạn đã học và kiểm tra kiến thức trước khi hoàn thành Bài 01.",
            },
          ],
        },
      ],
    },
  ],
} as const;

const chapter = book.chapters[0];
export const lessonOne = {
  ...chapter.lessons[0],
  bookId: book.id,
  chapterId: chapter.id,
  playerTitle: "Bài 01. Khám phá đàn Piano",
  homeTitle: "Bài 01 — Khám phá đàn Piano",
  tocLabel: "Bài 01 — Khám phá đàn Piano",
  contentsTitles: {
    5: "Tư thế ngồi và đặt tay",
    6: "Số ngón tay và vị trí đặt tay",
    8: "Tổng kết Bài 01",
  },
  visibility: "published",
  storageCompatibility: "pa-10a",
  discoveryPageId: "page-01",
  completionPolicy: {
    type: "all-pages-and-quiz",
    pageId: "page-08",
    quiz: lessonOneQuiz,
  },
  book: {
    route: "book-1",
    number: 1,
    title: book.title,
    subtitle: "Căn bản nhập môn",
    playerLabel: "Tập 1 – Căn bản nhập môn",
    description:
      "Làm quen với đàn Piano, đọc nốt nhạc, luyện ngón, nhịp điệu và từng bước thực hành những bài nhạc đầu tiên.",
  },
  chapter: {
    title: chapter.title,
    tocLabel: "Chương I — Làm quen với Piano",
    homeLabel: "Chương I — Làm quen với Piano",
  },
} satisfies LessonMetadata;

export interface LessonNote {
  studentId: string;
  lessonId: string;
  text: string;
  createdAt: string;
}
export interface LessonJournal {
  lessonId: string;
  studentId: string;
  entries: readonly LessonNote[];
}
export interface TeacherReview {
  teacherId: string;
  studentId: string;
  lessonId: string;
  status: "Cần luyện tập thêm" | "Đạt" | "Xuất sắc";
  comment: string;
  evaluatedAt: string;
}
