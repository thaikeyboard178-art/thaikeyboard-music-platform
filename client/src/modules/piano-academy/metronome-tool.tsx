import React from "react";
import {
  MasterMuteButton,
  MasterVolumeSlider,
  type PlayerVolume,
} from "./player-volume";
import { useTempoMetronome } from "./tempo-metronome";

export function BeatCount({ beat }: { beat: number | null }) {
  return (
    <ol className="tempo-count" aria-label="Đếm phách đều từ 1 đến 4">
      {[1, 2, 3, 4].map(number => (
        <li
          key={number}
          data-beat={number}
          aria-current={
            beat !== null && beat % 4 === number - 1 ? "step" : undefined
          }
        >
          {number}
        </li>
      ))}
    </ol>
  );
}

const MIN_BPM = 40;
const MAX_BPM = 208;

export function MetronomeTool({
  bpm,
  setBpm,
  master,
}: {
  bpm: number;
  setBpm: (bpm: number) => void;
  master: PlayerVolume;
}) {
  const { playing, beat, error, start, stop } = useTempoMetronome({
    active: true,
    bpm,
    volume: master.level,
  });
  return (
    <section className="metronome-tool" aria-label="Điều khiển metronome">
      <div className="tool-transport">
        <strong>{bpm} BPM</strong>
        <button
          type="button"
          className="tool-play"
          onClick={() => {
            if (playing) stop();
            else void start();
          }}
        >
          {playing ? "Dừng" : "Phát"}
        </button>
      </div>
      <BeatCount beat={beat} />
      <div className="tool-bpm">
        <button
          type="button"
          aria-label="Giảm 1 BPM"
          disabled={bpm === MIN_BPM}
          onClick={() => setBpm(bpm - 1)}
        >
          −
        </button>
        <input
          aria-label="Tốc độ metronome (BPM)"
          aria-valuetext={bpm + " BPM"}
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          value={bpm}
          onChange={event => setBpm(event.currentTarget.valueAsNumber)}
        />
        <button
          type="button"
          aria-label="Tăng 1 BPM"
          disabled={bpm === MAX_BPM}
          onClick={() => setBpm(bpm + 1)}
        >
          +
        </button>
      </div>
      <div className="tool-volume">
        <MasterMuteButton master={master} />
        <label>
          Âm lượng tổng <MasterVolumeSlider master={master} />
        </label>
      </div>
      {error && <p role="status">{error}</p>}
    </section>
  );
}
