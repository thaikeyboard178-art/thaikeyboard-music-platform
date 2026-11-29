import React, {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Grip, Minus, Plus, X } from "lucide-react";

export type FloatingTool = "piano" | "metronome";

type Point = { x: number; y: number };
type Bounds = Point & { width: number; height: number };
type Drag = {
  handle: HTMLButtonElement;
  pointerId: number;
  origin: Point;
  position: Point;
};

const clamp = (value: number, maximum: number) =>
  Math.min(Math.max(value, 0), Math.max(0, maximum));

export function FloatingLayer({
  children,
}: {
  children: (bounds: Bounds | null) => React.ReactNode;
}) {
  const space = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState<Bounds | null>(null);

  useLayoutEffect(() => {
    const element = space.current!;
    const viewport = window.visualViewport;
    function measure() {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const right = left + (viewport?.width ?? window.innerWidth);
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const x = clamp(left - rect.left, rect.width);
      const y = clamp(top - rect.top, rect.height);
      const width = clamp(right - rect.left - x, rect.width - x);
      const height = clamp(bottom - rect.top - y, rect.height - y);
      setBounds(previous =>
        previous?.x === x &&
        previous.y === y &&
        previous.width === width &&
        previous.height === height
          ? previous
          : { x, y, width, height }
      );
    }

    measure();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    document.addEventListener("fullscreenchange", measure);
    viewport?.addEventListener("resize", measure);
    viewport?.addEventListener("scroll", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      document.removeEventListener("fullscreenchange", measure);
      viewport?.removeEventListener("resize", measure);
      viewport?.removeEventListener("scroll", measure);
    };
  }, []);

  return (
    <div ref={space} className="floating-space">
      <div
        className="floating-area"
        style={
          bounds
            ? {
                left: bounds.x,
                top: bounds.y,
                width: bounds.width,
                height: bounds.height,
              }
            : undefined
        }
      >
        {children(bounds)}
      </div>
    </div>
  );
}

const titles = { piano: "Piano", metronome: "Metronome" };
const directions: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export function FloatingWindow({
  tool,
  bounds,
  open,
  minimized,
  front,
  onRaise,
  onMinimize,
  onClose,
  minimizedAction,
  children,
}: {
  tool: FloatingTool;
  bounds: Bounds | null;
  open: boolean;
  minimized: boolean;
  front: boolean;
  onRaise: () => void;
  onMinimize: () => void;
  onClose: () => void;
  minimizedAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  const title = titles[tool];
  const id = useId();
  const element = useRef<HTMLElement>(null);
  const position = useRef<Point | null>(null);
  const drag = useRef<Drag | null>(null);
  const left = bounds?.x ?? 0;
  const top = bounds?.y ?? 0;

  const place = useCallback(
    (target: Point | null) => {
      const window = element.current;
      const area = window?.parentElement;
      if (!window || !area?.clientWidth || !area.clientHeight) return;
      const maxX = area.clientWidth - window.offsetWidth;
      const maxY = area.clientHeight - window.offsetHeight;
      const defaultX =
        tool === "metronome" ? maxX : area.clientWidth < 950 ? 0 : maxX / 2;
      const x = clamp(target ? target.x - left : defaultX, maxX);
      const y = clamp(
        target ? target.y - top : tool === "piano" ? maxY : 0,
        maxY
      );
      position.current = { x: x + left, y: y + top };
      window.style.left = x + "px";
      window.style.top = y + "px";
    },
    [left, top, tool]
  );

  function endDrag(pointerId?: number) {
    const current = drag.current;
    if (
      !current ||
      (pointerId !== undefined && pointerId !== current.pointerId)
    )
      return;
    drag.current = null;
    if (current.handle.hasPointerCapture?.(current.pointerId))
      current.handle.releasePointerCapture(current.pointerId);
  }

  useLayoutEffect(() => {
    const window = element.current;
    if (!open || !window) return;
    const constrain = () => place(position.current);
    constrain();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(constrain);
    observer?.observe(window);
    return () => {
      observer?.disconnect();
      endDrag();
    };
  }, [open, minimized, place, bounds?.width, bounds?.height]);

  if (!open) return null;
  return (
    <section
      ref={element}
      className="floating-window"
      data-floating-tool={tool}
      data-minimized={minimized || undefined}
      aria-labelledby={id}
      style={{ zIndex: front ? 1 : 0 }}
      onPointerDownCapture={onRaise}
      onFocusCapture={onRaise}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) onClose();
      }}
    >
      <header className="floating-title">
        <button
          type="button"
          className="floating-handle"
          aria-label={`Di chuyển ${title}`}
          aria-describedby={id + "-move"}
          onKeyDown={event => {
            const direction = directions[event.key];
            if (!direction && event.key !== "Home") return;
            if (event.ctrlKey || event.altKey || event.metaKey) return;
            event.preventDefault();
            if (event.key === "Home") {
              place(null);
            } else if (position.current && direction) {
              const step = event.shiftKey ? 48 : 16;
              place({
                x: position.current.x + step * direction.x,
                y: position.current.y + step * direction.y,
              });
            }
          }}
          onPointerDown={event => {
            if (event.button !== 0 || drag.current || !position.current) return;
            const handle = event.currentTarget;
            handle.focus({ preventScroll: true });
            handle.setPointerCapture(event.pointerId);
            drag.current = {
              handle,
              pointerId: event.pointerId,
              origin: { x: event.clientX, y: event.clientY },
              position: position.current,
            };
            event.preventDefault();
          }}
          onPointerMove={event => {
            const current = drag.current;
            if (!current || current.pointerId !== event.pointerId) return;
            place({
              x: current.position.x + event.clientX - current.origin.x,
              y: current.position.y + event.clientY - current.origin.y,
            });
          }}
          onPointerUp={event => endDrag(event.pointerId)}
          onPointerCancel={event => endDrag(event.pointerId)}
          onLostPointerCapture={event => endDrag(event.pointerId)}
        >
          <Grip aria-hidden="true" />
          <span id={id}>{title}</span>
        </button>
        <span className="pa-sr-only" id={id + "-move"}>
          Dùng các phím mũi tên để di chuyển. Nhấn Home để về vị trí ban đầu.
        </span>
        {minimized && minimizedAction}
        <button
          type="button"
          className="floating-action"
          aria-label={`${minimized ? "Mở rộng" : "Thu gọn"} ${title}`}
          aria-expanded={!minimized}
          aria-controls={id + "-body"}
          onClick={event => {
            event.currentTarget.focus({ preventScroll: true });
            onMinimize();
          }}
          title={minimized ? "Mở rộng" : "Thu gọn"}
        >
          {minimized ? (
            <Plus aria-hidden="true" />
          ) : (
            <Minus aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className="floating-action"
          aria-label={`Đóng ${title}`}
          title="Đóng"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <div className="floating-body" id={id + "-body"} hidden={minimized}>
        {!minimized && children}
      </div>
    </section>
  );
}
