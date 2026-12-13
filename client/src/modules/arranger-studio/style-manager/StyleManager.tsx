import { useCallback, useEffect, useState } from "react";
import "../style-import-lab/styles.css";
import "./manager.css";
import "./workbench.css";
import type { SessionDto } from "../style-library/api";
import { StyleImportLab } from "../style-import-lab/StyleImportLab";
import { createCatalog, describeError, noticeFor } from "./catalog-instance";
import { SavedStyleEditor } from "./SavedStyleEditor";
import type { SavedResult } from "./SaveStyleDialog";
import { StyleCatalogAdmin } from "./StyleCatalogAdmin";
import { UserStyleLibrary } from "./UserStyleLibrary";
import { TooltipLayer } from "../ui/Tooltip";

type Tab = "editor" | "admin" | "library";
const tabs: readonly { id: Tab; label: string }[] = [
  { id: "editor", label: "Style Editor" }, { id: "admin", label: "Quản lý kho" }, { id: "library", label: "Thư viện người dùng" },
];

/**
 * One shell for both subsystems. The first two tabs are the Admin Style Manager; the third is the User Style Library
 * exactly as users will see it. They share one catalog, one engine and one Sound Library.
 */
export type StyleManagerProps = {
  /** "server": always the Worker + D1 library (Admin Dashboard). Omitted: the URL decides (`?library=server`), as in the Lab. */
  library?: "server" | "local";
  /** Rendered inside the Admin Dashboard, which already has the page's `main` and title. */
  embedded?: boolean;
};

/** Width, in px, of the Style Manager's own box from which sources and mixer sit side by side. Measured on the box, not the viewport:
 * inside the Admin Dashboard the sidebar takes a part of the window. */
export const WIDE_LAYOUT_MIN_WIDTH = 940;

function useWideLayout() {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (!root) return;
    const measure = () => setWide(root.getBoundingClientRect().width >= WIDE_LAYOUT_MIN_WIDTH);
    measure();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);
  return { setRoot, wide };
}

export function StyleManager({ library, embedded = false }: StyleManagerProps = {}) {
  const [catalog] = useState(() => createCatalog(undefined, library));
  const { setRoot, wide } = useWideLayout();
  const server = catalog.environment.savesToServer;
  // The server decides who is an administrator. The page only hides what the server would refuse anyway.
  const [session, setSession] = useState<SessionDto>();
  const [sessionError, setSessionError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!server || !catalog.whoAmI) return;
    setSessionError("");
    catalog.whoAmI().then(setSession, error => setSessionError(describeError(error).message));
  }, [catalog, server, attempt]);
  const member = server && session?.role === "member";
  const [tab, setTab] = useState<Tab>("editor");
  useEffect(() => { if (member) setTab("library"); }, [member]);
  const [opened, setOpened] = useState<{ styleId: string; revision: number }>();
  const [refreshKey, setRefreshKey] = useState(0);
  const changed = useCallback(() => setRefreshKey(value => value + 1), []);

  /** After a data conflict: show the newest data of that Style in the saved-Style editor. */
  function reopen(styleId: string) {
    void catalog.getStyle(styleId).then(detail => { setOpened({ styleId, revision: detail.record.latestRevision }); setTab("editor"); changed(); }, () => undefined);
  }

  function saved(result: SavedResult) {
    changed();
    // Save As New leaves the editor where it is until the dialog closes; the editor then asks to switch.
    setOpened(previous => previous && (result.action === "draft" || result.action === "publish") ? { styleId: result.styleId, revision: result.revision } : previous);
  }

  if (server && !session) {
    return <div className="style-manager" ref={setRoot} data-wide={wide}><div className="manager-bar"><p className="env-banner" role="note" data-testid="environment-banner">{noticeFor(catalog.environment)}</p></div>
      {sessionError ? <div className="error panel pad" role="alert" data-testid="session-error"><p>{sessionError}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Thử lại</button></div>
        : <p className="panel pad" role="status">Đang kiểm tra tài khoản…</p>}</div>;
  }
  const visibleTabs = member ? tabs.filter(item => item.id === "library") : tabs;

  return <div className="style-manager" ref={setRoot} data-wide={wide} data-library={server ? "server" : "local"} data-role={session?.role ?? "local"}>
    <TooltipLayer />
    <div className="manager-bar">
      <p className="env-banner" role="note" data-testid="environment-banner">{noticeFor(catalog.environment)}</p>
      {session && <p className="session-line" data-testid="session-line">Tài khoản: {session.name} · {session.role === "admin" ? "quản trị viên" : "thành viên (chỉ xem thư viện)"}</p>}
      <nav className="manager-tabs" role="tablist" aria-label="Khu vực Style Manager">
        {visibleTabs.map(item => <button key={item.id} type="button" role="tab" id={`tab-${item.id}`} aria-selected={tab === item.id} aria-controls={`panel-${item.id}`}
          className={tab === item.id ? "selected" : ""} onClick={() => setTab(item.id)}>{item.label}</button>)}
      </nav>
    </div>
    {!member && <div id="panel-editor" role="tabpanel" aria-labelledby="tab-editor" hidden={tab !== "editor"}>
      {opened && <div className="saved-editor-wrap"><SavedStyleEditor key={opened.styleId} catalog={catalog} target={opened} active={tab === "editor"} onSaved={saved}
        onOpenLibrary={() => setTab("admin")} onOpenSource={() => setOpened(undefined)} refreshKey={refreshKey} onSwitch={setOpened} /></div>}
      <div hidden={!!opened}><StyleImportLab catalog={catalog} embedded={embedded} active={tab === "editor" && !opened} refreshKey={refreshKey} onSaved={saved} onOpenLibrary={() => setTab("admin")} onReopen={reopen} /></div>
    </div>}
    {!member && <div id="panel-admin" role="tabpanel" aria-labelledby="tab-admin" hidden={tab !== "admin"}>
      {tab === "admin" && <StyleCatalogAdmin catalog={catalog} refreshKey={refreshKey} changed={changed} onOpen={(styleId, revision) => { setOpened({ styleId, revision }); setTab("editor"); }} />}
    </div>}
    <div id="panel-library" role="tabpanel" aria-labelledby="tab-library" hidden={tab !== "library"}>
      <UserStyleLibrary catalog={catalog} refreshKey={refreshKey} active={tab === "library"} />
    </div>
  </div>;
}
