import type { MasteryReport } from "@/features/mastery/MasteryPanel";
import type { SessionXP, XPReport } from "@/features/scoring/XPSummary";
import { useEffect, useState } from "react";
import { getActiveTrainingModules } from "@/app/moduleRegistry";
import type { PracticeRecord } from "../member/savePractice";
import { refreshAccount } from "../member/account";
export const modules = getActiveTrainingModules();
export const moduleName = (id: string) =>
  modules.find(m => m.id === id)?.name ?? id;
const modes: Record<string, string> = {
  visual: "Nhìn",
  ear: "Nghe",
  "ear-relative": "Nghe · nốt tham chiếu",
  "perfect-pitch": "Perfect Pitch",
  "relative-pitch": "Relative Pitch",
  "tap-graded": "Tap Rhythm · chấm điểm",
  "tap-practice": "Tap Rhythm · luyện tập",
  "rhythm-quiz": "Rhythm Quiz",
  free: "Note Reading",
  speed: "Note Reading · giới hạn thời gian",
  challenge: "Note Reading",
  daily: "Hằng ngày",
};
export const modeName = (id: string) => modes[id] ?? id;
export const roles: Record<string, string> = {
  student: "Student",
  teacher: "Teacher",
  admin: "Admin",
};
export const date = (time: number | null) =>
  time == null
    ? "—"
    : new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "short",
        timeStyle: "short",
      }).format(time);
export const grade = (n: number | null) =>
  n == null ? "Chưa có điểm" : n + "%";
export const levelName = (level: string | null) =>
  level === "mixed" ? "Hỗn hợp" : level ?? "—";
export const sessionStatus = (status: string) =>
  status === "completed" ? "Hoàn thành" : "Dừng sớm";
export type Section =
  | "overview"
  | "members"
  | "sessions"
  | "modules"
  | "system"
  | "audit";
export type Page<T> = { items: T[]; page: number; hasMore: boolean };
export type TrendPoint = { day: string; sessions: number; members?: number };
export type ModuleStats = {
  module: string;
  sessions: number;
  users: number;
  completed: number;
  endedEarly: number;
};
export type Overview = {
  xp?: XPReport;
  members: {
    total: number;
    new7: number;
    new30: number;
    active7: number;
    active30: number;
  };
  sessions: {
    total: number;
    last7: number;
    last30: number;
    completed: number;
    endedEarly: number;
  };
  modules: ModuleStats[];
  trend: TrendPoint[];
};
export type ModuleReport = ModuleStats & {
  levels: { level: string | null; count: number }[];
  modes: { mode: string; count: number }[];
  trend: TrendPoint[];
};
export type AdminMember = {
  id: string;
  name: string;
  email: string | null;
  role: string;
  createdAt: number;
  lastAt: number | null;
  sessions: number;
};
export type Group = {
  module: string;
  level: string | null;
  mode: string;
  scoringVersion: string;
  count: number;
  lastAt: number;
  latestScore: number | null;
  bestScore: number | null;
};
export type MemberDetail = {
  mastery?: MasteryReport;
  xp?: XPReport;
  member: AdminMember & { activeDays: number };
  groups: Group[];
};
export type SessionRow = Pick<
  PracticeRecord,
  | "id"
  | "module"
  | "mode"
  | "level"
  | "status"
  | "score"
  | "startedAt"
  | "completedAt"
> & { userId: string; name: string };
export type SessionDetail = PracticeRecord & SessionRow & SessionXP;
export type AuditRow = {
  id: string;
  actor: string;
  action: string;
  target: string;
  occurredAt: number;
  outcome: string;
  beforeRole: string | null;
  afterRole: string | null;
};
export type SystemReport = {
  db: string;
  members: number;
  sessions: number;
  lastAt: number | null;
  checkedAt: number;
};
export function adminUrl(
  path: string,
  params: Record<string, string | number> = {}
) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "") q.set(key, String(value));
  });
  return "/api/admin/" + path + (q.size ? "?" + q.toString() : "");
}
export class AdminApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!resp.ok) {
    if (resp.status === 401 || resp.status === 403) void refreshAccount();
    const body = await resp.json().catch(() => ({}));
    throw new AdminApiError(
      resp.status,
      typeof body.error === "string"
        ? body.error
        : "Chưa tải được dữ liệu. Hãy thử lại."
    );
  }
  return resp.json();
}
type FetchState<T> = { key: string; data?: T; error?: Error };
export function useReport<T>(url: string, revision = 0) {
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([url, revision, attempt]);
  const [state, setState] = useState<FetchState<T>>({ key: "" });
  useEffect(() => {
    const abort = new AbortController();
    request<T>(url, { signal: abort.signal })
      .then(data => {
        if (!abort.signal.aborted) setState({ key, data });
      })
      .catch(e => {
        if (!abort.signal.aborted)
          setState({
            key,
            error:
              e instanceof Error ? e : new Error("Chưa kết nối được máy chủ."),
          });
      });
    return () => abort.abort();
  }, [key, url]);
  return {
    ...(state.key === key ? state : {}),
    retry: () => setAttempt(n => n + 1),
  };
}
