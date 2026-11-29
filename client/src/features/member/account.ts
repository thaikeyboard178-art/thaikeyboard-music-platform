import { useEffect, useSyncExternalStore } from "react";

export type Member = {
  id: string;
  name: string;
  email: string;
  createdAt: number;
  role: string;
  leaderboardOptIn?: number | boolean;
  leaderboardName?: string | null;
  canClaimAdmin?: boolean;
};
type State = { status: "loading" | "ready" | "error"; user: Member | null };
let state: State = { status: "loading", user: null };
const listeners = new Set<() => void>();
let pending: Promise<State> | null = null;
function publish(next: State) {
  state = next;
  for (const listener of listeners) listener();
  return state;
}
export const accountState = () => state;
export class MemberError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
export async function memberApi<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch("/api/member" + path, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    if (response.status === 401) publish({ status: "ready", user: null });
    throw new MemberError(
      response.status,
      body.error || "Chưa kết nối được tài khoản. Hãy thử lại."
    );
  }
  return response.json();
}
export function refreshAccount() {
  if (!pending) {
    pending = memberApi<{ user: Member | null }>("")
      .then(({ user }) => publish({ status: "ready", user }))
      .catch(() => publish({ status: "error", user: state.user }))
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}
export function useAccount() {
  const current = useSyncExternalStore(subscribe, accountState);
  useEffect(() => {
    if (accountState().status === "loading") void refreshAccount();
    function visible() {
      if (document.visibilityState === "visible") void refreshAccount();
    }
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", visible);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", visible);
    };
  }, []);
  return current;
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const loginUrl = (page = "/member") =>
  "/signin-with-chatgpt?return_to=" + encodeURIComponent(page);
export const logoutUrl = "/signout-with-chatgpt?return_to=%2F";
export const passwordHelp =
  "https://help.openai.com/en/articles/4936828-resetting-or-changing-your-chatgpt-password";
