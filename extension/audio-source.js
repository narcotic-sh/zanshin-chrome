// In-order byte streams of YouTube's original audio, fetched from the CDN.
//
// Each stream is pull-driven: it fetches only a few chunks ahead of what the
// diarizer has consumed, so downloading, decoding and inference overlap while
// memory stays bounded no matter how long the video is.

const RANGE_CHUNK_BYTES = 2 * 1024 * 1024;
const RANGE_PARALLELISM = 4;
const HLS_PARALLELISM = 6;

export function isMediaUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.endsWith('.googlevideo.com');
  } catch {
    return false;
  }
}

class RetryableRangeError extends Error {}

async function fetchRange(url, start, end, total, signal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const response = await fetch(url, {
        headers: { Range: 'bytes=' + start + '-' + end }, credentials: 'omit',
        signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      });
      if (response.status !== 206) {
        response.body?.cancel().catch(() => {});
        const message = 'Media range HTTP ' + response.status;
        if (response.status === 408 || response.status >= 500) throw new RetryableRangeError(message);
        throw Error(message);
      }
      const actual = response.headers.get('Content-Range');
      if (actual && actual !== 'bytes ' + start + '-' + end + '/' + total) {
        throw Error('The server returned a different byte range.');
      }
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== end - start + 1) throw new RetryableRangeError('Incomplete audio range.');
      return bytes;
    } catch (error) {
      signal.throwIfAborted();
      const transient = error instanceof RetryableRangeError || error instanceof TypeError || error.name === 'TimeoutError';
      if (!transient || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 200 * 2 ** attempt));
    }
  }
}

/**
 * Emit `count` items in order while keeping up to `parallelism` fetches in
 * flight ahead of the consumer.
 */
function orderedStream(count, parallelism, fetchItem, signal) {
  const cancel = new AbortController();
  const combined = AbortSignal.any([signal, cancel.signal]);
  const inflight = new Map();
  let next = 0;
  let emitted = 0;
  const launch = () => {
    while (next < count && next < emitted + parallelism) {
      const index = next++;
      const pending = fetchItem(index, combined);
      pending.catch(() => {});
      inflight.set(index, pending);
    }
  };
  return new ReadableStream({
    async pull(controller) {
      launch();
      if (emitted >= count) {
        controller.close();
        return;
      }
      const bytes = await inflight.get(emitted);
      inflight.delete(emitted);
      emitted++;
      launch();
      controller.enqueue(bytes);
    },
    cancel(reason) {
      cancel.abort(reason);
    },
  }, { highWaterMark: 0 });
}

/** A direct adaptive-format URL, read as consecutive 2 MiB ranges. */
export function rangeAudioStream(track, signal, onBytes) {
  const total = Number(track.contentLength);
  if (!Number.isSafeInteger(total) || total <= 0) throw Error('Missing audio content length.');
  if (!isMediaUrl(track.url)) throw Error('Unexpected media host.');
  let received = 0;
  return orderedStream(Math.ceil(total / RANGE_CHUNK_BYTES), RANGE_PARALLELISM, async (index, signal) => {
    const start = index * RANGE_CHUNK_BYTES;
    const end = Math.min(start + RANGE_CHUNK_BYTES, total) - 1;
    const bytes = new Uint8Array(await fetchRange(track.url, start, end, total, signal));
    received += bytes.byteLength;
    onBytes(received, total);
    return bytes;
  }, signal);
}

const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

// HLS packed AAC segments start with timed ID3 metadata. Keep the original
// ADTS frames, checking every frame boundary before accepting the segment.
function packedAacFrames(data, expectedSeconds) {
  let pos = 0;
  if (data[0] === 73 && data[1] === 68 && data[2] === 51) {
    const tagSize = data.subarray(6, 10).reduce((n, b) => n * 128 + (b & 127), 0);
    pos = 10 + tagSize + (data[3] === 4 && (data[5] & 16) ? 10 : 0);
  }
  const frames = data.subarray(pos);
  let duration = 0;
  while (pos < data.length) {
    if (pos + 7 > data.length || data[pos] !== 255 || (data[pos + 1] & 0xf6) !== 0xf0) {
      throw Error('Expected packed AAC audio');
    }
    const size = ((data[pos + 3] & 3) << 11) | (data[pos + 4] << 3) | (data[pos + 5] >> 5);
    if (size < 7 || pos + size > data.length) throw Error('Truncated AAC frame');
    const rate = AAC_RATES[(data[pos + 2] >> 2) & 15];
    if (!rate) throw Error('Unsupported AAC sample rate');
    duration += 1024 * ((data[pos + 6] & 3) + 1) / rate;
    pos += size;
  }
  if (!frames.length || Math.abs(duration - expectedSeconds) > 0.08) throw Error('Incomplete AAC segment');
  return frames;
}

async function getHls(url, base, signal) {
  const src = new URL(url, base);
  if (!isMediaUrl(src.href)) throw Error('Unexpected HLS host');
  const r = await fetch(src, { credentials: 'omit', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
  if (!r.ok) throw Error('HLS ' + (src.hostname.startsWith('manifest.') ? 'manifest' : 'media') + ' HTTP ' + r.status);
  return r;
}

/**
 * The original-language packed-audio HLS rendition as one continuous ADTS
 * stream. The playlist and timeline are validated before any media is read.
 */
export async function hlsAudioStream(hls, expectedSeconds, signal, onSegments) {
  const master = await getHls(hls.manifestUrl, undefined, signal);
  const masterLines = (await master.text()).trim().split(/\r?\n/);
  if (masterLines[0] !== '#EXTM3U') throw Error('Invalid HLS master playlist');
  const renditions = masterLines.filter(line => line.startsWith('#EXT-X-MEDIA:')).map(line => {
    const attributes = [...line.slice(13).matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]+)/g)];
    return Object.fromEntries(attributes.map(([, k, v]) => [k, v.replace(/^"|"$/g, '')]));
  }).filter(r => r.TYPE === 'AUDIO' && r.URI && !r.CHARACTERISTICS);
  const rend = renditions.find(r => /\boriginal\b/i.test(r.NAME)) ||
    renditions.find(r => hls.language && r.LANGUAGE?.toLowerCase() === hls.language && r.DEFAULT === 'YES') ||
    renditions.findLast(r => hls.singleLanguage && r.DEFAULT === 'YES' &&
      renditions.filter(x => x['GROUP-ID'] === r['GROUP-ID']).length === 1);
  if (!rend) throw Error('No identifiable original HLS audio rendition');
  const playlist = await getHls(rend.URI, master.url, signal);
  const lines = (await playlist.text()).trim().split(/\r?\n/);
  if (lines[0] !== '#EXTM3U' || !lines.includes('#EXT-X-ENDLIST') ||
      lines.some(l => /^#EXT-X-(?:KEY|DISCONTINUITY|MAP|BYTERANGE|GAP|SKIP)\b/.test(l))) {
    throw Error('Expected a complete, clear packed-audio playlist');
  }
  const segments = lines.filter(l => l && !l.startsWith('#'));
  const times = lines.filter(l => l.startsWith('#EXTINF:')).map(l => Number(l.slice(8).split(',')[0]));
  const seconds = times.reduce((sum, n) => sum + n, 0);
  if (!segments.length || times.length !== segments.length || !times.every(t => t > 0) ||
      !Number.isFinite(expectedSeconds) || Math.abs(seconds - expectedSeconds) > 2) {
    throw Error('Incomplete HLS audio timeline');
  }
  let finished = 0;
  return orderedStream(segments.length, HLS_PARALLELISM, async (index, signal) => {
    const r = await getHls(segments[index], playlist.url, signal);
    const frames = packedAacFrames(new Uint8Array(await r.arrayBuffer()), times[index]);
    onSegments(++finished, segments.length);
    return frames;
  }, signal);
}
