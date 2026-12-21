// R20N (owner 19–21/12): the Arranger Track name column no longer says "Total: N bars", so the song length is read from the ruler, which has one cell per bar.
export const songBars = page => page.locator('[data-testid="ruler"] .as-ruler-bar').count();
export const waitSongBars = (page, bars, timeout = 10000) =>
  page.waitForFunction(n => document.querySelectorAll('[data-testid="ruler"] .as-ruler-bar').length === n, bars, { timeout });
