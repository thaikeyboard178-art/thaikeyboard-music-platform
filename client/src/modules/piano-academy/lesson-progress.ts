import { book } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";

export const lesson = book.chapters[0].lessons[0];
const storageKey = `thaikeyboard:piano-academy:${book.id}:${lesson.id}:v1`;

export type DiscoveryTask = "white" | "black" | "chord";
type LessonStatus = "not-started" | "in-progress" | "completed";

export interface LessonProgress {
  lessonId: string;
  resumePageId: string;
  visitedPages: string[];
  completedPages: string[];
  discoveryTasks: DiscoveryTask[];
  status: LessonStatus;
  updatedAt: string | null;
}

const tasks: DiscoveryTask[] = ["white", "black", "chord"];
const empty: LessonProgress = {
  lessonId: lesson.id,
  resumePageId: lesson.pages[0].id,
  visitedPages: [],
  completedPages: [],
  discoveryTasks: [],
  status: "not-started",
  updatedAt: null,
};

function cleanList<T>(value: unknown, allowed: T[]): T[] {
  return Array.isArray(value)
    ? allowed.filter(item => value.includes(item))
    : [];
}

function lessonStatus(progress: LessonProgress): LessonStatus {
  if (lesson.pages.every(page => progress.completedPages.includes(page.id)))
    return "completed";
  return progress.visitedPages.length ? "in-progress" : "not-started";
}

export function readProgress(): LessonProgress {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (value?.lessonId !== lesson.id) return empty;
    const ids = lesson.pages.map(page => page.id);
    const progress: LessonProgress = {
      ...empty,
      resumePageId: ids.includes(value.resumePageId)
        ? value.resumePageId
        : empty.resumePageId,
      visitedPages: cleanList(value.visitedPages, ids),
      completedPages: cleanList(
        value.completedPages,
        lesson.pages
          .filter(page => page.status === "available")
          .map(page => page.id)
      ),
      discoveryTasks: cleanList(value.discoveryTasks, tasks),
      updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : null,
    };
    return { ...progress, status: lessonStatus(progress) };
  } catch {
    return empty;
  }
}

export function writeProgress(progress: LessonProgress) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(progress));
  } catch {
    // The lesson remains usable when browser storage is unavailable.
  }
}

export function visitPage(
  progress: LessonProgress,
  index: number
): LessonProgress {
  const id = lesson.pages[index].id;
  if (progress.resumePageId === id && progress.visitedPages.includes(id))
    return progress;
  return {
    ...progress,
    resumePageId: id,
    visitedPages: [...new Set([...progress.visitedPages, id])],
    status: progress.status === "completed" ? "completed" : "in-progress",
    updatedAt: new Date().toISOString(),
  };
}

export function completePage(
  progress: LessonProgress,
  index: number
): LessonProgress {
  const page = lesson.pages[index];
  if (page.status !== "available" || progress.completedPages.includes(page.id))
    return progress;
  const updated = {
    ...progress,
    completedPages: [...progress.completedPages, page.id],
    updatedAt: new Date().toISOString(),
  };
  return { ...updated, status: lessonStatus(updated) };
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
    ? completePage(updated, 0)
    : updated;
}

export function pageStatus(progress: LessonProgress, id: string) {
  if (progress.completedPages.includes(id)) return "Đã hoàn thành";
  if (progress.visitedPages.includes(id)) return "Đang học";
  return "Chưa xem";
}
