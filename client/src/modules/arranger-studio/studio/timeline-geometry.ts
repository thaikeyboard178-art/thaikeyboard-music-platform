/**
 * Timeline geometry. The width of the track-name column has ONE source of truth: the CSS custom
 * property `--as-head-w` (studio.css, with its narrow-screen override). Script never keeps its own
 * copy; it reads the rendered column (`measureHead`) when it needs a number.
 */

/** Pixels from the left edge of the lane area for a tick. */
export const tickToPx = (tick: number, barTicks: number, pxPerBar: number): number => tick / barTicks * pxPerBar;

/** Tick for a pixel offset inside the lane area (never negative). */
export const pxToTick = (px: number, barTicks: number, pxPerBar: number): number => Math.max(0, px / pxPerBar * barTicks);

/** Pixels from the left edge of the scrolled content for a tick: the name column plus the lane offset. */
export const contentX = (head: number, tick: number, barTicks: number, pxPerBar: number): number => head + tickToPx(tick, barTicks, pxPerBar);

/** Width of the track-name column as rendered now (CSS pixels), or `fallback` when no column is drawn. */
export function measureHead(scroller: Element | null | undefined, fallback = 0): number {
  const head = scroller?.querySelector<HTMLElement>(".as-ta-head");
  return head ? head.getBoundingClientRect().width || head.offsetWidth || fallback : fallback;
}

/** Scroll offset that keeps the playhead visible, or undefined when it already is. */
export function followScroll(box: { scrollLeft: number; clientWidth: number }, head: number, x: number): number | undefined {
  const left = box.scrollLeft + head;
  const right = box.scrollLeft + box.clientWidth - 24;
  return x > right || x < left ? Math.max(0, x - head - 80) : undefined;
}
