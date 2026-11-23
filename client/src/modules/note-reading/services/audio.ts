import { loadPianoBuffer } from "../../rhythm-training/audio/experienceAudio";

export function frequencyForMidiPitch(midiPitch: number, tuning = 440): number {
  return tuning * 2 ** ((midiPitch - 69) / 12);
}

export type PianoTone = {
  midiPitch: number;
  frequency: number;
};

export function pianoTone(midiPitch: number): PianoTone {
  return { midiPitch, frequency: frequencyForMidiPitch(midiPitch) };
}

export class BrowserAudioEngine {
  private context: AudioContext | null = null;

  async play(midiPitch: number, durationMs = 450): Promise<void> {
    if (typeof window === "undefined" || typeof window.AudioContext === "undefined") return;
    try {
      this.context ??= new window.AudioContext();
      const context = this.context;
      await context.resume();
      const buffer = await loadPianoBuffer(context);
      if (this.context !== context || context.state === "closed") return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      const start = context.currentTime;
      const duration = Math.max(0.08, durationMs / 1000);
      source.buffer = buffer;
      source.playbackRate.setValueAtTime(2 ** ((midiPitch - 60) / 12), start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.13, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      source.connect(gain);
      gain.connect(context.destination);
      source.start(start);
      source.stop(start + duration + 0.01);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
    } catch {
      // Keep answer validation usable when browser audio is unavailable or blocked.
    }
  }

  async close(): Promise<void> {
    if (this.context && this.context.state !== "closed") await this.context.close();
    this.context = null;
  }
}
