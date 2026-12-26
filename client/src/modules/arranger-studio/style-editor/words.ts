/** R24 · The words of the Style Editor, translated by the host. The Admin keeps Vietnamese (identity); the Studio passes its dictionary. */
import { createContext, useContext } from "react";

export type WordParams = Readonly<Record<string, string | number>>;
export type Words = (text: string, params?: WordParams) => string;
/** Fills `{name}` holes; the Admin's identity translator still has to do this. */
export const plainWords: Words = (text, params) => params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => name in params ? String(params[name]) : whole) : text;
export const WordsContext = createContext<Words>(plainWords);
export const useWords = (): Words => useContext(WordsContext);

/**
 * R24B · Sentences the editor builds from data (note labels, positions, check results, refusals). The producers stay in Vietnamese (the Admin's
 * language); the Studio translates them here, at the moment they are drawn, so a language switch re-draws them too. An exact dictionary entry wins;
 * otherwise a rule turns the Vietnamese sentence back into a dictionary key with its values.
 */
const rules: readonly (readonly [RegExp, string, readonly string[]])[] = [
  [/^CASM · nốt nguồn (.+)$/, "CASM · nốt nguồn {pitch}", ["pitch"]],
  [/^Bass · bậc (.+)$/, "Bass · bậc {degree}", ["degree"]],
  [/^Nốt · bậc (.+)$/, "Nốt · bậc {degree}", ["degree"]],
  [/^bậc (.+)$/, "bậc {degree}", ["degree"]],
  [/^Nốt MIDI (\d+)$/, "Nốt MIDI {n}", ["n"]],
  [/^Ô (\d+) · phách (\d+) · bước (.+)$/, "Ô {bar} · phách {beat} · bước {step}", ["bar", "beat", "step"]],
  [/^(.+) đang trống\.$/, "{section} đang trống.", ["section"]],
  [/^(.+) không phát ra nốt nào với hợp âm hiện tại\.$/, "{section} không phát ra nốt nào với hợp âm hiện tại.", ["section"]],
  [/^(.+): track không phát được với âm sắc đã chọn \((.+)\)\.$/, "{section}: track không phát được với âm sắc đã chọn ({tracks}).", ["section", "tracks"]],
  [/^Engine không dựng được nốt thực tế của (.+) với hợp âm hiện tại: (.+)\. Vẫn hiển thị pattern nguồn\.$/, "Engine không dựng được nốt thực tế của {section} với hợp âm hiện tại: {error}. Vẫn hiển thị pattern nguồn.", ["section", "error"]],
  [/^Engine chưa dựng được nốt thực tế: (.+)$/, "Engine chưa dựng được nốt thực tế: {error}", ["error"]],
];
export function localize(w: Words, text: string): string {
  const exact = w(text);
  if (exact !== text) return exact;
  for (const [pattern, key, names] of rules) {
    const match = pattern.exec(text);
    if (!match) continue;
    const params: Record<string, string> = {};
    names.forEach((name, index) => { params[name] = localize(w, match[index + 1]); });
    return w(key, params);
  }
  return text;
}
