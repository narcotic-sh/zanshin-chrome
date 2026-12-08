// The extension's buttons among the player's own controls, where SponsorBlock
// puts its buttons too.
//
// The speakers button:
//   idle      the icon; a click starts identifying speakers
//   working   a progress ring with the percentage in it; hovering turns the
//             number into a stop mark, and a click cancels
//   ready     the icon; a click shows or hides the segments bar, a
//             right-click the speakers panel above the button
//   error     the icon with a dot; a click tries again
//
// To its left, once the speakers are known, the next-speaker button: a click
// goes to the next speaker's turn, a right-click to the one before.
//
// A label made like the player's own tooltips (the rules of .ytp-tooltip and
// .ytp-tooltip-bottom-text, as the player has them) sits above a button while
// the pointer is on it, and stays for a while after a failure. The speakers
// panel, while it is up, is where the label would be: only a passing note
// still shows then.
import { addStyle, h, s } from './dom.js';

const CSS = `
  .zanshin-button { position: relative; vertical-align: top; }
  /* Everything is centred on the button by hand: the player's own rules for
     what is inside a control button (padding on icons, for one) are undone. */
  .zanshin-button > .zanshin-part { position: absolute; left: 50%; top: 50%; box-sizing: border-box;
    padding: 0 !important; pointer-events: none;
    transition: opacity 0.2s ease, transform 0.25s cubic-bezier(0.2, 0, 0, 1); }
  .zanshin-button .zanshin-icon { width: 24px !important; height: 24px !important; margin: -12px 0 0 -12px; fill: #fff; }
  .zanshin-button .zanshin-icon-line { fill: none; stroke: #fff; stroke-width: 1.8; stroke-linecap: round; }
  .zanshin-button .zanshin-ring { width: 28px !important; height: 28px !important; margin: -14px 0 0 -14px;
    opacity: 0; transform: scale(0.6); }
  .zanshin-button .zanshin-ring circle { fill: none; stroke-width: 2.5; }
  .zanshin-button .zanshin-ring .zanshin-ring-track { stroke: rgb(255 255 255 / 0.28); }
  .zanshin-button .zanshin-ring .zanshin-ring-value { stroke: #fff; stroke-linecap: round;
    transform: rotate(-90deg); transform-origin: 14px 14px; transition: stroke-dashoffset 0.4s linear; }
  .zanshin-button .zanshin-percent { width: 28px; height: 12px; margin: -6px 0 0 -14px; opacity: 0; color: #fff;
    font: 700 9.5px/12px "YouTube Noto", Roboto, Arial, Helvetica, sans-serif; letter-spacing: -0.2px;
    text-align: center; font-variant-numeric: tabular-nums; }
  .zanshin-button .zanshin-stop { width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 2px;
    background: #fff; opacity: 0; transform: scale(0.5); }
  .zanshin-button .zanshin-alert { width: 7px; height: 7px; margin: -12px 0 0 6px; border-radius: 50%;
    background: #ffb02e; box-shadow: 0 0 0 1.5px rgb(0 0 0 / 0.35); opacity: 0; transform: scale(0.3); }

  .zanshin-button[data-state="working"] .zanshin-icon { opacity: 0; transform: scale(0.6); }
  .zanshin-button[data-state="working"] .zanshin-ring { opacity: 1; transform: none; }
  .zanshin-button[data-state="working"] .zanshin-percent { opacity: 1; }
  .zanshin-button[data-state="working"][data-waiting] .zanshin-percent { opacity: 0; }
  .zanshin-button[data-state="working"][data-waiting] .zanshin-ring { animation: zanshin-spin 0.9s linear infinite; }
  .zanshin-button[data-state="working"][data-waiting] .zanshin-ring .zanshin-ring-value { transition: none; }
  .zanshin-button[data-state="working"]:hover .zanshin-percent { opacity: 0; }
  .zanshin-button[data-state="working"]:hover .zanshin-stop { opacity: 1; transform: none; }
  .zanshin-button[data-state="error"] .zanshin-alert { opacity: 1; transform: none; }
  .zanshin-button[data-just-finished] .zanshin-icon { animation: zanshin-pop 0.45s cubic-bezier(0.2, 0, 0, 1); }
  @keyframes zanshin-spin { to { transform: rotate(360deg); } }
  @keyframes zanshin-pop { 0% { transform: scale(0.6); } 55% { transform: scale(1.18); } 100% { transform: none; } }

  .zanshin-next[hidden] { display: none !important; }
  .zanshin-next .zanshin-icon-arrow { stroke: #fff; stroke-width: 1.2; stroke-linejoin: round; }

  /* As far above the progress bar as the player's own tooltips, and further by as much as the
     segments bar stands taller than it (--zanshin-raise, set with the bar in content-main.js). */
  .zanshin-bubble { position: absolute; z-index: 1003; bottom: calc(100% + 11px + var(--zanshin-raise, 0px));
    width: max-content; max-width: 300px; box-sizing: border-box; padding: 5px 9px; border-radius: 8px;
    -webkit-backdrop-filter: var(--yt-frosted-glass-backdrop-filter-override, blur(16px));
    backdrop-filter: var(--yt-frosted-glass-backdrop-filter-override, blur(16px));
    background: var(--yt-sys-color-baseline--overlay-background-medium-light, rgb(0 0 0 / 0.3));
    color: #eee; font-size: 118%; font-weight: 500; line-height: 15px; text-align: center;
    text-shadow: 0 0 2px #000; white-space: normal; overflow-wrap: anywhere;
    pointer-events: none; transform: translateX(-50%); opacity: 0; visibility: hidden;
    transition: opacity 0.2s cubic-bezier(0.05, 0, 0, 1), visibility 0s 0.1s; }
  .zanshin-bubble.zanshin-shown { opacity: 1; visibility: visible;
    transition: opacity 0.2s cubic-bezier(0.05, 0, 0, 1); }
  .ytp-big-mode .zanshin-bubble { line-height: 22px; }
  .zanshin-bubble small { display: block; font: inherit; color: rgb(238 238 238 / 0.75); }
  .zanshin-bubble small[hidden] { display: none; }
  @media (prefers-reduced-motion: reduce) {
    .zanshin-button > .zanshin-part, .zanshin-bubble, .zanshin-bubble.zanshin-shown { transition: none; }
    .zanshin-button[data-just-finished] .zanshin-icon { animation: none; }
  }
`;

const RING_RADIUS = 11;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const ERROR_LINGER_MS = 9000;

/**
 * Two speakers, one solid and one in outline: told apart. Drawn like the
 * player's own icons.
 */
function speakersIcon() {
  return s('svg', { class: 'zanshin-part zanshin-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    s('circle', { cx: 8.5, cy: 8, r: 3.5 }),
    s('path', { d: 'M2 19.4c.3-3.5 3-5.4 6.5-5.4s6.2 1.9 6.5 5.4a.55.55 0 0 1-.55.6H2.55A.55.55 0 0 1 2 19.4Z' }),
    s('path', { class: 'zanshin-icon-line', d: 'M15.2 4.9a3.1 3.1 0 1 1 0 6.2M17.5 14.3c2.3.6 4 2.3 4.3 4.9' }));
}

/**
 * On to the next speaker: the mark for "next" in front of a speaker who is
 * dimmed, the arrow to the right of them, and a gap cut out of the speaker
 * around it so that the two stay apart. As wide as the player's own icons.
 */
function nextIcon() {
  const ARROW = 'M12.35 8v9l6.4-4.5z';
  return s('svg', { class: 'zanshin-part zanshin-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    s('mask', { id: 'zanshin-next-gap', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 24, height: 24 },
      s('rect', { width: 24, height: 24, fill: '#fff' }),
      s('path', { d: ARROW, fill: '#000', stroke: '#000', 'stroke-width': 3.6, 'stroke-linejoin': 'round' }),
      s('rect', { x: 18.75, y: 6.2, width: 4.6, height: 12.6, rx: 2.3, fill: '#000' })),
    // Dimmed, but not by much: the player's shadow under the icons shows through and dims them further.
    s('g', { opacity: 0.7, mask: 'url(#zanshin-next-gap)' },
      s('circle', { cx: 9.85, cy: 7.5, r: 4 }),
      s('path', { d: 'M1.85 20.2c.4-4.2 3.6-6.4 8-6.4s7.6 2.2 8 6.4a.6.6 0 0 1-.6.65H2.45a.6.6 0 0 1-.6-.65Z' })),
    s('path', { class: 'zanshin-icon-arrow', d: ARROW }),
    s('rect', { x: 19.95, y: 7.4, width: 2.2, height: 10.2, rx: 1.1 }));
}

const NEXT_LABEL = 'Next speaker';

export function createPlayerButton({ onClick, onMenu, onNext, onPrevious }) {
  addStyle('zanshin-button-style', CSS);

  const value = s('circle', { class: 'zanshin-ring-value', cx: 14, cy: 14, r: RING_RADIUS,
    'stroke-dasharray': RING_LENGTH, 'stroke-dashoffset': RING_LENGTH });
  const ring = s('svg', { class: 'zanshin-part zanshin-ring', viewBox: '0 0 28 28', 'aria-hidden': 'true', focusable: 'false' },
    s('circle', { class: 'zanshin-ring-track', cx: 14, cy: 14, r: RING_RADIUS }), value);
  const percent = h('span.zanshin-part.zanshin-percent');
  const button = h('button.ytp-button.zanshin-button', { type: 'button', 'data-state': 'idle' },
    speakersIcon(), ring, percent, h('span.zanshin-part.zanshin-stop'), h('span.zanshin-part.zanshin-alert'));
  const bubble = h('div.zanshin-bubble', { role: 'status' });
  const bubbleTitle = h('span');
  const bubbleDetail = h('small');
  bubble.append(bubbleTitle, bubbleDetail);

  const next = h('button.ytp-button.zanshin-button.zanshin-next', { type: 'button', 'aria-label': NEXT_LABEL, hidden: true },
    nextIcon());

  let label = { title: '', detail: '' };   // the speakers button's
  let hovered = null;                      // the button under the pointer or focused by key
  let lingering = false;                   // the speakers button's label, shown with no pointer on it
  let lingerTimer = 0;
  let panelUp = false;                     // whether the speakers panel is where the label would be

  /** The label of the button the pointer is on; failing that, a lingering one of the speakers button. */
  function showBubble() {
    const anchor = hovered ?? (lingering ? button : null);
    const { title, detail } = anchor === next ? { title: NEXT_LABEL, detail: '' } : label;
    const home = bubble.parentElement;
    const shown = Boolean(anchor && title && home && anchor.isConnected) && !(panelUp && !lingering);
    if (shown) {
      bubbleTitle.textContent = title;
      bubbleDetail.textContent = detail;
      bubbleDetail.hidden = !detail;
      const from = home.getBoundingClientRect();
      const at = anchor.getBoundingClientRect();
      const half = bubble.offsetWidth / 2;
      const centre = at.left + at.width / 2 - from.left;
      bubble.style.left = `${Math.max(half, Math.min(from.width - half, centre))}px`;
    }
    bubble.classList.toggle('zanshin-shown', shown);
  }

  function setLabel(title, detail = '') {
    label = { title, detail };
    button.setAttribute('aria-label', detail ? `${title}. ${detail}` : title);
    showBubble();
  }

  function linger(ms) {
    lingering = true;
    clearTimeout(lingerTimer);
    lingerTimer = setTimeout(() => { lingering = false; showBubble(); }, ms);
    showBubble();
  }

  for (const part of [button, next]) {
    part.addEventListener('pointerenter', () => { hovered = part; showBubble(); });
    part.addEventListener('pointerleave', () => {
      if (hovered === part) hovered = null;
      // Nothing lingers once the pointer has been and gone.
      if (part === button) { lingering = false; clearTimeout(lingerTimer); }
      showBubble();
    });
    part.addEventListener('focus', () => { if (part.matches(':focus-visible')) { hovered = part; showBubble(); } });
    part.addEventListener('blur', () => { if (hovered === part && !part.matches(':hover')) { hovered = null; showBubble(); } });
  }
  button.addEventListener('click', event => {
    event.stopPropagation();
    // Nothing is left under the pointer to explain once the state has changed.
    lingering = false;
    clearTimeout(lingerTimer);
    onClick();
    showBubble();
  });
  // A right-click is for the speakers panel once there are speakers; until then, the player's own menu.
  button.addEventListener('contextmenu', event => {
    if (!onMenu()) return;
    event.preventDefault();
    event.stopPropagation();
  });
  next.addEventListener('click', event => {
    event.stopPropagation();
    onNext();
  });
  // The player's own menu stays away: a right-click goes back a turn.
  next.addEventListener('contextmenu', event => {
    event.preventDefault();
    event.stopPropagation();
    onPrevious();
  });

  return {
    element: button,
    next,
    bubble,

    /** Put the buttons first among the player's right-hand controls, and the label in the control bar. */
    mount(controls, chrome) {
      if (button.parentElement !== controls) controls.prepend(button);
      if (next.nextElementSibling !== button) button.before(next);
      if (bubble.parentElement !== chrome) chrome.append(bubble);
    },

    unmount() {
      button.remove();
      next.remove();
      bubble.remove();
    },

    /** The next-speaker button is there once the speakers are known. */
    setNext(shown) {
      if (next.hidden !== !shown) next.hidden = !shown;
      if (!shown && hovered === next) { hovered = null; showBubble(); }
    },

    /** While the speakers panel is up it takes the label's place. */
    setPanel(up) {
      if (panelUp === Boolean(up)) return;
      panelUp = Boolean(up);
      showBubble();
    },

    setIdle() {
      button.dataset.state = 'idle';
      button.removeAttribute('aria-pressed');
      setLabel('Identify speakers');
    },

    /** `fraction` from 0 to 1, or null while there is nothing to measure yet. */
    setWorking(fraction, message = '') {
      button.dataset.state = 'working';
      button.removeAttribute('aria-pressed');
      const waiting = typeof fraction !== 'number';
      button.toggleAttribute('data-waiting', waiting);
      const shown = waiting ? 0.28 : Math.min(1, Math.max(0.02, fraction));
      value.setAttribute('stroke-dashoffset', String(RING_LENGTH * (1 - shown)));
      const whole = waiting ? null : Math.min(99, Math.floor(fraction * 100));
      percent.textContent = whole === null ? '' : String(whole);
      setLabel(whole === null ? 'Identifying speakers…' : `Identifying speakers… ${whole}%`,
        message ? `${message} · Click to cancel` : 'Click to cancel');
    },

    /** `shown`: whether the speakers are on the player's bar, which a click swaps for the player's own. */
    setReady(shown, celebrate = false) {
      const wasWorking = button.dataset.state === 'working';
      button.dataset.state = 'ready';
      button.setAttribute('aria-pressed', String(shown));
      setLabel(shown ? 'Hide speakers' : 'Show speakers', 'Right-click for the speakers panel');
      if (celebrate && wasWorking) {
        button.toggleAttribute('data-just-finished', true);
        setTimeout(() => button.removeAttribute('data-just-finished'), 600);
      }
    },

    /** The reason stays up for a while, then waits under the pointer. */
    setError(reason) {
      button.dataset.state = 'error';
      button.removeAttribute('aria-pressed');
      setLabel('Couldn’t identify speakers', `${reason} · Click to try again`);
      linger(ERROR_LINGER_MS);
    },

    /** A passing note, such as "Cancelled". */
    flash(title, ms = 1800) {
      const previous = label;
      setLabel(title);
      linger(ms);
      setTimeout(() => {
        if (label.title === title) setLabel(previous.title, previous.detail);
      }, ms);
    },
  };
}
