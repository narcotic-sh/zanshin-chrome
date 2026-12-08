// Finding a video's original audio with YouTube's player API and handing it
// to the extension to diarize. Only track metadata and URLs leave the page.
import { requestDiarization } from './bridge.js';

// Keep the profiles together so player changes can be tested independently.
const visionOS = {
  clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple',
  deviceModel: 'RealityDevice17,1', osName: 'visionOS', osVersion: '26.5.23O471'
};
const iosProducer = {
  clientName: 'IOS_PRODUCER', clientVersion: '0.147.945', deviceMake: 'Apple',
  deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82',
  userAgent: 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)'
};

async function requestPlayer(profile, id, signal) {
  const client = { ...profile, hl: 'en', visitorData: window.ytcfg?.get('VISITOR_DATA') };
  const response = await fetch('/youtubei/v1/player', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context: { client }, videoId: id }), signal
  });
  if (!response.ok) throw Error('player HTTP ' + response.status);
  return response.json();
}

function originalAudioFormats(player, id) {
  if (!player) throw Error('no player response');
  if (player.playabilityStatus?.status !== 'OK') {
    throw Error(player.playabilityStatus?.reason || 'video unavailable');
  }
  if (player.videoDetails?.videoId !== id || player.videoDetails.isLive) {
    throw Error('no finite audio track for this video');
  }
  const formats = (player.streamingData?.adaptiveFormats || []).filter(f => f.mimeType?.startsWith('audio/'));
  const audio = formats.filter(f =>
    f.url && ['audio/mp4', 'audio/webm'].includes(f.mimeType.split(';')[0]) && !f.isDrc && !f.isVb &&
    Number.isSafeInteger(Number(f.contentLength)) && Number(f.contentLength) > 0);
  const multipleTracks = new Set(formats.map(f => f.audioTrack?.id)).size > 1;
  const originals = audio.filter(f => multipleTracks ?
    /\boriginal\b/i.test(f.audioTrack?.displayName || '') : true);
  originals.sort((a, b) => Number(b.mimeType.includes('opus')) - Number(a.mimeType.includes('opus'))
    || b.bitrate - a.bitrate);
  const tracks = originals.filter(track => {
    try {
      const url = new URL(track.url);
      return url.protocol === 'https:' && url.hostname.endsWith('.googlevideo.com');
    } catch { return false; }
  });
  if (!tracks.length) throw Error('No direct URL for an identifiable original audio track.');
  // Try a different encoding before lower bitrates of the same encoding.
  const byType = new Map();
  for (const track of tracks) {
    if (!byType.has(track.mimeType)) byType.set(track.mimeType, track);
  }
  return [...new Set([...byType.values(), ...tracks])].map(track => ({
    url: track.url, itag: track.itag, mimeType: track.mimeType,
    contentLength: track.contentLength, audioTrack: track.audioTrack ? { displayName: track.audioTrack.displayName } : null,
  }));
}

function hlsRequest(player) {
  const formats = (player.streamingData?.adaptiveFormats || []).filter(f => f.mimeType?.startsWith('audio/'));
  const original = formats.find(f => /\boriginal\b/i.test(f.audioTrack?.displayName || ''));
  return {
    manifestUrl: player.streamingData.hlsManifestUrl,
    language: original?.audioTrack?.id?.split('.')[0].toLowerCase() || null,
    singleLanguage: new Set(formats.map(f => f.audioTrack?.id)).size === 1,
    audioTrack: original?.audioTrack ? { displayName: original.audioTrack.displayName } : null,
  };
}

/**
 * Diarize the video with this ID. Tries each player source in turn, then HLS;
 * `onStatus` receives { message, phase, fraction }. Rejects with every
 * source's reason when none worked.
 */
export async function diarizeVideo(id, signal, onStatus) {
  const sources = [
    ['visionOS', s => requestPlayer(visionOS, id, s)],
    ['Watch page', () => document.querySelector('#movie_player')?.getPlayerResponse?.()],
    ['iOS Producer', s => requestPlayer(iosProducer, id, s)]
  ];
  const errors = [];
  const playlists = [];
  for (const [source, resolve] of sources) {
    signal.throwIfAborted();
    let player, tracks;
    try {
      onStatus({ message: 'Finding original audio · ' + source, phase: 'prepare', fraction: null });
      player = await resolve(AbortSignal.any([signal, AbortSignal.timeout(10000)]));
      if (player?.videoDetails?.videoId === id && player.playabilityStatus?.status === 'OK' &&
          !player.videoDetails.isLive && player.streamingData?.hlsManifestUrl) {
        playlists.push([source, player]);
      }
      tracks = originalAudioFormats(player, id);
    } catch (error) {
      signal.throwIfAborted();
      errors.push(source + ': ' + error.message);
      continue;
    }
    const outcome = await requestDiarization({
      kind: 'tracks', videoId: id, source, tracks,
      lengthSeconds: Number(player.videoDetails.lengthSeconds),
    }, signal, onStatus);
    if (outcome.ok) return outcome.result;
    errors.push(...outcome.errors);
    if (outcome.fatal) throw Error(errors.join(' / '));
  }
  for (const [source, player] of playlists) {
    signal.throwIfAborted();
    const outcome = await requestDiarization({
      kind: 'hls', videoId: id, source, hls: hlsRequest(player),
      lengthSeconds: Number(player.videoDetails.lengthSeconds),
    }, signal, onStatus);
    if (outcome.ok) return outcome.result;
    errors.push(...outcome.errors);
    if (outcome.fatal) break;
  }
  throw Error(errors.join(' / '));
}
