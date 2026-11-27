import { book } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";

export const lesson = book.chapters[0].lessons[0];

export type DiscoveryTask = "white" | "black" | "chord";
type Page = { id: string; status: string };
type Lesson = { id: string; pages: readonly Page[] };
const tasks: DiscoveryTask[] = ["white", "black", "chord"];

type PageStatus = "in_progress" | "completed" | "skipped";
type PageRecord = { status: PageStatus; updatedAt: string };
const statuses = new Set<PageStatus>(["in_progress", "completed", "skipped"]);

interface LessonProgress {
  bookId: string;
  lessonId: string;
  lastVisitedPageId: string | null;
  pages: Record<string, PageRecord>;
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
    pages: {},
    passedExercisePageIds: [],
    discoveryTasks: [],
    updatedAt: null,
  };
  function updatePage(
    progress: LessonProgress,
    id: string,
    status: PageStatus
  ): LessonProgress {
    if (!available.includes(id) || progress.pages[id]?.status === status)
      return progress;
    const updatedAt = new Date().toISOString();
    return {
      ...progress,
      pages: { ...progress.pages, [id]: { status, updatedAt } },
      updatedAt,
    };
  }

  function visit(progress: LessonProgress, id: string): LessonProgress {
    if (!pageIds.includes(id)) return progress;
    const visited = progress.pages[id]
      ? progress
      : updatePage(progress, id, "in_progress");
    return visited.lastVisitedPageId === id
      ? visited
      : {
          ...visited,
          lastVisitedPageId: id,
          updatedAt: new Date().toISOString(),
        };
  }

  return {
    read(): LessonProgress {
      for (const version of [3, 2, 1]) {
        try {
          const value = JSON.parse(
            localStorage.getItem(key + ":v" + version) ?? "null"
          );
          if (
            value?.lessonId !== definition.id ||
            (version !== 1 && value.bookId !== bookId)
          )
            continue;
          const last =
            version === 1 ? value.resumePageId : value.lastVisitedPageId;
          const updatedAt =
            typeof value.updatedAt === "string" ? value.updatedAt : null;
          const pages: LessonProgress["pages"] = {};
          for (const id of available) {
            const saved = value.pages?.[id];
            if (
              version === 3 &&
              statuses.has(saved?.status) &&
              typeof saved.updatedAt === "string"
            )
              pages[id] = { status: saved.status, updatedAt: saved.updatedAt };
            if (
              version === 2 &&
              Array.isArray(value.completedPageIds) &&
              value.completedPageIds.includes(id)
            )
              pages[id] = {
                status: "completed",
                updatedAt: updatedAt ?? new Date().toISOString(),
              };
          }
          return {
            ...empty,
            pages,
            updatedAt,
            lastVisitedPageId: pageIds.includes(last) ? last : null,
            passedExercisePageIds: cleanList(
              version === 1
                ? value.completedPages
                : value.passedExercisePageIds,
              available
            ),
            discoveryTasks: cleanList(value.discoveryTasks, tasks),
          };
        } catch {
          // Try the previous storage format if the current record is unreadable.
        }
      }
      return empty;
    },
    write(progress: LessonProgress) {
      try {
        localStorage.setItem(key + ":v3", JSON.stringify(progress));
      } catch {
        // The lesson remains usable when browser storage is unavailable.
      }
    },
    visit,
    navigate(progress: LessonProgress, target: string): LessonProgress {
      const from = pageIds.findIndex(id => id === progress.lastVisitedPageId);
      const to = pageIds.indexOf(target);
      let updated = progress;
      if (from >= 0 && to > from) {
        updated = updatePage(updated, pageIds[from], "completed");
        for (const id of pageIds.slice(from + 1, to)) {
          if (updated.pages[id]?.status !== "completed")
            updated = updatePage(updated, id, "skipped");
        }
      }
      return visit(updated, target);
    },
    mark(progress: LessonProgress, id: string, done: boolean) {
      return updatePage(progress, id, done ? "completed" : "in_progress");
    },
    completedCount(progress: LessonProgress) {
      return available.filter(id => progress.pages[id]?.status === "completed")
        .length;
    },
    status(progress: LessonProgress) {
      if (
        pageIds.length &&
        pageIds.every(id => progress.pages[id]?.status === "completed")
      )
        return "completed";
      if (
        available.length &&
        available.every(id => progress.pages[id]?.status === "completed")
      )
        return "waiting";
      return progress.lastVisitedPageId ? "in-progress" : "not-started";
    },
    nextPage(progress: LessonProgress) {
      return (
        available.find(id => progress.pages[id]?.status === "skipped") ??
        available.find(id => progress.pages[id]?.status !== "completed")
      );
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
