import React from "react";
import { lessonOne } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { DiscoveryLesson } from "./discovery-lesson";
import { KeyboardLesson } from "./keyboard-lesson";
import { NaturalNotesLesson } from "./natural-notes-lesson";
import { OctaveCLesson } from "./octave-c-lesson";
import { PostureLesson } from "./posture-lesson";
import { FingeringLesson } from "./fingering-lesson";
import { TempoLesson } from "./tempo-lesson";
import { ReviewLesson } from "./review-lesson";
import { useAcademyStorage } from "./academy-storage";
import { LessonHeading } from "./lesson-heading";
import type { LessonDefinition, PageRendererProps } from "./lesson-definition";

type Binding = Pick<
  LessonDefinition["pages"][number],
  "Render" | "className" | "focusTitle"
>;

function DiscoveryPage({ volume, progress, next }: PageRendererProps) {
  const { stores } = useAcademyStorage(lessonOne);
  return (
    <DiscoveryLesson
      volume={volume}
      completed={progress.discoveryTasks}
      next={next}
      record={stores.progress.recordDiscovery}
    />
  );
}

const bindings: Record<(typeof lessonOne.pages)[number]["component"], Binding> =
  {
    introduction: {
      className: "intro-page",
      Render: props => (props.active ? <DiscoveryPage {...props} /> : null),
    },
    keyboard: {
      className: "keyboard-groups-page",
      focusTitle: "Cấu tạo bàn phím",
      Render: ({ active, volume, openPiano, explain, onPass }) => (
        <KeyboardLesson
          active={active}
          volume={volume}
          openPiano={openPiano}
          explain={explain}
          onComplete={onPass}
        />
      ),
    },
    "natural-notes": {
      className: "natural-notes-page",
      Render: ({ page, active, volume, onPass }) => (
        <>
          <LessonHeading
            number={page.pageNumber}
            title={page.title}
            intro={page.text}
          />
          <NaturalNotesLesson
            active={active}
            volume={volume}
            onComplete={onPass}
          />
        </>
      ),
    },
    "octave-c": {
      className: "octave-page",
      Render: ({ page, active, volume, onPass }) => (
        <OctaveCLesson
          title={page.title}
          intro={page.text}
          active={active}
          volume={volume}
          onComplete={onPass}
        />
      ),
    },
    posture: {
      className: "posture-page",
      Render: ({ page, progress, onPass }) => (
        <PostureLesson
          completed={progress.passedExercisePageIds.includes(page.id)}
          onComplete={onPass}
        />
      ),
    },
    fingering: { className: "fingering-page", Render: FingeringLesson },
    tempo: { className: "tempo-page", Render: TempoLesson },
    review: {
      className: "review-page",
      Render: ({ progress, onPage, openQuiz }) => (
        <ReviewLesson
          progress={progress}
          onPage={index => onPage(lessonOne.pages[index].id)}
          openQuiz={openQuiz}
        />
      ),
    },
  };

export const lessonOneDefinition: LessonDefinition = {
  ...lessonOne,
  pages: lessonOne.pages.map(page => ({
    ...page,
    ...bindings[page.component],
  })),
};
