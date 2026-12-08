type Resume = {
  mode: string;
  level: string | null;
  configuration: Record<string, unknown>;
};
let pending: { module: string; setup: Resume } | null = null;
export function setResume(module: string, setup: Resume) {
  pending = { module, setup };
}
export function takeResume(module: string) {
  if (module !== pending?.module) return null;
  const setup = pending.setup;
  pending = null;
  return setup;
}
