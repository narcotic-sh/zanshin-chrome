// The page's side of the debug screenshot (see shot.js), a content script in
// debug builds only: where the player and the pointer are, and the picture
// onto the clipboard.
(() => {
  // A picture of a tab has no pointer in it, so where it is has to be known.
  let pointer = null;
  window.addEventListener('mousemove', event => {
    pointer = { x: event.clientX, y: event.clientY };
  }, { capture: true, passive: true });
  document.documentElement.addEventListener('mouseleave', () => { pointer = null; });

  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type === 'zanshin:shot-where') {
      const box = document.querySelector('#movie_player')?.getBoundingClientRect();
      reply({
        player: box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null,
        pointer,
        viewport: { width: window.innerWidth, height: window.innerHeight },
      });
    } else if (message?.type === 'zanshin:shot-copy') {
      copy(message.url).then(() => reply({ ok: true }), error => reply({ ok: false, error: String(error?.message || error) }));
      return true;
    }
    return false;
  });

  async function copy(dataUrl) {
    const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })]);
  }
})();
