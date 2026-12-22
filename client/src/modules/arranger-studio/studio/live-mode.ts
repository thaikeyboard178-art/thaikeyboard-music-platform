// Simple is an interface mode, never a substitute for server authorization.
const liveMenu = new Set([
  "new", "open", "save", "saveas", "loadstyle", "rename", "resetkey",
  "simple", "studio", "mixer", "light", "dark", "guide",
]);
export const showMenuAction = (simple: boolean, id: string) => !simple || liveMenu.has(id);

export const maxProjectBytes = 200_000_000;
export const maxPcmBytes = 96 * 1024 * 1024;
export function checkProjectSize(size: number) {
  if (size > maxProjectBytes) throw new Error("project-size");
}
export function checkPcmSize(assets: Record<string, unknown>) {
  let bytes = 0;
  for (const asset of Object.values(assets)) {
    if (asset && typeof asset === "object" && "pcm16" in asset && typeof asset.pcm16 === "string") {
      const s = asset.pcm16;
      bytes += Math.floor(s.length * 3 / 4) - (s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0);
      if (bytes > maxPcmBytes) throw new Error("pcm-size");
    }
  }
}
