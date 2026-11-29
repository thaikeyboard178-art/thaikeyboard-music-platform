import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, RotateCw, Smartphone } from "lucide-react";

export const rotateGuideMedia =
  "(orientation: portrait) and (max-width: 600px) and (pointer: coarse)";

export function LessonScreenControl({
  container,
  buttonRef,
  onExit,
}: {
  buttonRef?: React.RefObject<HTMLButtonElement | null>;
  container: React.RefObject<HTMLDivElement | null>;
  onExit?: () => void;
}) {
  const [mode, setMode] = useState<"normal" | "native" | "focus">("normal");
  const [pending, setPending] = useState(false);
  const previousMode = useRef(mode);
  useLayoutEffect(() => {
    if (previousMode.current !== "normal" && mode === "normal") onExit?.();
    previousMode.current = mode;
  }, [mode, onExit]);
  useEffect(() => {
    const element = container.current;
    const sync = () =>
      setMode(document.fullscreenElement === element ? "native" : "normal");
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [container]);
  useEffect(() => {
    const el = container.current;
    if (!el || mode === "normal") return;
    const scroll = window.scrollY;
    el.dataset.immersive = mode;
    function escape(e: KeyboardEvent) {
      if (
        mode === "focus" &&
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !el?.querySelector("dialog[open]")
      )
        setMode("normal");
    }
    document.addEventListener("keydown", escape);
    return () => {
      delete el.dataset.immersive;
      document.removeEventListener("keydown", escape);
      if (window.scrollY !== scroll) window.scrollTo(0, scroll);
    };
  }, [mode, container]);
  async function toggle() {
    const el = container.current;
    if (!el || pending) return;
    if (mode === "focus") {
      setMode("normal");
      return;
    }
    setPending(true);
    try {
      if (document.fullscreenElement === el) await document.exitFullscreen();
      else if (document.fullscreenEnabled && el.requestFullscreen)
        await el.requestFullscreen();
      else setMode("focus");
    } catch {
      setMode(document.fullscreenElement === el ? "native" : "focus");
    } finally {
      setPending(false);
    }
  }
  const label =
    mode === "normal"
      ? "Toàn màn hình"
      : mode === "native"
        ? "Thoát toàn màn hình"
        : "Thoát chế độ tập trung";
  return (
    <button
      ref={buttonRef}
      className="player-control"
      aria-label={label}
      title={label}
      disabled={pending}
      onClick={toggle}
    >
      {mode === "normal" ? <Maximize2 /> : <Minimize2 />}
      <span>{mode === "normal" ? label : "Thu nhỏ"}</span>
    </button>
  );
}

export function RotateGuide() {
  return (
    <div className="rotate-guide">
      <div className="rotate-icon" aria-hidden="true">
        <Smartphone />
        <RotateCw />
      </div>
      <strong>Vui lòng xoay ngang điện thoại để bắt đầu học Piano.</strong>
    </div>
  );
}
