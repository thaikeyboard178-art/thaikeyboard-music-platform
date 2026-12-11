/**
 * MT-05V2.R10 · Capturing a microphone or an audio interface INSIDE the player's AudioContext.
 *
 * Capturing in the same context as the accompaniment gives each captured block the context time it arrived at, on the same
 * clock that schedules the music, so the take can be lined up with the song (see audio-take.ts for the latencies).
 * An AudioWorklet copies the input; nothing of it is played back while recording (no feedback through the speakers).
 */

const processorName = "thaikeyboard-capture";

// Runs on the audio thread. Blocks are gathered into chunks of about 4096 frames before they are posted, with the frame index of
// the chunk's first sample (`currentFrame` of the context). "flush" posts what is left and answers "done".
const processorSource = `
class ThaikeyboardCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Float32Array(4096);
    this.used = 0;
    this.first = -1;
    this.peak = 0;
    this.open = true;
    this.port.onmessage = event => {
      if (event.data === "flush") {
        this.post();
        this.port.postMessage({ done: true });
        this.open = false;
      }
    };
  }
  post() {
    if (!this.used) return;
    const samples = this.chunk.slice(0, this.used);
    this.port.postMessage({ frame: this.first, samples, peak: this.peak }, [samples.buffer]);
    this.used = 0;
    this.first = -1;
    this.peak = 0;
  }
  process(inputs) {
    if (!this.open) return false;
    const input = inputs[0];
    const length = input && input[0] ? input[0].length : 0;
    if (!length) return true;
    if (this.first < 0) this.first = currentFrame;
    for (let i = 0; i < length; i++) {
      let value = 0;
      for (let c = 0; c < input.length; c++) value += input[c][i];
      value /= input.length;
      this.chunk[this.used++] = value;
      const size = value < 0 ? -value : value;
      if (size > this.peak) this.peak = size;
      if (this.used === this.chunk.length) { this.post(); this.first = currentFrame + i + 1; }
    }
    return true;
  }
}
registerProcessor("${processorName}", ThaikeyboardCapture);
`;

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

function loadProcessor(context: AudioContext): Promise<void> {
  let pending = loaded.get(context);
  if (!pending) {
    const url = URL.createObjectURL(new Blob([processorSource], { type: "text/javascript" }));
    pending = context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    pending.catch(() => loaded.delete(context));
    loaded.set(context, pending);
  }
  return pending;
}

export const captureSupported = () => typeof window !== "undefined" && typeof AudioWorkletNode === "function" &&
  typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";

/** What a capture produced: mono samples and the context frame of the first one. */
export interface CapturedAudio {
  readonly firstFrame: number;
  readonly sampleRate: number;
  readonly samples: Float32Array;
}

export class AudioCapture {
  private readonly chunks: { frame: number; samples: Float32Array }[] = [];
  private frames = 0;
  private peakSince = 0;
  private finished?: Promise<void>;

  private constructor(private readonly context: AudioContext, private readonly source: MediaStreamAudioSourceNode,
    private readonly node: AudioWorkletNode, private readonly sink: GainNode, private readonly limitFrames: number) {
    node.port.onmessage = (event: MessageEvent<{ frame: number; samples: Float32Array; peak: number } | { done: true }>) => {
      const data = event.data;
      if ("done" in data) return;
      this.peakSince = Math.max(this.peakSince, data.peak);
      if (this.frames >= this.limitFrames) return;
      this.chunks.push({ frame: data.frame, samples: data.samples });
      this.frames += data.samples.length;
    };
  }

  /** Starts copying `stream` (its first audio track) in `context`. At most `maxSeconds` are kept. */
  static async start(context: AudioContext, stream: MediaStream, maxSeconds: number): Promise<AudioCapture> {
    await loadProcessor(context);
    const source = context.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(context, processorName, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    // The node must reach the destination to be processed; its output is silence through a zero gain.
    const sink = context.createGain();
    sink.gain.value = 0;
    source.connect(node).connect(sink).connect(context.destination);
    return new AudioCapture(context, source, node, sink, Math.ceil(maxSeconds * context.sampleRate));
  }

  /** Highest input level (0..1) since the last call, for the recording meter. */
  takePeak(): number {
    const peak = this.peakSince;
    this.peakSince = 0;
    return peak;
  }

  get seconds(): number { return this.frames / this.context.sampleRate; }

  /** Stops copying and returns everything captured, in one buffer. */
  async stop(): Promise<CapturedAudio> {
    this.finished ??= new Promise<void>(resolve => {
      const done = (event: MessageEvent) => { if (event.data && (event.data as { done?: boolean }).done) resolve(); };
      this.node.port.addEventListener("message", done);
      this.node.port.start();
      this.node.port.postMessage("flush");
      // A suspended or closed context never answers: do not wait for ever.
      setTimeout(resolve, 600);
    });
    await this.finished;
    this.source.disconnect();
    this.node.disconnect();
    this.sink.disconnect();
    this.node.port.onmessage = null;
    return joinChunks(this.chunks, this.context.sampleRate);
  }
}

/** Joins posted chunks into one mono buffer. A gap (frames lost) is filled with silence so the timing stays right. */
export function joinChunks(chunks: readonly { frame: number; samples: Float32Array }[], sampleRate: number): CapturedAudio {
  if (!chunks.length) return { firstFrame: 0, sampleRate, samples: new Float32Array(0) };
  const firstFrame = chunks[0].frame;
  const last = chunks[chunks.length - 1];
  const samples = new Float32Array(last.frame + last.samples.length - firstFrame);
  for (const chunk of chunks) {
    const at = chunk.frame - firstFrame;
    if (at >= 0 && at + chunk.samples.length <= samples.length) samples.set(chunk.samples, at);
  }
  return { firstFrame, sampleRate, samples };
}

/**
 * The part of a capture that belongs to the take, and where it starts in the song.
 * The run plays song tick `fromTick` at context time `anchor`; a sample that arrived at context time C was played by the student
 * `compensationSeconds` earlier (output + input latency + correction), i.e. with the song at fromTick + (C − comp − anchor)/spt.
 * Samples from before `fromTick` (count-in, set-up) are dropped; `endSeconds` (context time) ends the take.
 */
export function trimCapture(captured: CapturedAudio, timing: { readonly anchor: number; readonly secondsPerTick: number; readonly fromTick: number },
  compensationSeconds: number, endSeconds: number): { readonly samples: Float32Array; readonly startTick: number } | undefined {
  const { sampleRate, firstFrame } = captured;
  const startFrame = Math.max(0, Math.ceil((timing.anchor + compensationSeconds) * sampleRate) - firstFrame);
  const endFrame = Math.min(captured.samples.length, Math.floor(endSeconds * sampleRate) - firstFrame);
  if (endFrame - startFrame < sampleRate * 0.05) return undefined;
  const startTick = timing.fromTick + ((firstFrame + startFrame) / sampleRate - compensationSeconds - timing.anchor) / timing.secondsPerTick;
  return { samples: captured.samples.slice(startFrame, endFrame), startTick };
}
