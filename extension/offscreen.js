// Diarization service. Content scripts connect a port per request; this page
// streams the requested audio from YouTube's CDN straight into senko.wgsl,
// which decodes and diarizes it incrementally on the GPU.

import { checkSupport, createDiarizer } from './vendor/senko.wgsl/index.js';
import { hlsAudioStream, rangeAudioStream } from './audio-source.js';

const PORT_NAME = 'zanshin:diarize';
const DURATION_TOLERANCE_SECONDS = 2;

let diarizerPromise;
const initListeners = new Set();
let queue = Promise.resolve();

function getDiarizer() {
  diarizerPromise ??= (async () => {
    const support = await checkSupport();
    if (!support.supported) throw new UnsupportedError(support.errors.join(' '));
    // If the install-time prefetch is still running, wait for it rather than
    // downloading the same files twice.
    const notify = message => { for (const listener of initListeners) listener(message); };
    const onPrefetch = message => {
      if (message?.type === 'zanshin:prefetch-progress') {
        notify(`Downloading ${(message.loadedBytes / 1e6).toFixed(1)}/${(message.totalBytes / 1e6).toFixed(1)} MB`);
      }
    };
    chrome.runtime.onMessage.addListener(onPrefetch);
    try {
      // Never let a stalled prefetch block diarization; the model loader
      // fetches whatever is still missing.
      await Promise.race([
        chrome.runtime.sendMessage({ type: 'zanshin:await-prefetch' }),
        new Promise(resolve => setTimeout(resolve, 60000)),
      ]);
    } catch {
      // A restarted service worker has no prefetch in flight.
    } finally {
      chrome.runtime.onMessage.removeListener(onPrefetch);
    }
    // unlimitedStorage already exempts the cache from eviction; this is the
    // additional guard Chrome's storage guidance suggests.
    navigator.storage.persist?.().catch(() => {});
    return createDiarizer({
      onProgress: ({ message }) => { for (const listener of initListeners) listener(message); },
    });
  })();
  diarizerPromise.catch(() => { diarizerPromise = undefined; });
  return diarizerPromise;
}

class UnsupportedError extends Error {}

// One recording at a time per diarizer; later requests wait their turn.
function exclusive(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== PORT_NAME) return;
  const controller = new AbortController();
  port.onDisconnect.addListener(() => controller.abort(new DOMException('Cancelled', 'AbortError')));
  const post = message => { if (!controller.signal.aborted) port.postMessage(message); };
  port.onMessage.addListener(job => {
    handle(job, controller.signal, post).then(
      result => post({ type: 'result', result }),
      error => {
        if (!controller.signal.aborted) post({ type: 'error', errors: errorList(error), fatal: error instanceof UnsupportedError });
      },
    );
  });
});

// A status is a line of text for people plus what the progress ring needs:
// the phase, and how far through it the work is when that is known.
async function handle(job, signal, post) {
  const status = (message, phase = 'prepare', fraction = null) => post({ type: 'status', message, phase, fraction });
  status('Waiting for the diarizer…');
  return exclusive(async () => {
    signal.throwIfAborted();
    const listener = message => status('Loading diarization models · ' + message, 'models');
    initListeners.add(listener);
    let diarizer;
    try {
      diarizer = await getDiarizer();
    } finally {
      initListeners.delete(listener);
    }
    signal.throwIfAborted();
    if (job.kind === 'tracks') return diarizeTracks(diarizer, job, signal, status);
    if (job.kind === 'hls') return diarizeHls(diarizer, job, signal, status);
    throw Error('Unknown request');
  });
}

async function diarizeTracks(diarizer, job, signal, status) {
  const errors = [];
  const seen = new Set();
  for (const track of job.tracks) {
    if (seen.has(track.url)) continue;
    seen.add(track.url);
    const ext = track.mimeType.startsWith('audio/webm') ? 'webm' : 'm4a';
    let downloaded = 0, total = 0;
    try {
      return await run(diarizer, job, signal, status, `format ${track.itag}`, track.audioTrack, `audio.${ext}`,
        s => rangeAudioStream(track, s, (received, size) => { downloaded = received; total = size; }),
        () => total ? ` · ${mb(downloaded)}/${mb(total)} MB` : '');
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof UnsupportedError) throw error;
      // A lost GPU device disposes the models; reload them for the next try.
      if (error?.code === 'NOT_INITIALIZED') diarizerPromise = undefined;
      errors.push(`${job.source} format ${track.itag}: ${error.message}`);
    }
  }
  throw new JobError(errors.length ? errors : [`${job.source}: no original audio track`]);
}

async function diarizeHls(diarizer, job, signal, status) {
  let finished = 0, count = 0;
  try {
    status('Reading audio playlist · ' + job.source, 'audio');
    return await run(diarizer, job, signal, status, 'HLS', job.hls.audioTrack, 'audio.aac',
      s => hlsAudioStream(job.hls, job.lengthSeconds, s, (done, total) => { finished = done; count = total; }),
      () => count ? ` · ${finished}/${count} segments` : '');
  } catch (error) {
    signal.throwIfAborted();
    throw new JobError([`${job.source} HLS: ${error.message}`]);
  }
}

async function run(diarizer, job, signal, status, label, audioTrack, sourceName, openStream, transfer) {
  const attempt = new AbortController();
  const attemptSignal = AbortSignal.any([signal, attempt.signal]);
  const source = `${job.source} ${label}`;
  const started = performance.now();
  try {
    const stream = await openStream(attemptSignal);
    let stage = 'Decoding', phase = 'audio';
    let processed = 0, totalSeconds = job.lengthSeconds;
    const report = () => status(
      `${stage} · ${source}${stage === 'Diarizing' ? ` · ${clock(processed)} / ${clock(totalSeconds)}` : ''}${stage === 'Diarizing' ? transfer() : ''}`,
      phase, phase === 'diarize' && totalSeconds > 0 ? Math.min(1, processed / totalSeconds) : null);
    report();
    const result = await diarizer.diarize(stream, {
      signal: attemptSignal,
      sourceName,
      onProgress: progress => {
        if (progress.status === 'progress') {
          stage = 'Diarizing'; phase = 'diarize';
          processed = progress.processedSeconds;
          totalSeconds = progress.totalSeconds ?? job.lengthSeconds;
        } else if (progress.status === 'started' && progress.stage === 'clustering') {
          stage = 'Clustering speakers'; phase = 'cluster';
        } else if (progress.status === 'started' && progress.stage === 'postprocess') {
          stage = 'Finishing'; phase = 'finish';
        } else {
          return;
        }
        report();
      },
    });
    if (Math.abs(result.audioDurationSeconds - job.lengthSeconds) > DURATION_TOLERANCE_SECONDS) {
      throw Error(`Audio duration ${result.audioDurationSeconds.toFixed(1)} s does not match the video (${job.lengthSeconds} s).`);
    }
    return {
      videoId: job.videoId,
      source,
      audioTrack: audioTrack?.displayName || null,
      durationSeconds: result.audioDurationSeconds,
      speakerCount: result.speakerCount,
      processingMs: Math.round(result.processingTimeMs),
      elapsedMs: Math.round(performance.now() - started),
      segments: result.segments,
      speakerColors: result.speakerColors,
    };
  } finally {
    attempt.abort();
  }
}

class JobError extends Error {
  constructor(errors) {
    super(errors.join(' / '));
    this.errors = errors;
  }
}

function errorList(error) {
  if (error instanceof JobError) return error.errors;
  return [error?.message || String(error)];
}

function mb(bytes) {
  return (bytes / 1e6).toFixed(1);
}

function clock(seconds) {
  if (!Number.isFinite(seconds)) return '?';
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
}
