import { PPQ, sectionTypes, type PatternEvent, type Style, type StyleTrack } from "./model";

const roleByEvent = { hit: "drum", bass: "bass", voicing: "comp" } as const;
const drumHits = new Set(["kick", "snare", "hi-hat-closed", "hi-hat-open", "crash", "tom"]);

function validateEvent(event: PatternEvent, track: StyleTrack | undefined, endTick: number): void {
  if (!track || track.role !== roleByEvent[event.kind]) {
    throw new Error(`Loại sự kiện không phù hợp với track ${event.trackId}.`);
  }
  if (!Number.isSafeInteger(event.tick) || event.tick < 0 ||
      !Number.isSafeInteger(event.durationTicks) || event.durationTicks <= 0 ||
      event.tick + event.durationTicks > endTick) {
    throw new Error(`Sự kiện ${event.trackId} nằm ngoài pattern.`);
  }
  if (!Number.isInteger(event.velocity) || event.velocity < 1 || event.velocity > 127) {
    throw new Error(`Velocity không hợp lệ trên track ${event.trackId}.`);
  }
  if (event.kind === "hit" && !drumHits.has(event.hit)) {
    throw new Error(`Tiếng trống chưa hỗ trợ: ${event.hit}.`);
  }
  if (event.kind === "bass" && event.choice === "degree" && !/^[b#]?(?:[1-9]|1[0-3])$/.test(event.degree)) {
    throw new Error(`Bậc bass không hợp lệ: ${event.degree}.`);
  }
}

/** The authoring and playback paths use the same meter and event validation. */
export function validateStyle(style: Style) {
  const { numerator, denominator } = style.meter;
  const beatTicks = PPQ * 4 / denominator;
  const barTicks = numerator * beatTicks;
  if (style.schemaVersion !== 1 || style.ppq !== PPQ ||
      !Number.isSafeInteger(numerator) || numerator <= 0 ||
      !Number.isSafeInteger(denominator) || denominator <= 0 ||
      !Number.isSafeInteger(beatTicks) || !Number.isSafeInteger(barTicks)) {
    throw new Error("Meter hoặc độ phân giải tick của style không hợp lệ.");
  }
  if (!style.id || !style.revision || !style.soundPack.id || !style.soundPack.revision ||
      !Number.isFinite(style.defaultTempoBpm) || style.defaultTempoBpm <= 0) {
    throw new Error("Định danh, phiên bản hoặc tempo của style không hợp lệ.");
  }
  const tracks = new Map<string, StyleTrack>();
  for (const track of style.tracks) {
    if (!track.id || !track.instrumentId || tracks.has(track.id)) {
      throw new Error(`Track không hợp lệ hoặc trùng ID: ${track.id}.`);
    }
    if (track.role !== "drum") {
      const [low, high] = track.range ?? [NaN, NaN];
      if (!Number.isInteger(low) || !Number.isInteger(high) || low < 0 || high > 127 || high < low) {
        throw new Error(`Âm khu MIDI không hợp lệ trên track ${track.id}.`);
      }
    }
    tracks.set(track.id, track);
  }
  if (!tracks.size || Object.keys(style.sections).length !== sectionTypes.length ||
      sectionTypes.some(type => !Object.hasOwn(style.sections, type))) {
    throw new Error("Style cần đủ năm section và ít nhất một track.");
  }
  for (const type of sectionTypes) {
    const { patternBars, events } = style.sections[type];
    const endTick = patternBars * barTicks;
    if (!Number.isSafeInteger(patternBars) || patternBars <= 0 || !Number.isSafeInteger(endTick) || !events.length) {
      throw new Error(`Pattern ${type} không có độ dài hoặc sự kiện hợp lệ.`);
    }
    for (const event of events) validateEvent(event, tracks.get(event.trackId), endTick);
  }
  return { barTicks, beatTicks, tracks };
}
