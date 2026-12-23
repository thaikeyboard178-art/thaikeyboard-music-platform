import type { StudioProject } from "./project";

type Pin = StudioProject["style"];

/** Only a pruned Personal revision may be advanced. A deleted Style has no current pin. */
export function recoverPin(pin: Pin, error: string | undefined, current?: Pin) {
  return error === "not-found" && pin.styleId.startsWith("my_") &&
    current?.styleId === pin.styleId && current.revision > pin.revision ? current : undefined;
}
