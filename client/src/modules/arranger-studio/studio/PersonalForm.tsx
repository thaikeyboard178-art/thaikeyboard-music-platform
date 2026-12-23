import { useState } from "react";
import { coreInstrumentCatalog as sounds } from "../core-sound-library";
import type { PublishedStyle } from "../style-library/model";
import type { HttpCatalogStore } from "../style-library/http-store";
import type { StudioProject } from "./project";
import { useLang } from "./i18n";

export function PersonalForm({
  catalog,
  protectedRevisions,
  source,
  project,
  categories,
  update,
  done,
  cancel,
}: {
  catalog: HttpCatalogStore;
  protectedRevisions?: (id:string)=>number[];
  source: PublishedStyle;
  project?: StudioProject;
  categories: { id: string; name: string }[];
  update: boolean;
  done: (name: string, styleId?: string) => void;
  cancel: () => void;
}) {
  const vi = useLang() === "vi";
  const { document: doc, styleId: id, revision } = source;
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [rows, setRows] = useState(() =>
    doc.style.tracks.map(t => {
      const mix = project?.mixer?.tracks[t.id] ?? doc.mixer.tracks[t.id];
      return {
        instrumentId: t.instrumentId,
        gainDb: mix?.gainDb ?? 0,
        pan: mix?.pan ?? 0,
        mute: mix?.mute ?? false,
      };
    })
  );
  const patch = (i: number, d: Partial<(typeof rows)[number]>) =>
    setRows(old => old.map((r, n) => (i === n ? { ...r, ...d } : r)));
  const submit = async (form: HTMLFormElement) => {
    if (busy) return;
    setBusy(true);
    setError("");
    const fields = new FormData(form);
    try {
      const result = await catalog.personal<{ name: string; styleId?: string }>({
        action: update ? "update" : "create",
        protectedRevisions: update ? protectedRevisions?.(id) : undefined,
        id,
        revision,
        name: fields.get("name"),
        tempo: Number(fields.get("tempo")),
        categoryId: fields.get("category"),
        description: fields.get("description"),
        variant: project?.variant,
        tracks: Object.fromEntries(
          doc.style.tracks.map((t, i) => [t.id, rows[i]])
        ),
      });
      done(result.name, result.styleId);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <form
      className="r20-form"
      onSubmit={e => {
        e.preventDefault();
        void submit(e.currentTarget);
      }}
    >
      <h3>
        {update
          ? (vi ? "Cập nhật" : "Update") +
            " · " +
            doc.meta.name +
            " · r" +
            revision
          : vi
            ? "Lưu vào Style của tôi"
            : "Save as My Style"}
      </h3>
      <div className="r20-meta">
        <label>
          {vi ? "Tên Style" : "Style Name"}
          <input
            name="name"
            required
            maxLength={80}
            defaultValue={doc.meta.name}
          />
        </label>
        <label>
          {vi ? "Danh mục" : "Category"}
          <select required name="category" defaultValue={source.categoryId}>
            {categories.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {vi ? "Tempo mặc định" : "Default Tempo"}
          <input
            type="number"
            name="tempo"
            required
            min={30}
            max={300}
            step="any"
            defaultValue={project?.tempoBpm ?? doc.meta.defaultTempoBpm}
          />
        </label>
      </div>
      <label>
        {vi ? "Mô tả" : "Description"}
        <input
          name="description"
          maxLength={600}
          defaultValue={doc.meta.description}
        />
      </label>
      {rows.map((r, i) => {
        const t = doc.style.tracks[i],
          kind = sounds.find(s => s.id === t.instrumentId)?.kind;
        return (
          <div key={t.id} className="r20-strip">
            <label>
              {t.label ?? t.id}
              <select
                value={r.instrumentId}
                onChange={e => patch(i, { instrumentId: e.target.value })}
              >
                {sounds
                  .filter(s => s.kind === kind)
                  .map(s => (
                    <option key={s.id} value={s.id}>
                      {s.displayName}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              dB
              <input
                type="number"
                required
                min={-96}
                max={12}
                step="any"
                value={r.gainDb}
                onChange={e => patch(i, { gainDb: Number(e.target.value) })}
              />
            </label>
            <label>
              Pan
              <input
                type="range"
                min="-1"
                max="1"
                step=".01"
                value={r.pan}
                onChange={e => patch(i, { pan: Number(e.target.value) })}
              />
            </label>
            <button
              type="button"
              aria-pressed={r.mute}
              className={r.mute ? "as-primary" : "as-ghost"}
              onClick={() => patch(i, { mute: !r.mute })}
            >
              Mute
            </button>
          </div>
        );
      })}
      <div className="r20-footer">
        {error && (
          <span role="alert" className="as-error">
            {error}
          </span>
        )}
        <button
          className="as-ghost"
          type="button"
          disabled={busy}
          onClick={cancel}
        >
          {vi ? "Hủy" : "Cancel"}
        </button>
        <button disabled={busy} className="as-primary">
          {busy
            ? "…"
            : update
              ? vi
                ? "Lưu phiên bản mới"
                : "Save revision"
              : vi
                ? "Lưu Style"
                : "Save Style"}
        </button>
      </div>
    </form>
  );
}
