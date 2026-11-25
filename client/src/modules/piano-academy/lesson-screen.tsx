import React, { useEffect, useState } from "react";
import { Maximize2, Minimize2, RotateCw, Smartphone } from "lucide-react";

export function LessonScreenControl({
  container,
}: {
  container: React.RefObject<HTMLDivElement | null>;
}) {
  const [full, setFull] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const sync = () =>
      setFull(document.fullscreenElement === container.current);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [container]);
  async function toggle() {
    setNotice("");
    try {
      if (document.fullscreenElement === container.current)
        await document.exitFullscreen();
      else await container.current?.requestFullscreen();
    } catch {
      setNotice(
        "Trình duyệt chưa mở được toàn màn hình. Em vẫn có thể tiếp tục học."
      );
    }
  }
  return (
    <>
      {document.fullscreenEnabled &&
        typeof HTMLElement.prototype.requestFullscreen === "function" && (
          <button
            className="screen-toggle"
            aria-label={full ? "Thoát toàn màn hình" : "Toàn màn hình"}
            onClick={toggle}
          >
            {full ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
      {notice && (
        <small role="status" className="screen-notice">
          {notice}
        </small>
      )}
    </>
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
