import { XPSummary } from "@/features/scoring/XPSummary";
import React, { useState } from "react";
import {
  adminUrl,
  date,
  levelName,
  modeName,
  moduleName,
  roles,
  modules,
  useReport,
  type AuditRow,
  type ModuleReport,
  type Overview,
  type Page,
  type SystemReport,
} from "./adminData";
import { Feedback, Metrics, Pager, Table, Trend } from "./AdminCommon";
export function OverviewView({
  openModule,
}: {
  openModule: (id: string) => void;
}) {
  const { data, error, retry } = useReport<Overview>(adminUrl("overview"));
  if (!data) return <Feedback error={error} retry={retry} />;
  const m = data.members,
    s = data.sessions;
  return (
    <>
      <p className="admin-note">
        Múi giờ Việt Nam (UTC+7). Các mốc 7 và 30 ngày tính cả hôm nay. Thành
        viên hoạt động là người có ít nhất một phiên được lưu trong kỳ.
      </p>
      {data.xp && <XPSummary data={data.xp} admin />}
      <h2>Thành viên</h2>
      <Metrics
        items={[
          ["Tổng thành viên", m.total],
          ["Mới trong 7 ngày", m.new7],
          ["Mới trong 30 ngày", m.new30],
          ["Hoạt động · 7 ngày", m.active7],
          ["Hoạt động · 30 ngày", m.active30],
        ]}
      />
      <h2>Phiên luyện tập</h2>
      <Metrics
        items={[
          ["Tổng số phiên", s.total],
          ["Trong 7 ngày", s.last7],
          ["Trong 30 ngày", s.last30],
          ["Hoàn thành", s.completed],
          ["Dừng sớm", s.endedEarly],
        ]}
      />
      <div className="admin-charts">
        <Trend
          title="Phiên luyện theo ngày"
          metric="sessions"
          points={data.trend}
        />
        <Trend
          title="Thành viên mới theo ngày"
          metric="members"
          points={data.trend}
        />
      </div>
      <h2>Hoạt động theo module</h2>
      <Table
        head={["Module", "Số phiên", "Thành viên", "Tỷ lệ phiên"]}
        rows={data.modules.map(row => ({
          key: row.module,
          cells: [
            <button
              className="admin-link"
              onClick={() => openModule(row.module)}
            >
              {moduleName(row.module)}
            </button>,
            row.sessions,
            row.users,
            s.total ? Math.round((row.sessions / s.total) * 100) + "%" : "—",
          ],
        }))}
      />
    </>
  );
}
export function ModuleView({
  id,
  select,
}: {
  id: string;
  select: (s: string) => void;
}) {
  const { data, error, retry } = useReport<ModuleReport>(
    adminUrl("modules", { module: id })
  );
  return (
    <>
      <label className="admin-field">
        Module
        <select value={id} onChange={e => select(e.target.value)}>
          {modules.map(m => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      {!data ? (
        <Feedback error={error} retry={retry} />
      ) : (
        <>
          <Metrics
            items={[
              ["Số phiên", data.sessions],
              ["Thành viên", data.users],
              ["Hoàn thành", data.completed],
              ["Dừng sớm", data.endedEarly],
            ]}
          />
          <Trend
            title="Phiên trong 30 ngày gần nhất"
            points={data.trend}
            metric="sessions"
          />
          <div className="admin-charts">
            <section>
              <h2>Phân bố theo Level</h2>
              <Table
                head={["Level", "Số phiên"]}
                rows={data.levels.map(l => ({
                  key: levelName(l.level),
                  cells: [levelName(l.level), l.count],
                }))}
              />
            </section>
            <section>
              <h2>Phân bố theo chế độ</h2>
              <Table
                head={["Chế độ", "Số phiên"]}
                rows={data.modes.map(m => ({
                  key: m.mode,
                  cells: [modeName(m.mode), m.count],
                }))}
              />
            </section>
          </div>
        </>
      )}
    </>
  );
}
export function SystemView() {
  const { data, error, retry } = useReport<SystemReport>(adminUrl("system"));
  if (!data) return <Feedback error={error} retry={retry} />;
  return (
    <>
      <Metrics
        items={[
          [
            "Kết nối dữ liệu",
            data.db === "ok" ? "Đã kết nối" : "Chưa xác nhận",
          ],
          ["Bản ghi thành viên", data.members],
          ["Phiên luyện đã lưu", data.sessions],
        ]}
      />
      <Table
        head={["Thông tin", "Trạng thái"]}
        rows={[
          {
            key: "identity",
            cells: ["Xác thực", "Đã xác minh phiên quản trị hiện tại"],
          },
          {
            key: "provider",
            cells: ["Trạng thái toàn dịch vụ xác thực", "Chưa hỗ trợ"],
          },
          {
            key: "last",
            cells: ["Cập nhật dữ liệu gần nhất", date(data.lastAt)],
          },
          {
            key: "checked",
            cells: ["Thời điểm kiểm tra", date(data.checkedAt)],
          },
          { key: "errors", cells: ["Thống kê lỗi lưu dữ liệu", "Chưa hỗ trợ"] },
        ]}
      />
    </>
  );
}
export function AuditView() {
  const [page, go] = useState(1);
  const { data, error, retry } = useReport<Page<AuditRow>>(
    adminUrl("audit", { page })
  );
  if (!data) return <Feedback error={error} retry={retry} />;
  return (
    <>
      <Table
        head={[
          "Thời gian",
          "Admin ID",
          "Thao tác",
          "Đối tượng",
          "Thay đổi",
          "Kết quả",
        ]}
        empty="Chưa ghi nhận thao tác quản trị."
        rows={data.items.map(r => ({
          key: String(r.id),
          cells: [
            date(r.occurredAt),
            r.actor,
            (
              {
                "change-role": "Đổi vai trò",
                "bootstrap-admin": "Cấp quyền Admin đầu tiên",
              } as Record<string, string>
            )[r.action] ?? r.action,
            r.target || "—",
            r.beforeRole && r.afterRole
              ? (roles[r.beforeRole] ?? r.beforeRole) +
                " → " +
                (roles[r.afterRole] ?? r.afterRole)
              : "—",
            r.outcome === "success" ? "Thành công" : "Thất bại",
          ],
        }))}
      />
      <Pager page={page} more={data.hasMore} go={go} />
    </>
  );
}
