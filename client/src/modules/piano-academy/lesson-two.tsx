import React from "react";
import { lessonTwo } from "./curriculum/piano-course-book-1/chapter-01/lesson-02/content";
import type { LessonDefinition } from "./lesson-definition";
import { StaffIntroLesson } from "./staff-intro-lesson";
import { BassNotesLesson, TrebleNotesLesson } from "./treble-notes-lesson";
import { PianoReadingLesson } from "./piano-reading-lesson";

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
    {
      ...lessonTwo.pages[2],
      className: "piano-reading-page",
      Render: props => <PianoReadingLesson {...props} mode="values" />,
    },
    {
      ...lessonTwo.pages[3],
      className: "piano-reading-page",
      Render: PianoReadingLesson,
    },
    {
      ...lessonTwo.pages[4],
      className: "staff-intro-page treble-notes-page",
      Render: BassNotesLesson,
    },
    {
      ...lessonTwo.pages[5],
      className: "piano-reading-page",
      Render: props => (
        <PianoReadingLesson {...props} mode="first" hand="left" />
      ),
    },
    {
      ...lessonTwo.pages[6],
      className: "piano-reading-page",
      Render: props => <PianoReadingLesson {...props} hand="left" />,
    },
    {
      ...lessonTwo.pages[7],
      className: "piano-reading-page",
      Render: props => <PianoReadingLesson {...props} mode="alternating" />,
    },
  ],
};
