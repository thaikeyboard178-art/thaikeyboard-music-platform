/** Waveform peaks for the audio clips: one min/max pair per drawn column, computed from the real samples. */
export interface Peaks { readonly min: Float32Array; readonly max: Float32Array }

export function peaksOf(samples: Float32Array, columns: number): Peaks {
  const count = Math.max(1, Math.min(columns, samples.length || 1));
  const min = new Float32Array(count);
  const max = new Float32Array(count);
  const step = samples.length / count;
  for (let column = 0; column < count; column++) {
    const from = Math.floor(column * step);
    const to = Math.max(from + 1, Math.min(samples.length, Math.floor((column + 1) * step)));
    let low = 0;
    let high = 0;
    for (let index = from; index < to; index++) {
      const value = samples[index];
      if (value < low) low = value;
      if (value > high) high = value;
    }
    min[column] = low;
    max[column] = high;
  }
  return { min, max };
}

/** Bar number (1-based) and beat (1-based) for a song tick. */
export const barBeatAt = (tick: number, barTicks: number, beatTicks: number) => ({
  bar: Math.floor(Math.max(0, tick) / barTicks) + 1,
  beat: Math.floor((Math.max(0, tick) % barTicks) / beatTicks) + 1,
});

/** Which bar numbers get a label on the ruler at this zoom, so labels never touch. */
export const labelEvery = (pxPerBar: number) => pxPerBar >= 56 ? 1 : pxPerBar >= 28 ? 2 : pxPerBar >= 14 ? 4 : 8;
