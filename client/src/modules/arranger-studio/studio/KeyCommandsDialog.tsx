import { useEffect, useMemo, useState } from "react";
import { t, useLang } from "./i18n";
import { assign, commands, comboOf, defaultKeys, formatCombo, isComposing, keyMapOf, resetOne, steal, conflictsOf, type CommandId, type KeyOverrides } from "./keys";
import { isMac } from "./key-store";

/**
 * R18 · Edit ▸ Key Commands. Search, change a key by pressing the new combination, clear a key, reset one command or all of them.
 * A key that another command already uses is never taken silently: the person is told and chooses. Keys the browser keeps
 * (Ctrl+W, F5 …) are refused. There is no Undo/Redo here because the Studio keeps no edit history.
 */
export function KeyCommandsDialog(props: { readonly overrides: KeyOverrides; readonly onChange: (next: KeyOverrides) => void; readonly onClose: () => void }) {
  useLang();
  const { overrides, onChange } = props;
  const [query, setQuery] = useState("");
  const [listening, setListening] = useState<CommandId | undefined>();
  const [message, setMessage] = useState<{ readonly text: string; readonly steal?: { readonly id: CommandId; readonly combo: string } } | undefined>();
  const map = keyMapOf(overrides);
  const mac = isMac();
  const clashes = conflictsOf(map);

  useEffect(() => {
    if (!listening) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (isComposing(event)) return;
      if (event.key === "Escape") { setListening(undefined); setMessage(undefined); return; }
      const combo = comboOf(event);
      if (!combo) return;
      const result = assign(overrides, listening, combo);
      if (result.ok) { onChange(result.overrides); setListening(undefined); setMessage(undefined); return; }
      if (result.reason === "reserved") { setMessage({ text: t("{key} is kept by the browser and cannot be used. Press another key.", { key: formatCombo(combo, mac) }) }); return; }
      const other = commands.find(command => command.id === result.with);
      setMessage({ text: t("{key} is already used by “{command}”.", { key: formatCombo(combo, mac), command: t(other?.label ?? "") }), steal: { id: listening, combo } });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listening, overrides, onChange, mac]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return commands.filter(command => !needle || t(command.label).toLowerCase().includes(needle) || command.label.toLowerCase().includes(needle) || formatCombo(map[command.id], mac).toLowerCase().includes(needle));
  }, [query, map, mac]);
  const groups = [...new Set(shown.map(command => command.group))];

  return <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-keys-title" data-testid="keys-dialog">
    <div className="as-dialog-card as-keys">
      <div className="as-panel-head"><h2 id="as-keys-title">{t("Key Commands")}</h2><button type="button" className="as-ghost" aria-label={t("Close")} data-testid="keys-close" onClick={props.onClose}>✕</button></div>
      <input type="search" className="as-keys-search" data-testid="keys-search" aria-label={t("Search commands")} placeholder={t("Search commands")} value={query} onChange={event => setQuery(event.target.value)} />
      {message && <p className="as-warn" role="alert" data-testid="keys-message">{message.text}{message.steal && <> <button type="button" className="as-ghost" data-testid="keys-steal" onClick={() => { onChange(steal(overrides, message.steal!.id, message.steal!.combo)); setListening(undefined); setMessage(undefined); }}>{t("Use it here")}</button></>}</p>}
      {clashes.length > 0 && <p className="as-warn" data-testid="keys-conflict">{t("Two commands share a key: {pairs}.", { pairs: clashes.map(([a, b, combo]) => `${t(commands.find(c => c.id === a)!.label)} / ${t(commands.find(c => c.id === b)!.label)} (${formatCombo(combo, mac)})`).join(", ") })}</p>}
      <div className="as-keys-list" data-testid="keys-list">
        {groups.map(group => <section key={group}><h3>{t(group)}</h3>
          {shown.filter(command => command.group === group).map(command => {
            const changed = overrides[command.id] !== undefined;
            const current = map[command.id];
            return <div key={command.id} className="as-key-row" data-testid={`key-row-${command.id}`} data-changed={changed || undefined}>
              <span className="as-key-name">{t(command.label)}</span>
              <button type="button" className={`as-key-set${listening === command.id ? " is-listening" : ""}`} data-testid={`key-set-${command.id}`} aria-label={t("Change key of {command}", { command: t(command.label) })}
                onClick={() => { setListening(listening === command.id ? undefined : command.id); setMessage(undefined); }}>
                {listening === command.id ? t("Press a key… (Esc to cancel)") : current ? <kbd>{formatCombo(current, mac)}</kbd> : <em>{t("No key")}</em>}</button>
              <button type="button" className="as-ghost" data-testid={`key-clear-${command.id}`} disabled={!current} onClick={() => { const result = assign(overrides, command.id, ""); if (result.ok) onChange(result.overrides); }}>{t("Clear")}</button>
              <button type="button" className="as-ghost" data-testid={`key-reset-${command.id}`} disabled={!changed} data-tip={t("Reset")} data-tip-body={t("Back to {key}", { key: formatCombo(defaultKeys[command.id], mac) || t("No key") })} onClick={() => onChange(resetOne(overrides, command.id))}>{t("Reset")}</button>
            </div>;
          })}</section>)}
        {shown.length === 0 && <p className="as-empty">{t("No command matches.")}</p>}
      </div>
      <p className="as-hint">{t("Keys do nothing while you type in a box, enter chords, use an input method (IME) or have a dialog open. There is no Undo/Redo: the Studio keeps no edit history.")}</p>
      <div className="as-dialog-actions">
        <button type="button" className="as-ghost" data-testid="keys-reset-all" disabled={Object.keys(overrides).length === 0} onClick={() => { onChange({}); setMessage(undefined); }}>{t("Reset All")}</button>
        <button type="button" className="as-primary" data-testid="keys-done" onClick={props.onClose}>{t("Done")}</button>
      </div>
    </div>
  </div>;
}
