import { lessonTwo } from "./curriculum/piano-course-book-1/chapter-01/lesson-02/content";
import type { LessonDefinition } from "./lesson-definition";
import { StaffIntroLesson } from "./staff-intro-lesson";
import { TrebleNotesLesson } from "./treble-notes-lesson";

export const lessonTwoDefinition: LessonDefinition = {
  ...lessonTwo,
  pages: [
    {
      ...lessonTwo.pages[0],
      className: "staff-intro-page",
      Render: StaffIntroLesson,
    },
    {
      ...lessonTwo.pages[1],
      className: "staff-intro-page treble-notes-page",
      Render: TrebleNotesLesson,
    },
  ],
};
