import React, {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useState,
} from "react";
import { book } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { createLessonProgressStore, lesson } from "./lesson-progress";
import { createReviewQuizStore } from "./review-quiz";
import { progressChanged } from "./progress-storage";

export function createAcademyStores(scope = "legacy", persistent = true) {
  return {
    progress: createLessonProgressStore(
      book.id,
      lesson,
      scope,
      undefined,
      persistent
    ),
    quiz: createReviewQuizStore(scope, undefined, persistent),
  };
}

const defaultStores = createAcademyStores();
const storesByScope = new Map([["legacy", defaultStores]]);
const Context = createContext(defaultStores);

export function useAcademyStorage() {
  const stores = useContext(Context);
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
  }, [stores]);
  return {
    stores,
    progress: stores.progress.read(),
    quiz: stores.quiz.read(),
  };
}

export function AcademyStorage({ children }: { children: React.ReactNode }) {
  const [{ scope, checking, session }, setIdentity] = useState<{
    scope: string | null;
    checking: boolean;
    session?: ReturnType<typeof createAcademyStores>;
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
            scope === "unverified"
              ? (current.session ?? createAcademyStores(scope, false))
              : undefined,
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

  let stores =
    session ?? (scope === null ? undefined : storesByScope.get(scope));
  if (scope !== null && !stores) {
    stores = createAcademyStores(scope);
    storesByScope.set(scope, stores);
  }
  return (
    <>
      {checking && <p role="status">Đang mở dữ liệu học tập…</p>}
      {stores && (
        <div
          hidden={checking}
          inert={checking}
          style={checking ? undefined : { display: "contents" }}
        >
          <Context.Provider key={scope} value={stores}>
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
