import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isMenuOpen, tipFor, type TipInfo } from "./tips";
import { t, useLang } from "../studio/i18n";
import "./tooltip.css";

/**
 * R17B · THE tooltip of Module 5. One component, mounted once per page, serves every button, icon and control inside the module
 * (Arranger Studio, Style Manager, Import Lab, Style Editor, Mixer, Pattern, Piano Roll). Nothing is wired button by button:
 *  - content comes from `data-tip*` attributes, the registry in `tips.ts` (by `data-testid`), or an element's own `title` / icon-only `aria-label`;
 *  - the heading is the English control name, the body is the Vietnamese explanation, a shortcut chip only where the shortcut really exists;
 *  - mouse: appears after ~400 ms (immediately when moving between neighbouring controls); keyboard: on `:focus-visible`;
 *    touch: long press (≈550 ms, cancelled by movement) and the click that ends it is swallowed, so editing is never triggered by accident;
 *  - disabled controls explain why they cannot be used;
 *  - it is placed under the control, flips above when there is no room and is clamped inside the viewport; Esc, scroll or a click hide it.
 */
export const tooltipDelayMs = 400;
export const touchHoldMs = 550;
const warmMs = 700;
const scopeSelector = ".arranger-studio, .style-manager, .lab, .vse, [data-tip-scope]";

/** Two layers on one page (the Studio next to the Style Manager) must not both answer: the first one mounted owns the listeners. */
let mounted = 0;

interface Shown { readonly info: TipInfo; readonly target: HTMLElement; readonly disabled: boolean }

/** The control the pointer or focus is on: the nearest element inside the module that has something to say. */
function resolve(from: EventTarget | null): { target: HTMLElement; info: TipInfo } | undefined {
  let element = from instanceof Element ? from : null;
  while (element && element !== document.body) {
    if (element instanceof HTMLElement && element.closest(scopeSelector)) {
      const info = tipFor(element);
      if (info) return { target: element, info };
    }
    element = element.parentElement;
  }
  return undefined;
}

const isDisabled = (element: HTMLElement) => (element as HTMLButtonElement).disabled === true || element.getAttribute("aria-disabled") === "true" || !!element.closest("fieldset:disabled");

/** Disabled controls may not report the pointer on every browser, so the ones under the pointer are found by position. */
function disabledAt(scope: Element, x: number, y: number): HTMLElement | undefined {
  for (const element of scope.querySelectorAll<HTMLElement>("button:disabled, input:disabled, select:disabled, textarea:disabled, fieldset:disabled button, fieldset:disabled input, fieldset:disabled select, [aria-disabled='true']")) {
    const box = element.getBoundingClientRect();
    if (box.width && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return element;
  }
  return undefined;
}

export function TooltipLayer() {
  useLang();
  const [shown, setShown] = useState<Shown>();
  const [place, setPlace] = useState<{ left: number; top: number; side: "below" | "above"; arrow: number }>();
  const bubble = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const lastHidden = useRef(0);
  const current = useRef<HTMLElement | undefined>(undefined);

  useEffect(() => {
    if (mounted > 0) return undefined;
    mounted += 1;
    const clear = () => { if (timer.current !== undefined) window.clearTimeout(timer.current); timer.current = undefined; };
    const hide = () => {
      clear();
      if (current.current) { current.current.removeAttribute("data-tip-open"); current.current.removeAttribute("aria-describedby"); }
      if (current.current) lastHidden.current = Date.now();
      current.current = undefined;
      setShown(undefined); setPlace(undefined);
    };
    const show = (target: HTMLElement, info: TipInfo) => {
      if (isMenuOpen()) { hide(); return; } // R20I: a menu is open, no tooltip anywhere
      if (current.current && current.current !== target) { current.current.removeAttribute("aria-describedby"); }
      current.current = target;
      target.setAttribute("aria-describedby", "as-tooltip");
      setPlace(undefined);
      setShown({ info, target, disabled: isDisabled(target) });
    };
    const schedule = (target: HTMLElement, info: TipInfo, delay: number) => {
      if (isMenuOpen()) { if (current.current || timer.current !== undefined) hide(); return; }
      if (current.current === target) return;
      clear();
      const warm = Date.now() - lastHidden.current < warmMs;
      timer.current = window.setTimeout(() => show(target, info), warm ? Math.min(delay, 80) : delay);
    };
    let touching = false;
    let swallowClick = false;
    let hold: { x: number; y: number } | undefined;

    const onOver = (event: PointerEvent) => {
      if (event.pointerType === "touch" || touching) return;
      const hit = resolve(event.target);
      if (!hit) { if (current.current || timer.current !== undefined) hide(); return; }
      schedule(hit.target, hit.info, tooltipDelayMs);
    };
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        if (hold && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 9) { hold = undefined; clear(); }
        return;
      }
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (resolve(event.target)) return;
        const scope = (event.target instanceof Element ? event.target.closest(scopeSelector) : null);
        const disabled = scope ? disabledAt(scope, event.clientX, event.clientY) : undefined;
        const hit = disabled ? resolve(disabled) : undefined;
        if (hit) schedule(hit.target, hit.info, tooltipDelayMs);
        else if (current.current && isDisabled(current.current)) hide();
      });
    };
    const onOut = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const to = event.relatedTarget;
      if (current.current && to instanceof Node && current.current.contains(to)) return;
      if (!(event.target instanceof Element) || !resolve(event.target)) return;
      if (to instanceof Element && resolve(to)?.target === current.current) return;
      hide();
    };
    const onFocus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || touching) return;
      let visible = true;
      try { visible = target.matches(":focus-visible"); } catch { visible = true; }
      if (!visible) return;
      const hit = resolve(target);
      if (hit) schedule(hit.target, hit.info, tooltipDelayMs);
    };
    const onBlur = () => hide();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && current.current) hide(); };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch") { hide(); return; }
      touching = true;
      swallowClick = false;
      hide();
      const hit = resolve(event.target);
      if (!hit || !hit.info.hold) return;
      hold = { x: event.clientX, y: event.clientY };
      timer.current = window.setTimeout(() => { swallowClick = true; show(hit.target, hit.info); }, touchHoldMs);
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      hold = undefined; clear();
      window.setTimeout(() => { touching = false; }, 700);
      if (current.current) window.setTimeout(hide, 2600);
    };
    const onClick = (event: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault(); event.stopPropagation();
    };
    const onContext = (event: Event) => { if (hold || current.current) event.preventDefault(); };
    document.addEventListener("pointerover", onOver, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerout", onOut, true);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("contextmenu", onContext, true);
    document.addEventListener("focusin", onFocus, true);
    document.addEventListener("focusout", onBlur, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      mounted -= 1;
      clear(); if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener("pointerover", onOver, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerout", onOut, true);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onUp, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("contextmenu", onContext, true);
      document.removeEventListener("focusin", onFocus, true);
      document.removeEventListener("focusout", onBlur, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      if (current.current) current.current.removeAttribute("aria-describedby");
    };
  }, []);

  // Placement is measured after the bubble is in the page: under the control, above it when there is no room, always inside the viewport.
  useEffect(() => {
    if (!shown || !bubble.current) return;
    const box = shown.target.getBoundingClientRect();
    const size = bubble.current.getBoundingClientRect();
    const margin = 8, gap = 8;
    const width = window.innerWidth, height = window.innerHeight;
    const below = box.bottom + gap + size.height <= height - margin;
    const above = box.top - gap - size.height >= margin;
    const side: "below" | "above" = below || !above ? "below" : "above";
    const left = Math.min(Math.max(margin, box.left + box.width / 2 - size.width / 2), Math.max(margin, width - size.width - margin));
    const top = side === "below" ? Math.min(box.bottom + gap, Math.max(margin, height - size.height - margin)) : box.top - gap - size.height;
    const arrow = Math.min(Math.max(12, box.left + box.width / 2 - left), Math.max(12, size.width - 12));
    setPlace({ left: Math.round(left), top: Math.round(top), side, arrow: Math.round(arrow) });
  }, [shown]);

  if (!shown) return null;
  // The tip is drawn in the opposite tone of the page it explains, so it stays readable on either theme.
  const dark = !!shown.target.closest("[data-theme='dark']");
  const { info } = shown;
  return createPortal(
    <div ref={bubble} id="as-tooltip" role="tooltip" className="as-tip" data-testid="tooltip" data-theme={dark ? "dark" : "light"} data-side={place?.side ?? "below"} data-disabled={shown.disabled || undefined}
      style={{ left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? "visible" : "hidden", ["--as-tip-arrow" as string]: `${place?.arrow ?? 16}px` }}>
      <div className="as-tip-head"><b>{t(info.title)}</b>{info.keys && <kbd className="as-tip-keys" data-testid="tooltip-keys">{info.keys}</kbd>}</div>
      {info.body && <p className="as-tip-body">{t(info.body)}</p>}
      {shown.disabled ? <p className="as-tip-off" data-testid="tooltip-off">{info.off ? t("Not available: {reason}", { reason: t(info.off) }) : t("Not available right now.")}</p>
        : info.off && <p className="as-tip-off" data-testid="tooltip-off">{t(info.off)}</p>}
    </div>, document.body);
}
