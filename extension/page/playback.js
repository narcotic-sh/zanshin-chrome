// What the speakers panel does to playback, as plain arithmetic: who spoke for
// how long, where playback jumps to when speakers are unchecked or silences
// are skipped, and the alternative colour sets. Times are in seconds; segments
// are ordered by start, as the diarizer returns them.

/** Automatic skips shorter than this are not worth the jump. */
export const MIN_SKIP_SECONDS = 0.5;

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** [{ speaker, seconds, share }], longest first. Share is of the whole recording. */
export function speakerStats(segments, duration) {
  const totals = new Map();
  for (const { start, end, speaker } of segments) {
    totals.set(speaker, (totals.get(speaker) ?? 0) + Math.max(0, end - start));
  }
  return [...totals]
    .map(([speaker, seconds]) => ({ speaker, seconds, share: duration > 0 ? seconds / duration : 0 }))
    .sort((a, b) => b.seconds - a.seconds);
}

/** "Speaker 2" for SPEAKER_02; any other label is shown as it is. */
export function speakerName(speaker) {
  const match = /^SPEAKER_(\d+)$/.exec(speaker);
  return match ? `Speaker ${Number(match[1])}` : String(speaker);
}

/** Index of the segment under `time`, or -1 in a silence. */
export function segmentIndexAt(segments, time) {
  let low = 0;
  let high = segments.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const segment = segments[middle];
    if (time < segment.start) high = middle - 1;
    else if (time >= segment.end) low = middle + 1;
    else return middle;
  }
  return -1;
}

/**
 * Where playback at `time` should jump to, or `time` itself when it should
 * simply carry on.
 *
 *   hidden        Set of unchecked speakers
 *   autoSkip      whether unchecked speakers are skipped
 *   skipSilences  whether stretches where nobody speaks are skipped
 *   minimum       a jump no longer than this is not made: MIN_SKIP_SECONDS while
 *                 playing, 0 for where a seek should land
 *
 * A skip runs to the start of the next segment worth hearing, across any
 * unchecked speakers in between and the pauses that separate them.
 */
export function skipTarget(segments, time, { duration, hidden, autoSkip, skipSilences, minimum = MIN_SKIP_SECONDS }) {
  const unheard = segment => autoSkip && hidden.has(segment.speaker);
  const index = segmentIndexAt(segments, time);
  const current = index >= 0 ? segments[index] : null;
  if (current ? !unheard(current) : !skipSilences) return time;

  // The first segment that starts after now.
  let next = index >= 0 ? index + 1 : firstStartingAfter(segments, time);
  while (next < segments.length && segments[next].start <= time) next += 1;
  while (next < segments.length && unheard(segments[next])) next += 1;

  let target;
  if (next < segments.length) target = segments[next].start;
  else if (skipSilences) target = duration;
  else target = current ? current.end : time;

  return target - time > minimum ? target : time;
}

function firstStartingAfter(segments, time) {
  let low = 0;
  let high = segments.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (segments[middle].start > time) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** Seconds of the recording that the current choices skip. */
export function skippedSeconds(segments, { duration, hidden, autoSkip, skipSilences }) {
  let heard = 0;
  let unheard = 0;
  for (const { start, end, speaker } of segments) {
    const length = Math.max(0, end - start);
    if (autoSkip && hidden.has(speaker)) unheard += length;
    else heard += length;
  }
  return skipSilences ? Math.max(0, duration - heard) : unheard;
}

/** Going back from further than this into a segment goes to its start; from nearer, to the segment before. */
export const RESTART_SECONDS = 5;

/**
 * Where "next speaker" goes from `time`: the start of the next segment that is
 * heard (`unheard(segment)` says which are not), or null when there is none.
 */
export function nextTurn(segments, time, unheard = () => false) {
  const index = segmentIndexAt(segments, time);
  for (let next = index >= 0 ? index + 1 : firstStartingAfter(segments, time); next < segments.length; next += 1) {
    if (segments[next].start > time && !unheard(segments[next])) return segments[next].start;
  }
  return null;
}

/**
 * Where "previous speaker" goes from `time`: the start of the segment being
 * heard if that is more than a few seconds back, else of the last heard
 * segment before it, else the start of the recording.
 */
export function previousTurn(segments, time, unheard = () => false) {
  const index = segmentIndexAt(segments, time);
  if (index >= 0 && time - segments[index].start > RESTART_SECONDS) return segments[index].start;
  for (let before = (index >= 0 ? index : firstStartingAfter(segments, time)) - 1; before >= 0; before -= 1) {
    if (segments[before].end <= time && !unheard(segments[before])) return segments[before].start;
  }
  return 0;
}

/**
 * The start of this speaker's next segment after `time`, wrapping round to
 * their first; null if they never speak.
 */
export function nextSegmentStart(segments, speaker, time) {
  let first = null;
  for (const segment of segments) {
    if (segment.speaker !== speaker) continue;
    if (segment.start > time) return segment.start;
    first ??= segment.start;
  }
  return first;
}

/*
 * =========================================================
 *   Colour sets
 * =========================================================
 */

// senko's ladder: one colour per rank, built so that neighbouring ranks differ
// in lightness and hue. A colour set is that ladder shifted by a few places,
// which keeps neighbours as far apart as they were. These lists are a copy of
// the ones in senko.wgsl's src/colors.ts and have to be changed with them.
const LADDER = [
  '#06003a', '#017623', '#f2bd3d', '#a84482', '#00caee', '#572582',
  '#78a93a', '#642500', '#cf7ed4', '#004045', '#0099cc', '#875600',
];
// The green of the second of two speakers who have a recording to themselves: the second rank's place.
const BRIGHT_GREEN = '#11b63e';
const EXTRA = [
  '#d26c28', '#0055a3', '#005800', '#f9ef6e', '#616ed0', '#ff896b', '#7f7e00',
  '#932037', '#500056', '#50da9b', '#009182', '#003b00', '#003f7b', '#556900',
  '#00b8a8', '#002553', '#724aab', '#b55faf', '#cf9b00', '#51a8fd',
];
// The order in which shifts are offered: each differs clearly from the last.
const SHIFTS = [0, 5, 2, 7, 10, 3, 8, 1, 6, 11, 4, 9];

export const COLOR_SET_COUNT = SHIFTS.length;

/** The list a colour is on and its place there, or null for a colour this file does not know. */
function placeOf(color) {
  const key = String(color).toLowerCase();
  if (key === BRIGHT_GREEN) return [LADDER, 1];
  for (const list of [LADDER, EXTRA]) {
    const at = list.indexOf(key);
    if (at >= 0) return [list, at];
  }
  return null;
}

/** The diarizer's colours for set 0; the same colours shifted along the ladder otherwise. */
export function colorsForSet(colors, set) {
  const shift = SHIFTS[((set % SHIFTS.length) + SHIFTS.length) % SHIFTS.length];
  if (!shift) return colors;
  const entries = Object.entries(colors);
  const places = entries.map(([, color]) => placeOf(color));
  // A recording with a colour this file does not know (one made with older colours) has its own
  // colours passed round, all of them, so that no two speakers end up with the same one.
  if (places.includes(null)) {
    return Object.fromEntries(entries.map(([speaker], position) =>
      [speaker, entries[(position + shift) % entries.length][1]]));
  }
  return Object.fromEntries(entries.map(([speaker], position) => {
    const [list, at] = places[position];
    return [speaker, list[(at + shift) % list.length]];
  }));
}

/** 5:07, or 1:05:07 from an hour up; "12 s" style is left to callers. */
export function formatDuration(seconds) {
  const whole = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const pad = value => String(value).padStart(2, '0');
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return hours ? `${hours}:${pad(minutes)}:${pad(whole % 60)}` : `${minutes}:${pad(whole % 60)}`;
}
