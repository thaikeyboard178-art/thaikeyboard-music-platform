import { useCallback, useEffect, useState } from "react";
import { t, useLang } from "./i18n";
import { meterLabel } from "../style-library/document";
import type { CategoryCount, PublishedSummary } from "../style-library/model";
import type { UserCatalogStore } from "../style-library/store";
import { describeError } from "../style-manager/catalog-instance";

export interface StudioLibraryProps {
  readonly catalog: UserCatalogStore;
  /** The Style of the open project, highlighted in the list. */
  readonly currentStyleId?: string;
  /** Style id being previewed now, if any. */
  readonly previewing?: string;
  readonly onPreview: (summary: PublishedSummary) => void;
  readonly onStopPreview: () => void;
  readonly onChoose: (summary: PublishedSummary) => void;
}

/**
 * The student's Style Library: published Styles only, from the server (R04). Categories come from the Admin bank. No Draft, no
 * rights text, no mapping. Same data and API as the User Style Library of the Style Manager.
 */
export function StudioLibrary({ catalog, currentStyleId, previewing, onPreview, onStopPreview, onChoose }: StudioLibraryProps) {
  const [categories, setCategories] = useState<readonly CategoryCount[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [query, setQuery] = useState("");
  const [styles, setStyles] = useState<readonly PublishedSummary[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [list, found] = await Promise.all([catalog.listPublishedCategories(), catalog.listPublished({ ...(categoryId ? { categoryId } : {}), query })]);
      setCategories(list);
      setStyles(found);
      setError("");
    } catch (failure) {
      setError(describeError(failure).message);
    } finally {
      setLoaded(true);
    }
  }, [catalog, categoryId, query]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("focus", onVisible); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);
  useEffect(() => { if (categoryId && categories.length && !categories.some(item => item.category.id === categoryId)) setCategoryId(""); }, [categories, categoryId]);

  return <div className="as-library" data-testid="studio-library">
    <div className="as-library-search">
      <input className="as-search" type="search" aria-label={t("Search Styles")} placeholder={t("Search name, description, tag…")} value={query} onChange={event => setQuery(event.target.value)} />
      <button type="button" className="as-ghost" data-testid="studio-library-refresh" onClick={() => void refresh()} aria-label={t("Refresh")} data-tip="Refresh" data-tip-body="Tải lại danh sách Style đã xuất bản.">↻</button>
    </div>
    <div className="as-chips" role="group" aria-label={t("Genres")}>
      <button type="button" aria-pressed={!categoryId} onClick={() => setCategoryId("")}>{t("All")}</button>
      {categories.map(({ category, styles: count }) => <button key={category.id} type="button" aria-pressed={categoryId === category.id}
        onClick={() => setCategoryId(category.id)}>{category.name}<small>{count}</small></button>)}
    </div>
    {error && <p className="as-error" role="alert" data-testid="studio-library-error">{error}</p>}
    {loaded && !error && styles.length === 0 && <p className="as-empty" data-testid="studio-library-empty">{categories.length === 0 ? "No published Styles yet." : "No matching Styles."}</p>}
    <ul className="as-style-list" aria-label={t("Styles")}>
      {styles.map(style => {
        const isPreview = previewing === style.styleId;
        return <li key={style.styleId} data-style-id={style.styleId} className={currentStyleId === style.styleId ? "is-current" : ""}>
          <div className="as-style-info">
            <strong>{style.name}</strong>
            <small>{style.categoryName} · {style.defaultTempoBpm} BPM · {meterLabel(style.meter)}</small>
            {style.description && <p>{style.description}</p>}
          </div>
          <div className="as-style-actions">
            <button type="button" className="as-ghost" aria-pressed={isPreview} aria-label={isPreview ? `Stop preview ${style.name}` : `Preview ${style.name}`}
              onClick={() => isPreview ? onStopPreview() : onPreview(style)}>{isPreview ? "■" : "▶"}</button>
            <button type="button" className="as-primary" aria-label={`Load Style ${style.name}`} onClick={() => onChoose(style)}>
              {currentStyleId === style.styleId ? "Current" : "Load"}</button>
          </div>
        </li>;
      })}
    </ul>
  </div>;
}
