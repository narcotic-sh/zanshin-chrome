// The service worker owns the offscreen document's lifetime and prefetches
// senko's models. Diarization itself runs in the offscreen document because
// it needs a cross-origin-isolated page with WebGPU, shared-memory Wasm
// threads and module workers.

import { prefetchModels } from './vendor/senko.wgsl/index.js';

const OFFSCREEN_URL = 'offscreen.html';
let creating;

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ['WORKERS'],
    justification: 'Runs local speaker diarization (WebGPU and Wasm workers) on audio the user requested.',
  }).finally(() => { creating = undefined; });
  await creating;
}

// Chrome recommends downloading larger client-side models after install
// rather than packaging them, so model updates stay independent of extension
// updates. Fetch them now, so the first diarization does not wait for them.
// Files already cached are only re-verified.
let prefetch;

function startPrefetch() {
  prefetch ??= prefetchModels({
    onProgress: ({ loadedBytes, totalBytes }) => {
      chrome.runtime.sendMessage({ type: 'zanshin:prefetch-progress', loadedBytes, totalBytes }).catch(() => {});
    },
  }).then(
    result => {
      console.info(`[zanshin] Models ready: ${result.precision}, ${(result.sizeBytes / 1e6).toFixed(1)} MB`);
      return { ok: true };
    },
    // Offline or unsupported: the first diarization downloads them instead.
    error => {
      console.warn('[zanshin] Model prefetch failed', error);
      return { ok: false };
    },
  );
  return prefetch;
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install' || reason === 'update') startPrefetch();
});

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message?.type === 'zanshin:ensure-offscreen') {
    ensureOffscreen().then(() => reply({ ok: true }), error => reply({ ok: false, error: String(error?.message || error) }));
    return true;
  }
  if (message?.type === 'zanshin:await-prefetch') {
    // Let a diarizer that starts during the prefetch reuse its downloads.
    (prefetch ?? Promise.resolve({ ok: false })).then(reply);
    return true;
  }
});
