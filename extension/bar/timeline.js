// Lookups and formatting for the recording a segments bar shows. Times are in
// seconds; a segment is { start, end, speaker }, a chapter { title, start, end }.

/**
 * Segments ordered by start, with the segment under a given time found in
 * O(log n). When segments overlap, the earliest-starting one wins.
 */
export function indexSegments(segments) {
  const ordered = [...segments].sort((a, b) => a.start - b.start);
  // reach[i] is the latest end among the first i + 1 segments. It only grows,
  // so the first segment that reaches past a time can be found by bisection.
  const reach = new Float64Array(ordered.length);
  let latest = -Infinity;
  ordered.forEach((segment, index) => {
    latest = Math.max(latest, segment.end);
    reach[index] = latest;
  });

  return {
    segments: ordered,
    at(time) {
      let low = 0;
      let high = ordered.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (reach[middle] > time) high = middle;
        else low = middle + 1;
      }
      const segment = ordered[low];
      return segment && segment.start <= time ? segment : null;
    },
  };
}

/**
 * Chapters ordered by start, each with an end: its own, or the next chapter's
 * start, or the end of the recording.
 */
export function normalizeChapters(chapters, duration) {
  const ordered = (chapters ?? [])
    .filter(chapter => Number.isFinite(chapter?.start))
    .sort((a, b) => a.start - b.start);
  return ordered.map((chapter, index) => ({
    title: String(chapter.title ?? ''),
    start: chapter.start,
    end: Number.isFinite(chapter.end) ? chapter.end : ordered[index + 1]?.start ?? duration,
  }));
}

export function chapterAt(chapters, time) {
  return chapters.find(chapter => time >= chapter.start && time < chapter.end) ?? null;
}

/**
 * The segments of each stretch between `cuts` (ascending times), cut to that
 * stretch: one list per stretch, cuts.length + 1 in all.
 */
export function splitAt(segments, cuts) {
  const stretches = Array.from({ length: cuts.length + 1 }, () => []);
  for (const segment of segments) {
    let stretch = 0;
    while (stretch < cuts.length && cuts[stretch] <= segment.start) stretch += 1;
    for (; stretch <= cuts.length; stretch += 1) {
      const from = stretch > 0 ? cuts[stretch - 1] : -Infinity;
      if (from >= segment.end) break;
      const start = Math.max(segment.start, from);
      const end = Math.min(segment.end, stretch < cuts.length ? cuts[stretch] : Infinity);
      if (end > start) stretches[stretch].push({ ...segment, start, end });
    }
  }
  return stretches;
}

/**
 * One SVG path per speaker, in seconds along x and 0 to 1 along y: every
 * segment of that speaker as a rectangle. Speakers keep the order in which
 * they first appear.
 */
export function speakerPaths(segments) {
  const parts = new Map();
  for (const { start, end, speaker } of segments) {
    if (!(end > start)) continue;
    const x0 = round(start);
    const x1 = round(end);
    let list = parts.get(speaker);
    if (!list) parts.set(speaker, (list = []));
    list.push(`M${x0} 0H${x1}V1H${x0}Z`);
  }
  return new Map([...parts].map(([speaker, list]) => [speaker, list.join('')]));
}

/** Milliseconds are finer than any pixel at the deepest zoom. */
const round = seconds => Math.round(seconds * 1000) / 1000;

/** 05:07, or 01:05:07 from an hour up. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '00:00';
  const whole = Math.max(0, Math.floor(seconds));
  const pad = value => String(value).padStart(2, '0');
  const hours = Math.floor(whole / 3600);
  const rest = `${pad(Math.floor((whole % 3600) / 60))}:${pad(whole % 60)}`;
  return hours > 0 ? `${pad(hours)}:${rest}` : rest;
}
