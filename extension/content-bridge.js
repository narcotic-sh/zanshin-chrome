// Isolated-world relay between the page-world UI (content-main.js) and the
// extension: the offscreen diarization service and chrome.storage. Page
// scripts cannot reach chrome.*, and this world cannot read YouTube's player
// state.
//
// Diarizations are stored here, as they arrive from the extension's own
// offscreen page; the page world can read them back but cannot write them. It
// can only store the small per-video choices and preferences, which are
// reduced to known fields first.
import {
  PREFS_KEY, cleanPrefs, cleanState, decodeRecord, encodeRecord, isVideoId, stateKey, videoKey,
} from './store/record.js';

(() => {
  const ports = new Map();
  const send = message => window.postMessage(message, location.origin);
  const toPage = (id, event) => send({ zanshin: 'event', id, event });

  window.addEventListener('message', ({ source, origin, data }) => {
    if (source !== window || origin !== location.origin || typeof data?.id !== 'string') return;
    if (data.zanshin === 'cancel') {
      ports.get(data.id)?.disconnect();
      ports.delete(data.id);
    } else if (data.zanshin === 'request') {
      if (!ports.has(data.id)) diarize(data.id, data.job);
    } else if (data.zanshin === 'call') {
      call(data.method, data.args).then(
        value => send({ zanshin: 'reply', id: data.id, value }),
        error => send({ zanshin: 'reply', id: data.id, error: String(error?.message || error) }),
      );
    }
  });

  /*
   * =========================================================
   *   Diarization
   * =========================================================
   */

  async function diarize(id, job) {
    ports.set(id, null);
    try {
      const ready = await chrome.runtime.sendMessage({ type: 'zanshin:ensure-offscreen' });
      if (!ready?.ok) throw Error(ready?.error || 'Could not start the diarization service.');
    } catch (error) {
      ports.delete(id);
      toPage(id, { type: 'error', errors: [error.message] });
      return;
    }
    if (!ports.has(id)) return; // Cancelled while starting.
    const port = chrome.runtime.connect({ name: 'zanshin:diarize' });
    ports.set(id, port);
    let settled = false;
    port.onMessage.addListener(async event => {
      if (event.type === 'result') {
        settled = true;
        // Keep it before showing it: a result that is on screen is one that
        // will still be there after a reload.
        await store(event.result);
      } else if (event.type === 'error') {
        settled = true;
      }
      toPage(id, event);
      if (settled) {
        ports.delete(id);
        port.disconnect();
      }
    });
    port.onDisconnect.addListener(() => {
      ports.delete(id);
      if (!settled) toPage(id, { type: 'error', errors: ['The diarization service stopped unexpectedly.'] });
    });
    port.postMessage(job);
  }

  async function store(result) {
    if (!isVideoId(result?.videoId)) return;
    try {
      await chrome.storage.local.set({ [videoKey(result.videoId)]: encodeRecord(result) });
    } catch (error) {
      // Still shown for this visit; it only will not be remembered.
      console.warn('[zanshin] Could not store the diarization', error);
    }
  }

  /*
   * =========================================================
   *   Storage, for the page
   * =========================================================
   */

  const methods = {
    /** Everything kept about a video, plus the preferences: one read per page. */
    async load(videoId) {
      const keys = [PREFS_KEY];
      if (isVideoId(videoId)) keys.push(videoKey(videoId), stateKey(videoId));
      const found = await chrome.storage.local.get(keys);
      const result = isVideoId(videoId) ? decodeRecord(found[videoKey(videoId)]) : null;
      return {
        result,
        state: result ? cleanState(found[stateKey(videoId)]) : null,
        prefs: cleanPrefs(found[PREFS_KEY]),
      };
    },
    async saveState(videoId, state) {
      if (!isVideoId(videoId)) throw Error('Not a video');
      await chrome.storage.local.set({ [stateKey(videoId)]: cleanState(state) });
    },
    async savePrefs(prefs) {
      await chrome.storage.local.set({ [PREFS_KEY]: cleanPrefs(prefs) });
    },
    /** Forget a video: its diarization and what was chosen for it. */
    async remove(videoId) {
      if (!isVideoId(videoId)) throw Error('Not a video');
      await chrome.storage.local.remove([videoKey(videoId), stateKey(videoId)]);
    },
  };

  async function call(method, args) {
    if (!Object.hasOwn(methods, method)) throw Error('Unknown request');
    return methods[method](...(Array.isArray(args) ? args : []));
  }
})();
