import { MasteryPanel } from "@/features/mastery/MasteryPanel";
import { XPSummary, SavedXP, learningLabel } from "@/features/scoring/XPSummary";
import React, { useState } from "react";
import { Link } from "wouter";
import { PracticeDetail } from "../member/PracticeDetail";
import {
  adminUrl,
  date,
  grade,
  levelName,
  modeName,
  moduleName,
  modules,
  request,
  roles,
  sessionStatus,
  useReport,
  type AdminMember,
  type MemberDetail,
  type Page,
  type SessionDetail,
  type SessionRow,
} from "./adminData";
import { Feedback, Metrics, Pager, Table } from "./AdminCommon";

export function adminPath(
  section: string,
  params: Record<string, string> = {}
) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  return "/admin/" + section + (q.size ? "?" + q.toString() : "");
}
type Filter = {
  name: string;
  label: string;
  options?: [string, string][];
  type?: "date" | "search";
  value?: string;
  placeholder?: string;
};
function FilterBar({
  fields,
  onChange,
}: {
  fields: Filter[];
  onChange: (values: Record<string, string>) => void;
}) {
  return (
    <form
      className="admin-filters"
      onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        const values = Object.fromEntries(
          Array.from(new FormData(form), ([key, value]) => [
            key,
            String(value).trim(),
          ])
        );
        const to = form.elements.namedItem("to") as HTMLInputElement | null;
        if (to && values.from && values.to && values.from > values.to) {
          to.setCustomValidity(
            "Chọn ngày kết thúc sau hoặc bằng ngày bắt đầu."
          );
          to.reportValidity();
          return;
        }
        onChange(values);
      }}
      onChange={e => {
        const end = e.currentTarget.elements.namedItem(
          "to"
        ) as HTMLInputElement | null;
        end?.setCustomValidity("");
      }}
    >
      {fields.map(f => (
        <label className="admin-field" key={f.name}>
          {f.label}
          {f.options ? (
            <select name={f.name} defaultValue={f.value ?? ""}>
              <option value="">Tất cả</option>
              {f.options.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type={f.type ?? "search"}
              name={f.name}
              defaultValue={f.value ?? ""}
              placeholder={f.placeholder}
              maxLength={160}
            />
          )}
        </label>
      ))}
      <button type="submit" className="admin-primary">
        Áp dụng
      </button>
      <button
        type="button"
        onClick={e => {
          const form = e.currentTarget.form;
          if (form)
            for (const field of fields) {
              const el = form.elements.namedItem(field.name) as
                | HTMLInputElement
                | HTMLSelectElement;
              el.value = "";
              el.setCustomValidity("");
            }
          onChange({});
        }}
      >
        Xóa bộ lọc
      </button>
    </form>
  );
}

const dateFields: Filter[] = [
  { name: "from", label: "Từ ngày", type: "date" },
  { name: "to", label: "Đến ngày", type: "date" },
];
export function MemberList() {
  const [params, setParams] = useState<Record<string, string>>({}),
    [page, go] = useState(1);
  const { data, error, retry } = useReport<Page<AdminMember>>(
    adminUrl("members", { ...params, page })
  );
  return (
    <>
      <FilterBar
        fields={[
          { name: "q", label: "Tên hoặc email", placeholder: "Tìm thành viên" },
          { name: "role", label: "Vai trò", options: Object.entries(roles) },
          ...dateFields.map(f => ({
            ...f,
            label: f.name === "from" ? "Đăng ký từ" : "Đăng ký đến",
          })),
          {
            name: "activeDays",
            label: "Có luyện tập trong",
            options: [
              ["7", "7 ngày"],
              ["30", "30 ngày"],
            ],
          },
        ]}
        onChange={v => {
          go(1);
          setParams(v);
        }}
      />
      {!data ? (
        <Feedback error={error} retry={retry} />
      ) : (
        <>
          <Table
            head={[
              "Thành viên",
              "Email",
              "User ID",
              "Vai trò",
              "Tham gia",
              "Luyện gần nhất",
              "Số phiên",
            ]}
            rows={data.items.map(m => ({
              key: m.id,
              cells: [
                <Link href={adminPath("members", { id: m.id })}>{m.name}</Link>,
                m.email || "Chưa cập nhật",
                <abbr title={m.id}>
                  {m.id.length > 14
                    ? m.id.slice(0, 6) + "…" + m.id.slice(-5)
                    : m.id}
                </abbr>,
                roles[m.role] || m.role,
                date(m.createdAt),
                date(m.lastAt),
                m.sessions,
              ],
            }))}
            empty="Chưa có thành viên phù hợp."
          />
          <Pager page={page} go={go} more={data.hasMore} />
        </>
      )}
    </>
  );
}
function RoleEditor({
  member,
  actor,
  onSaved,
}: {
  member: AdminMember;
  actor: string;
  onSaved: () => void;
}) {
  const [confirm, show] = useState(false),
    [saving, save] = useState(false),
    [error, setError] = useState("");
  const next = member.role === "student" ? "teacher" : "student";
  if (member.id === actor || !["teacher", "student"].includes(member.role))
    return (
      <p>
        Vai trò {roles[member.role] ?? member.role} được quản lý phía máy chủ.
      </p>
    );
  async function submit() {
    save(true);
    setError("");
    try {
      await request(adminUrl("role"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Member-Account": actor,
        },
        body: JSON.stringify({
          target: member.id,
          from: member.role,
          to: next,
          confirmed: true,
        }),
      });
      show(false);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa cập nhật được vai trò.");
    } finally {
      save(false);
    }
  }
  return (
    <div>
      {confirm ? (
        <section
          className="admin-confirm"
          role="group"
          aria-label="Xác nhận đổi vai trò"
        >
          <p>
            Đổi vai trò của <strong>{member.name}</strong> từ{" "}
            {roles[member.role]} sang {roles[next]}?
          </p>
          <button className="admin-primary" disabled={saving} onClick={submit}>
            {saving ? "Đang lưu…" : "Xác nhận đổi vai trò"}
          </button>{" "}
          <button disabled={saving} onClick={() => show(false)}>
            Hủy
          </button>
        </section>
      ) : (
        <button onClick={() => show(true)}>Đổi sang {roles[next]}</button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function MemberView({ id, actor }: { id: string; actor: string }) {
  const [revision, refresh] = useState(0),
    [message, setMessage] = useState("");
  const { data, error, retry } = useReport<MemberDetail>(
    adminUrl("member", { id }),
    revision
  );
  if (!data) return <Feedback error={error} retry={retry} />;
  const m = data.member;
  return (
    <>
      <Link href="/admin/members">Danh sách thành viên</Link>
      <h2>{m.name}</h2>
      <div className="admin-panel">
        <dl className="admin-kv">
          {[
            ["Email", m.email || "Chưa cập nhật"],
            ["User ID", m.id],
            ["Vai trò", roles[m.role] ?? m.role],
            ["Ngày tham gia", date(m.createdAt)],
            ["Trạng thái tài khoản", "Nhà cung cấp chưa hỗ trợ tra cứu"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <RoleEditor
          key={m.id + m.role}
          member={m}
          actor={actor}
          onSaved={() => {
            setMessage("Đã cập nhật vai trò.");
            refresh(n => n + 1);
          }}
        />
        {message && <p role="status">{message}</p>}
      </div>
      <Metrics
        items={[
          ["Phiên đã lưu", m.sessions],
          ["Ngày luyện tập", m.activeDays],
          ["Module đã luyện", new Set(data.groups.map(g => g.module)).size],
          ["Lần luyện gần nhất", date(m.lastAt)],
        ]}
      />
      {data.xp && <XPSummary data={data.xp} admin />}
      {data.mastery && <MasteryPanel key={id} report={data.mastery} />}
      <h2>Tiến độ theo kỹ năng</h2>
      <Table
        head={[
          "Module",
          "Level",
          "Chế độ",
          "Phiên",
          "Gần nhất",
          "Tốt nhất",
          "Phiên bản chấm điểm",
        ]}
        rows={data.groups.map(g => ({
          key: JSON.stringify([g.module, g.level, g.mode, g.scoringVersion]),
          cells: [
            moduleName(g.module),
            levelName(g.level),
            modeName(g.mode),
            g.count,
            grade(g.latestScore),
            grade(g.bestScore),
            g.scoringVersion,
          ],
        }))}
      />
      <h2>Lịch sử luyện tập</h2>
      <SessionList member={m.id} />
    </>
  );
}
const sessionFields: Filter[] = [
  { name: "member", label: "User ID thành viên" },
  {
    name: "module",
    label: "Module",
    options: modules.map(m => [m.id, m.name]),
  },
  { name: "level", label: "Level" },
  {
    name: "mode",
    label: "Chế độ",
    options: [
      "free",
      "speed",
      "challenge",
      "daily",
      "tap-graded",
      "tap-practice",
      "rhythm-quiz",
      "visual",
      "ear",
      "ear-relative",
      "perfect-pitch",
      "relative-pitch",
    ].map(v => [v, modeName(v)]),
  },
  {
    name: "status",
    label: "Trạng thái",
    options: [
      ["completed", "Hoàn thành"],
      ["ended-early", "Dừng sớm"],
    ],
  },
  ...dateFields,
];
function duration(start: number, end: number) {
  const seconds = Math.floor((end - start) / 1000);
  return seconds < 60
    ? seconds + " giây"
    : Math.floor(seconds / 60) + " phút " + (seconds % 60) + " giây";
}
export function SessionList({ member }: { member?: string }) {
  const [params, setParams] = useState<Record<string, string>>({}),
    [page, go] = useState(1);
  const { data, error, retry } = useReport<Page<SessionRow>>(
    adminUrl("sessions", { ...params, ...(member ? { member } : {}), page })
  );
  return (
    <>
      <FilterBar
        fields={sessionFields.filter(f => !member || f.name !== "member")}
        onChange={p => {
          go(1);
          setParams(p);
        }}
      />
      {!data ? (
        <Feedback error={error} retry={retry} />
      ) : (
        <>
          <Table
            head={[
              "Thời gian",
              "Thành viên",
              "Module",
              "Level",
              "Chế độ",
              "Trạng thái",
              "Kết quả",
              "Thời lượng",
            ]}
            empty="Chưa có phiên luyện phù hợp."
            rows={data.items.map(r => ({
              key: JSON.stringify([r.userId, r.id]),
              cells: [
                <Link
                  href={adminPath("sessions", { id: r.id, member: r.userId })}
                >
                  {date(r.completedAt)}
                </Link>,
                <Link href={adminPath("members", { id: r.userId })}>
                  {r.name}
                </Link>,
                moduleName(r.module),
                levelName(r.level),
                modeName(r.mode),
                sessionStatus(r.status),
                grade(r.score),
                duration(r.startedAt, r.completedAt),
              ],
            }))}
          />
          <Pager page={page} go={go} more={data.hasMore} />
        </>
      )}
    </>
  );
}
export function SessionView({ id, member }: { id: string; member: string }) {
  const { data, error, retry } = useReport<{ session: SessionDetail }>(
    adminUrl("session", { id, member })
  );
  if (!data) return <Feedback error={error} retry={retry} />;
  const s = data.session;
  return (
    <>
      <Link href="/admin/sessions">Danh sách phiên luyện</Link>
      <h2>{moduleName(s.module)}</h2>
      <section className="admin-panel">
        <dl className="admin-kv">
          {[
            [
              "Thành viên",
              <Link href={adminPath("members", { id: s.userId })}>
                {s.name}
              </Link>,
            ],
            ["Chế độ", modeName(s.mode)],
            ["Level", levelName(s.level)],
            ["Trạng thái", sessionStatus(s.status)],
            ["Bắt đầu", date(s.startedAt)],
            ["Kết thúc", date(s.completedAt)],
            ["Thời lượng", duration(s.startedAt, s.completedAt)],
            ["Kết quả", grade(s.score)],
            ["Phiên bản chấm điểm", s.scoringVersion],
            ["Tổng số câu hoặc lượt", s.total],
            ["Đã trả lời", s.answered ?? "—"],
            ["Đúng", s.correct ?? "—"],
            ["Bỏ qua", s.skipped ?? "—"],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <details className="admin-panel">
        <summary>Cấu hình bài tập</summary>
        <pre>{JSON.stringify(s.configuration, null, 2)}</pre>
      </details>
      <p>{learningLabel(s.learningMode)}</p>
      {s.learningMode === "scored" && <SavedXP details={s.details} tap={s.mode === "tap-graded"} />}
      <h2>Chi tiết kết quả</h2>
      {Object.keys(s.details || {}).length ? (
        <section className="admin-panel">
          <PracticeDetail session={s} />
          <details>
            <summary>Dữ liệu kết quả đã lưu</summary>
            <pre>{JSON.stringify(s.details, null, 2)}</pre>
          </details>
        </section>
      ) : (
        <p>Phiên này chưa có dữ liệu chi tiết.</p>
      )}
    </>
  );
}
