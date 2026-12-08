// What the extension keeps about a video in chrome.storage.local.
//
//   video:<id>   the diarization, written once when it finishes
//   state:<id>   what the user did with it (unchecked speakers, speeds, ...)
//   prefs        choices that are not about one video
//
// A diarization is stored compactly: a three-hour recording has a few thousand
// segments, and as { start, end, speaker } objects they would take five times
// the space. Times are kept to the millisecond.

export const RECORD_VERSION = 1;

export const videoKey = id => `video:${id}`;
export const stateKey = id => `state:${id}`;
export const PREFS_KEY = 'prefs';

/** YouTube video IDs, and nothing that could name another key. */
export const isVideoId = id => typeof id === 'string' && /^[\w-]{6,20}$/.test(id);

const round = seconds => Math.round(seconds * 1000) / 1000;

/** A finished diarization (as the offscreen page reports it) → what is stored. */
export function encodeRecord(result, savedAt = Date.now()) {
  const speakers = [];
  const indexOf = new Map();
  const flat = [];
  for (const { start, end, speaker } of result.segments) {
    let index = indexOf.get(speaker);
    if (index === undefined) {
      index = speakers.push(speaker) - 1;
      indexOf.set(speaker, index);
    }
    flat.push(round(start), round(end), index);
  }
  return {
    v: RECORD_VERSION,
    id: result.videoId,
    savedAt,
    duration: result.durationSeconds,
    source: result.source ?? null,
    audioTrack: result.audioTrack ?? null,
    speakers,
    colors: speakers.map(speaker => result.speakerColors?.[speaker] ?? null),
    segments: flat,
  };
}

/** What is stored → the shape a fresh result has, or null if it cannot be read. */
export function decodeRecord(record) {
  if (!record || record.v !== RECORD_VERSION || !Array.isArray(record.segments) ||
      !Array.isArray(record.speakers) || !(record.duration > 0)) return null;
  const flat = record.segments;
  const segments = [];
  for (let i = 0; i + 2 < flat.length; i += 3) {
    const speaker = record.speakers[flat[i + 2]];
    if (speaker === undefined) return null;
    segments.push({ start: flat[i], end: flat[i + 1], speaker });
  }
  const speakerColors = {};
  record.speakers.forEach((speaker, index) => {
    if (record.colors?.[index]) speakerColors[speaker] = record.colors[index];
  });
  return {
    videoId: record.id,
    savedAt: record.savedAt ?? null,
    source: record.source ?? null,
    audioTrack: record.audioTrack ?? null,
    durationSeconds: record.duration,
    speakerCount: record.speakers.length,
    segments,
    speakerColors,
  };
}

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * The per-video choices, reduced to what is known and well-formed. The page
 * world sends these, and the page is not the extension: nothing else is stored.
 */
export function cleanState(state) {
  const text = value => typeof value === 'string' && value.length <= 64;
  const speeds = {};
  for (const [speaker, speed] of Object.entries(state?.speeds ?? {}).slice(0, 256)) {
    if (text(speaker) && SPEEDS.includes(speed) && speed !== 1) speeds[speaker] = speed;
  }
  return {
    hidden: Array.isArray(state?.hidden) ? state.hidden.filter(text).slice(0, 256) : [],
    speeds,
    speedsOn: state?.speedsOn === true,
    skipSilences: state?.skipSilences === true,
    // null until the user first unchecks a speaker: then the default applies.
    autoSkip: typeof state?.autoSkip === 'boolean' ? state.autoSkip : null,
    colorSet: Number.isInteger(state?.colorSet) && state.colorSet >= 0 && state.colorSet < 64 ? state.colorSet : 0,
    // The part of the recording the segments bar was left showing, as fractions; null for all of it.
    zoom: cleanZoom(state?.zoom),
  };
}

function cleanZoom(zoom) {
  const start = zoom?.start;
  const end = zoom?.end;
  const within = Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= 1 && start < end;
  return within && end - start < 1 ? { start, end } : null;
}

export function cleanPrefs(prefs) {
  return {
    // The segments bar: the player's own thin bar, or the brushed-metal rail.
    look: prefs?.look === 'metal' ? 'metal' : 'youtube',
  };
}
