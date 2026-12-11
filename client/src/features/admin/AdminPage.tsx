import React, { Suspense, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import {
  Activity,
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Music2,
  Server,
  Users,
} from "lucide-react";
import { loginUrl, refreshAccount, useAccount } from "../member/account";
import {
  OverviewView,
  ModuleView,
  AuditView,
  SystemView,
} from "./AdminReports";
import {
  MemberList,
  MemberView,
  SessionList,
  SessionView,
  adminPath,
} from "./AdminLists";
import { modules, type Section } from "./adminData";
import "./admin.css";

// Style Manager (Module 5) is a large editor that only administrators open, so it is its own chunk and is requested only when
// the "Style Manager" section is opened. Always the server-side Style Library: no `?library=server` and no local fallback.
const StyleManagerSection = React.lazy(() =>
  import("../../modules/arranger-studio/style-manager/StyleManager").then(m => ({
    default: m.StyleManager,
  }))
);

const nav = [
  { id: "overview", name: "Tổng quan", Icon: LayoutDashboard },
  { id: "members", name: "Thành viên", Icon: Users },
  { id: "sessions", name: "Hoạt động học tập", Icon: Activity },
  { id: "modules", name: "Thống kê Module", Icon: BookOpen },
  { id: "styles", name: "Style Manager", Icon: Music2 },
  { id: "system", name: "Hệ thống", Icon: Server },
  { id: "audit", name: "Nhật ký quản trị", Icon: ClipboardList },
] as const;
function Dashboard({ actor }: { actor: string }) {
  const [path, navigate] = useLocation(),
    query = new URLSearchParams(useSearch());
  const [expanded, open] = useState(false);
  const section = path.split("/")[2] || "overview",
    selected = nav.find(s => s.id === section);
  const target = query.get("id") || "",
    member = query.get("member") || "";
  const module =
    modules.find(m => m.id === query.get("module"))?.id || modules[0].id;
  const selectModule = (id: string) =>
    navigate(adminPath("modules", { module: id }));
  function view(id: Section) {
    switch (id) {
      case "overview":
        return <OverviewView openModule={selectModule} />;
      case "members":
        return target ? (
          <MemberView key={target} id={target} actor={actor} />
        ) : (
          <MemberList />
        );
      case "sessions":
        return target && member ? (
          <SessionView key={member + target} id={target} member={member} />
        ) : (
          <SessionList member={member || undefined} />
        );
      case "modules":
        return <ModuleView id={module} select={selectModule} />;
      case "styles":
        return (
          <Suspense fallback={<p role="status">Đang mở Style Manager…</p>}>
            <StyleManagerSection library="server" embedded />
          </Suspense>
        );
      case "system":
        return <SystemView />;
      case "audit":
        return <AuditView />;
    }
  }
  return (
    <div className="admin-layout">
      <aside className="admin-side">
        <div className="admin-side-title">
          Quản trị
          <button
            aria-expanded={expanded}
            aria-controls="admin-nav"
            aria-label="Menu quản trị"
            onClick={() => open(v => !v)}
          >
            <Menu size={20} />
          </button>
        </div>
        <nav
          aria-label="Quản trị"
          id="admin-nav"
          className={expanded ? "is-open" : ""}
        >
          {nav.map(({ id, name, Icon }) => (
            <Link
              key={id}
              href={id === "overview" ? "/admin" : "/admin/" + id}
              aria-current={id === section ? "page" : undefined}
              onClick={() => open(false)}
            >
              <Icon size={18} aria-hidden="true" />
              {name}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="admin-content">
        <h1>{selected?.name || "Không tìm thấy trang"}</h1>
        {selected ? view(selected.id) : <Link href="/admin">Mở tổng quan</Link>}
      </main>
    </div>
  );
}
export default function AdminPage() {
  const { status, user } = useAccount();
  return (
    <div className="admin-app">
      <header className="admin-header">
        <Link href="/" className="admin-brand">
          THAIKEYBOARD
        </Link>
        <Link href="/">Về Music Platform</Link>
      </header>
      {status === "loading" ? (
        <main className="admin-gate" role="status">
          Đang kiểm tra quyền quản trị…
        </main>
      ) : status === "error" ? (
        <main className="admin-gate">
          <h1>Chưa kết nối được tài khoản</h1>
          <button onClick={() => void refreshAccount()}>Thử lại</button>
        </main>
      ) : user?.role === "admin" ? (
        <Dashboard key={user.id} actor={user.id} />
      ) : (
        <main className="admin-gate">
          <h1>Quyền truy cập quản trị</h1>
          <p>
            {user
              ? "Tài khoản của bạn chưa có quyền quản trị."
              : "Vui lòng đăng nhập bằng tài khoản quản trị."}
          </p>
          {user ? (
            <Link href="/">Quay lại Music Platform</Link>
          ) : (
            <a href={loginUrl("/admin")} target="_top">
              Đăng nhập
            </a>
          )}
        </main>
      )}
    </div>
  );
}
