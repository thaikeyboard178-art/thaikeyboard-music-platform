import { rootDetuneCents } from "./audio-assets/tuning";
import { setAudioGain } from "./player-volume";
const files = import.meta.glob("./audio-assets/*.mp3", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;
export function sampleFor(note: number) {
  const root = 21 + 3 * Math.round((note - 21) / 3);
  return {
    url: files[`./audio-assets/${root}.mp3`],
    root,
    rate: 2 ** ((note - root - rootDetuneCents[root] / 100) / 12),
  };
}

// Keep decoded samples while this instrument is open. A released key may never
// start sounding later simply because its first download took a while.
export class PianoAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private buffers = new Map<number, Promise<AudioBuffer>>();
  private held = new Map<number, { release?: () => void }>();
  private volume = 1;
  setVolume(value: number) {
    this.volume = value;
    if (this.ctx && this.master)
      setAudioGain(this.master.gain, value * 0.48, this.ctx.currentTime);
  }
  async press(note: number, pending: () => void) {
    if (this.held.has(note)) return "held";
    const voice: { release?: () => void } = {};
    this.held.set(note, voice);
    try {
      const ctx = (this.ctx ??= new AudioContext({
        latencyHint: "interactive",
      }));
      const unlocked =
        ctx.state === "running" ? Promise.resolve() : ctx.resume();
      if (!this.master) {
        this.master = ctx.createGain();
        this.master.gain.value = this.volume * 0.48;
        this.master.connect(ctx.destination);
      }
      const { root, url, rate } = sampleFor(note);
      let buffer = this.buffers.get(root);
      if (!buffer) {
        pending();
        buffer = fetch(url)
          .then(async response => {
            if (!response.ok) throw new Error("Sample unavailable");
            return ctx.decodeAudioData(await response.arrayBuffer());
          })
          .catch(error => {
            if (this.buffers.get(root) === buffer) this.buffers.delete(root);
            throw error;
          });
        if (this.buffers.size >= 8) {
          const oldest = this.buffers.keys().next().value;
          if (oldest !== undefined) this.buffers.delete(oldest);
        }
        this.buffers.set(root, buffer);
      }
      const [decoded] = await Promise.all([buffer, unlocked]);
      if (this.held.get(note) !== voice) return "released";
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = decoded;
      source.playbackRate.value = rate;
      source.connect(gain).connect(this.master);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      voice.release = () => {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
        source.stop(ctx.currentTime + 0.15);
      };
      return "playing";
    } catch (error) {
      if (this.held.get(note) === voice) this.held.delete(note);
      throw error;
    }
  }
  release(note: number) {
    this.held.get(note)?.release?.();
    this.held.delete(note);
  }
  silence() {
    for (const note of this.held.keys()) this.release(note);
  }
  dispose() {
    this.silence();
    this.buffers.clear();
    if (this.ctx) void this.ctx.close().catch(() => {});
    this.ctx = undefined;
    this.master = undefined;
  }
}
