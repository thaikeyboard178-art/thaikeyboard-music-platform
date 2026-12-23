/**
 * MT-05V2.R24 · A student edits the notes of their own Personal Style in the Studio (Level 1).
 * The Admin's Style Editor does the editing (edit.ts, EditBar, validate.ts); this file only holds the draft in memory, plays it,
 * and saves it as a new revision through POST /api/styles/personal/edit. The server proves the structure is unchanged.
 * Nothing here adds or removes a track or a Section or changes the meter: no such button is drawn.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeDrumSounds } from "../sff-style";
import { labSoundPack } from "../style-import-lab/sound-pack";
import { rangePolicy } from "../style-library/rules";
import { HttpCatalogStore } from "../style-library/http-store";
import type { PlaybackDocument, PublishedStyle } from "../style-library/model";
import type { UserCatalogStore } from "../style-library/store";
import type { StudioStyle } from "../model";
import type { EditApi } from "../style-editor/edit-context";
import { useStyleHistory } from "../style-editor/history";
import { validateEditedStyle } from "../style-editor/validate";
import { describeError } from "../style-manager/catalog-instance";
import { t, useLang } from "./i18n";

/** validate.ts speaks Vietnamese (it is shared with the Admin editor): the one blocking message a student can reach is shown in the student's language. */
export function friendlyCheck(message: string, lang: "en" | "vi"): string {
  if (lang === "vi") return message;
  return message.replace(/: track không phát được với âm sắc đã chọn \(([^)]*)\)\./g, ": track $1 cannot play with its sound (a note is out of that sound's range).")
    .replace(/ đang trống\./g, " is empty.");
}

export const isPersonalId = (styleId: string | undefined) => !!styleId && styleId.startsWith("my_");

export interface SavedRevision { readonly styleId: string; readonly revision: number }

export interface PersonalEditArgs {
  readonly catalog: UserCatalogStore;
  readonly baseDocument: PlaybackDocument | undefined;
  readonly styleId: string | undefined;
  readonly revision: number | undefined;
  readonly chords: string;
  readonly tempoBpm: number;
  /** Why editing is not possible right now (an AI variant is on the project); undefined when it is. */
  readonly blocked: string | undefined;
  readonly protectedRevisions: (id: string) => number[];
  /** The save worked: the Studio moves the project to this revision. */
  readonly onSaved: (saved: SavedRevision) => Promise<void> | void;
}

export interface PersonalEdit {
  /** Signed in with the server library: Personal Styles exist at all. */
  readonly cloud: boolean;
  readonly personal: boolean;
  readonly on: boolean;
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly error: string | undefined;
  /** The revision waiting for review, if one is, so the student knows a new save is not sent. */
  readonly pendingRevision: number | undefined;
  readonly blocked: string | undefined;
  /** The Style the Studio plays while editing; undefined when not editing. */
  readonly draft: StudioStyle | undefined;
  readonly api: EditApi | undefined;
  setOn(value: boolean): void;
  /** Turn editing on for a Style the project is about to move to (the "Edit as My Style" flow). */
  startFor(styleId: string): void;
  save(): Promise<void>;
  discard(): void;
  /** Leave edit mode and forget the draft (after the student confirmed). */
  drop(): void;
  undo(): void;
  redo(): void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export function usePersonalEdit(args: PersonalEditArgs): PersonalEdit {
  const { catalog, baseDocument, styleId, revision, chords, tempoBpm, blocked, protectedRevisions, onSaved } = args;
  const lang = useLang();
  const cloud = catalog instanceof HttpCatalogStore;
  const personal = cloud && isPersonalId(styleId);
  const [on, setOnState] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [pendingRevision, setPending] = useState<number>();
  const want = useRef<string | undefined>(undefined);
  const baseStyle = personal ? baseDocument?.style : undefined;
  const history = useStyleHistory(baseStyle);
  const active = on && personal && !!baseStyle;
  const dirty = active && history.dirty;

  // Another Style (or no project) ends the draft; the Studio asked the student before this happens.
  useEffect(() => { setOnState(want.current !== undefined && want.current === styleId); if (want.current === styleId) want.current = undefined; setError(undefined); }, [styleId]);
  useEffect(() => { if (!personal && want.current === undefined) setOnState(false); }, [personal]);
  useEffect(() => {
    if (!personal || !cloud) { setPending(undefined); return undefined; }
    let live = true;
    (catalog as HttpCatalogStore).personal<{ pending: { id: string; rev: number }[] }>().then(
      shelf => { if (live) setPending(shelf.pending.find(item => item.id === styleId)?.rev); },
      () => { if (live) setPending(undefined); });
    return () => { live = false; };
  }, [catalog, cloud, personal, styleId, revision]);

  const working = history.style ?? baseStyle;
  const api = useMemo((): EditApi | undefined => {
    if (!active || !working || !baseDocument) return undefined;
    return {
      level1: true,
      style: working, dirty: history.dirty, canUndo: history.canUndo, canRedo: history.canRedo,
      commit: next => history.commit(next),
      undo: () => { history.undo(); }, redo: () => { history.redo(); }, reset: () => history.reset(),
      setInstrument: () => undefined,
      validate: () => validateEditedStyle({ ...baseDocument, style: working }, labSoundPack, chords, tempoBpm, rangePolicy(baseDocument)),
      instruments: [],
      drumSounds: instrumentId => [...new Set(describeDrumSounds(labSoundPack, instrumentId).flatMap(sound => sound.hit ? [sound.hit] : []))],
    };
  // `history` changes identity on every state change, which is exactly when the API must be rebuilt.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, working, baseDocument, history.dirty, history.canUndo, history.canRedo, chords, tempoBpm]);

  const setOn = useCallback((value: boolean) => { setOnState(value); setError(undefined); }, []);
  const save = useCallback(async () => {
    if (!active || !working || !styleId || revision === undefined || saving || !(catalog instanceof HttpCatalogStore)) return;
    setSaving(true);
    setError(undefined);
    try {
      const check = api?.validate();
      if (check?.errors.length) throw new Error(t("This Style cannot be saved yet:") + " " + friendlyCheck(check.errors.join(" "), lang));
      // The server decides what stays: the stored name, tempo, category and description are sent back unchanged.
      const head: PublishedStyle = await catalog.getPublished(styleId);
      if (head.revision !== revision) throw new Error(t("A newer version of this Style exists. Discard your changes and open the newest version."));
      const saved = await catalog.personal<SavedRevision & { revision: number }>({
        action: "update", id: styleId, revision, name: head.document.meta.name, categoryId: head.categoryId,
        tempo: head.document.meta.defaultTempoBpm, description: head.document.meta.description,
        protectedRevisions: protectedRevisions(styleId), edited: working,
      }, "personal/edit");
      await onSaved({ styleId, revision: saved.revision });
    } catch (failure) {
      setError(describeError(failure).message);
    } finally {
      setSaving(false);
    }
  }, [active, working, styleId, revision, saving, catalog, api, protectedRevisions, onSaved, lang]);
  const drop = useCallback(() => { history.reset(); setOnState(false); setError(undefined); }, [history]);
  return {
    cloud, personal, on: active, dirty, saving, error, pendingRevision, blocked, api,
    draft: active ? working : undefined,
    setOn, startFor: (id: string) => { want.current = id; }, save, discard: () => { history.reset(); setError(undefined); }, drop,
    undo: () => { history.undo(); }, redo: () => { history.redo(); },
    canUndo: active && history.canUndo, canRedo: active && history.canRedo,
  };
}

/** The bar above the Style Editor: Edit as My Style (any other Style), the Edit switch, Save new version, Discard, the unsaved mark. */
export function PersonalEditBar({ edit, styleId, revision, busy, onEditAsMine }: {
  readonly edit: PersonalEdit;
  readonly styleId: string;
  readonly revision: number;
  readonly busy: boolean;
  readonly onEditAsMine: () => void;
}) {
  if (!edit.cloud) return null;
  if (!edit.personal) {
    const off = edit.blocked ?? (busy ? t("Stop recording first.") : undefined);
    return <div className="as-personal-edit" data-testid="personal-edit-bar" role="group" aria-label={t("Edit notes")}>
      <button type="button" className="as-primary" data-testid="edit-as-mine" disabled={!!off} data-tip-off={off} onClick={onEditAsMine}>{t("Edit as My Style")}</button>
      <span className="as-hint">{t("This Style is view-only. Make your own copy to change its notes.")}</span>
    </div>;
  }
  const off = edit.blocked ?? (busy ? t("Stop recording first.") : undefined);
  return <div className="as-personal-edit" data-testid="personal-edit-bar" role="group" aria-label={t("Edit notes")}>
    <button type="button" className={edit.on ? "as-primary on" : "as-ghost"} aria-pressed={edit.on} data-testid="personal-edit-switch"
      disabled={!!off && !edit.on} data-tip-off={off} onClick={() => edit.setOn(!edit.on)}>{edit.on ? t("Editing notes") : t("Edit notes")}</button>
    {edit.on && <>
      <button type="button" className="as-primary" data-testid="personal-edit-save" disabled={!edit.dirty || edit.saving} data-tip-off={!edit.dirty ? t("Change a note first.") : undefined}
        onClick={() => void edit.save()}>{edit.saving ? "…" : t("Save new version")}</button>
      <button type="button" className="as-ghost" data-testid="personal-edit-discard" disabled={!edit.dirty || edit.saving} data-tip-off={!edit.dirty ? t("Nothing to discard.") : undefined}
        onClick={edit.discard}>{t("Discard")}</button>
      <span className={`as-personal-dirty${edit.dirty ? " on" : ""}`} data-testid="personal-edit-dirty" role="status">{edit.dirty ? t("Unsaved changes · only in this window") : t("No unsaved changes")}</span>
    </>}
    {edit.pendingRevision !== undefined && <span className="as-hint" data-testid="personal-edit-pending">{t("The version waiting for review is r{revision}; new changes are not sent automatically.", { revision: edit.pendingRevision })}</span>}
    {edit.error && <span role="alert" className="as-error" data-testid="personal-edit-error">{edit.error}</span>}
    <span hidden data-testid="personal-edit-id">{styleId}@{revision}</span>
  </div>;
}
