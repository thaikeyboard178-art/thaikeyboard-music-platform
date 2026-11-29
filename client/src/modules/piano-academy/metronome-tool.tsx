import React from "react";
import {
  metronomeMeters,
  tempoUnits,
  type MetronomeMeter,
} from "./metronome-meters";
import {
  MasterMuteButton,
  MasterVolumeSlider,
  type PlayerVolume,
} from "./player-volume";
import type { useTempoMetronome } from "./tempo-metronome";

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
  meter,
  setMeter,
  master,
  clock,
}: {
  bpm: number;
  setBpm: (bpm: number) => void;
  meter: MetronomeMeter;
  setMeter: (meter: MetronomeMeter) => void;
  master: PlayerVolume;
  clock: ReturnType<typeof useTempoMetronome>;
}) {
  const { playing, beat, error, start, stop } = clock;
  const { beatsPerBar, subdivisions, unit } = metronomeMeters[meter];
  const { symbol, name } = tempoUnits[unit];
  return (
    <section className="metronome-tool" aria-label="Điều khiển metronome">
      <div className="tool-transport">
        <select
          aria-label="Số chỉ nhịp"
          value={meter}
          onChange={event =>
            setMeter(event.currentTarget.value as MetronomeMeter)
          }
        >
          {Object.keys(metronomeMeters).map(signature => (
            <option key={signature}>{signature}</option>
          ))}
        </select>
        <strong title={name} className="tool-tempo">
          <span aria-hidden="true">
            {symbol} = {bpm}
          </span>
          <span className="pa-sr-only">
            {bpm} {name} mỗi phút
          </span>
        </strong>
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
      <ol
        className="tempo-count"
        aria-label={`Nhịp ${meter} · ${beatsPerBar} phách${subdivisions === 3 ? ", mỗi phách chia ba móc đơn" : ""}`}
        style={{
          gridTemplateColumns: `repeat(${beatsPerBar}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: beatsPerBar }, (_, index) => (
          <li
            key={index}
            data-beat={index + 1}
            data-downbeat={index === 0 || undefined}
            aria-label={
              index === 0 ? "Phách 1, đầu ô nhịp" : `Phách ${index + 1}`
            }
            aria-current={
              beat !== null && beat % beatsPerBar === index ? "step" : undefined
            }
          >
            {index + 1}
            {subdivisions === 3 && (
              <span className="tool-subdivision" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
          </li>
        ))}
      </ol>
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
          aria-valuetext={`${bpm} ${name} mỗi phút`}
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
        <MasterVolumeSlider master={master} />
      </div>
      {error && <p role="status">{error}</p>}
    </section>
  );
}
