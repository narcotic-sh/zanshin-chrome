// <zanshin-speakers-panel>: the Speakers panel of the Zanshin app, as it is
// there, on the player above the speakers button.
//
// It is the app's SpeakersPanel.svelte in its Panel.svelte, rule for rule: one
// entry per speaker, longest first, in columns of five once there are more
// than five. An entry is a checkbox that shows or hides the speaker; their
// colour, which jumps to their next turn and, resting on it, picks them out on
// the segments bar; their share of the recording, which a click turns into
// their time; and, with "Speeds" on, a speed of their own. A right-click on
// checkbox or colour leaves only that speaker. The outline round a colour is
// the speaker under the pointer on the bar, or else the one speaking.
// Underneath: other colours (a right-click brings the first ones back), the
// speeds, and skipping of silences. In the header, once somebody is
// unchecked, whether unchecked speakers are skipped. Where the app's header
// says "Speakers", this one has the app's name: 残心 / Zanshin.
//
//   panel.speakers = [{ id, name, seconds, share }]
//   panel.sync({ colors, hidden, speeds, speedsOn, skipSilences, autoSkip, current, pointed })
//   panel.open = true
//   the `yielding` attribute makes an open panel invisible for as long as it is set
//   panel.look = 'youtube'     the segments bar's look, which the menu offers to change: 'youtube' or 'metal'
//
//   'action' events carry { type, ... } in detail:
//     toggle { speaker }     solo { speaker }       next { speaker }
//     point { speaker|null } speed { speaker, speed }
//     speeds  silences  autoskip  colors  reset-colors
//     rerun  copy  look  remove
//
// The last four are not in the app's panel: they are what the extension can
// do with a result. A gear at the right of the header has "Re-process" and
// "Delete" (rerun, remove); a right-click on the header has the other two.
import ARIAL_PIXEL from './cs16/ArialPixel.ttf';
import CS16 from './cs16/cs16.css';
import { h, s } from './dom.js';
import { SPEEDS } from './playback.js';

const TAG = 'zanshin-speakers-panel';
const POINT_DELAY_MS = 250;   // resting this long on a colour picks its speaker out on the bar
const POINT_GRACE_MS = 150;   // and leaving for less than this keeps them picked out
const TIME_SHOWN_MS = 1500;   // a share that was clicked over to a time goes back this long after the pointer left
const COLUMN_ROWS = 5;        // speakers to a column, up to four columns; six columns beyond that

const ON = '#bcab4d';         // the app's colour for a switch that is on
const pixels = (path, fill) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' ` +
  `viewBox='0 0 16 16'%3E%3Cpath d='${path}' fill='%23${fill}'/%3E%3C/svg%3E")`;
const FORWARD = 'M3,4 3,12 8,8 M8,4 8,12 13,8';                 // the app's mark for skipping unchecked speakers
// A gear, pixel for pixel: four teeth, four corners, a hole.
const GEAR = 'M7 3h3v1h-3zM4 4h2v1h-2zM7 4h3v1h-3zM11 4h2v1h-2zM4 5h9v1h-9zM5 6h7v1h-7zM3 7h4v1h-4zM10 7h4v1h-4z' +
  'M3 8h4v1h-4zM10 8h4v1h-4zM3 9h4v1h-4zM10 9h4v1h-4zM5 10h7v1h-7zM4 11h9v1h-9zM4 12h2v1h-2zM7 12h3v1h-3zM11 12h2v1h-2zM7 13h3v1h-3z';

// Panel.svelte and SpeakersPanel.svelte, and of the app's page what they inherit.
const STYLE = `
  :host { position: absolute; z-index: 70; display: block; width: max-content; max-width: calc(100% - 24px);
    font: 400 16px/1.5 ArialPixel, system-ui, sans-serif; color: var(--text); text-align: left;
    opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 0.1s linear, visibility 0s 0.1s; }
  :host([open]) { opacity: 1; visibility: visible; pointer-events: auto; transition: opacity 0.12s linear; }
  /* Out of the way of something that would lie under it, and back: open all the while. */
  :host([open][yielding]) { opacity: 0; pointer-events: none; }
  [hidden] { display: none !important; }
  button { cursor: pointer; }

  .panel-container { position: relative; background-color: var(--bg); border: 1px solid;
    border-color: var(--border-light) var(--border-dark) var(--border-dark) var(--border-light);
    display: flex; flex-direction: column; }
  .header { display: flex; align-items: center; justify-content: space-between; padding: 4px 4px 4px 7px;
    border-bottom: 1px solid var(--border-dark); height: 25px; color: var(--text); font-size: 16px;
    user-select: none; -webkit-user-select: none; }
  /* The two halves are centred in the header each by its own box. The pixel font has no 残心: set on
     its line in whatever the system falls back to, the two letters ride high. In a Japanese font of
     their own, on a line as tall as the letters' square, their box is where they are. */
  .nav-brand { display: flex; align-items: center; font-weight: bold; line-height: 17px; white-space: pre; }
  .nav-brand [lang] { position: relative; top: 1px; line-height: 1;   /* (the letters sit a little above its middle) */
    font-family: "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", "Noto Sans CJK JP", "Noto Sans JP", sans-serif; }
  .header-right { display: flex; align-items: center; }
  .auto-skip-btn { width: 24px; height: 24px; margin-right: -2px; border: none;
    background: transparent ${pixels(FORWARD, '888888')} no-repeat center; }
  .auto-skip-btn[aria-pressed="true"] { background-image: ${pixels(FORWARD, ON.slice(1))}; }
  /* Not the app's: the gear, made like the button beside it. */
  .gear-btn { width: 24px; height: 24px; margin-right: -2px; border: none;
    background: transparent ${pixels(GEAR, 'a0aa95')} no-repeat center; }
  .gear-btn:hover, .gear-btn[aria-expanded="true"] { background-image: ${pixels(GEAR, 'dedfd6')}; }
  .inner { padding: 6px 10px 6px 10px; overflow-y: auto; max-height: 220px; }

  .toplevel-container { display: flex; flex-direction: column; gap: 10px; padding-bottom: 5px; }
  .speakers-container { display: grid; grid-auto-flow: column; }
  .speaker { display: flex; align-items: center; justify-self: start; }
  .speaker.second-column { justify-self: center; }
  .speaker-inner { display: flex; align-items: center; gap: 5px; }
  .speaker-color-square { width: 20px; height: 20px; position: relative; display: block; margin-left: -1px; }
  .speaker-color-square.clickable { cursor: pointer; }
  .speaker-color-square .speaker-outline { opacity: 0; transition: opacity 0.35s ease; }
  .speaker-color-square.highlighted .speaker-outline { opacity: 1; }
  .speaker-percentage { color: var(--text-3); font-size: 0.85em; cursor: pointer; white-space: nowrap;
    user-select: none; -webkit-user-select: none; }
  .speed-dropdown { min-width: 70px; max-width: 70px; height: 25px; }

  .buttons-container { display: flex; gap: 8px; }
  .buttons-container .cs-btn { color: var(--text); white-space: nowrap; }
  .buttons-container .cs-btn[aria-pressed="true"] { color: ${ON}; }
  .buttons-container.compact { flex-direction: column; }
  .buttons-container.compact .switch-colors-btn { width: 100%; }
  .bottom-buttons { display: flex; gap: 8px; }
  .buttons-container.compact .bottom-buttons button { width: 100%; }
  .buttons-container:not(.compact) { flex-direction: row; }
  .buttons-container:not(.compact) .switch-colors-btn,
  .buttons-container:not(.compact) .bottom-buttons button { width: 100%; }
  .buttons-container:not(.compact) .bottom-buttons { display: contents; }

  /* Not the app's: what the extension can do with a result. */
  .menu.gear-menu { left: auto; right: 3px; }
  .menu { position: absolute; z-index: 5; top: 23px; left: 5px; display: flex; flex-direction: column; padding: 3px;
    background-color: var(--bg); border: 1px solid;
    border-color: var(--border-light) var(--border-dark) var(--border-dark) var(--border-light);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.45); }
  .menu button { padding: 5px 9px 4px; border: 0; background: none; color: var(--text); line-height: 15px;
    text-align: left; white-space: nowrap; }
  .menu button:hover, .menu button:focus-visible { background-color: var(--secondary-bg); color: #fff; outline: 0; }

  @media (prefers-reduced-motion: reduce) { :host, :host([open]) { transition: none; } }
`;

// cs16.css is written for a whole page: its variables sit on :root, which a
// shadow tree does not have. Its @font-face cannot work from in here either,
// so the font it names is registered with the document instead.
const SHEET = CS16.replace(/:root\b/g, ':host');

let fontRegistered = false;
function registerFont() {
  if (fontRegistered) return;
  fontRegistered = true;
  try {
    const bytes = ARIAL_PIXEL.buffer.slice(ARIAL_PIXEL.byteOffset, ARIAL_PIXEL.byteOffset + ARIAL_PIXEL.byteLength);
    const face = new FontFace('ArialPixel', bytes);
    document.fonts.add(face);
    face.load().catch(() => {});
  } catch {
    // Without it the panel is set in the system's font.
  }
}

/** The app's format_duration: always two digits to a part. */
function clock(seconds) {
  const pad = value => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const rest = `${pad(Math.floor((seconds % 3600) / 60))}:${pad(Math.floor(seconds % 60))}`;
  return hours > 0 ? `${pad(hours)}:${rest}` : rest;
}

/** As the app lays its speakers out: one column up to five, then columns of five, then six columns. */
function gridOf(count) {
  if (count <= COLUMN_ROWS) return { columns: 1, rows: count };
  if (count <= 4 * COLUMN_ROWS) return { columns: Math.ceil(count / COLUMN_ROWS), rows: COLUMN_ROWS };
  return { columns: 6, rows: Math.ceil(count / 6) };
}

export class SpeakersPanel extends HTMLElement {
  #entries = new Map();       // speaker id -> { entry, check, square, fill, percentage, speed }
  #speakers = [];
  #grid = gridOf(0);
  #view = {};
  #pointed = null;            // the speaker this panel is picking out on the bar
  #pointTimer = 0;
  #graceTimer = 0;

  #top = h('div.toplevel-container');
  #list = h('div.speakers-container');
  #buttonRow = h('div.buttons-container.compact');
  #header;
  #brand = h('p.nav-brand', { title: 'Relaxed alertness; continuing awareness' },
    h('span', { lang: 'ja' }, '残心'), h('span', {}, ' / Zanshin'));
  #menu = h('div.menu.gear-menu', { role: 'menu', hidden: true });   // the gear's
  #extras = h('div.menu', { role: 'menu', hidden: true });           // a right-click on the header's
  #gear;
  #lookItem;
  #autoSkip;
  #buttons = {};

  constructor() {
    super();
    const act = type => event => { this.#emit(type); event.currentTarget.blur(); };
    const menuItem = (type, text) => h('button', { type: 'button', role: 'menuitem',
      onclick: () => { this.#closeMenu(); this.#emit(type); } }, text);
    this.#lookItem = menuItem('look', '');
    this.look = 'youtube';
    this.#menu.append(menuItem('rerun', 'Re-process'), menuItem('remove', 'Delete'));
    this.#extras.append(menuItem('copy', 'Copy segments as JSON'), this.#lookItem);
    this.#gear = h('button.gear-btn', { type: 'button', title: 'Options', 'aria-label': 'Options', 'aria-haspopup': 'menu',
      'aria-expanded': 'false', onclick: () => this.#toggleMenu(this.#menu) });
    this.#autoSkip = h('button.auto-skip-btn', { type: 'button', title: 'Auto-skip unchecked speakers',
      'aria-label': 'Auto-skip unchecked speakers', 'aria-pressed': 'true', hidden: true, onclick: act('autoskip') });
    const button = (key, text, extra = {}) => {
      this.#buttons[key] = h('button.cs-btn', { type: 'button', ...extra }, text);
      return this.#buttons[key];
    };
    this.#buttonRow.append(
      button('colors', 'Change Colors', {
        class: 'cs-btn switch-colors-btn',
        onclick: act('colors'),
        oncontextmenu: event => { event.preventDefault(); this.#emit('reset-colors'); event.currentTarget.blur(); },
      }),
      h('div.bottom-buttons', {},
        button('speeds', 'Speeds', { 'aria-pressed': 'false', onclick: act('speeds') }),
        button('silences', 'Skip Silences', { 'aria-pressed': 'false', onclick: act('silences') })));
    this.#top.append(this.#list, this.#buttonRow);
    this.#header = h('div.header', {
      oncontextmenu: event => { event.preventDefault(); this.#toggleMenu(this.#extras); },
    }, this.#brand, h('div.header-right', {}, this.#autoSkip, this.#gear));
    const panel = h('div.panel-container', {}, this.#header, this.#menu, this.#extras, h('div.inner', {}, this.#top));
    const sheet = document.createElement('style');
    sheet.textContent = SHEET;
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.attachShadow({ mode: 'open' }).append(sheet, style, panel);
    // A key pressed on a speed is for the speed, not for the player underneath.
    this.addEventListener('keydown', event => {
      if (event.composedPath()[0]?.localName === 'select') event.stopPropagation();
    });
  }

  connectedCallback() {
    registerFont();
    // A closed panel is not there, and must take no focus either.
    this.toggleAttribute('inert', !this.open);
    document.addEventListener('pointerdown', this.#onOutside, true);
    document.addEventListener('keydown', this.#onKey, true);
  }

  disconnectedCallback() {
    document.removeEventListener('pointerdown', this.#onOutside, true);
    document.removeEventListener('keydown', this.#onKey, true);
    clearTimeout(this.#pointTimer);
    clearTimeout(this.#graceTimer);
    this.#closeMenu();
  }

  /*
   * =========================================================
   *   Inputs
   * =========================================================
   */

  get open() {
    return this.hasAttribute('open');
  }

  set open(open) {
    if (Boolean(open) === this.open) return;
    this.toggleAttribute('open', Boolean(open));
    this.toggleAttribute('inert', !open);
    if (!open) {
      this.#closeMenu();
      this.#point(null, 0);
    }
  }

  /** The look the segments bar has: the menu offers the other one. */
  set look(look) {
    this.#lookItem.textContent = look === 'metal' ? 'Use the YouTube bar' : 'Use the metal bar';
  }

  /** [{ id, name, seconds, share }], in the order to list them. */
  set speakers(speakers) {
    this.#speakers = speakers ?? [];
    this.#entries.clear();
    this.#pointed = null;
    this.#grid = gridOf(this.#speakers.length);
    const { columns, rows } = this.#grid;
    this.#list.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
    this.#list.style.gridTemplateRows = `repeat(${rows}, auto)`;
    this.#buttonRow.classList.toggle('compact', columns <= 2);

    // A column's shares are all as wide as its longest, by the app's estimate from its length.
    const shares = this.#speakers.map(speaker => `${(speaker.share * 100).toFixed(1)}%`);
    const widths = new Array(columns).fill(0);
    shares.forEach((share, index) => {
      const column = Math.floor(index / rows);
      widths[column] = Math.max(widths[column], Math.log(share.length + 1) * 1.05 + 1);
    });
    this.#list.replaceChildren(...this.#speakers.map((speaker, index) =>
      this.#entry(speaker, index, shares[index], widths[Math.floor(index / rows)])));
  }

  /** The speaker under the pointer in this panel, if any: for keys that act on "this speaker". */
  get hoveredSpeaker() {
    for (const [speaker, { entry }] of this.#entries) if (entry.matches(':hover')) return speaker;
    return null;
  }

  /** Bring the entries and buttons in line with what is chosen and what is playing. */
  sync(view) {
    this.#view = view;
    const hidden = new Set(view.hidden ?? []);
    const shown = this.#speakers.length - hidden.size;
    const speeds = Boolean(view.speedsOn);
    const single = this.#grid.columns === 1;
    const outlined = view.pointed ?? view.current ?? null;
    for (const [speaker, parts] of this.#entries) {
      const off = hidden.has(speaker);
      parts.fill.setAttribute('fill', view.colors?.[speaker] ?? '#666666');
      parts.check.checked = !off;
      // The last speaker left cannot be unchecked: there would be nothing to play.
      parts.check.disabled = !off && shown <= 1;
      parts.square.classList.toggle('clickable', !off);
      parts.square.classList.toggle('highlighted', speaker === outlined);
      parts.percentage.style.marginRight = speeds || single ? '-5px' : '';
      const speed = view.speeds?.[speaker] ?? 1;
      if (Number(parts.speed.value) !== speed) parts.speed.value = String(speed);
      // One column keeps the room for the speeds; more columns make it. Nothing to speed up in a speaker who is skipped.
      const usable = !off || !view.autoSkip;
      parts.speed.style.display = single ? '' : speeds ? 'block' : 'none';
      parts.speed.style.visibility = (single ? speeds && usable : usable) ? 'visible' : 'hidden';
    }
    this.#list.style.gap = `2px ${speeds ? 8 : 4}px`;
    this.#top.style.paddingTop = `${speeds && !single ? 1 : 0}px`;
    this.#buttons.speeds.setAttribute('aria-pressed', String(speeds));
    this.#buttons.silences.setAttribute('aria-pressed', String(Boolean(view.skipSilences)));
    this.#autoSkip.hidden = hidden.size === 0;
    this.#autoSkip.setAttribute('aria-pressed', String(Boolean(view.autoSkip)));
  }

  /*
   * =========================================================
   *   Entries
   * =========================================================
   */

  #entry(speaker, index, share, width) {
    const id = speaker.id;
    const key = `checkbox-${index}`;
    const solo = event => { event.preventDefault(); this.#emit('solo', { speaker: id }); };
    const check = h('input', { id: key, type: 'checkbox', checked: true, 'aria-label': `Show ${speaker.name}`,
      onchange: event => {
        event.target.checked = !event.target.checked;   // it shows what is chosen, and that comes back in sync()
        event.target.blur();
        this.#emit('toggle', { speaker: id });
      } });
    const fill = s('rect', { x: 2, y: 2, width: 16, height: 16 });
    const square = s('svg', { class: 'speaker-color-square clickable', width: 20, height: 20, viewBox: '0 0 20 20',
      onclick: () => this.#emit('next', { speaker: id }),
      oncontextmenu: solo,
      onmouseenter: () => this.#point(id, POINT_DELAY_MS),
      onmouseleave: () => this.#point(null, POINT_GRACE_MS),
    },
      fill,
      s('rect', { class: 'speaker-outline', x: 0.5, y: 0.5, width: 19, height: 19, fill: 'none', stroke: '#ac9d39', 'stroke-width': 1 }));

    // The share; a click shows the time instead, until a moment after the pointer has left.
    const time = `[${clock(speaker.seconds)}]`;
    const percentage = h('p.speaker-percentage', {}, share);
    percentage.style.width = `${width}em`;
    let back = 0;
    percentage.addEventListener('click', () => {
      clearTimeout(back);
      percentage.textContent = percentage.textContent === share ? time : share;
    });
    percentage.addEventListener('mouseleave', () => {
      clearTimeout(back);
      if (percentage.textContent !== share) back = setTimeout(() => { percentage.textContent = share; }, TIME_SHOWN_MS);
    });
    percentage.addEventListener('mouseenter', () => clearTimeout(back));

    const speed = h('select.cs-select.speed-dropdown', { 'aria-label': `Speed for ${speaker.name}`,
      onchange: event => { this.#emit('speed', { speaker: id, speed: Number(event.target.value) }); event.target.blur(); } },
      SPEEDS.map(value => h('option', { value: String(value), selected: value === 1 },
        `${Number.isInteger(value) ? value.toFixed(1) : value}x`)));
    const entry = h('div.speaker', { title: speaker.name },
      h('div.cs-checkbox', { oncontextmenu: solo }, check, h('label.cs-checkbox__label', { for: key })),
      h('div.speaker-inner', {}, square, percentage, speed));
    entry.classList.toggle('second-column', Math.floor(index / this.#grid.rows) === 1);
    this.#entries.set(id, { entry, check, square, fill, percentage, speed });
    return entry;
  }

  /**
   * Tell the bar which speaker the pointer rests on, after a moment, and
   * without flicker when it moves from one to the next. A hidden speaker has
   * nothing on the bar to pick out.
   */
  #point(speaker, delay) {
    clearTimeout(this.#pointTimer);
    clearTimeout(this.#graceTimer);
    const target = speaker !== null && this.#view.hidden?.includes(speaker) ? null : speaker;
    const apply = () => {
      if (this.#pointed === target) return;
      this.#pointed = target;
      this.#emit('point', { speaker: target });
    };
    if (delay <= 0) apply();
    else if (target === null) this.#graceTimer = setTimeout(apply, Math.min(delay, POINT_GRACE_MS));
    else this.#pointTimer = setTimeout(apply, delay);
  }

  /*
   * =========================================================
   *   Menu
   * =========================================================
   */

  /** Open one of the two small menus, or close it if it is the one that is open. */
  #toggleMenu(menu) {
    const show = menu.hidden;
    this.#closeMenu();
    menu.hidden = !show;
    this.#gear.setAttribute('aria-expanded', String(!this.#menu.hidden));
    if (show) menu.querySelector('button').focus({ preventScroll: true });
  }

  #closeMenu() {
    this.#menu.hidden = true;
    this.#extras.hidden = true;
    this.#gear.setAttribute('aria-expanded', 'false');
  }

  #onOutside = event => {
    if (!this.menuOpen) return;
    const path = event.composedPath();
    // The gear closes its own menu with the click that follows.
    if (![this.#menu, this.#extras, this.#gear].some(part => path.includes(part))) this.#closeMenu();
  };

  #onKey = event => {
    if (event.key === 'Escape' && this.menuOpen) {
      event.stopPropagation();
      this.#closeMenu();
    }
  };

  /** Whether a small menu is open: Escape then closes it, not the panel. */
  get menuOpen() {
    return !this.#menu.hidden || !this.#extras.hidden;
  }

  #emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent('action', { detail: { type, ...detail } }));
  }
}

/** Register the element once; safe to call again. */
export function defineSpeakersPanel() {
  if (!customElements.get(TAG)) customElements.define(TAG, SpeakersPanel);
  return TAG;
}
