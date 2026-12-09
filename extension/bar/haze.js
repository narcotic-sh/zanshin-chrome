// <zanshin-bar-haze>: the picture blurred round a segments bar in a video player's controls, so
// that the bar stands clear of it: most right next to the bar, less and less away from it.
//
//   haze.target = bar        the bar it lies round, in the bar's YouTube look (null for none)
//   haze.follow()            once a frame: keeps it where the bar is and as strong as the bar is there
//
// It is an element of its own, and not a part of the bar, because of how a blur of what lies
// behind works: it shows nothing while anything it is in is partly see-through, and a player's
// controls come and go by their opacity. Inside them the haze could only turn up once they were
// fully back. So it goes outside the controls and under them, as a child of something the bar is
// in too, and takes its strength from the bar: as opaque as the bar is at that moment, through
// everything the bar is in up to there. It then comes and goes with the controls, frame for frame.

const TAG = 'zanshin-bar-haze';

// The picture is blurred about as much next to the bar as behind the player's own frosted controls
// (16 px). A blur cannot change strength across one element, so the haze is layers one on top of
// another: each blurs what the ones under it have blurred already, and each fades out nearer the
// bar than the one under it. A layer is [its blur in px, the distance below the bar's middle up to
// which it is whole, the distance at which it is gone]; above the bar the distances are stretched
// to UP_PX, and it thins out the same way past the bar's two ends. Below, the haze is gone where
// the player's own controls begin (11 px under the bar).
const LAYERS = [[2, 9, 14], [5, 7.5, 12], [8, 6, 10], [13, 4.5, 8]];
const UP_PX = 22;
const DOWN_PX = 14;
const SIDE_PX = 12;

const px = value => Math.round(value * 100) / 100;
const above = distance => px(UP_PX - distance * UP_PX / DOWN_PX);
const below = distance => px(UP_PX + distance);

const STYLE = `
  :host { display: block; position: absolute; height: ${UP_PX + DOWN_PX}px; pointer-events: none; --strength: 0; }
  /* Nothing to draw, nothing to work out. */
  :host([idle]) { display: none; }
  /* The strength is each layer's own opacity: on the whole element it would be something the layers are in. */
  i { position: absolute; inset: 0; opacity: var(--strength); mask-composite: intersect; }
${LAYERS.map(([blur, whole, gone], layer) => `  i:nth-of-type(${layer + 1}) { -webkit-backdrop-filter: blur(${blur}px); backdrop-filter: blur(${blur}px);
    mask-image: linear-gradient(to bottom, #0000 ${above(gone)}px, #000 ${above(whole)}px, #000 ${below(whole)}px, #0000 ${below(gone)}px),
      linear-gradient(to right, #0000, #000 ${2 * SIDE_PX}px, #000 calc(100% - ${2 * SIDE_PX}px), #0000); }`).join('\n')}
  /* Not for someone who has asked their system for less see-through. */
  @media (prefers-reduced-transparency: reduce) { :host { display: none; } }
`;

export class BarHaze extends HTMLElement {
  #target = null;
  #strength = 0;
  #stale = true;              // whether the bar may have moved or changed size since the haze was placed
  #resize = new ResizeObserver(() => { this.#stale = true; });

  constructor() {
    super();
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.attachShadow({ mode: 'open' }).append(style, ...LAYERS.map(() => document.createElement('i')));
  }

  connectedCallback() {
    // An element may not give itself attributes while it is being made.
    this.toggleAttribute('idle', this.#strength === 0);
    this.#watch();
  }

  disconnectedCallback() {
    this.#resize.disconnect();
  }

  get target() {
    return this.#target;
  }

  set target(bar) {
    this.#target = bar ?? null;
    this.#watch();
  }

  /** How strong the haze is just now, from 0 to 1. */
  get strength() {
    return this.#strength;
  }

  /** A change of size, of the bar or of what the haze is placed in, is the sign that the bar may have moved. */
  #watch() {
    this.#resize.disconnect();
    this.#stale = true;
    if (!this.isConnected) return;
    if (this.#target) this.#resize.observe(this.#target);
    if (this.parentElement) this.#resize.observe(this.parentElement);
  }

  follow() {
    const strength = this.isConnected && this.#target ? this.#strengthOf(this.#target) : 0;
    if (strength !== this.#strength) {
      // Back after being away: the bar may be somewhere else by now.
      if (this.#strength === 0) this.#stale = true;
      this.#strength = strength;
      this.style.setProperty('--strength', String(strength));
      this.toggleAttribute('idle', strength === 0);
    }
    if (strength > 0 && this.#stale) this.#place();
  }

  /** As opaque as the bar is, through everything it is in up to what the haze is in; 0 for a bar that does not show. */
  #strengthOf(bar) {
    if (!bar.isConnected || bar.hidden || bar.getAttribute('variant') !== 'youtube') return 0;
    if (!bar.checkVisibility({ visibilityProperty: true })) return 0;
    let strength = 1;
    for (let node = bar; node && node !== this.parentElement; node = node.parentElement) {
      strength *= Number(getComputedStyle(node).opacity);
    }
    return Math.round(strength * 1000) / 1000;
  }

  /** Round the bar: its middle UP_PX down from the haze's top, its ends SIDE_PX in from the haze's. */
  #place() {
    const parent = this.parentElement;
    const box = this.#target.getBoundingClientRect();
    if (!parent || !box.width) return;
    const base = parent.getBoundingClientRect();
    this.style.left = `${px(box.left - base.left - parent.clientLeft - SIDE_PX)}px`;
    this.style.top = `${px(box.top + box.height / 2 - base.top - parent.clientTop - UP_PX)}px`;
    this.style.width = `${px(box.width + 2 * SIDE_PX)}px`;
    this.#stale = false;
  }
}

/** Register the element once; safe to call again. */
export function defineBarHaze() {
  if (!customElements.get(TAG)) customElements.define(TAG, BarHaze);
  return TAG;
}
