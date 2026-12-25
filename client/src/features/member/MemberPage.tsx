import { levelName } from "@/features/training/PracticeView";
import { MasteryPanel, type MasteryReport } from "@/features/mastery/MasteryPanel";
import { XPSummary, SavedXP, learningLabel, type XPReport, type SessionXP } from "@/features/scoring/XPSummary";
import { exams } from "@shared/scoring/v1.js";
import React, { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { TrainingHeader, TrainingFooter } from "@/app/TrainingShell";
import { getActiveTrainingModules } from "@/app/moduleRegistry";
import {
  loginUrl,
  logoutUrl,
  memberApi,
  passwordHelp,
  refreshAccount,
  useAccount,
  type Member,
} from "./account";
import { setResume } from "./resume";
import type { PracticeRecord } from "./savePractice";
import { PracticeDetail } from "./PracticeDetail";
import "./member.css";

const modules = getActiveTrainingModules();
const moduleName = (id: string) => modules.find(m => m.id === id)?.name ?? id;
const modeNames: Record<string, string> = {
  visual: "Nhìn và nhận biết",
  ear: "Nghe và nhận biết",
  "ear-relative": "Nghe nốt tham chiếu",
  "perfect-pitch": "Perfect Pitch",
  "relative-pitch": "Relative Pitch",
  "tap-graded": "Tap Rhythm · Chấm điểm",
  "tap-practice": "Tap Rhythm · Luyện tập",
  "rhythm-quiz": "Rhythm Quiz",
  free: "Note Reading",
  speed: "Note Reading · giới hạn thời gian",
  challenge: "Note Reading",
  daily: "Thử thách hằng ngày",
};
const modeName = (name: string) => modeNames[name] || name;
const when = (ts: number) =>
  new Date(ts).toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });
const grade = (score: number | null) =>
  score == null ? "Chưa có điểm" : score + "%";
type Row = Omit<PracticeRecord, "configuration" | "details"> & SessionXP & { curriculumVersion?: number | null };
type Group = {
  module: string;
  mode: string;
  level: string | null;
  scoringVersion: string;
  curriculumVersion?: number | null;
  count: number;
  latestScore: number | null;
  bestScore: number | null;
  lastAt: number;
  latestConfiguration: Record<string, unknown>;
};
type Progress = {
  xp?: XPReport;
  totalSessions: number;
  totalAnswered: number;
  activeDays: number;
  lastAt: number | null;
  groups: Group[];
};
type History = { items: Row[]; nextCursor: string | null };
const sections: Record<string, string> = {
  overview: "Tổng quan",
  profile: "Hồ sơ của tôi",
  progress: "Tiến độ học tập",
  history: "Lịch sử luyện tập",
};
const sectionPath = (s: string) =>
  s === "overview" ? "/member" : "/member/" + s;

function useData<T>(url: string, owner: string, revision: number) {
  const [retry, setRetry] = useState(0);
  const [state, set] = useState<{ url: string; data?: T; error?: string }>({
    url: "",
  });
  useEffect(() => {
    let active = true;
    set({ url });
    memberApi<T>(url)
      .then(data => {
        if (active) set({ url, data });
      })
      .catch(() => {
        if (active) set({ url, error: "Chưa tải được dữ liệu học tập." });
      });
    return () => {
      active = false;
    };
  }, [url, owner, retry, revision]);
  return {
    data: state.url === url ? state.data : undefined,
    error: state.url === url ? state.error : undefined,
    retry: () => setRetry(x => x + 1),
  };
}
function Loading({ error, retry }: { error?: string; retry: () => void }) {
  return (
    <div className="member-panel" role="status">
      {error || "Đang tải…"} {error && <button onClick={retry}>Thử lại</button>}
    </div>
  );
}
function ResumeButton({ group }: { group: Group }) {
  const [, navigate] = useLocation();
  const module = modules.find(m => m.id === group.module);
  return module ? (
    <button
      className="member-secondary"
      onClick={() => {
        setResume(module.id, {
          mode: group.mode,
          level: group.level,
          configuration: group.latestConfiguration || {},
        });
        navigate(module.path);
      }}
    >
      Tiếp tục luyện
    </button>
  ) : null;
}
function ProgressView({ data, full }: { data: Progress; full: boolean }) {
  const [selection, choose] = useState(modules[0].id);
  return (
    <>
      {data.xp && <XPSummary data={data.xp} />}
      {!full && (
        <div className="member-stats">
          {[
            [data.totalSessions, "Phiên đã lưu"],
            [data.activeDays, "Ngày có luyện tập"],
            [data.totalAnswered, "Câu đã trả lời"],
            [data.lastAt ? when(data.lastAt) : "—", "Lần luyện gần nhất"],
          ].map(([n, label]) => (
            <div key={label}>
              <strong>{n}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      )}
      {full ? (
        <>
          <div className="member-tabs">
            {modules.map(m => (
              <button
                aria-pressed={selection === m.id}
                key={m.id}
                onClick={() => choose(m.id)}
              >
                {m.name}
              </button>
            ))}
          </div>
          {data.groups.filter(g => g.module === selection).length === 0 && (
            <p>Chưa có phiên nào cho {moduleName(selection)}.</p>
          )}
          {data.groups
            .filter(g => g.module === selection)
            .map(g => (
              <section
                className="member-panel"
                key={JSON.stringify([g.mode, g.level, g.scoringVersion, g.curriculumVersion])}
              >
                <h3>
                  {modeName(g.mode)} {g.level && "· " + levelName(g.level)} {g.curriculumVersion === 1 && "· Giáo trình cũ"}
                </h3>
                <p>
                  {g.count} phiên · Gần nhất {grade(g.latestScore)} · Tốt nhất{" "}
                  {grade(g.bestScore)}
                </p>
                <p>{when(g.lastAt)}</p>
                <ResumeButton group={g} />
              </section>
            ))}
        </>
      ) : (
        <div className="member-grid">
          {modules.map(m => {
            const g = data.groups
              .filter(g => g.module === m.id)
              .sort((a, b) => b.lastAt - a.lastAt)[0];
            return (
              <section className="member-panel" key={m.id}>
                <m.Icon aria-hidden="true" size={21} />
                <h3>{m.name}</h3>
                {g ? (
                  <>
                    <p>
                      {modeName(g.mode)} {g.level && "· " + levelName(g.level)} {g.curriculumVersion === 1 && "· Giáo trình cũ"} ·{" "}
                      {grade(g.latestScore)}
                    </p>
                    <ResumeButton group={g} />
                  </>
                ) : (
                  <>
                    <p>Chưa có phiên đã lưu.</p>
                    <Link href={m.path}>Mở bài luyện</Link>
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
function SessionDetail({ row, owner }: { row: Row; owner: string }) {
  const detail = useData<{ session: PracticeRecord }>(
    "/sessions/" + encodeURIComponent(row.id),
    owner,
    0
  );
  if (!detail.data) return <Loading {...detail} />;
  const s = detail.data.session;
  return (
    <div className="member-detail">
      <p>
        Bắt đầu {when(s.startedAt)} · Kết thúc {when(s.completedAt)}
      </p>
      <p>
        {s.answered == null
          ? "Phiên Tap Rhythm"
          : s.answered + " câu đã trả lời"}
        {s.correct != null && " · " + s.correct + " đúng"}
        {s.skipped != null && " · " + s.skipped + " bỏ qua"}
      </p>
      {row.learningMode === "scored" && <SavedXP details={s.details} tap={s.mode === "tap-graded"} />}
      <PracticeDetail session={s} />
    </div>
  );
}
function HistoryView({
  owner,
  revision,
  compact = false,
}: {
  owner: string;
  revision: number;
  compact?: boolean;
}) {
  const [module, mod] = useState(""),
    [level, lev] = useState(""),
    [from, start] = useState(""),
    [to, end] = useState("");
  const params = new URLSearchParams();
  if (module) params.set("module", module);
  if (level.trim()) params.set("level", level.trim());
  if (from) params.set("from", String(+new Date(from + "T00:00:00")));
  if (to) params.set("to", String(+new Date(to + "T23:59:59.999")));
  const url = "/sessions?" + params.toString();
  return (
    <section>
      <h2>{compact ? "Lịch sử gần đây" : "Các phiên đã lưu"}</h2>
      {!compact && (
        <div className="member-filters">
          <label>
            Module
            <select value={module} onChange={e => mod(e.target.value)}>
              <option value="">Tất cả</option>
              {modules.map(m => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Level
            <input
              placeholder="Tất cả"
              value={level}
              onChange={e => lev(e.target.value)}
            />
          </label>
          <label>
            Từ ngày
            <input
              type="date"
              value={from}
              onChange={e => start(e.target.value)}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              min={from}
              value={to}
              onChange={e => end(e.target.value)}
            />
          </label>
        </div>
      )}
      {from && to && from > to ? (
        <p>Ngày kết thúc phải từ ngày bắt đầu trở đi.</p>
      ) : (
        <HistoryList
          key={url + revision}
          url={url}
          owner={owner}
          compact={compact}
        />
      )}
      {compact && <Link href="/member/history">Xem toàn bộ lịch sử</Link>}
    </section>
  );
}
function HistoryList({
  url,
  owner,
  compact,
}: {
  url: string;
  owner: string;
  compact: boolean;
}) {
  const first = useData<History>(url, owner, 0);
  const [pages, setPages] = useState<History[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [open, setOpen] = useState("");
  if (!first.data) return <Loading {...first} />;
  const rows = [first.data, ...pages].flatMap(p => p.items);
  const next = (pages.at(-1) || first.data).nextCursor;
  async function more() {
    if (!next || busy) return;
    setBusy(true);
    setError("");
    try {
      const page = await memberApi<History>(
        url + "&cursor=" + encodeURIComponent(next)
      );
      setPages(p => [...p, page]);
    } catch {
      setError("Chưa tải được trang tiếp theo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="member-list">
      {!rows.length && <p>Chưa có phiên luyện phù hợp.</p>}
      {(compact ? rows.slice(0, 4) : rows).map(r => (
        <article key={r.id} className="member-panel">
          <button
            className="history-row"
            aria-expanded={open === r.id}
            onClick={() => setOpen(open === r.id ? "" : r.id)}
          >
            <span>
              <strong>{moduleName(r.module)}</strong>
              <small>
                {r.exam ? exams[r.exam]?.label : modeName(r.mode)} {r.level && "· " + levelName(r.level)} ·{" "}
                {when(r.completedAt)} · {learningLabel(r.learningMode)}
                {r.curriculumVersion === 1 && " · Giáo trình cũ"}
                {r.earnedXP != null && ` · ${r.earnedXP} XP · Điểm phiên ${Number(r.sessionScore?.toFixed(2))}`}
              </small>
            </span>
            <span>
              {grade(r.score)}
              <small>
                {r.status === "completed" ? "Hoàn thành" : "Dừng sớm"}
              </small>
            </span>
          </button>
          {open === r.id && <SessionDetail row={r} owner={owner} />}
        </article>
      ))}
      {error && <p role="alert">{error}</p>}
      {!compact && next && (
        <button disabled={busy} onClick={more}>
          {busy ? "Đang tải…" : "Tải thêm"}
        </button>
      )}
    </div>
  );
}
function Profile({ user, data }: { user: Member; data: Progress }) {
  const [name, setName] = useState(user.name),
    [leaderboardName, setLeaderboardName] = useState(user.leaderboardName ?? ""),
    [leaderboardOptIn, setLeaderboardOptIn] = useState(Boolean(user.leaderboardOptIn)),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <section className="member-panel">
        <div className="member-avatar" aria-hidden="true">
          {(user.name || user.email)[0]?.toLocaleUpperCase("vi")}
        </div>
        <p>
          {user.email} · Tham gia{" "}
          {new Date(user.createdAt).toLocaleDateString("vi-VN")}
        </p>
        <p>
          ID thành viên ·{" "}
          <code style={{ overflowWrap: "anywhere", userSelect: "all" }}>
            {user.id}
          </code>
        </p>
        {user.canClaimAdmin && (
          <button
            className="member-secondary"
            disabled={busy}
            onClick={async () => {
              if (
                !window.confirm(
                  "Nhận quyền Admin cho tài khoản này? Bạn sẽ có thể xem dữ liệu học tập của thành viên và quản lý vai trò Student, Teacher."
                )
              )
                return;
              setBusy(true);
              try {
                await memberApi("/claim-admin", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "X-Member-Account": user.id,
                  },
                  body: JSON.stringify({ confirmed: true }),
                });
                await refreshAccount();
                setStatus("Đã nhận quyền Admin.");
              } catch {
                setStatus(
                  "Chưa thể nhận quyền Admin. Kiểm tra lại cấu hình với chủ sở hữu Site."
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Nhận quyền Admin được cấp
          </button>
        )}
        <form
          onSubmit={async e => {
            e.preventDefault();
            setBusy(true);
            try {
              await memberApi("", {
                method: "PATCH",
                headers: {
                  "Content-Type": "application/json",
                  "X-Member-Account": user.id,
                },
                body: JSON.stringify({ name: name.trim() }),
              });
              await refreshAccount();
              setStatus("Đã lưu tên hiển thị.");
            } catch {
              setStatus(
                "Chưa lưu được tên. Hãy kiểm tra phiên đăng nhập rồi thử lại."
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Tên hiển thị
            <input
              value={name}
              required
              maxLength={80}
              onChange={e => setName(e.target.value)}
            />
          </label>
          <button disabled={busy || !name.trim()}>Lưu tên</button>
          <span role="status">{status}</span>
        </form>
        <form
          className="leaderboard-consent-form"
          onSubmit={async e => {
            e.preventDefault();
            setBusy(true);
            try {
              await memberApi("/leaderboard", {
                method: "PATCH",
                headers: {
                  "Content-Type": "application/json",
                  "X-Member-Account": user.id,
                },
                body: JSON.stringify({
                  optIn: leaderboardOptIn,
                  publicName: leaderboardOptIn ? leaderboardName.trim() : null,
                }),
              });
              await refreshAccount();
              setStatus(leaderboardOptIn ? "Đã bật tham gia bảng xếp hạng." : "Đã tắt tham gia bảng xếp hạng.");
            } catch {
              setStatus("Chưa lưu được lựa chọn bảng xếp hạng. Tên công khai không được chứa email hoặc số điện thoại.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>Bảng xếp hạng công khai</h3>
          <p>Tự chọn tham gia. Chỉ tên công khai bên dưới và điểm Mastery được hiển thị; email và ID tài khoản không xuất hiện.</p>
          <label className="leaderboard-consent-toggle">
            <input type="checkbox" checked={leaderboardOptIn} onChange={event => setLeaderboardOptIn(event.target.checked)} />
            Tôi đồng ý tham gia bảng xếp hạng TOP 10 trên trang chủ.
          </label>
          {leaderboardOptIn && <label>
            Tên công khai trên bảng xếp hạng
            <input value={leaderboardName} required maxLength={60} onChange={event => setLeaderboardName(event.target.value)} placeholder="Tên muốn mọi người nhìn thấy" />
          </label>}
          <button disabled={busy || (leaderboardOptIn && !leaderboardName.trim())}>Lưu lựa chọn</button>
        </form>
        <p>
          <a target="_top" href={passwordHelp}>
            Quản lý mật khẩu và phương thức đăng nhập
          </a>{" "}
          ·{" "}
          <a target="_top" href={logoutUrl}>
            Đăng xuất
          </a>
        </p>
      </section>
      <p>
        {data.totalSessions} phiên · {data.totalAnswered} câu đã trả lời
      </p>
      <p>
        Module đã luyện:{" "}
        {[...new Set(data.groups.map(g => moduleName(g.module)))].join(", ") ||
          "Chưa có"}
      </p>
    </>
  );
}
function SignedIn({ user, section }: { user: Member; section: string }) {
  const [revision, rev] = useState(0);
  useEffect(() => {
    const f = () => rev(r => r + 1);
    window.addEventListener("member-session-saved", f);
    return () => window.removeEventListener("member-session-saved", f);
  }, []);
  const mastery = useData<MasteryReport>("/mastery", user.id, revision);
  const progress = useData<Progress>("/progress", user.id, revision);
  return (
    <>
      <nav aria-label="Khu vực thành viên" className="member-tabs">
        {Object.entries(sections).map(([id, label]) => (
          <Link
            key={id}
            href={sectionPath(id)}
            aria-current={section === id ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {(section === "overview" || section === "progress") && (mastery.data ? <MasteryPanel key={user.id} report={mastery.data} /> : <Loading {...mastery} />)}
      {section === "history" ? (
        <HistoryView owner={user.id} revision={revision} />
      ) : !progress.data ? (
        <Loading {...progress} />
      ) : (
        <>
          {section === "profile" ? (
            <Profile user={user} data={progress.data} />
          ) : (
            <ProgressView data={progress.data} full={section === "progress"} />
          )}
          {section !== "progress" && (
            <HistoryView owner={user.id} revision={revision} compact />
          )}
        </>
      )}
    </>
  );
}
export default function MemberPage({ section }: { section: string }) {
  const { user, status } = useAccount();
  const page = sections[section] ? section : "overview";
  return (
    <div className="training-app">
      <TrainingHeader />
      <main className="module-main member-page">
        <Link href="/">Trang chủ</Link>
        <h1>
          {user
            ? page === "overview"
              ? "Chào " + user.name
              : sections[page]
            : section === "register"
              ? "Đăng ký thành viên"
              : "Tài khoản học viên"}
        </h1>
        {status === "loading" ? (
          <Loading retry={refreshAccount} />
        ) : status === "error" ? (
          <Loading
            error="Chưa kết nối được tài khoản."
            retry={refreshAccount}
          />
        ) : user ? (
          <SignedIn key={user.id} user={user} section={page} />
        ) : (
          <section className="member-panel">
            <p>
              Đăng nhập bằng ChatGPT để lưu kết quả và xem tiến độ trên các
              thiết bị. Nếu chưa có tài khoản, chọn đăng ký trên màn hình đăng
              nhập.
            </p>
            <a
              className="member-primary"
              href={loginUrl(
                section === "register" ? "/member/profile" : sectionPath(page)
              )}
              target="_top"
            >
              {section === "register"
                ? "Đăng ký bằng ChatGPT"
                : "Đăng nhập bằng ChatGPT"}
            </a>
            <p>
              <a href={passwordHelp} target="_top">
                Quên mật khẩu?
              </a>
            </p>
            <Link href="/">Tiếp tục luyện bình thường với tư cách khách</Link>
          </section>
        )}
        <TrainingFooter />
      </main>
    </div>
  );
}
