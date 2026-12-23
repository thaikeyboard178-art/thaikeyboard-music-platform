/** R24 · The words of the Style Editor, translated by the host. The Admin keeps Vietnamese (identity); the Studio passes its dictionary. */
import { createContext, useContext } from "react";

export type Words = (text: string) => string;
export const WordsContext = createContext<Words>(text => text);
export const useWords = (): Words => useContext(WordsContext);
