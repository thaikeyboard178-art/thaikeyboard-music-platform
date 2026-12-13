/** MT-05V2.R16D · Display names for drum and percussion sounds. A drum row shows the sound's name, never a piano pitch. */
import { canonicalHit } from "../drum-key-map";

const names: Readonly<Record<string, string>> = {
  kick: "Kick", snare: "Snare", "side-stick": "Side-stick", "hand-clap": "Vỗ tay (clap)", "hi-hat-closed": "Hi-hat đóng", "hi-hat-pedal": "Hi-hat chân",
  "hi-hat-open": "Hi-hat mở", "low-tom": "Tom thấp", "mid-tom": "Tom giữa", "high-tom": "Tom cao", ride: "Ride", "ride-bell": "Ride bell", crash: "Crash", china: "China",
  splash: "Splash", tambourine: "Tambourine", shaker: "Shaker", cabasa: "Cabasa", maracas: "Maracas", cowbell: "Cowbell", claves: "Claves", "high-bongo": "Bongo cao", "low-bongo": "Bongo thấp",
  "muted-high-conga": "Conga bịt", "high-conga": "Conga cao", "low-conga": "Conga thấp", "high-agogo": "Agogo cao", "low-agogo": "Agogo thấp", "short-guiro": "Guiro ngắn", "long-guiro": "Guiro dài",
  "mute-triangle": "Triangle bịt", "open-triangle": "Triangle mở", vibraslap: "Vibraslap", "bell-tree": "Bell tree", "jingle-bell": "Jingle bell", "high-woodblock": "Woodblock cao", "low-woodblock": "Woodblock thấp",
  "scratch-a": "Scratch A", "scratch-b": "Scratch B", vinyl: "Vinyl", castanets: "Castanets", "high-timbale": "Timbale cao", "low-timbale": "Timbale thấp",
};

/** Conventional kit order, top (high pitched / cymbals) to bottom (kick), the way a drum editor lists lanes. */
const order = ["crash", "china", "splash", "ride-bell", "ride", "hi-hat-open", "hi-hat-pedal", "hi-hat-closed", "high-tom", "mid-tom", "low-tom", "snare", "side-stick", "hand-clap", "kick",
  "cowbell", "tambourine", "shaker", "cabasa", "maracas", "claves"];

export const drumName = (hit: string): string => {
  const canonical = canonicalHit(hit);
  return names[canonical] ?? names[hit] ?? hit.replace(/-/g, " ").replace(/^./, letter => letter.toUpperCase());
};

/** Sorts lane ids into editor order; unknown sounds follow alphabetically. */
export function sortDrumLanes(lanes: readonly string[]): string[] {
  const rank = (lane: string) => { const index = order.indexOf(canonicalHit(lane)); return index < 0 ? order.length : index; };
  return [...lanes].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const pitchName = (midi: number) => `${noteNames[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
export const isBlackKey = (midi: number) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
