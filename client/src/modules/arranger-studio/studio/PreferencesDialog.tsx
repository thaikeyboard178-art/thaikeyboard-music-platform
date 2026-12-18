import { languages, setLang, t, useLang } from "./i18n";
import { saveSpaceMode, useSpaceMode } from "./key-store";

/** R18 · Edit ▸ Preferences. The language switches at once, without reloading the project or interrupting playback or recording, and is remembered on this device. */
export function PreferencesDialog(props: { readonly onClose: () => void; readonly onKeys: () => void }) {
  const lang = useLang();
  const space = useSpaceMode();
  return <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-pref-title" data-testid="preferences-dialog">
    <div className="as-dialog-card">
      <div className="as-panel-head"><h2 id="as-pref-title">{t("Preferences")}</h2><button type="button" className="as-ghost" aria-label={t("Close")} data-testid="preferences-close" onClick={props.onClose}>✕</button></div>
      <fieldset className="as-pref-lang" data-testid="pref-language">
        <legend>{t("Language")}</legend>
        {languages.map(item => <label key={item.id}><input type="radio" name="as-lang" value={item.id} data-testid={`pref-lang-${item.id}`} checked={lang === item.id} onChange={() => setLang(item.id)} /> {item.label}</label>)}
        <p className="as-hint">{t("Applies at once to menus, tooltips, dialogs and messages. Style names, instrument names and project names are not translated. Saved on this device.")}</p>
      </fieldset>
      <fieldset className="as-pref-lang" data-testid="pref-space">
        <legend>{t("Space key")}</legend>
        <label><input type="radio" name="as-space" value="stop" data-testid="pref-space-stop" checked={space === "stop"} onChange={() => saveSpaceMode("stop")} /> {t("Stop and return to the start")}</label>
        <label><input type="radio" name="as-space" value="pause" data-testid="pref-space-pause" checked={space === "pause"} onChange={() => saveSpaceMode("pause")} /> {t("Pause here, press again to continue from here")}</label>
        <p className="as-hint">{t("What Space does while the music plays. Shift+Space always pauses and resumes; Shift+Home always stops and returns to the start. Saved on this device.")}</p>
      </fieldset>
      <div className="as-row"><button type="button" className="as-ghost" data-testid="preferences-keys" onClick={props.onKeys}>{t("Key Commands…")}</button></div>
      <div className="as-dialog-actions"><button type="button" className="as-primary" data-testid="preferences-done" onClick={props.onClose}>{t("Done")}</button></div>
    </div>
  </div>;
}
