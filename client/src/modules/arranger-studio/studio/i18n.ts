/**
 * R18 · Language of the Arranger Studio: English (default) and Tiếng Việt. One dictionary (`i18n-dictionary.ts`) holds every sentence in both
 * languages; the screens call `t("text")` and never keep their own translations. Switching is instant: it re-draws the screen and touches
 * neither the project nor playback nor recording.
 *
 * `t` takes the text as written in the code (English, or Vietnamese for older sentences) and answers in the chosen language. A text that
 * is not in the dictionary comes back unchanged, so a missing entry shows the original sentence rather than a blank (a Vitest check
 * keeps every `t("…")` in the source in the dictionary). Names that are not translated: Style names, instrument names, project names.
 */
import { useSyncExternalStore } from "react";
import { dictionary } from "./i18n-dictionary";

export type Lang = "en" | "vi";
export const languages: ReadonlyArray<{ readonly id: Lang; readonly label: string }> = [{ id: "en", label: "English" }, { id: "vi", label: "Tiếng Việt" }];
export const langStorageKey = "thaikeyboard.arranger-studio.lang.v1";

const vietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/i;
/** Older sentences were written in Vietnamese in the code; their English is listed first or second, so each pair is put in [English, Vietnamese] order here. */
export const pairs: ReadonlyArray<readonly [string, string]> = dictionary.map(([a, b]) => vietnamese.test(a) && !vietnamese.test(b) ? [b, a] as const : [a, b] as const);
const byText = new Map<string, readonly [string, string]>();
for (const pair of pairs) { byText.set(pair[0], pair); byText.set(pair[1], pair); }

export type Params = Readonly<Record<string, string | number>>;

export function translate(lang: Lang, text: string, params?: Params): string {
  const pair = byText.get(text);
  const out = pair ? (lang === "vi" ? pair[1] : pair[0]) : text;
  return params ? out.replace(/\{(\w+)\}/g, (whole, name: string) => name in params ? String(params[name]) : whole) : out;
}

/** The English of a text written in either language (the text itself when it is not in the dictionary). Used so that a rule that matches English words never depends on the language on screen. */
export const toEnglish = (text: string): string => byText.get(text)?.[0] ?? text;

export function readLang(raw: string | null | undefined): Lang { return raw === "vi" ? "vi" : "en"; }

let current: Lang = "en";
try { current = readLang(globalThis.localStorage?.getItem(langStorageKey)); } catch { /* private mode: English */ }
try { globalThis.document?.documentElement?.setAttribute("data-studio-lang", current); } catch { /* no document */ }
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;
export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  try { globalThis.localStorage?.setItem(langStorageKey, lang); } catch { /* the choice lasts for this visit */ }
  try { globalThis.document?.documentElement?.setAttribute("data-studio-lang", lang); } catch { /* no document */ }
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** The text in the language chosen now. */
export const t = (text: string, params?: Params): string => translate(current, text, params);

/** Re-draws the calling component when the language changes. */
export function useLang(): Lang { return useSyncExternalStore(subscribe, getLang, () => "en" as Lang); }
