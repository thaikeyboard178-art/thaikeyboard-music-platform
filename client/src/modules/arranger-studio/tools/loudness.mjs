// MT-05V2.R05A · Loudness measurement used by the gain audit and the mix calibration. Measurement only: nothing here changes a sound.
// K-weighting and gating follow ITU-R BS.1770 (two biquads, 400 ms blocks, 75 % overlap, absolute gate −70 LUFS, relative gate −10 LU).
// Plain ES module with no imports so the same file runs in Node (Vitest) and inside the Lab page (Chromium).

const power = value => value > 0 ? 10 * Math.log10(value) : -Infinity;
export const toDb = value => value > 0 ? 20 * Math.log10(value) : -Infinity;

/** Pre-filter (high shelf) and RLB high-pass, coefficients derived for any sample rate. */
export function kWeightingCoefficients(sampleRate) {
  // Shelf parameters fitted so that the 48 kHz coefficients equal the published BS.1770-4 values (1.53512485958697, −2.69169618940638, 1.19839281085285 / −1.69065929318241, 0.73248077421585); other rates use the same analog shelf.
  const shelf = { f0: 1500.5120923304155, gain: 3.999795289949615, q: 0.7073157137618046 };
  const A = 10 ** (shelf.gain / 40), w0 = 2 * Math.PI * shelf.f0 / sampleRate, alpha = Math.sin(w0) / (2 * shelf.q), cos = Math.cos(w0), root = 2 * Math.sqrt(A) * alpha;
  const a0 = (A + 1) - (A - 1) * cos + root;
  const stage1 = { b: [A * ((A + 1) + (A - 1) * cos + root) / a0, -2 * A * ((A - 1) + (A + 1) * cos) / a0, A * ((A + 1) + (A - 1) * cos - root) / a0],
    a: [1, 2 * ((A - 1) - (A + 1) * cos) / a0, ((A + 1) - (A - 1) * cos - root) / a0] };
  const highpass = { f0: 38.13547087602444, q: 0.5003270373238773 };
  const K = Math.tan(Math.PI * highpass.f0 / sampleRate), denominator = 1 + K / highpass.q + K * K;
  const stage2 = { b: [1, -2, 1], a: [1, 2 * (K * K - 1) / denominator, (1 - K / highpass.q + K * K) / denominator] };
  return [stage1, stage2];
}

function filter(input, { b, a }) {
  const output = new Float64Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i];
    const y0 = b[0] * x0 + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    output[i] = y0; x2 = x1; x1 = x0; y2 = y1; y1 = y0;
  }
  return output;
}

/** channels: array of Float32Array. Returns the K-weighted channels. */
export function kWeight(channels, sampleRate) {
  const stages = kWeightingCoefficients(sampleRate);
  return channels.map(channel => stages.reduce((signal, stage) => filter(signal, stage), channel));
}

/** Loudness (LUFS) of every 400 ms block (100 ms hop) of the K-weighted signal. */
export function blockLoudness(weighted, sampleRate, blockSeconds = 0.4, hopSeconds = 0.1) {
  const size = Math.round(blockSeconds * sampleRate), hop = Math.round(hopSeconds * sampleRate), length = weighted[0].length;
  const blocks = [];
  for (let start = 0; start + size <= length; start += hop) {
    let sum = 0;
    for (const channel of weighted) { let square = 0; for (let i = start; i < start + size; i++) square += channel[i] * channel[i]; sum += square / size; }
    blocks.push(-0.691 + power(sum));
  }
  return blocks;
}

const meanLoudness = blocks => blocks.length ? -0.691 + power(blocks.reduce((sum, value) => sum + 10 ** ((value + 0.691) / 10), 0) / blocks.length) : -Infinity;

/** Gated integrated loudness. Shorter than one block: loudness of the whole signal, ungated. */
export function integratedLoudness(channels, sampleRate) {
  const weighted = kWeight(channels, sampleRate);
  const blocks = blockLoudness(weighted, sampleRate);
  if (!blocks.length) {
    let sum = 0; for (const channel of weighted) { let square = 0; for (const value of channel) square += value * value; sum += square / channel.length; }
    return -0.691 + power(sum);
  }
  const absolute = blocks.filter(value => value > -70);
  if (!absolute.length) return -Infinity;
  const gate = meanLoudness(absolute) - 10;
  return meanLoudness(absolute.filter(value => value > gate));
}

/** Loudest 400 ms block. */
export function momentaryMax(channels, sampleRate) {
  const blocks = blockLoudness(kWeight(channels, sampleRate), sampleRate);
  return blocks.length ? Math.max(...blocks) : integratedLoudness(channels, sampleRate);
}

/** RMS in dB of a time window over all channels. */
export function windowRmsDb(channels, sampleRate, from, to) {
  let sum = 0, count = 0;
  for (const channel of channels) for (let i = Math.max(0, Math.floor(from * sampleRate)); i < Math.min(channel.length, Math.ceil(to * sampleRate)); i++) { sum += channel[i] * channel[i]; count++; }
  return count ? toDb(Math.sqrt(sum / count)) : -Infinity;
}

export function peakInWindowDb(channels, sampleRate, from, to) {
  let peak = 0;
  for (const channel of channels) for (let i = Math.max(0, Math.floor(from * sampleRate)); i < Math.min(channel.length, Math.ceil(to * sampleRate)); i++) peak = Math.max(peak, Math.abs(channel[i]));
  return toDb(peak);
}

/** 10 ms RMS envelope (dB) over the first channel pair, used to read decay and release times. */
export function envelopeDb(channels, sampleRate, stepSeconds = 0.01) {
  const step = Math.round(sampleRate * stepSeconds), out = [];
  for (let start = 0; start + step <= channels[0].length; start += step) out.push(windowRmsDb(channels, sampleRate, start / sampleRate, (start + step) / sampleRate));
  return out;
}

/** Loudness-normalised sum of a set of linear gains, for a quick check that offsets add up. */
export const dbToGain = db => 10 ** (db / 20);
