// The zoom window: the part of the recording the segments bar shows, as
// fractions of the whole. { start: 0, end: 1 } is everything.

export const FULL_WINDOW = Object.freeze({ start: 0, end: 1 });

/** The bar never shows less than a twentieth of the recording. */
export const MIN_SPAN = 0.05;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const span = view => view.end - view.start;

export const isFull = view => span(view) >= 1 - 1e-9;

export const sameWindow = (a, b) =>
  Math.abs(a.start - b.start) < 1e-9 && Math.abs(a.end - b.end) < 1e-9;

/** Where a position (fraction of the recording) falls in the window: 0 at its left edge, 1 at its right. */
export const locate = (view, position) => (position - view.start) / span(view);

/** The position shown at `ratio` across the view. */
export const positionAt = (view, ratio) => view.start + ratio * span(view);

/** A window of `width` starting at `start`, moved back inside the recording if it sticks out. */
function fit(start, width) {
  const fitted = clamp(start, 0, 1 - width);
  return { start: fitted, end: fitted + width };
}

/** The same span, moved by `delta` and stopped at either end of the recording. */
export function pan(view, delta) {
  return fit(view.start + delta, span(view));
}

/** A window `width` wide in which `anchor` sits `ratio` of the way across, unless that would leave the recording. */
export function place(width, anchor, ratio) {
  const fitted = clamp(width, MIN_SPAN, 1);
  return fit(anchor - ratio * fitted, fitted);
}

/** The same span with `position` placed `lead` of the way across it. */
export function reveal(view, position, lead = 0.1) {
  const width = span(view);
  return fit(position - lead * width, width);
}
