import { book } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";

export const lesson = book.chapters[0].lessons[0];

export type DiscoveryTask = "white" | "black" | "chord";
type Page = { id: string; status: string };
type Lesson = { id: string; pages: readonly Page[] };
const tasks: DiscoveryTask[] = ["white", "black", "chord"];

interface LessonProgress {
  bookId: string;
  lessonId: string;
  lastVisitedPageId: string | null;
  completedPageIds: string[];
  passedExercisePageIds: string[];
  discoveryTasks: DiscoveryTask[];
  updatedAt: string | null;
}

function cleanList<T>(value: unknown, allowed: T[]): T[] {
  return Array.isArray(value)
    ? allowed.filter(item => value.includes(item))
    : [];
}

export function createLessonProgressStore(bookId: string, definition: Lesson) {
  const key = `thaikeyboard:piano-academy:${bookId}:${definition.id}`;
  const pageIds = definition.pages.map(page => page.id);
  const available = definition.pages
    .filter(page => page.status === "available")
    .map(page => page.id);
  const empty: LessonProgress = {
    bookId,
    lessonId: definition.id,
    lastVisitedPageId: null,
    completedPageIds: [],
    passedExercisePageIds: [],
    discoveryTasks: [],
    updatedAt: null,
  };
  return {
    read(): LessonProgress {
      try {
        const saved = JSON.parse(localStorage.getItem(key + ":v2") ?? "null");
        const legacy = saved
          ? null
          : JSON.parse(localStorage.getItem(key + ":v1") ?? "null");
        const value = saved ?? legacy;
        if (
          value?.lessonId !== definition.id ||
          (saved && saved.bookId !== bookId)
        )
          return empty;
        const last = saved ? saved.lastVisitedPageId : legacy.resumePageId;
        return {
          ...empty,
          lastVisitedPageId: pageIds.includes(last) ? last : null,
          completedPageIds: cleanList(saved?.completedPageIds, available),
          passedExercisePageIds: cleanList(
            saved?.passedExercisePageIds ?? legacy?.completedPages,
            available
          ),
          discoveryTasks: cleanList(value.discoveryTasks, tasks),
          updatedAt:
            typeof value.updatedAt === "string" ? value.updatedAt : null,
        };
      } catch {
        return empty;
      }
    },
    write(progress: LessonProgress) {
      try {
        localStorage.setItem(key + ":v2", JSON.stringify(progress));
      } catch {
        // The lesson remains usable when browser storage is unavailable.
      }
    },
    visit(progress: LessonProgress, id: string): LessonProgress {
      if (!pageIds.includes(id) || progress.lastVisitedPageId === id)
        return progress;
      return {
        ...progress,
        lastVisitedPageId: id,
        updatedAt: new Date().toISOString(),
      };
    },
    mark(progress: LessonProgress, id: string, done: boolean): LessonProgress {
      if (
        !available.includes(id) ||
        progress.completedPageIds.includes(id) === done
      )
        return progress;
      return {
        ...progress,
        completedPageIds: done
          ? [...progress.completedPageIds, id]
          : progress.completedPageIds.filter(page => page !== id),
        updatedAt: new Date().toISOString(),
      };
    },
    status(progress: LessonProgress) {
      if (
        pageIds.length &&
        pageIds.every(id => progress.completedPageIds.includes(id))
      )
        return "completed";
      if (
        available.length &&
        available.every(id => progress.completedPageIds.includes(id))
      )
        return "waiting";
      return progress.lastVisitedPageId ? "in-progress" : "not-started";
    },
    nextPage(progress: LessonProgress) {
      return available.find(id => !progress.completedPageIds.includes(id));
    },
  };
}

export const progressStore = createLessonProgressStore(book.id, lesson);

export function passExercise(
  progress: LessonProgress,
  id: string
): LessonProgress {
  if (progress.passedExercisePageIds.includes(id)) return progress;
  return {
    ...progress,
    passedExercisePageIds: [...progress.passedExercisePageIds, id],
    updatedAt: new Date().toISOString(),
  };
}

export function recordDiscovery(
  progress: LessonProgress,
  task: DiscoveryTask,
  chord: boolean
): LessonProgress {
  const discoveryTasks = [
    ...new Set([
      ...progress.discoveryTasks,
      task,
      ...(chord ? ["chord" as const] : []),
    ]),
  ];
  if (discoveryTasks.length === progress.discoveryTasks.length) return progress;
  const updated = {
    ...progress,
    discoveryTasks,
    updatedAt: new Date().toISOString(),
  };
  return tasks.every(item => discoveryTasks.includes(item))
    ? passExercise(updated, "page-01")
    : updated;
}
