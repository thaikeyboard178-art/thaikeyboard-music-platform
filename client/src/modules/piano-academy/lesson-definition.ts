import type { ComponentType } from "react";
import type { LessonProgress } from "./lesson-progress";

export type QuizQuestion = {
  prompt: string;
  choices: readonly string[];
  correct: number;
  explanation: string;
};

export type QuizDefinition = {
  id: string;
  version: number;
  passingScore: number;
  questions: readonly QuizQuestion[];
};

export type CompletionPolicy =
  | { type: "all-pages" }
  | { type: "all-pages-and-quiz"; pageId: string; quiz: QuizDefinition };

export type LessonPage = {
  id: string;
  pageNumber: number;
  title: string;
  text: string;
  status: "available" | "pending";
  completion?: "exercise";
};

export type ProgressDefinition = {
  bookId: string;
  chapterId: string;
  id: string;
  pages: readonly LessonPage[];
  discoveryPageId?: string;
  storageCompatibility?: "pa-10a";
};

export type LessonMetadata = ProgressDefinition & {
  title: string;
  playerTitle: string;
  homeTitle: string;
  visibility: "published" | "draft";
  revision?: string;
  plannedPageCount?: number;
  contentsTitles?: Readonly<Partial<Record<number, string>>>;
  completionPolicy: CompletionPolicy;
  book: {
    route: string;
    number: number;
    title: string;
    subtitle: string;
    playerLabel: string;
    description: string;
  };
  chapter: { title: string; tocLabel: string; homeLabel: string };
  tocLabel: string;
};

export type PageRendererProps = {
  page: LessonPage;
  bookPageNumber?: number;
  active: boolean;
  volume: number;
  progress: LessonProgress;
  openQuiz: boolean;
  onPass: () => void;
  next: () => void;
  onPage: (pageId: string) => void;
  openPiano: (trigger?: HTMLElement) => void;
  explain: (group: 2 | 3, trigger?: HTMLElement) => void;
};

export type LessonDefinition = Omit<LessonMetadata, "pages"> & {
  pages: readonly (LessonPage & {
    className: string;
    focusTitle?: string;
    Render: ComponentType<PageRendererProps>;
  })[];
};

export function lessonStorageKey(lesson: ProgressDefinition) {
  const ids =
    lesson.storageCompatibility === "pa-10a"
      ? [lesson.bookId, lesson.id]
      : [lesson.bookId, lesson.chapterId, lesson.id];
  return "thaikeyboard:piano-academy:" + ids.map(encodeURIComponent).join(":");
}
