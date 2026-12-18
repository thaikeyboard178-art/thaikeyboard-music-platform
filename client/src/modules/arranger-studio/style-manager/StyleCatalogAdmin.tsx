import {usePlayer} from "./use-player";
import {HttpCatalogStore} from "../style-library/http-store";
import {compileDocumentSection,describeSections} from "../style-library/document";
import {toPlaybackDocument,type PlaybackDocument,type PublishedSummary} from "../style-library/model";
import { useCallback, useEffect, useState } from "react";
import { meterLabel, sectionLabels } from "../style-library/document";
import { mutedTrackLabels, mutePublishWarning } from "../style-library/mixer-state";
import { publicationStatus, type PublicationStatus, type RevisionInfo, type StyleCategory, type StyleSummary } from "../style-library/model";
import type { StyleCatalogStore, StyleDetail } from "../style-library/store";
import type { Issue } from "../style-library/validate";
import { downloadConfiguration } from "../style-import-lab/MappingControls";
import { describeError, noticeFor, testAdmin, type CatalogHandle } from "./catalog-instance";
import { stateText } from "./labels";

const statusText: Readonly<Record<PublicationStatus, string>> = { draft: "Bản nháp", published: "Đang xuất bản", unpublished: "Đã gỡ xuất bản" };

export interface StyleCatalogAdminProps {
  readonly catalog: CatalogHandle;
  readonly refreshKey: number;
  readonly changed: () => void;
  readonly onOpen: (styleId: string, revision: number) => void;
}

export function StyleCatalogAdmin({ catalog, refreshKey, changed, onOpen }: StyleCatalogAdminProps) {
  const cloud=catalog instanceof HttpCatalogStore?catalog:null;
  const {player,snapshot}=usePlayer();
  const [playing,setPlaying]=useState("");
  const [bpm,setBpm]=useState(""),[meter,setMeter]=useState(""),[sort,setSort]=useState("");
  const [queue,setQueue]=useState<(PublishedSummary&{ticket:string})[]>([]);
  async function listen(id:string,read:()=>Promise<PlaybackDocument>){
   player.stop();
   if(playing===id&&snapshot.phase!=="stopped"){setPlaying("");return}
   try{
    const doc=await read();
    const main=describeSections(doc.style).find(s=>s.id.startsWith("main")&&!s.empty);
    if(!main)throw new Error("Không có Main để phát.");
    const {score,mixer}=compileDocumentSection(doc,main.id);
    setPlaying(id);await player.play(score,score.tempoBpm,mixer);
   }catch(e){report(e)}
  }
  const [categories, setCategories] = useState<readonly StyleCategory[]>([]);
  const [styles, setStyles] = useState<readonly StyleSummary[]>([]);
  const [filter, setFilter] = useState<{ categoryId: string; status: "" | PublicationStatus; query: string }>({ categoryId: "", status: "", query: "" });
  const [open, setOpen] = useState<StyleDetail>();
  const [newCategory, setNewCategory] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string }>();
  const [publishCheck, setPublishCheck] = useState<{ styleId: string; revision: number; version: number; issues: readonly Issue[]; acknowledged: boolean; warnings: number; muted: readonly string[] }>();
  const [revoking, setRevoking] = useState<{ styleId: string; revision: number; version: number; reason: string }>();
  const [message, setMessage] = useState<{ text: string; error?: boolean; issues?: readonly string[] }>();

  /** A failed read is shown, never left as an uncaught error; the last list stays on screen. */
  const report = useCallback((error: unknown) => {
    const { message: text, issues } = describeError(error);
    setMessage({ text, error: true, issues });
  }, []);
  const refresh = useCallback(async () => {
    try {
      const [categoryList, list] = await Promise.all([catalog.listCategories({ includeArchived: true }), catalog.listStyles({
        ...(filter.categoryId ? { categoryId: filter.categoryId } : {}), ...(filter.status ? { status: filter.status } : {}), query: filter.query })]);
      if(cloud)cloud.personal<typeof queue>(undefined,"submissions").then(setQueue,report);
      setCategories(categoryList);
      setStyles(list);
      setOpen(previous => previous ? undefined : previous);
    } catch (error) {
      report(error);
    }
  }, [catalog, filter, report]);
  useEffect(() => { void refresh(); }, [refresh, refreshKey]);

  const categoryName = (id: string) => categories.find(item => item.id === id)?.name ?? id;
  async function attempt(work: () => Promise<string>) {
    try {
      setMessage({ text: await work() });
      changed();
    } catch (error) {
      report(error);
    }
  }

  async function showDetail(styleId: string) {
    try { setOpen(await catalog.getStyle(styleId)); } catch (error) { report(error); }
  }

  async function startPublish(styleId: string, revision: number) {
    try {
      const issues = await catalog.checkPublish(styleId, revision);
      // The version token is taken together with the document that was reviewed: a change made meanwhile makes the publish a conflict.
      const reviewed = await catalog.getRevision(styleId, revision);
      setPublishCheck({ styleId, revision, version: reviewed.styleVersion, issues, acknowledged: false, warnings: reviewed.document.warnings.length, muted: mutedTrackLabels(reviewed.document) });
    } catch (error) {
      report(error);
    }
  }

  const moveCategory = (index: number, delta: number) => {
    const active = categories.filter(item => !item.archived).map(item => item.id);
    const target = index + delta;
    if (target < 0 || target >= active.length) return;
    [active[index], active[target]] = [active[target]!, active[index]!];
    void attempt(async () => { await catalog.reorderCategories(active, testAdmin); return "Đã đổi thứ tự danh mục."; });
  };

  return <div className="catalog-admin" data-testid="catalog-admin">
    <section className="panel pad" aria-labelledby="styles-heading">
      <header className="panel-heading"><div><h2 id="styles-heading">Style trong kho</h2><p>{styles.length} Style · người dùng chỉ thấy bản đang xuất bản.</p></div></header>
      {snapshot.phase!=="stopped"&&<button onClick={()=>player.stop()}>■ Dừng nghe</button>}
      {snapshot.error&&<p role="alert">{snapshot.error}</p>}
      {cloud&&<details><summary>Submissions ({queue.length})</summary>
      {queue.map(item=><div key={item.ticket} className="row-actions">
        <strong>{item.name} · r{item.revision}</strong>
        <button onClick={()=>void listen(item.ticket,()=>cloud.personal(undefined,"submissions/"+item.ticket))}>▶ Nghe</button>
        <button onClick={()=>void attempt(async()=>{
          const result=await cloud.personal<{styleId:string;revision:number}>({action:"accept",id:item.ticket},"submissions");
          player.stop();onOpen(result.styleId,result.revision);return "Đã tạo bản nháp độc lập. Kiểm tra quyền trước khi xuất bản.";
        })}>Nhận và mở bản nháp</button>
        <button onClick={()=>{if(confirm("Từ chối bản gửi này?"))void attempt(async()=>{await cloud.personal({action:"reject",id:item.ticket},"submissions");player.stop();return "Đã từ chối."})}}>Từ chối</button>
      </div>)}</details>}
      <div className="admin-filters" style={{display:"flex",flexWrap:"wrap"}}>
      <label>BPM<input type="number" style={{width:85}} value={bpm} onChange={e=>setBpm(e.target.value)}/></label>
      <label>Nhịp<select value={meter} onChange={e=>setMeter(e.target.value)}><option value="">Tất cả</option>{[...new Set(styles.map(x=>meterLabel(x.meter)))].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Sắp xếp<select value={sort} onChange={e=>setSort(e.target.value)}><option value="">Mặc định</option><option value="name">Tên</option><option value="bpm">BPM</option><option value="date">Mới nhất</option></select></label>
        <label><span>Danh mục</span><select aria-label="Lọc theo danh mục" value={filter.categoryId} onChange={event => setFilter({ ...filter, categoryId: event.target.value })}>
          <option value="">Tất cả</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label><span>Trạng thái</span><select aria-label="Lọc theo trạng thái" value={filter.status} onChange={event => setFilter({ ...filter, status: event.target.value as "" | PublicationStatus })}>
          <option value="">Tất cả</option>{(Object.keys(statusText) as PublicationStatus[]).map(key => <option key={key} value={key}>{statusText[key]}</option>)}</select></label>
        <label><span>Tìm</span><input type="search" aria-label="Tìm Style trong kho" value={filter.query} onChange={event => setFilter({ ...filter, query: event.target.value })} /></label>
      </div>
      {styles.length === 0 ? <p className="section-empty" data-testid="admin-empty">Kho chưa có Style. Mở một file Yamaha trong Style Editor rồi chọn “Lưu Style…”.</p> :
        <ul className="admin-styles">
          {styles.filter(x=>(!meter||meter===meterLabel(x.meter))&&(!bpm||Number(bpm)===x.defaultTempoBpm)).sort((a,b)=>sort==="bpm"?a.defaultTempoBpm-b.defaultTempoBpm:sort==="name"?a.name.localeCompare(b.name):sort==="date"?b.updatedAt.localeCompare(a.updatedAt):0).map(style => <li key={style.styleId} data-style-id={style.styleId} data-status={style.status}>
            <div className="admin-style-main"><strong>{style.name}</strong>
              <small>{categoryName(style.categoryId)} · {style.defaultTempoBpm} BPM · {meterLabel(style.meter)} · bản mới nhất {style.latestRevision}{style.publishedRevision !== undefined ? ` · đang xuất bản bản ${style.publishedRevision}` : ""}</small>
              <span className={`badge ${style.status}`}>{statusText[style.status]}</span></div>
            <div className="row-actions">
              {style.latestState!=="revoked"&&<button type="button" onClick={()=>void listen(style.styleId,async()=>toPlaybackDocument((await catalog.getRevision(style.styleId,style.latestRevision)).document))}>▶ Nghe</button>}
              <button type="button" aria-label={`Mở ${style.name} trong editor`} onClick={() => onOpen(style.styleId, style.latestRevision)}>Mở</button>
              <button type="button" aria-label={`Lịch sử bản của ${style.name}`} onClick={() => void showDetail(style.styleId)}>Các bản</button>
              {style.latestState === "draft" && <button type="button" aria-label={`Xuất bản ${style.name}`} onClick={() => void startPublish(style.styleId, style.latestRevision)}>Xuất bản</button>}
              {style.publishedRevision !== undefined && <button type="button" aria-label={`Gỡ xuất bản ${style.name}`} onClick={() => void attempt(async () => { await catalog.unpublish(style.styleId, testAdmin, { expectedVersion: style.version }); return `Đã gỡ xuất bản “${style.name}”. Dữ liệu và lịch sử vẫn còn.`; })}>Gỡ xuất bản</button>}
            </div>
          </li>)}
        </ul>}

      {publishCheck && <div className="publish-check" role="region" aria-label="Kiểm tra xuất bản" data-testid="publish-check">
        <strong>Xuất bản bản {publishCheck.revision}</strong>
        {publishCheck.issues.filter(issue => issue.severity === "error").length > 0
          ? <><p className="error">Chưa thể xuất bản:</p><ul>{publishCheck.issues.filter(issue => issue.severity === "error").map(issue => <li key={issue.message}>{issue.message}</li>)}</ul></>
          : <><ul>{publishCheck.issues.filter(issue => issue.code !== "import-warnings").map(issue => <li key={issue.message}>{issue.message}</li>)}</ul>
            {publishCheck.warnings > 0 && <label className="confirm"><input type="checkbox" checked={publishCheck.acknowledged} onChange={event => setPublishCheck({ ...publishCheck, acknowledged: event.target.checked })} /><span>Tôi đã xem {publishCheck.warnings} cảnh báo lưu cùng Style.</span></label>}
            {publishCheck.muted.length > 0 && <div className="notice mute-warning" role="alert" data-testid="mute-warning"><strong>Track đang Mute</strong><p>{mutePublishWarning(publishCheck.muted)}</p></div>}</>}
        <div className="row-actions">
          <button type="button" className="primary" disabled={publishCheck.issues.some(issue => issue.severity === "error") || publishCheck.warnings > 0 && !publishCheck.acknowledged}
            onClick={() => void attempt(async () => { await catalog.publish(publishCheck.styleId, publishCheck.revision, testAdmin, { acknowledgedWarnings: publishCheck.acknowledged, expectedVersion: publishCheck.version }); setPublishCheck(undefined); return "Đã xuất bản."; })}>Xác nhận xuất bản</button>
          <button type="button" onClick={() => setPublishCheck(undefined)}>Hủy</button>
        </div>
      </div>}

      {revoking && <div className="publish-check revoke-form" role="region" aria-label="Thu hồi phiên bản" data-testid="revoke-form">
        <strong>Thu hồi bản {revoking.revision} (Hard Revoke)</strong>
        <p className="hint">Máy chủ sẽ không phát bản này nữa, kể cả cho dự án đã ghim. Dữ liệu, lịch sử và nhật ký vẫn được giữ. Thao tác không hoàn tác được và không thu hồi được bản đã tải về máy người dùng.</p>
        <label><span>Lý do (5–400 ký tự, được ghi vào nhật ký)</span><textarea rows={2} aria-label="Lý do thu hồi" maxLength={400} value={revoking.reason} onChange={event => setRevoking({ ...revoking, reason: event.target.value })} /></label>
        <div className="row-actions">
          <button type="button" className="primary" disabled={revoking.reason.trim().length < 5}
            onClick={() => void attempt(async () => { await catalog.revoke(revoking.styleId, revoking.revision, testAdmin, { reason: revoking.reason, expectedVersion: revoking.version }); setRevoking(undefined); setOpen(undefined); return `Đã thu hồi bản ${revoking.revision}. Máy chủ không phát bản này nữa.`; })}>Xác nhận thu hồi</button>
          <button type="button" onClick={() => setRevoking(undefined)}>Hủy</button>
        </div>
      </div>}

      {open && <RevisionList detail={open} categoryName={categoryName(open.revisions[0]?.categoryId ?? "")} onOpen={onOpen}
        onRevoke={revision => setRevoking({ styleId: open.record.id, revision, version: open.record.version, reason: "" })}
        onExport={async revision => { const file = await catalog.exportRevision(open.record.id, revision); downloadConfiguration(`${file.document.meta.name.replace(/[^a-zA-Z0-9_.-]+/g, "-")}-v${revision}.thaikeyboard-style.json`, file); setMessage({ text: "Đã tải file xuất. Xuất file không phải là lưu vào thư viện." }); }}
        onClose={() => setOpen(undefined)} />}
    </section>

    {message && <div className={message.error ? "error" : "success"} role={message.error ? "alert" : "status"} data-testid="admin-message"><p>{message.text}</p>
      {message.issues && message.issues.length > 0 && <ul>{message.issues.map(item => <li key={item}>{item}</li>)}</ul>}</div>}

    <details className="panel pad categories-panel" data-testid="categories-panel">
      <summary><h2 id="categories-heading">Danh mục Style <small>{categories.filter(item => !item.archived).length} đang dùng</small></h2></summary>
      <p className="hint">Danh mục là dữ liệu của kho: thêm, đổi tên, sắp xếp và lưu trữ được. Mỗi Style thuộc một danh mục chính.</p>
      <ul className="category-list">
        {categories.map((category, index) => <li key={category.id} className={category.archived ? "archived" : ""} data-category-id={category.id}>
          {renaming?.id === category.id
            ? <form onSubmit={event => { event.preventDefault(); void attempt(async () => { await catalog.saveCategory({ id: category.id, name: renaming.name, expectedVersion: category.version }, testAdmin); setRenaming(undefined); return "Đã đổi tên danh mục."; }); }}>
              <input type="text" aria-label="Tên danh mục mới" value={renaming.name} maxLength={40} onChange={event => setRenaming({ id: category.id, name: event.target.value })} autoFocus />
              <button type="submit">Lưu tên</button><button type="button" onClick={() => setRenaming(undefined)}>Hủy</button></form>
            : <>
              <strong>{category.name}</strong>{category.archived && <small>đã lưu trữ</small>}
              <span className="row-actions">
                {!category.archived && <><button type="button" style={{ minWidth: 32, minHeight: 32 }} aria-label={`Đưa ${category.name} lên`} disabled={index === 0} onClick={() => moveCategory(index, -1)}><span aria-hidden="true">↑</span></button>
                  <button type="button" style={{ minWidth: 32, minHeight: 32 }} aria-label={`Đưa ${category.name} xuống`} disabled={index === categories.filter(item => !item.archived).length - 1} onClick={() => moveCategory(index, 1)}><span aria-hidden="true">↓</span></button></>}
                <button type="button" aria-label={`Đổi tên ${category.name}`} onClick={() => setRenaming({ id: category.id, name: category.name })}>Đổi tên</button>
                <button type="button" aria-label={`${category.archived ? "Khôi phục" : "Lưu trữ"} ${category.name}`} onClick={() => void attempt(async () => { await catalog.archiveCategory(category.id, !category.archived, testAdmin); return category.archived ? "Đã khôi phục danh mục." : "Đã lưu trữ danh mục."; })}>{category.archived ? "Khôi phục" : "Lưu trữ"}</button>
              </span></>}
        </li>)}
      </ul>
      <form className="add-category" onSubmit={event => { event.preventDefault(); void attempt(async () => { await catalog.saveCategory({ name: newCategory }, testAdmin); setNewCategory(""); return "Đã thêm danh mục."; }); }}>
        <input type="text" aria-label="Tên danh mục mới cần thêm" placeholder="Danh mục mới" value={newCategory} maxLength={40} onChange={event => setNewCategory(event.target.value)} />
        <button type="submit" disabled={!newCategory.trim()}>Thêm danh mục</button>
      </form>
    </details>

    <section className="panel pad store-panel" aria-labelledby="store-heading">
      <h2 id="store-heading">Kho thử nghiệm</h2>
      <p>{noticeFor(catalog.environment)}</p>
      {catalog.backup && <button type="button" data-testid="download-backup" onClick={() => void attempt(async () => { const file = await catalog.backup!(); downloadConfiguration(`style-library-factory-backup-${new Date().toISOString().slice(0, 10)}.json`, file); return "Đã tải bản sao lưu kho Factory. Tệp này không gồm Personal Style, Favorites hay Submission của học viên; bản sao lưu toàn hệ thống do người vận hành máy chủ thực hiện. Hãy cất ở nơi an toàn ngoài GitHub."; })}>Tải bản sao lưu kho Factory (JSON, không gồm Personal Style)</button>}
      {catalog.reset && <button type="button" onClick={() => { if (window.confirm("Xóa toàn bộ dữ liệu trong kho thử nghiệm của trình duyệt này? Không thể hoàn tác.")) void attempt(async () => { await catalog.reset!(); return "Đã xóa kho thử nghiệm."; }); }}>Xóa kho thử nghiệm</button>}
    </section>
  </div>;
}

function RevisionList({ detail, categoryName, onOpen, onExport, onRevoke, onClose }: { detail: StyleDetail; categoryName: string; onOpen: (styleId: string, revision: number) => void; onExport: (revision: number) => void; onRevoke: (revision: number) => void; onClose: () => void }) {
  return <section className="revision-history" aria-label="Các bản của Style" data-testid="revision-history">
    <header><strong>{detail.revisions[0]?.name}</strong> <small>{categoryName} · {statusText[publicationStatus(detail.record)]} · {detail.record.id}</small>
      <button type="button" onClick={onClose}>Đóng</button></header>
    <table><thead><tr><th>Bản</th><th>Trạng thái</th><th>Section có dữ liệu</th><th>Mã SHA-256</th><th>Cập nhật</th><th /></tr></thead><tbody>
      {detail.revisions.map((revision: RevisionInfo) => <tr key={revision.revision} data-revision={revision.revision} data-state={revision.state}>
        <td>{revision.revision}</td><td>{stateText[revision.state]}</td>
        <td>{revision.filledSections.map(id => sectionLabels[id]).join(", ")}</td>
        <td>{revision.contentHash ? revision.contentHash.slice(0, 12) : "—"}</td><td>{new Date(revision.updatedAt).toLocaleString("vi-VN")}</td>
        <td className="row-actions"><button type="button" aria-label={`Mở bản ${revision.revision}`} onClick={() => onOpen(detail.record.id, revision.revision)}>Mở</button>
          <button type="button" aria-label={`Xuất file bản ${revision.revision}`} onClick={() => onExport(revision.revision)}>Xuất file</button>
          {revision.state !== "draft" && revision.state !== "revoked" && <button type="button" aria-label={`Thu hồi bản ${revision.revision}`} onClick={() => onRevoke(revision.revision)}>Thu hồi</button>}
          {revision.state === "revoked" && <small data-tip="Revoked" data-tip-off={revision.revokeReason}>Đã thu hồi</small>}</td></tr>)}
    </tbody></table>
  </section>;
}
