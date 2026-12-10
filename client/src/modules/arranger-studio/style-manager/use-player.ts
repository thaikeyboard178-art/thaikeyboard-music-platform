import { useEffect, useState } from "react";
import { ArrangerPlayer } from "../player";
import { resolveLabSoundPack } from "../style-import-lab/sound-pack";

/** One audio session per screen. It pauses when the page is hidden and releases its voices on unmount. */
export function usePlayer(onStopped?: () => void) {
  const [snapshot, setSnapshot] = useState<ReturnType<ArrangerPlayer["snapshot"]>>({ phase: "stopped", tick: 0, error: "" });
  const [player] = useState(() => {
    const session = new ArrangerPlayer(() => setSnapshot(session.snapshot()), resolveLabSoundPack, undefined, 32 * 1024 * 1024);
    return session;
  });
  useEffect(() => {
    if (snapshot.phase !== "playing") return;
    const clock = window.setInterval(() => setSnapshot(player.snapshot()), 80);
    return () => window.clearInterval(clock);
  }, [player, snapshot.phase]);
  useEffect(() => {
    const suspend = () => { if (document.hidden) player.pause(); };
    document.addEventListener("visibilitychange", suspend);
    return () => {
      document.removeEventListener("visibilitychange", suspend);
      player.dispose();
    };
  }, [player]);
  useEffect(() => { if (snapshot.phase === "stopped") onStopped?.(); }, [snapshot.phase, onStopped]);
  return { player, snapshot };
}
