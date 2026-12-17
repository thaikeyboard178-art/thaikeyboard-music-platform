import { useState } from "react";
import { getLang, t, useLang } from "./i18n";
import { guide } from "./i18n-guide";

const pictures = import.meta.glob("./guide-images/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

/** `**bold**` and `code` inside one guide paragraph. */
function Rich({ text }: { readonly text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return <>{parts.map((part, index) => part.startsWith("**") ? <b key={index}>{part.slice(2, -2)}</b> : part.startsWith("`") ? <code key={index}>{part.slice(1, -1)}</code> : part)}</>;
}

/** R18 · Help ▸ User Guide: bilingual, with screenshots of the real Studio. Only features that exist are described. */
export function UserGuide(props: { readonly onClose: () => void }) {
  const lang = useLang();
  const [topicId, setTopicId] = useState(guide[0].id);
  const topic = guide.find(item => item.id === topicId) ?? guide[0];
  const picture = topic.picture ? pictures[`./guide-images/${topic.picture}-${getLang()}.png`] : undefined;
  return <div className="as-dialog" role="dialog" aria-modal="true" aria-labelledby="as-help-title" data-testid="help-dialog">
    <div className="as-dialog-card as-guide">
      <div className="as-panel-head"><h2 id="as-help-title">{t("User Guide")}</h2><button type="button" className="as-ghost" aria-label={t("Close")} data-testid="help-x" onClick={props.onClose}>✕</button></div>
      <div className="as-guide-body">
        <nav className="as-guide-nav" aria-label={t("Topics")} data-testid="guide-nav">
          {guide.map(item => <button key={item.id} type="button" className={item.id === topic.id ? "is-on" : ""} aria-current={item.id === topic.id ? "true" : undefined} data-testid={`guide-topic-${item.id}`} onClick={() => setTopicId(item.id)}>{item.title[lang]}</button>)}
        </nav>
        <article className="as-guide-article" data-testid="guide-article" data-topic={topic.id}>
          <h3>{topic.title[lang]}</h3>
          {picture && <img className="as-guide-pic" src={picture} alt={t("Screenshot: {topic}", { topic: topic.title[lang] })} loading="lazy" data-testid="guide-picture" />}
          {topic.body[lang].map((paragraph, index) => <p key={index}><Rich text={paragraph} /></p>)}
        </article>
      </div>
      <p className="as-hint">{t("Point at a special term (or press and hold on a touch screen) for a short explanation. A locked button tells you why.")}</p>
      <div className="as-dialog-actions"><button type="button" className="as-primary" data-testid="help-close" onClick={props.onClose}>{t("Got it")}</button></div>
    </div>
  </div>;
}
