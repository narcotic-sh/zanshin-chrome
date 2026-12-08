// The page world's side of the conversation with content-bridge.js, which
// holds the extension APIs: storage calls, and diarization requests.

const post = message => window.postMessage(message, location.origin);
const ours = ({ source, origin }) => source === window && origin === location.origin;

/** bridge.call('load', videoId) and the like. Rejects if the extension has gone away. */
export function call(method, ...args) {
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
    };
    const timer = setTimeout(() => {
      finish();
      reject(Error('The extension is not responding.'));
    }, 5000);
    const onMessage = event => {
      if (!ours(event) || event.data?.zanshin !== 'reply' || event.data.id !== id) return;
      finish();
      if (event.data.error) reject(Error(event.data.error));
      else resolve(event.data.value);
    };
    window.addEventListener('message', onMessage);
    post({ zanshin: 'call', id, method, args });
  });
}

/**
 * One request to the extension's diarization service. Resolves to
 * { ok: true, result } or { ok: false, errors, fatal }; `onStatus` receives
 * { message, phase, fraction } as the work goes on.
 */
export function requestDiarization(job, signal, onStatus) {
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    // The bridge answers at once; silence means the extension was reloaded
    // or updated underneath this page.
    const silence = setTimeout(() => {
      finish();
      post({ zanshin: 'cancel', id });
      reject(Error('The extension is not responding. Reload the page and try again.'));
    }, 15000);
    const finish = () => {
      clearTimeout(silence);
      window.removeEventListener('message', onMessage);
      signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      finish();
      post({ zanshin: 'cancel', id });
      reject(signal.reason);
    };
    const onMessage = message => {
      if (!ours(message) || message.data?.zanshin !== 'event' || message.data.id !== id) return;
      const event = message.data.event;
      clearTimeout(silence);
      if (event.type === 'status') onStatus(event);
      else if (event.type === 'result') { finish(); resolve({ ok: true, result: event.result }); }
      else if (event.type === 'error') { finish(); resolve({ ok: false, errors: event.errors, fatal: event.fatal }); }
    };
    window.addEventListener('message', onMessage);
    signal.addEventListener('abort', onAbort, { once: true });
    post({ zanshin: 'request', id, job });
  });
}
