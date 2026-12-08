// What the extension needs to know about YouTube's watch page and player:
// where its controls are, how to seek it, and the chapters and preview
// pictures it already has for the video.

export const moviePlayer = () => document.querySelector('#movie_player');

/** The ID of the video a watch page shows, or null anywhere else. */
export function watchedVideoId() {
  if (location.pathname !== '/watch') return null;
  return new URL(location.href).searchParams.get('v');
}

export const adShowing = () => moviePlayer()?.classList.contains('ad-showing') ?? false;

/** The video element while it plays the video itself: during an ad the clock belongs to the ad. */
export function contentVideo() {
  const player = moviePlayer();
  return player && !player.classList.contains('ad-showing') ? player.querySelector('video') : null;
}

export function seekTo(time) {
  const player = moviePlayer();
  const video = contentVideo();
  if (!player || !video) return false;
  if (typeof player.seekTo === 'function') player.seekTo(time, true);
  else video.currentTime = time;
  return true;
}

/** Where the extension puts its parts. Any of these may be missing while the page builds. */
export function mountPoints() {
  const player = moviePlayer();
  return {
    player,
    controls: player?.querySelector('.ytp-right-controls') ?? null,
    chrome: player?.querySelector('.ytp-chrome-bottom') ?? null,
    progress: player?.querySelector('.ytp-progress-bar-container') ?? null,
  };
}

/*
 * =========================================================
 *   Chapters
 * =========================================================
 */

// The chapters are in the watch page's data. YouTube hands that to this event
// on every navigation within the site.
let delivered = null;
document.addEventListener('yt-navigate-finish', event => { delivered = event.detail?.response?.response ?? null; });

/**
 * Everywhere the watch page's data may be. Each is for the video it names
 * and not always this one: for a moment after a navigation the page still
 * holds the data of the video before, and the global is the first page's.
 */
const pageData = () => [
  delivered,
  moviePlayer()?.getWatchNextResponse?.(),
  document.querySelector('ytd-watch-flexy')?.data,
  window.ytInitialData,
];

/** [{ title, start }] in seconds for this video; empty if it has no chapters. */
export function chaptersOf(videoId, duration) {
  for (const data of pageData()) {
    if (data?.currentVideoEndpoint?.watchEndpoint?.videoId !== videoId) continue;
    const listed = chaptersIn(data);
    if (listed.length > 1) return listed;
  }
  return chaptersFromProgressBar(duration);
}

function chaptersIn(data) {
  const markers = data.playerOverlays?.playerOverlayRenderer?.decoratedPlayerBarRenderer
    ?.decoratedPlayerBarRenderer?.playerBar?.multiMarkersPlayerBarRenderer?.markersMap;
  if (!Array.isArray(markers)) return [];
  const pick = key => markers.find(marker => marker?.key === key && marker.value?.chapters?.length)?.value.chapters;
  const chapters = pick('DESCRIPTION_CHAPTERS') ?? pick('AUTO_CHAPTERS') ??
    markers.find(marker => marker?.value?.chapters?.length)?.value.chapters;
  return (chapters ?? []).map(({ chapterRenderer: chapter }) => ({
    title: chapter?.title?.simpleText ?? chapter?.title?.runs?.map(run => run.text).join('') ?? '',
    start: Number(chapter?.timeRangeStartMillis) / 1000,
  })).filter(chapter => Number.isFinite(chapter.start));
}

/** Without the page's data, the player's own bar still shows where chapters start, if not their titles. */
function chaptersFromProgressBar(duration) {
  const parts = [...(moviePlayer()?.querySelectorAll('.ytp-chapters-container > .ytp-chapter-hover-container') ?? [])];
  if (parts.length < 2 || !(duration > 0)) return [];
  const container = parts[0].parentElement.getBoundingClientRect();
  if (!(container.width > 0)) return [];
  return parts.map(part => ({
    title: '',
    start: Math.max(0, (part.getBoundingClientRect().left - container.left) / container.width) * duration,
  }));
}

/*
 * =========================================================
 *   Preview pictures
 * =========================================================
 */

/**
 * YouTube's storyboards for the video in the player: time => one tile of a
 * sprite sheet, in the shape the segments bar takes, or null if there are none.
 * `wanted` is the width in CSS pixels the picture will be shown at.
 */
export function storyboardOf(videoId, duration, wanted = 240) {
  const response = moviePlayer()?.getPlayerResponse?.();
  if (response?.videoDetails?.videoId !== videoId) return null;
  const spec = response.storyboards?.playerStoryboardSpecRenderer?.spec;
  return typeof spec === 'string' ? parseStoryboard(spec, duration, wanted) : null;
}

/**
 * The spec is "base|level|level|…", each level "width#height#count#columns#rows#interval#name#signature".
 * In the base, $L is the level and $N the sheet's name, in which $M is the sheet's number.
 */
export function parseStoryboard(spec, duration, wanted = 240) {
  const [base, ...parts] = spec.split('|');
  const levels = parts.map((part, level) => {
    const [width, height, count, columns, rows, interval, name, signature] = part.split('#');
    return {
      level, name, signature, width: Number(width), height: Number(height), count: Number(count),
      columns: Number(columns), rows: Number(rows), interval: Number(interval),
    };
  }).filter(level => level.width > 0 && level.height > 0 && level.count > 0 && level.columns > 0 && level.rows > 0 &&
    level.name && level.signature);
  if (!base || !levels.length || !(duration > 0)) return null;
  // The smallest level that fills the box; failing that, the largest there is.
  const board = levels.find(level => level.width >= wanted) ?? levels.at(-1);
  // A level without an interval spreads its frames evenly over the video.
  const interval = board.interval > 0 ? board.interval / 1000 : duration / board.count;
  const perSheet = board.columns * board.rows;
  const sheetUrl = sheet => base.replace('$L', () => board.level)
    .replace('$N', () => board.name.replace('$M', () => sheet)) + '&sigh=' + board.signature;
  const requested = new Set();

  return time => {
    if (!Number.isFinite(time) || time < 0) return null;
    const frame = Math.min(board.count - 1, Math.floor(time / interval));
    const sheet = Math.floor(frame / perSheet);
    const position = frame % perSheet;
    // The last sheet holds only the frames that are left.
    const onSheet = Math.min(perSheet, board.count - sheet * perSheet);
    const url = sheetUrl(sheet);
    // Fetch the neighbouring sheet too, so that moving along the bar does not flash an empty frame.
    for (const near of [sheet, sheet + 1]) {
      if (near * perSheet < board.count && !requested.has(near)) {
        requested.add(near);
        new Image().src = sheetUrl(near);
      }
    }
    return {
      url,
      width: board.width,
      height: board.height,
      x: (position % board.columns) * board.width,
      y: Math.floor(position / board.columns) * board.height,
      sheetWidth: Math.min(onSheet, board.columns) * board.width,
      sheetHeight: Math.ceil(onSheet / board.columns) * board.height,
    };
  };
}
