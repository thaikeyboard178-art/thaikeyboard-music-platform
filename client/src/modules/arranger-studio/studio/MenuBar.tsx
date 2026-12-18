import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t, useLang } from "./i18n";

/** R17B · the Studio's main menu. Only real actions are listed; a menu with nothing real to offer is not shown. */
export interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly testId: string;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  /** Why it is disabled; shown by the tooltip. */
  readonly off?: string;
  /** Radio-style items (View): which one is current. */
  readonly checked?: boolean;
  /** One line of Vietnamese help, used as the tooltip body. */
  readonly tip?: string;
  /** English tooltip heading, when it differs from the label. */
  readonly tipTitle?: string;
  /** The key that runs this item, as written for the person ("Ctrl+S"); shown at the right and in the tooltip. */
  readonly keys?: string;
}
export type MenuEntry = MenuItem | "separator";
export interface Menu { readonly id: string; readonly label: string; readonly items: readonly MenuEntry[] }

export function MenuBar(props: { readonly menus: readonly Menu[] }) {
  useLang();
  const [open, setOpen] = useState<string>();
  const [anchor, setAnchor] = useState<{ left: number; top: number }>();
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const wantFirst = useRef(false);
  const shown = props.menus.filter(menu => menu.items.some(item => item !== "separator"));

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: PointerEvent) => { const target = event.target as Node; if (!root.current?.contains(target) && !list.current?.contains(target)) setOpen(undefined); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);

  // A menu opened with the keyboard puts the focus on its first item as soon as it is on screen (before the next key arrives).
  useEffect(() => {
    if (open && wantFirst.current) { wantFirst.current = false; focusItem(open, "first"); }
  });

  // The list is drawn at the button's place with position: fixed, so a scrolling toolbar on a small screen cannot clip it.
  const openAt = (id: string | undefined, from?: HTMLElement) => {
    if (id && from) { const box = from.getBoundingClientRect(); setAnchor({ left: Math.max(4, Math.min(box.left, window.innerWidth - 250)), top: box.bottom + 2 }); }
    setOpen(id);
  };
  // The list is drawn inside the Studio root (not inside the header), so no panel, overflow or stacking context of the layout can hide it.
  const portalTarget = () => root.current?.closest<HTMLElement>(".arranger-studio") ?? undefined;
  const focusItem = (menuId: string, which: "first" | "last" | "next" | "prev") => {
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>(`[role^="menuitem"]:not(:disabled)`) ?? []);
    if (!items.length) return;
    const at = items.indexOf(document.activeElement as HTMLElement);
    const index = which === "first" ? 0 : which === "last" ? items.length - 1 : which === "next" ? (at + 1) % items.length : (at <= 0 ? items.length - 1 : at - 1);
    items[index]?.focus();
  };
  const move = (menuId: string, step: 1 | -1) => {
    const at = shown.findIndex(menu => menu.id === menuId);
    const next = shown[(at + step + shown.length) % shown.length];
    if (next) { openAt(next.id, root.current?.querySelector<HTMLElement>(`[data-testid="menu-${next.id}"]`) ?? undefined); wantFirst.current = true; }
  };
  const back = (menuId: string) => { setOpen(undefined); root.current?.querySelector<HTMLElement>(`[data-testid="menu-${menuId}"]`)?.focus(); };

  return <div className="as-menubar" role="menubar" aria-label={t("Main menu")} ref={root} data-testid="menubar">
    {shown.map(menu => <div key={menu.id} className="as-menu" data-menu={menu.id}>
      <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={open === menu.id} data-testid={`menu-${menu.id}`} className={open === menu.id ? "is-open" : ""}
        onClick={event => openAt(open === menu.id ? undefined : menu.id, event.currentTarget)}
        onPointerEnter={event => { if (open && open !== menu.id) openAt(menu.id, event.currentTarget); }}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") { event.preventDefault(); openAt(menu.id, event.currentTarget); wantFirst.current = true; }
          else if (event.key === "ArrowRight") move(menu.id, 1);
          else if (event.key === "ArrowLeft") move(menu.id, -1);
          else if (event.key === "Escape") setOpen(undefined);
        }}>{t(menu.label)}</button>
      {open === menu.id && portalTarget() && createPortal(<div className="as-menu-list" ref={list} data-menu={menu.id} role="menu" aria-label={t(menu.label)} data-testid={`menu-list-${menu.id}`} style={anchor ? { left: anchor.left, top: anchor.top, maxHeight: `calc(100dvh - ${anchor.top + 4}px)` } : undefined}
        onKeyDown={event => {
          if (event.key === "ArrowDown") { event.preventDefault(); focusItem(menu.id, "next"); }
          else if (event.key === "ArrowUp") { event.preventDefault(); focusItem(menu.id, "prev"); }
          else if (event.key === "Home") { event.preventDefault(); focusItem(menu.id, "first"); }
          else if (event.key === "End") { event.preventDefault(); focusItem(menu.id, "last"); }
          else if (event.key === "ArrowRight") { event.preventDefault(); move(menu.id, 1); }
          else if (event.key === "ArrowLeft") { event.preventDefault(); move(menu.id, -1); }
          else if (event.key === "Escape") { event.preventDefault(); back(menu.id); }
          else if (event.key === "Tab") setOpen(undefined);
        }}>
        {menu.items.map((item, index) => item === "separator"
          ? <hr key={`sep-${index}`} role="separator" />
          : <button key={item.id} type="button" role={item.checked === undefined ? "menuitem" : "menuitemradio"} aria-checked={item.checked} disabled={item.disabled} data-testid={item.testId}
            data-tip={t(item.tipTitle ?? item.label.replace(/…$/, ""))} data-tip-body={item.tip ? t(item.tip) : undefined} data-tip-off={item.off ? t(item.off) : undefined} data-tip-keys={item.keys || undefined}
            onClick={() => { setOpen(undefined); item.onSelect(); }}>
            <span className="as-menu-mark" aria-hidden="true">{item.checked ? "●" : ""}</span>{t(item.label)}{item.keys && <kbd className="as-menu-keys">{item.keys}</kbd>}</button>)}
      </div>, portalTarget()!)}
    </div>)}
  </div>;
}
