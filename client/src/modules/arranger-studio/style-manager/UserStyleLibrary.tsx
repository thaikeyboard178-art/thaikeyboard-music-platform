import { useCallback, useEffect, useState } from "react";
import { positionAt } from "../arrangement";
import { describePlaybackRegister } from "../sff-style";
import { labSoundPack } from "../style-import-lab/sound-pack";
import { compileDocumentSection, describeSections, meterLabel, type Playable } from "../style-library/document";
import type { CategoryCount, PublishedStyle, PublishedSummary } from "../style-library/model";
import { rangePolicy } from "../style-library/rules";
import type { PinnedStyle, StyleCatalogStore } from "../style-library/store";
import { describeError } from "./catalog-instance";
import { usePlayer } from "./use-player";

export interface UserStyleLibraryProps {
  readonly catalog: StyleCatalogStore;
  readonly refreshKey: number;
  readonly active: boolean;
  /** The user picked a Style. The full Arranger Studio screen will take it from here. */
  readonly onSelect?: (style: { styleId: string; revision: number; name: string }) => void;
}

/**
 * What a user sees: published revisions only, by category. No Draft, no unpublished Style, no Yamaha source,
 * no mapping or CASM. It is a library component, not the whole end-user screen.
 */
export function UserStyleLibrary({ catalog, refreshKey, active, onSelect }: UserStyleLibraryProps) {
  const [categories, setCategories] = useState<readonly CategoryCount[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [query, setQuery] = useState("");
  const [styles, setStyles] = useState<readonly PublishedSummary[]>([]);
  const [selected, setSelected] = useState<{ styleId: string; revision: number; name: string }>();
  const [playing, setPlaying] = useState<{ styleId: string; playable: Playable }>();
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [pinned, setPinned] = useState<PinnedStyle["availability"]>();
  const { player, snapshot } = usePlayer();

  const refresh = useCallback(async () => {
    try {
      const [list, found] = await Promise.all([catalog.listPublishedCategories(), catalog.listPublished({ ...(categoryId ? { categoryId } : {}), query })]);
      setCategories(list);
      setStyles(found);
      setLoadError("");
    } catch (error) {
      // A server that cannot be reached is shown as such. The list that was on screen is kept, not replaced by a guess.
      setLoadError(describeError(error).message);
    }
  }, [catalog, categoryId, query]);
  useEffect(() => { if (active) void refresh(); }, [refresh, refreshKey, active]);
  // A published or withdrawn Style should show up without a manual reload when the person comes back to this tab.
  useEffect(() => {
    if (!active) return undefined;
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("focus", onVisible); document.removeEventListener("visibilitychange", onVisible); };
  }, [active, refresh]);
  useEffect(() => { if (!active) { player.stop(); setPlaying(undefined); } }, [active, player]);
  // A category that lost its last published Style disappears; fall back to all categories.
  useEffect(() => { if (categoryId && categories.length && !categories.some(item => item.category.id === categoryId)) setCategoryId(""); }, [categories, categoryId]);

  async function audition(summary: PublishedSummary) {
    player.stop();
    setPlaying(undefined);
    setMessage("");
    try {
      play(summary.styleId, (await catalog.getPublished(summary.styleId)).document);
    } catch (error) {
      setMessage(describeError(error).message);
    }
  }

  /** The revision a project pinned. It plays even after a newer one replaced it, but never after a Hard Revoke. */
  async function auditionPinned() {
    if (!selected) return;
    player.stop();
    setPlaying(undefined);
    setMessage("");
    setPinned(undefined);
    try {
      const found = await catalog.resolvePinned(selected.styleId, selected.revision);
      setPinned(found.availability);
      play(selected.styleId, found.revision.document);
    } catch (error) {
      setMessage(describeError(error).message);
    }
  }

  function play(styleId: string, playbackDocument: PublishedStyle["document"]) {
    const section = describeSections(playbackDocument.style).find(item => !item.empty && item.id.startsWith("main"));
    if (!section) throw new Error("Style này chưa có section Main để nghe thử.");
    const playable = compileDocumentSection(playbackDocument, section.id);
    const check = describePlaybackRegister(playable.score, labSoundPack, rangePolicy(playbackDocument));
    if (check.blockedTrackIds.length) throw new Error(check.warnings[0]);
    setPlaying({ styleId, playable });
    void player.play(playable.score, playable.score.tempoBpm, playable.mixer, { startTick: 0, endTick: playable.score.durationTicks });
  }

  const now = playing && snapshot.phase !== "stopped" ? positionAt(playing.playable.score, snapshot.tick) : undefined;
  return <div className="user-library" data-testid="user-style-library">
    <section className="panel pad" aria-labelledby="user-library-heading">
      <header className="panel-heading"><div><h2 id="user-library-heading">Thư viện Style</h2><p>Chọn thể loại, nghe thử rồi chọn Style để làm nhạc đệm.</p></div>
        <button type="button" data-testid="library-refresh" onClick={() => void refresh()}>Làm mới</button></header>
      {loadError && <p className="error" role="alert" data-testid="library-error">{loadError}</p>}
      <div className="user-filters">
        <label><span>Tìm Style</span><input type="search" aria-label="Tìm Style" placeholder="Tên, tag…" value={query} onChange={event => setQuery(event.target.value)} /></label>
      </div>
      <div className="category-chips" role="group" aria-label="Danh mục Style">
        <button type="button" aria-pressed={!categoryId} className={!categoryId ? "selected" : ""} onClick={() => setCategoryId("")}>Tất cả</button>
        {categories.map(({ category, styles: count }) => <button key={category.id} type="button" aria-pressed={categoryId === category.id}
          className={categoryId === category.id ? "selected" : ""} onClick={() => setCategoryId(category.id)}>{category.name} <small>{count}</small></button>)}
      </div>
      {styles.length === 0 ? <p className="section-empty" data-testid="user-library-empty">{categories.length === 0 ? "Chưa có Style nào được xuất bản." : "Không có Style phù hợp."}</p> :
        <ul className="style-cards" aria-label="Danh sách Style">
          {styles.map(style => {
            const isPlaying = playing?.styleId === style.styleId && snapshot.phase !== "stopped";
            return <li key={style.styleId} className={`style-card${selected?.styleId === style.styleId ? " chosen" : ""}`} data-style-id={style.styleId}>
              <div><strong>{style.name}</strong><small>{style.categoryName} · {style.defaultTempoBpm} BPM · {meterLabel(style.meter)}</small>
                {style.description && <p>{style.description}</p>}
                {style.tags.length > 0 && <p className="tags">{style.tags.map(tag => <span key={tag}>{tag}</span>)}</p>}</div>
              <div className="card-actions">
                <button type="button" aria-label={isPlaying ? `Dừng nghe thử ${style.name}` : `Nghe thử ${style.name}`} aria-pressed={isPlaying}
                  onClick={() => isPlaying ? (player.stop(), setPlaying(undefined)) : void audition(style)}>{isPlaying ? "■ Dừng" : "▶ Nghe thử"}</button>
                <button type="button" className="primary" aria-label={`Chọn ${style.name}`} onClick={() => { setSelected({ styleId: style.styleId, revision: style.revision, name: style.name }); onSelect?.({ styleId: style.styleId, revision: style.revision, name: style.name }); }}>Chọn</button>
              </div>
            </li>;
          })}
        </ul>}
      {(message || snapshot.error) && <p className="error" role="alert">{message || snapshot.error}</p>}
      {now && <p className="now-chord" role="status">Đang nghe thử: {now.chord?.symbol ?? "—"} · Ô {now.bar}</p>}
      <p className="selected-line" role="status" data-testid="selected-style">{selected ? `Đã chọn: ${selected.name} · ghim bản ${selected.revision} cho dự án (${selected.styleId})` : "Chưa chọn Style."}</p>
      {selected && <p className="pinned-line">
        <button type="button" data-testid="play-pinned" onClick={() => void auditionPinned()}>Nghe bản đã ghim ({selected.revision})</button>
        {pinned && <small data-testid="pinned-availability" data-availability={pinned}>{pinned === "current" ? "Đây vẫn là bản đang được xuất bản." : pinned === "superseded" ? "Đã có bản mới hơn; dự án này vẫn dùng bản đã ghim." : "Style đã được gỡ khỏi thư viện; dự án này vẫn dùng bản đã ghim."}</small>}
      </p>}
    </section>
  </div>;
}
