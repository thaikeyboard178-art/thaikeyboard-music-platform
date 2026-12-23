/**
 * MT-05V2.R17 · the workstation shell: the two ways of seeing one project (Studio / Simple), the light and dark themes, the six Section pads
 * and the pane that shows the Style's real pattern data (R16D) beside the song. Nothing here owns music, playback or project data: every control
 * calls back into the one ArrangerStudio state, so switching mode or theme never restarts the player or changes the project.
 */
import { lazy, Suspense, useCallback, useState } from "react";
import { languages, setLang, t, useLang } from "./i18n";
import type { StudioSectionType } from "../model";
import type { Arrangement } from "../arrangement";
import type { Playback } from "../style-library/document";
import { PersonalEditBar, type PersonalEdit } from "./personal-edit";

export type UiMode = "studio" | "simple";
export type Theme = "light" | "dark";

const storageKey = "thaikeyboard.arranger-studio.ui.v1";
interface Stored { readonly mode?: UiMode; readonly theme?: Theme }

function readStored(): Stored {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey);
    const value = raw ? JSON.parse(raw) as Stored : {};
    return { ...(value.mode === "studio" || value.mode === "simple" ? { mode: value.mode } : {}), ...(value.theme === "light" || value.theme === "dark" ? { theme: value.theme } : {}) };
  } catch { return {}; }
}
const writeStored = (value: Stored) => { try { globalThis.localStorage?.setItem(storageKey, JSON.stringify(value)); } catch { /* private mode: the choice just lasts for this visit */ } };

/**
 * The choice of mode and theme belongs to the person and the device, not to a project: it is never saved in a project file. Until the person
 * chooses, a phone starts in Simple Mode and every visit starts in Dark Mode (R18B).
 */
export function useUiPrefs(narrow: boolean) {
  const [stored, setStored] = useState<Stored>(readStored);
  const mode: UiMode = stored.mode ?? (narrow ? "simple" : "studio");
  const theme: Theme = stored.theme ?? "dark";
  const update = useCallback((next: Stored) => { setStored(previous => { const merged = { ...previous, ...next }; writeStored(merged); return merged; }); }, []);
  return { mode, theme, setMode: (value: UiMode) => update({ mode: value }), setTheme: (value: Theme) => update({ theme: value }) };
}

export function ModeSwitch({ mode, onMode }: { readonly mode: UiMode; readonly onMode: (mode: UiMode) => void }) {
  return <div className="as-segmented as-mode-switch" role="group" aria-label={t("Interface mode")} data-testid="ui-mode">
    <button type="button" aria-pressed={mode === "simple"} data-testid="mode-simple-ui" data-tip="Simple" data-tip-body="Giao diện gọn: hợp âm, Timeline và phát. Vẫn đủ công cụ chỉnh cấu trúc." onClick={() => onMode("simple")}>{t("Simple")}</button>
    <button type="button" aria-pressed={mode === "studio"} data-testid="mode-studio-ui" data-tip="Studio" data-tip-body="Không gian đầy đủ: thêm Pattern, Piano Roll và Mixer bên cạnh." onClick={() => onMode("studio")}>{t("Studio")}</button>
  </div>;
}

export function ThemeButton({ theme, onTheme }: { readonly theme: Theme; readonly onTheme: (theme: Theme) => void }) {
  const dark = theme === "dark";
  return <button type="button" className="as-ghost as-theme" data-testid="theme-toggle" aria-pressed={dark} aria-label={t(dark ? "Switch to Light Mode" : "Switch to Dark Mode")}
    onClick={() => onTheme(dark ? "light" : "dark")}><span aria-hidden="true">{dark ? "☀" : "☾"}</span></button>;
}

/** EN / VI right in the header: the language switches at once, without reloading the project or interrupting playback. */
export function LangButton() {
  const lang = useLang();
  return <div className="as-segmented as-lang-switch" role="group" aria-label={t("Language")} data-testid="lang-switch">
    {languages.map(item => <button key={item.id} type="button" aria-pressed={lang === item.id} data-testid={`lang-${item.id}`} lang={item.id} data-tip={item.label}
      data-tip-body={item.id === "en" ? "Show the Studio in English." : "Hiển thị Studio bằng Tiếng Việt."} onClick={() => setLang(item.id)}>{item.id.toUpperCase()}</button>)}
  </div>;
}

export type WorkTab = "song" | "editor";
export function WorkTabs({ tab, onTab }: { readonly tab: WorkTab; readonly onTab: (tab: WorkTab) => void }) {
  const items: readonly { id: WorkTab; label: string; title: string }[] = [
    { id: "song", label: "Chords & Timeline", title: "Chord Progression, Song Structure, thu MIDI và Audio" },
    { id: "editor", label: "Pattern · Piano Roll · Arrangement", title: "Dữ liệu thật của Style: Channel Rack, Piano Roll, Velocity, Arrangement" },
  ];
  return <div className="as-worktabs" role="tablist" aria-label={t("Workspace")} data-testid="work-tabs">
    {items.map(item => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} data-testid={`worktab-${item.id}`} onClick={() => onTab(item.id)}>{t(item.label)}</button>)}
  </div>;
}

const StyleEditorLazy = lazy(async () => ({ default: (await import("../style-editor/StyleEditor")).StyleEditor }));

/** The Style as the Engine plays it in THIS project (variant, chords, transpose and tempo included), shown read-only. Only built while its tab is open. */
export function EditorPane({ playback, styleId, chords, tempoBpm, busy, instrumentName, playing, onPlaySection, onStop, section, personalEdit, styleRevision, recording, onEditAsMine }: {
  readonly playback: Playback;
  readonly styleId: string;
  readonly chords: string;
  readonly tempoBpm: number;
  readonly busy: boolean;
  readonly instrumentName: (id: string) => string;
  readonly playing?: { readonly score: Arrangement; readonly tick: number };
  readonly onPlaySection: (type: StudioSectionType) => void;
  readonly onStop: () => void;
  readonly section?: StudioSectionType;
  /** R24 · note editing of the student's own Personal Style (Level 1). */
  readonly personalEdit: PersonalEdit;
  readonly styleRevision: number;
  readonly recording: boolean;
  readonly onEditAsMine: () => void;
}) {
  return <div className="as-editor-pane" data-testid="editor-pane">
    <PersonalEditBar edit={personalEdit} styleId={styleId} revision={styleRevision} busy={recording} onEditAsMine={onEditAsMine} />
    {!personalEdit.on && <p className="as-hint as-editor-note">{t("Dữ liệu thật của Style đang dùng, theo hợp âm, tempo và giọng của dự án. Chỉ xem: Style trong thư viện không bị sửa từ đây.")}</p>}
    <Suspense fallback={<p className="as-muted" role="status">{t("Opening Pattern and Piano Roll…")}</p>}>
      <StyleEditorLazy playback={playback} styleId={styleId} chords={chords} tempoBpm={tempoBpm} busy={busy} instrumentName={instrumentName} playing={playing}
        onPlaySection={onPlaySection} onStop={onStop} {...(section ? { section } : {})}
        {...(personalEdit.api ? { edit: personalEdit.api, editMode: true } : {})} tr={t} />
    </Suspense>
  </div>;
}
