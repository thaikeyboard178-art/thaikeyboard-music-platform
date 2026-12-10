import { useCallback, useState } from "react";
import { StyleImportLab } from "../style-import-lab/StyleImportLab";
import { createTestCatalog, environmentNotice } from "./catalog-instance";
import { SavedStyleEditor } from "./SavedStyleEditor";
import type { SavedResult } from "./SaveStyleDialog";
import { StyleCatalogAdmin } from "./StyleCatalogAdmin";
import { UserStyleLibrary } from "./UserStyleLibrary";

type Tab = "editor" | "admin" | "library";
const tabs: readonly { id: Tab; label: string }[] = [
  { id: "editor", label: "Style Editor" }, { id: "admin", label: "Quản lý kho" }, { id: "library", label: "Thư viện người dùng" },
];

/**
 * One shell for both subsystems. The first two tabs are the Admin Style Manager; the third is the User Style Library
 * exactly as users will see it. They share one catalog, one engine and one Sound Library.
 */
export function StyleManager() {
  const [catalog] = useState(createTestCatalog);
  const [tab, setTab] = useState<Tab>("editor");
  const [opened, setOpened] = useState<{ styleId: string; revision: number }>();
  const [refreshKey, setRefreshKey] = useState(0);
  const changed = useCallback(() => setRefreshKey(value => value + 1), []);

  function saved(result: SavedResult) {
    changed();
    // Save As New leaves the editor where it is until the dialog closes; the editor then asks to switch.
    setOpened(previous => previous && (result.action === "draft" || result.action === "publish") ? { styleId: result.styleId, revision: result.revision } : previous);
  }

  return <div className="style-manager">
    <div className="manager-bar">
      <p className="env-banner" role="note" data-testid="environment-banner">{environmentNotice}</p>
      <nav className="manager-tabs" role="tablist" aria-label="Khu vực Style Manager">
        {tabs.map(item => <button key={item.id} type="button" role="tab" id={`tab-${item.id}`} aria-selected={tab === item.id} aria-controls={`panel-${item.id}`}
          className={tab === item.id ? "selected" : ""} onClick={() => setTab(item.id)}>{item.label}</button>)}
      </nav>
    </div>
    <div id="panel-editor" role="tabpanel" aria-labelledby="tab-editor" hidden={tab !== "editor"}>
      {opened && <div className="saved-editor-wrap"><SavedStyleEditor key={opened.styleId} catalog={catalog} target={opened} active={tab === "editor"} onSaved={saved}
        onOpenLibrary={() => setTab("admin")} onOpenSource={() => setOpened(undefined)} refreshKey={refreshKey} onSwitch={setOpened} /></div>}
      <div hidden={!!opened}><StyleImportLab catalog={catalog} active={tab === "editor" && !opened} refreshKey={refreshKey} onSaved={saved} onOpenLibrary={() => setTab("admin")} /></div>
    </div>
    <div id="panel-admin" role="tabpanel" aria-labelledby="tab-admin" hidden={tab !== "admin"}>
      {tab === "admin" && <StyleCatalogAdmin catalog={catalog} refreshKey={refreshKey} changed={changed} onOpen={(styleId, revision) => { setOpened({ styleId, revision }); setTab("editor"); }} />}
    </div>
    <div id="panel-library" role="tabpanel" aria-labelledby="tab-library" hidden={tab !== "library"}>
      <UserStyleLibrary catalog={catalog} refreshKey={refreshKey} active={tab === "library"} />
    </div>
  </div>;
}
