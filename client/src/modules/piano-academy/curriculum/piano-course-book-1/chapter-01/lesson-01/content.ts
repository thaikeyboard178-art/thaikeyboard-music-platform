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
            ...[
              "Tư thế ngồi và đặt tay",
              "Số ngón tay và những nốt đầu tiên",
              "Nhịp và tốc độ luyện tập",
              "Ôn tập và tổng kết",
            ].map((title, index) => ({
              id: "page-0" + (index + 5),
              pageNumber: index + 5,
              title,
              status: "pending",
              component: "placeholder",
              text: "",
            })),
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
