export const book = {
  id: "piano-course-book-1",
  title: "Piano Course Book 1 — Tập 1: Căn bản nhập môn",
  chapters: [
    {
      id: "chapter-01",
      title: "Làm quen với đàn",
      lessons: [
        {
          id: "lesson-01",
          title: "Khám phá bàn phím",
          pages: [
            {
              id: "page-01",
              title: "Khám phá bàn phím",
              text: "Đặt tay nhẹ nhàng trên đàn. Hãy quan sát những phím đen trước khi thử chơi.",
            },
            {
              id: "page-02",
              title: "Cấu tạo bàn phím Piano",
              text: "Phím trắng nằm liền nhau. Phím đen ngắn hơn, nằm cao hơn và xen giữa một số phím trắng.",
            },
          ],
        },
      ],
    },
  ],
};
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
