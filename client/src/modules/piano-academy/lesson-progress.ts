import {
  lessonStorageKey,
  type LessonMetadata,
  type ProgressDefinition,
} from "./lesson-definition";
import { type Change, createProgressJournal } from "./progress-storage";
import type { QuizResult } from "./review-quiz";

export type DiscoveryTask = "white" | "black" | "chord";
const tasks: DiscoveryTask[] = ["white", "black", "chord"];
const automaticPriority = { in_progress: 0, skipped: 1, completed: 2 } as const;
type PageStatus = keyof typeof automaticPriority;
type PageSource = "automatic" | "manual" | "legacy";
type PageRecord = { status: PageStatus; updatedAt: string; source: PageSource };
const isPageStatus = (value: unknown): value is PageStatus =>
  typeof value === "string" && Object.hasOwn(automaticPriority, value);

export interface LessonProgress {
  bookId: string;
  chapterId: string;
  lessonId: string;
  lastVisitedPageId: string | null;
  pages: Record<string, PageRecord>;
  passedExercisePageIds: string[];
  discoveryTasks: DiscoveryTask[];
  updatedAt: string | null;
  saved: boolean;
}

function cleanList<T>(value: unknown, allowed: T[]): T[] {
  return Array.isArray(value)
    ? allowed.filter(item => value.includes(item))
    : [];
}

function date(value: unknown) {
  return typeof value === "string" && Number.isFinite(Date.parse(value))
    ? value
    : null;
}

export function createLessonProgressStore(
  definition: ProgressDefinition,
  scope = "legacy",
  access: () => Storage = () => localStorage,
  persistent = true
) {
  const { bookId, chapterId } = definition;
  const key = lessonStorageKey(definition);
  const readsLegacy =
    definition.storageCompatibility === "pa-10a" &&
    scope === "legacy" &&
    persistent;
  const pageIds = definition.pages.map(page => page.id);
  const available = definition.pages
    .filter(page => page.status === "available")
    .map(page => page.id);
  const journal = createProgressJournal(
    `${key}:v4:${scope}:progress:`,
    change => {
      const { target, value, priority } = change;
      if (target.startsWith("auto/"))
        return isPageStatus(value) && priority === automaticPriority[value];
      if (target.startsWith("legacy/page/")) {
        const record = value as PageRecord | null;
        return (
          !!record &&
          isPageStatus(record.status) &&
          !!date(record.updatedAt) &&
          (record.source === "manual" || record.source === "legacy") &&
          priority ===
            (record.source === "manual" ? 3 : automaticPriority[record.status])
        );
      }
      if (priority !== 0) return false;
      if (target.startsWith("manual/"))
        return value === "in_progress" || value === "completed";
      if (target === "resume" || target === "legacy/resume")
        return typeof value === "string";
      if (target === "legacy/imported") return value === true;
      return (
        (target.startsWith("exercise/") || target.startsWith("discovery/")) &&
        value === true
      );
    },
    access,
    persistent
  );
  const availableSet = new Set(available);
  let lastLegacy: LessonProgress | undefined;

  function legacy(progress: LessonProgress) {
    if (!readsLegacy) return;
    try {
      lastLegacy = readLegacy();
    } catch {
      progress.saved = false;
    }
    if (!lastLegacy) return;
    progress.lastVisitedPageId = lastLegacy.lastVisitedPageId;
    progress.updatedAt = lastLegacy.updatedAt;
    progress.pages = { ...lastLegacy.pages };
    progress.passedExercisePageIds = lastLegacy.passedExercisePageIds;
    progress.discoveryTasks = lastLegacy.discoveryTasks;
  }

  function readLegacy() {
    const storage = access();
    for (const version of [3, 2, 1]) {
      const raw = storage.getItem(key + ":v" + version);
      try {
        const value = JSON.parse(raw ?? "null");
        if (
          value?.lessonId !== definition.id ||
          (version !== 1 && value.bookId !== bookId)
        )
          continue;
        if (
          version === 3 &&
          (!value.pages ||
            typeof value.pages !== "object" ||
            Array.isArray(value.pages))
        )
          continue;
        if (version === 2 && !Array.isArray(value.completedPageIds)) continue;
        const progress = empty(true);
        const last =
          version === 1 ? value.resumePageId : value.lastVisitedPageId;
        progress.lastVisitedPageId = pageIds.includes(last) ? last : null;
        progress.updatedAt = date(value.updatedAt);
        const fallbackDate = progress.updatedAt ?? "1970-01-01T00:00:00.000Z";
        for (const id of available) {
          const record = value.pages?.[id];
          if (version === 3 && isPageStatus(record?.status)) {
            progress.pages[id] = {
              status: record.status,
              updatedAt: date(record.updatedAt) ?? fallbackDate,
              source:
                record.source === "manual" && record.status !== "skipped"
                  ? "manual"
                  : "legacy",
            };
          } else if (version === 2 && value.completedPageIds.includes(id)) {
            progress.pages[id] = {
              status: "completed",
              updatedAt: fallbackDate,
              source: "legacy",
            };
          }
        }
        progress.passedExercisePageIds = cleanList(
          version === 1 ? value.completedPages : value.passedExercisePageIds,
          available
        );
        progress.discoveryTasks = cleanList(value.discoveryTasks, tasks);
        return progress;
      } catch {
        // Try the previous format and leave the original bytes untouched.
      }
    }
  }

  function empty(saved: boolean): LessonProgress {
    return {
      bookId,
      chapterId,
      lessonId: definition.id,
      lastVisitedPageId: null,
      pages: {},
      passedExercisePageIds: [],
      discoveryTasks: [],
      updatedAt: null,
      saved,
    };
  }

  function read(): LessonProgress {
    const { registers, saved } = journal.read();
    const progress = empty(saved);
    if (!registers.has("legacy/imported")) {
      legacy(progress);
    } else {
      for (const id of available) {
        const migrated = registers.get("legacy/page/" + id);
        if (migrated) progress.pages[id] = migrated.value as PageRecord;
      }
      const migratedResume = registers.get("legacy/resume")?.value;
      if (
        typeof migratedResume === "string" &&
        pageIds.includes(migratedResume)
      ) {
        progress.lastVisitedPageId = migratedResume;
      }
    }
    for (const id of available) {
      const manual = registers.get("manual/" + id);
      const automatic = registers.get("auto/" + id);
      const previous = progress.pages[id];
      const record =
        manual ?? (previous?.source === "manual" ? undefined : automatic);
      if (!record || !isPageStatus(record.value)) continue;
      if (
        !manual &&
        previous &&
        automaticPriority[previous.status] > record.priority
      )
        continue;
      progress.pages[id] = {
        status: record.value,
        source: manual ? "manual" : "automatic",
        updatedAt: new Date(record.operation.time).toISOString(),
      };
    }
    progress.discoveryTasks = tasks.filter(
      task =>
        progress.discoveryTasks.includes(task) ||
        registers.has("discovery/" + task)
    );
    progress.passedExercisePageIds = available.filter(
      id =>
        progress.passedExercisePageIds.includes(id) ||
        registers.has("exercise/" + id) ||
        (id === definition.discoveryPageId &&
          progress.discoveryTasks.length === tasks.length)
    );
    const resume = registers.get("resume");
    if (typeof resume?.value === "string" && pageIds.includes(resume.value)) {
      progress.lastVisitedPageId = resume.value;
    }
    for (const register of registers.values()) {
      const updated = new Date(register.operation.time).toISOString();
      if (!progress.updatedAt || progress.updatedAt < updated)
        progress.updatedAt = updated;
    }
    return progress;
  }

  function append(changes: Change[]) {
    if (readsLegacy && !journal.read().registers.has("legacy/imported")) {
      // Freeze legacy data on the first write. Older tabs can still write their
      // own snapshot key, but cannot overwrite the imported page registers.
      const migrated = empty(true);
      legacy(migrated);
      if (!migrated.saved) {
        journal.append(changes);
        return;
      }
      const baseline: Change[] = Object.entries(migrated.pages).map(
        ([id, record]) => ({
          target: "legacy/page/" + id,
          priority:
            record.source === "manual" ? 3 : automaticPriority[record.status],
          value: record,
        })
      );
      if (migrated.lastVisitedPageId)
        baseline.push({
          target: "legacy/resume",
          priority: 0,
          value: migrated.lastVisitedPageId,
        });
      for (const id of migrated.passedExercisePageIds)
        baseline.push({ target: "exercise/" + id, priority: 0, value: true });
      for (const task of migrated.discoveryTasks)
        baseline.push({
          target: "discovery/" + task,
          priority: 0,
          value: true,
        });
      if (baseline.length)
        changes = [
          ...baseline,
          { target: "legacy/imported", priority: 0, value: true },
          ...changes,
        ];
    }
    journal.append(changes);
  }

  function automatic(target: string, value: PageStatus): Change {
    return {
      target: "auto/" + target,
      priority: automaticPriority[value],
      value,
    };
  }

  function visit(id: string, from?: string) {
    const toIndex = pageIds.indexOf(id);
    if (toIndex < 0) return;
    const state = read();
    const changes: Change[] = [];
    const fromIndex = from === undefined ? -1 : pageIds.indexOf(from);
    if (from && fromIndex >= 0 && toIndex > fromIndex) {
      const source = state.pages[from];
      if (
        availableSet.has(from) &&
        source?.source !== "manual" &&
        source?.status !== "completed" &&
        source?.status !== "skipped"
      ) {
        changes.push(automatic(from, "completed"));
      }
      for (const page of pageIds.slice(fromIndex + 1, toIndex)) {
        const record = state.pages[page];
        if (
          availableSet.has(page) &&
          record?.source !== "manual" &&
          record?.status !== "completed" &&
          record?.status !== "skipped"
        ) {
          changes.push(automatic(page, "skipped"));
        }
      }
    }
    if (availableSet.has(id) && !state.pages[id])
      changes.push(automatic(id, "in_progress"));
    if (state.lastVisitedPageId !== id)
      changes.push({ target: "resume", priority: 0, value: id });
    append(changes);
  }

  return {
    read,
    visit,
    navigate(from: string, to: string) {
      visit(to, from);
    },
    mark(id: string, done: boolean) {
      if (availableSet.has(id))
        append([
          {
            target: "manual/" + id,
            priority: 0,
            value: done ? "completed" : "in_progress",
          },
        ]);
    },
    passExercise(id: string) {
      if (availableSet.has(id) && !read().passedExercisePageIds.includes(id))
        append([{ target: "exercise/" + id, priority: 0, value: true }]);
    },
    recordDiscovery(task: DiscoveryTask, chord: boolean) {
      const recorded = read().discoveryTasks;
      append(
        tasks
          .filter(
            item =>
              !recorded.includes(item) &&
              (item === task || (chord && item === "chord"))
          )
          .map(item => ({
            target: "discovery/" + item,
            priority: 0,
            value: true,
          }))
      );
    },
    completedCount(progress: LessonProgress) {
      return available.filter(id => progress.pages[id]?.status === "completed")
        .length;
    },
    nextPage(progress: LessonProgress) {
      return (
        available.find(id => progress.pages[id]?.status === "skipped") ??
        available.find(id => progress.pages[id]?.status !== "completed")
      );
    },
  };
}

export function getLessonCompletionStatus(
  lesson: LessonMetadata,
  progress: LessonProgress,
  quiz: QuizResult | null
) {
  const allPages = lesson.pages.every(
    page =>
      page.status === "available" &&
      progress.pages[page.id]?.status === "completed"
  );
  if (allPages) {
    const policy = lesson.completionPolicy;
    return policy.type === "all-pages" ||
      (quiz?.passed &&
        quiz.bookId === lesson.bookId &&
        quiz.chapterId === lesson.chapterId &&
        quiz.lessonId === lesson.id &&
        quiz.quizId === policy.quiz.id &&
        quiz.quizVersion === policy.quiz.version)
      ? "completed"
      : "quiz-required";
  }
  if (
    progress.lastVisitedPageId ||
    Object.keys(progress.pages).length ||
    quiz ||
    progress.passedExercisePageIds.length ||
    progress.discoveryTasks.length
  )
    return "in-progress";
  return "not-started";
}
