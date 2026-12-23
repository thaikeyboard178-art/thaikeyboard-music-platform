import { HttpCatalogStore } from "../style-library/http-store";
import type { PublishedStyle } from "../style-library/model";
import type { StudioProject } from "./project";
import { PersonalForm } from "./PersonalForm";
import "./personal.css";
type Entry = PublishedSummary & { source?: string };
type Shelf = {
  styles: Entry[];
  favorites: string[];
  limit: number;
  usedBytes: number;
  pending: {id:string; rev:number}[];
  categories: { id: string; name: string }[];
};
import { useCallback, useEffect, useState } from "react";
import { t, useLang } from "./i18n";
import { meterLabel } from "../style-library/document";
import type { PublishedSummary } from "../style-library/model";
import type { UserCatalogStore } from "../style-library/store";
import { describeError } from "../style-manager/catalog-instance";

export interface StudioLibraryProps {
  live?: boolean;
  protectedRevisions?: (id:string)=>number[];
  project?: StudioProject;
  saveCurrent?: boolean;
  browse?: () => void;
  readonly catalog: UserCatalogStore;
  /** The Style of the open project, highlighted in the list. */
  readonly currentStyleId?: string;
  /** Style id being previewed now, if any. */
  readonly previewing?: string;
  readonly onPreview: (summary: PublishedSummary) => void;
  readonly onStopPreview: () => void;
  readonly onChoose: (summary: PublishedSummary) => void;
  /** R24: a Style was just made from the open project ("Save as My Style"); the Studio may move the project to it. */
  readonly onCreated?: (styleId: string) => void;
}

/**
 * The student's Style Library: published Styles only, from the server (R04). Categories come from the Admin bank. No Draft, no
 * rights text, no mapping. Same data and API as the User Style Library of the Style Manager.
 */
export function StudioLibrary({
  live,
  protectedRevisions,
  catalog,
  project,
  saveCurrent,
  browse,
  currentStyleId,
  previewing,
  onPreview,
  onStopPreview,
  onChoose,
  onCreated,
}: StudioLibraryProps) {
  const vi = useLang() === "vi";
  const cloud = !live && catalog instanceof HttpCatalogStore ? catalog : null;
  const [tab, setTab] = useState(0),
    [bpm, setBpm] = useState(""),
    [meter, setMeter] = useState("");
  const [shelf, setShelf] = useState<Shelf>(),
    [editing, setEditing] = useState<PublishedStyle>(),
    [note, setNote] = useState(""),
    [pending, setPending] = useState(false);
  const [categoryId, setCategoryId] = useState(""),
    [query, setQuery] = useState("");
  const [factory, setFactory] = useState<readonly Entry[]>([]);
  const [error, setError] = useState(""),
    [loaded, setLoaded] = useState(false);
  const [tick, reload] = useState(0);
  const refresh = useCallback(() => reload(n => n + 1), []);
  useEffect(() => {
    let live = true;
    setError("");
    catalog
      .listPublished({})
      .then(
        list => {
          if (live) setFactory(list);
        },
        e => {
          if (live) setError(describeError(e).message);
        }
      )
      .finally(() => {
        if (live) setLoaded(true);
      });
    cloud?.personal<Shelf>().then(
      list => {
        if (live) setShelf(list);
      },
      e => {
        if (live) {
          setShelf(undefined);
          setError(e.message);
        }
      }
    );
    return () => {
      live = false;
    };
  }, [catalog, cloud, tick]);
  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  useEffect(() => {
    if (!saveCurrent || !project) return;
    let live = true;
    catalog.resolvePinned(project.style.styleId, project.style.revision).then(
      p => {
        if (live) setEditing(p.revision);
      },
      e => {
        if (live) setError(e.message);
      }
    );
    return () => {
      live = false;
    };
  }, [saveCurrent, project, catalog]);
  const fav = (id: string) => shelf?.favorites.includes(id);
  const mine = shelf?.styles ?? [];
  const pool =
    tab === 0
      ? factory
      : tab === 1
        ? mine
        : [...factory, ...mine].filter(x => fav(x.styleId));
  const categories = [
    ...new Map(
      pool.map(x => [
        x.categoryId,
        {
          category: { id: x.categoryId, name: x.categoryName },
          styles: pool.filter(y => y.categoryId === x.categoryId).length,
        },
      ])
    ).values(),
  ];
  const styles = pool.filter(
    x =>
      (!categoryId || x.categoryId === categoryId) &&
      (!meter || meter === meterLabel(x.meter)) &&
      (!bpm || Number(bpm) === x.defaultTempoBpm) &&
      [x.name, x.description, ...x.tags]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const change = (i: number) => {
    onStopPreview();
    setTab(i);
    setMeter("");
    setBpm("");
    setQuery("");
    setCategoryId("");
    setNote("");
  };
  async function mutate(style: Entry, action: string) {
    if (!cloud || pending) return;
    const id = style.styleId,
      revision = style.revision;
    let name = style.name;
    if (action === "rename" || action === "duplicate") {
      name =
        window
          .prompt(
            action === "rename" ? "Rename" : "Duplicate",
            action === "rename" ? name : name + " (2)"
          )
          ?.trim() ?? "";
      if (!name) return;
    }
    if (
      action === "delete" &&
      !window.confirm(
        (vi
          ? "Xóa khỏi My Styles? Dự án cũ vẫn giữ bản đã ghim. "
          : "Remove from My Styles? Existing projects keep pinned revisions. ") +
          name
      )
    )
      return;
    if (
      action === "submit" &&
      !window.confirm(
        name +
          " · r" +
          revision +
          " — " +
          (vi
            ? "Admin sẽ mở và nghe đúng phiên bản này để duyệt. Các phiên bản khác vẫn riêng tư. Tôi có quyền gửi và cho phép THAIKEYBOARD nghe, chỉnh sửa và xuất bản bản sao phiên bản này trong thư viện Factory. Bản cá nhân vẫn riêng tư."
            : "An admin can open and listen to this exact revision for review. Other revisions stay private. I have permission to submit and authorize THAIKEYBOARD to review, edit and publish a copy of this revision in the Factory library. My personal copy remains private.")
      )
    )
      return;
    setPending(true);
    setError("");
    setNote("");
    try {
      if (action === "update") {
        onStopPreview();
        setEditing((await catalog.resolvePinned(id, revision)).revision);
        return;
      }
      await cloud.personal({
        action: action.split(":")[0],
        protectedRevisions: action === "rename" ? protectedRevisions?.(id) : undefined,
        id,
        revision: Number(action.split(":")[1]) || revision,
        name,
        value: !fav(id),
        consent: action === "submit" ? "publish-v1" : undefined,
      });
      if (action === "delete" && previewing === id) onStopPreview();
      if (action === "submit")
        setNote(vi ? "Đã gửi xét duyệt" : "Submitted for review");
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  const full = !!shelf && mine.length >= shelf.limit;
  if (cloud && editing && shelf)
    return (
      <div className="as-library">
        <PersonalForm
          protectedRevisions={protectedRevisions}
          source={editing}
          catalog={cloud}
          categories={shelf.categories}
          update={!saveCurrent}
          project={
            saveCurrent ||
            (project?.style.styleId === editing.styleId &&
              project.style.revision === editing.revision)
              ? project
              : undefined
          }
          cancel={() => {
            setEditing(undefined);
            browse?.();
          }}
          done={(name, styleId) => {
            if (saveCurrent && onCreated && styleId) { setEditing(undefined); onCreated(styleId); return; }
            setEditing(undefined);
            browse?.();
            change(1);
            setNote((vi ? "Đã lưu " : "Saved ") + name);
            refresh();
          }}
        />
      </div>
    );
  if (saveCurrent) return <p role="status">{error || "…"}</p>;
  return (
    <div className="as-library" data-testid="studio-library">
      {cloud && (
        <div className="as-chips r20-tabs">
          {[
            "Factory Styles",
            vi ? "Style của tôi" : "My Styles",
            vi ? "Yêu thích" : "Favorites",
          ].map((x, i) => (
            <button key={i} aria-pressed={tab === i} onClick={() => change(i)}>
              {x}
            </button>
          ))}
          {shelf && (
            <small>
              {mine.length} / {shelf.limit} Styles · {(shelf.usedBytes / 1048576).toFixed(2)} / 20 MiB
            </small>
          )}
        </div>
      )}
      {tab === 1 && full && (
        <p>
          {vi
            ? "Đã đầy. Hãy cập nhật hoặc xóa một Style."
            : "Storage full. Update or delete a Style."}
        </p>
      )}
      {note && <p role="status">{note}</p>}
      <div className="as-library-search">
        <input
          className="as-search"
          type="number"
          placeholder="BPM"
          aria-label="BPM"
          style={{ maxWidth: 82 }}
          value={bpm}
          onChange={e => setBpm(e.target.value)}
        />
        <select
          aria-label="Time signature"
          value={meter}
          onChange={e => setMeter(e.target.value)}
        >
          <option value="">{vi ? "Nhịp" : "Meter"}</option>
          {[...new Set(pool.map(x => meterLabel(x.meter)))].map(x => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          className="as-search"
          type="search"
          aria-label={t("Search Styles")}
          placeholder={t("Search name, description, tag…")}
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
        <button
          type="button"
          className="as-ghost"
          data-testid="studio-library-refresh"
          onClick={() => void refresh()}
          aria-label={t("Refresh")}
        >
          <span aria-hidden="true">↻</span>
        </button>
      </div>
      <div className="as-chips" role="group" aria-label={t("Genres")}>
        <button
          type="button"
          aria-pressed={!categoryId}
          onClick={() => setCategoryId("")}
        >
          {t("All")}
        </button>
        {categories.map(({ category, styles: count }) => (
          <button
            key={category.id}
            type="button"
            aria-pressed={categoryId === category.id}
            onClick={() => setCategoryId(category.id)}
          >
            {category.name}
            <small>{count}</small>
          </button>
        ))}
      </div>
      {error && (
        <p className="as-error" role="alert" data-testid="studio-library-error">
          {error}
        </p>
      )}
      {loaded && !error && styles.length === 0 && (
        <p className="as-empty" data-testid="studio-library-empty">
          {tab !== 0
            ? "—"
            : categories.length === 0
              ? "No published Styles yet."
              : "No matching Styles."}
        </p>
      )}
      <ul className="as-style-list" aria-label={t("Styles")}>
        {styles.map(style => {
          const isPreview = previewing === style.styleId;
          return (
            <li
              key={style.styleId}
              data-style-id={style.styleId}
              className={currentStyleId === style.styleId ? "is-current" : ""}
            >
              <div className="as-style-info">
                <strong>{style.name}</strong>
                <small>
                  {style.source ?? "Factory"} · {style.categoryName} ·{" "}
                  {style.defaultTempoBpm} BPM · {meterLabel(style.meter)}
                </small>
                {style.description && <p>{style.description}</p>}
              </div>
              <div className="as-style-actions">
                {cloud && shelf && (
                  <button
                    className="as-ghost"
                    disabled={pending}
                    aria-label={"Favorite " + style.name}
                    aria-pressed={!!fav(style.styleId)}
                    onClick={() => void mutate(style, "favorite")}
                  >
                    {fav(style.styleId) ? "★" : "☆"}
                  </button>
                )}
                <button
                  type="button"
                  className="as-ghost"
                  aria-pressed={isPreview}
                  aria-label={
                    isPreview
                      ? `Stop preview ${style.name}`
                      : `Preview ${style.name}`
                  }
                  onClick={() =>
                    isPreview ? onStopPreview() : onPreview(style)
                  }
                >
                  {isPreview ? "■" : "▶"}
                </button>
                <button
                  type="button"
                  className="as-primary"
                  aria-label={`Load Style ${style.name}`}
                  onClick={() => onChoose(style)}
                >
                  {currentStyleId === style.styleId ? "Current" : "Load"}
                </button>
              </div>
              {cloud && style.source && (
                <div className="r20-actions">
                  {[
                    ["rename", "Rename", "Đổi tên"],
                    ["update", "Update", "Cập nhật"],
                    ["duplicate", "Duplicate", "Nhân bản"],
                    ["delete", "Delete", "Xóa"],
                    ["submit", "Submit to THAIKEYBOARD", "Gửi THAIKEYBOARD"],
                    ...(shelf?.pending ?? []).filter(p => p.id === style.styleId).map(p =>
                      ["withdraw:" + p.rev, "Withdraw r" + p.rev, "Rút bản " + p.rev]),
                  ].map(([action, en, vn]) => (
                    <button
                      key={action}
                      className="as-ghost"
                      disabled={pending || (action === "duplicate" && full)}
                      onClick={() => void mutate(style, action)}
                    >
                      {vi ? vn : en}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
