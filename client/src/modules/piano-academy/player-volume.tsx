import React, { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

export function usePlayerVolume() {
  const [{ level }, setVolume] = useState({
    level: 0.75,
    previous: 0.75,
  });
  return {
    level,
    setLevel: (value: number) =>
      setVolume(state => ({
        level: value,
        previous: value || state.previous,
      })),
    toggleMute: () =>
      setVolume(state => ({
        ...state,
        level: state.level ? 0 : state.previous,
      })),
  };
}

export type PlayerVolume = ReturnType<typeof usePlayerVolume>;

export function MasterVolumeSlider({
  master,
  className,
}: {
  master: PlayerVolume;
  className?: string;
}) {
  return (
    <input
      className={className}
      aria-label="Âm lượng tổng"
      type="range"
      min="0"
      max="100"
      value={Math.round(master.level * 100)}
      onChange={event =>
        master.setLevel(event.currentTarget.valueAsNumber / 100)
      }
    />
  );
}

export function MasterMuteButton({
  master,
  className,
}: {
  master: PlayerVolume;
  className?: string;
}) {
  const label = master.level ? "Tắt tiếng" : "Bật tiếng";
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      title={label}
      onClick={master.toggleMute}
    >
      {master.level ? <Volume2 /> : <VolumeX />}
    </button>
  );
}

export function setAudioGain(gain: AudioParam, level: number, time: number) {
  if (level === 0) gain.setValueAtTime(0, time);
  else gain.setTargetAtTime(level, time, 0.015);
}
