import { lessonStorageKey, type LessonDefinition } from "./lesson-definition";
import { lessonPath } from "./paths";
import { lessonOneDefinition } from "./lesson-one";
import { lessonTwoDefinition } from "./lesson-two";

export function createLessonRegistry(definitions: readonly LessonDefinition[]) {
  const byPath = new Map<string, LessonDefinition>();
  const identities = new Set<string>();
  const storageKeys = new Set<string>();
  const segment = (value: string) => /^[a-z0-9][a-z0-9-]*$/.test(value);
  for (const lesson of definitions) {
    const path = lessonPath(lesson);
    const storageKey = lessonStorageKey(lesson);
    const identity = JSON.stringify([
      lesson.bookId,
      lesson.chapterId,
      lesson.id,
    ]);
    if (
      ![lesson.bookId, lesson.book.route, lesson.chapterId, lesson.id].every(
        segment
      )
    )
      throw new Error("Invalid lesson IDs: " + path);
    if (byPath.has(path) || identities.has(identity))
      throw new Error("Duplicate lesson: " + path);
    if (storageKeys.has(storageKey))
      throw new Error("Duplicate lesson storage: " + path);
    if (!lesson.pages.length) throw new Error("Empty lesson: " + path);
    const plannedPages = lesson.plannedPageCount;
    if (
      plannedPages !== undefined &&
      (!Number.isSafeInteger(plannedPages) ||
        plannedPages < lesson.pages.length)
    ) {
      throw new Error("Invalid planned page count: " + path);
    }
    const pageIds = new Set<string>();
    const orders = new Set<number>();
    for (const page of lesson.pages) {
      if (!segment(page.id) || pageIds.has(page.id))
        throw new Error("Invalid or duplicate page ID: " + page.id);
      if (
        !Number.isSafeInteger(page.pageNumber) ||
        page.pageNumber < 1 ||
        (plannedPages !== undefined && page.pageNumber > plannedPages) ||
        orders.has(page.pageNumber)
      )
        throw new Error("Invalid or duplicate page order: " + path);
      pageIds.add(page.id);
      orders.add(page.pageNumber);
    }
    const policy = lesson.completionPolicy;
    if (policy.type === "all-pages-and-quiz") {
      const { quiz } = policy;
      if (
        !lesson.pages.some(
          page => page.id === policy.pageId && page.status === "available"
        ) ||
        !segment(quiz.id) ||
        !Number.isSafeInteger(quiz.version) ||
        quiz.version < 1 ||
        !Number.isSafeInteger(quiz.passingScore) ||
        quiz.passingScore < 1 ||
        quiz.passingScore > quiz.questions.length ||
        quiz.questions.some(
          question =>
            !Number.isSafeInteger(question.correct) ||
            question.correct < 0 ||
            question.correct >= question.choices.length
        )
      ) {
        throw new Error("Invalid completion quiz: " + path);
      }
    }
    identities.add(identity);
    storageKeys.add(storageKey);
    byPath.set(path, {
      ...lesson,
      pages: [...lesson.pages].sort((a, b) => a.pageNumber - b.pageNumber),
    });
  }
  return {
    published: [...byPath.values()].filter(
      lesson => lesson.visibility === "published"
    ),
    resolve(path: string) {
      const lesson = byPath.get(path.replace(/\/$/, ""));
      return lesson?.visibility === "published" ? lesson : undefined;
    },
  };
}

export const lessonRegistry = createLessonRegistry([
  lessonOneDefinition,
  lessonTwoDefinition,
]);
