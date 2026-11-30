import React, {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useState,
} from "react";
import { lessonStorageKey, type LessonMetadata } from "./lesson-definition";
import { createLessonProgressStore } from "./lesson-progress";
import { createReviewQuizStore } from "./review-quiz";
import { progressChanged } from "./progress-storage";

export function createAcademyStores(
  lesson: LessonMetadata,
  scope = "legacy",
  persistent = true
) {
  return {
    progress: createLessonProgressStore(lesson, scope, undefined, persistent),
    quiz: createReviewQuizStore(lesson, scope, undefined, persistent),
  };
}

type ScopedStores = Map<string, ReturnType<typeof createAcademyStores>>;
const storesByScope = new Map<string, ScopedStores>();
const Context = createContext({
  scope: "legacy",
  session: undefined as ScopedStores | undefined,
  checkingIdentity: false,
});

export function useAcademyStorageScope() {
  const { scope, session } = useContext(Context);
  return { scope, persistent: !session };
}

export function useAcademyStorage(lesson: LessonMetadata) {
  return useAcademyBookStorage([lesson])[0];
}

export function useAcademyBookStorage(lessons: readonly LessonMetadata[]) {
  const { scope, session, checkingIdentity } = useContext(Context);
  let scoped = session ?? storesByScope.get(scope);
  if (!scoped) {
    scoped = new Map();
    storesByScope.set(scope, scoped);
  }
  const activeStores = scoped;
  const entries = lessons.map(lesson => {
    const key = lessonStorageKey(lesson);
    let stores = activeStores.get(key);
    if (!stores) {
      stores = createAcademyStores(lesson, scope, !session);
      activeStores.set(key, stores);
    }
    return { lesson, stores };
  });
  const [, invalidate] = useReducer(version => version + 1, 0);
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key.startsWith("thaikeyboard:piano-academy:"))
        invalidate();
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener(progressChanged, invalidate);
    window.addEventListener("pageshow", invalidate);
    window.addEventListener("focus", invalidate);
    invalidate();
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(progressChanged, invalidate);
      window.removeEventListener("pageshow", invalidate);
      window.removeEventListener("focus", invalidate);
    };
  }, [activeStores]);
  return entries.map(({ lesson, stores }) => ({
    lesson,
    stores,
    progress: stores.progress.read(),
    quiz: stores.quiz.read(),
    checkingIdentity,
  }));
}

export function AcademyStorage({ children }: { children: React.ReactNode }) {
  const [{ scope, checking, session }, setIdentity] = useState<{
    scope: string | null;
    checking: boolean;
    session?: ScopedStores;
  }>({ scope: null, checking: true });

  useEffect(() => {
    let cancel: (() => void) | undefined;
    function resolveScope() {
      // Recheck on mounting, browser focus, or returning from the back-forward cache.
      cancel?.();
      const controller = new AbortController();
      let settled = false;
      setIdentity(current =>
        current.checking ? current : { ...current, checking: true }
      );
      const timeout = window.setTimeout(() => {
        finish("unverified");
        controller.abort();
      }, 8000);
      function finish(scope: string) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        setIdentity(current => ({
          scope,
          checking: false,
          session:
            scope === "unverified" ? (current.session ?? new Map()) : undefined,
        }));
      }
      cancel = () => {
        settled = true;
        window.clearTimeout(timeout);
        controller.abort();
      };
      void fetch("/api/member", {
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async response => {
          // The static Academy staging and local preview have no member endpoint.
          if (response.status === 404 || response.status === 401)
            return "legacy";
          if (
            !response.ok ||
            !response.headers.get("content-type")?.includes("application/json")
          )
            return "unverified";
          const { user } = await response.json();
          if (user === null) return "legacy";
          return typeof user?.id === "string" && user.id.length
            ? "account:" + encodeURIComponent(user.id)
            : "unverified";
        })
        .catch(() => "unverified")
        .then(finish);
    }
    resolveScope();
    function onVisible() {
      if (document.visibilityState === "visible") resolveScope();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", resolveScope);
    window.addEventListener("focus", resolveScope);
    return () => {
      cancel?.();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", resolveScope);
      window.removeEventListener("focus", resolveScope);
    };
  }, []);

  return (
    <>
      {checking && <p role="status">Đang mở dữ liệu học tập…</p>}
      {scope !== null && (
        <div
          hidden={checking}
          inert={checking}
          style={checking ? undefined : { display: "contents" }}
        >
          <Context.Provider
            key={scope}
            value={{ scope, session, checkingIdentity: checking }}
          >
            {children}
          </Context.Provider>
        </div>
      )}
    </>
  );
}

export function UnsavedProgress() {
  return (
    <p role="status">
      Chưa lưu được dữ liệu học tập. Thay đổi hiện chỉ giữ trong phiên này.
    </p>
  );
}
