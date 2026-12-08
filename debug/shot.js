// Debug builds only (pnpm build:debug): a keyboard shortcut that takes a
// picture of YouTube's player as it is at that moment, with whatever the
// pointer is holding up (the controls, a raised chapter, a preview), saves it
// under Downloads/Zanshin and puts it on the clipboard. The system's own
// screenshot tools take the pointer away first, and the controls go with it.
//
// The shortcut is Alt+Shift+S (Option+Shift+S on a Mac) unless another
// extension has it; chrome://extensions/shortcuts shows and changes it.
//
// The picture is of the visible tab, cut down to the player. The pointer is
// not in such a picture, so it is drawn in where the page last saw it. The
// page's side (shot-page.js) says where the player and the pointer are, and
// does the copying. On a page without a player the picture is of the whole
// tab.
//
// None of this is in the extension as it is published: the shortcut, the
// activeTab and downloads permissions and the files in debug/ are added by
// the debug build alone (scripts/build.mjs).

const COMMAND = 'zanshin-shot';
const FOLDER = 'Zanshin';

// The arrow of a pointer, in CSS pixels from its tip.
const ARROW = [[0, 0], [0, 16], [3.7, 12.6], [6.3, 18.6], [8.9, 17.5], [6.3, 11.6], [11.4, 11.6]];

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== COMMAND || !tab) return;
  shoot(tab).then(
    name => console.info(`[zanshin] Screenshot: ${name}`),
    error => console.warn('[zanshin] No screenshot', error),
  );
});

async function shoot(tab) {
  const [where, captured] = await Promise.all([
    // No answer on a page that is not YouTube's.
    chrome.tabs.sendMessage(tab.id, { type: 'zanshin:shot-where' }).catch(() => null),
    chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }),
  ]);
  const picture = await createImageBitmap(new Blob([bytesOf(captured)], { type: 'image/png' }));
  // Device pixels per CSS pixel, the page's zoom included.
  const scale = where ? picture.width / where.viewport.width : 1;
  const box = cut(where?.player, scale, picture);
  const canvas = new OffscreenCanvas(box.width, box.height);
  const context = canvas.getContext('2d');
  context.drawImage(picture, -box.left, -box.top);
  if (where?.pointer) drawPointer(context, where.pointer.x * scale - box.left, where.pointer.y * scale - box.top, scale);
  const url = await dataUrlOf(await canvas.convertToBlob({ type: 'image/png' }));
  const filename = `${FOLDER}/Zanshin ${stamp(new Date())}.png`;
  await chrome.downloads.download({ url, filename, saveAs: false, conflictAction: 'uniquify' });
  // The clipboard belongs to the page in front, so the page does the copying.
  if (where) {
    const copied = await chrome.tabs.sendMessage(tab.id, { type: 'zanshin:shot-copy', url }).catch(error => ({ error }));
    if (!copied?.ok) console.warn('[zanshin] Saved, but not copied', copied?.error);
  }
  return filename;
}

/** The part of the picture the player is in, in device pixels: all of it where there is no player in sight. */
function cut(player, scale, picture) {
  const whole = { left: 0, top: 0, width: picture.width, height: picture.height };
  if (!player) return whole;
  const left = Math.max(0, Math.round(player.left * scale));
  const top = Math.max(0, Math.round(player.top * scale));
  const right = Math.min(picture.width, Math.round((player.left + player.width) * scale));
  const bottom = Math.min(picture.height, Math.round((player.top + player.height) * scale));
  return right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : whole;
}

function drawPointer(context, x, y, scale) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.beginPath();
  ARROW.forEach(([px, py], index) => (index ? context.lineTo(px, py) : context.moveTo(px, py)));
  context.closePath();
  context.lineJoin = 'round';
  context.lineWidth = 2;        // half of it is under the fill: a white edge a pixel wide
  context.strokeStyle = '#fff';
  context.stroke();
  context.fillStyle = '#000';
  context.fill();
  context.restore();
}

function bytesOf(dataUrl) {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** A service worker has no object URLs to give the downloads API. */
async function dataUrlOf(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let from = 0; from < bytes.length; from += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(from, from + 0x8000));
  }
  return `data:${blob.type};base64,${btoa(binary)}`;
}

/** 2026-12-08 at 15.02.31: no colons, which a file name cannot have everywhere. */
function stamp(date) {
  const two = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} at ` +
    `${two(date.getHours())}.${two(date.getMinutes())}.${two(date.getSeconds())}`;
}
