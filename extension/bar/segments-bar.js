// <zanshin-segments-bar>: who speaks when, as a zoomable bar.
//
//   bar.recording = { segments, colors, duration }   segments: [{ start, end, speaker }], colors: { speaker: '#rrggbb' }
//   bar.currentTime = seconds                         draws the playhead; a zoomed bar follows it
//   bar.chapters = [{ title, start, end? }]           ticks above the bar and titles in the tooltip
//   bar.hiddenSpeakers = ['SPEAKER_02']               not drawn, and their segments cannot be clicked
//   bar.highlightedSpeaker = 'SPEAKER_01'             every other speaker fades out
//   bar.thumbnails = time => ({ url, width, height, x?, y?, sheetWidth?, sheetHeight? })
//   bar.thumbnailSize = { width, height }             the box a preview picture is fitted into
//   bar.colors = { speaker: '#rrggbb' }               recolours without touching the zoom
//   bar.restoreZoom({ start, end })                   back to where the bar was left, as fractions: the
//                                                     whole recording, and after a moment a glide there
//
//   <zanshin-segments-bar variant="youtube">          the looks for a video player's own controls.
//   <zanshin-segments-bar variant="metal">            youtube: the player's own thin progress bar, in
//                                                     pieces a gap apart where chapters meet, the
//                                                     playhead Zanshin's own line, the chapter under the
//                                                     pointer taller than the rest. metal: a brushed-
//                                                     metal rail with the bar behind glass, chapters
//                                                     as bridges across it, a fader cap for the
//                                                     playhead. Both are slimmer until the pointer
//                                                     comes near.
//
//   'seek'        detail { time }             click: start of the segment under the pointer, or of the chapter
//                                             under it if the segment began before that; right-click: that exact time
//   'hover'       detail { time, speaker }    pointer over the bar (speaker is null between segments); detail null on leave
//   'interaction'                             the user zoomed or panned
//   'zoom'        detail { start, end }       the part of the recording shown changed, by the user or by itself
//
// Wheel zooms around the pointer and pans sideways; dragging pans; W/S zoom,
// A/D pan, V brings the playhead back into view, G seeks to the start of the
// chapter under the pointer. While a recording is shown these keys belong to
// the bar: the page does not also receive them.
//
// Zooming and panning show at once, as in Zanshin; only a bar that moves by
// itself glides: to keep the playhead in view, or back to where it was left.
//
// The element builds its DOM node by node: YouTube enforces Trusted Types, so
// innerHTML is not available in the page world.

import {
  FULL_WINDOW, isFull, locate, pan, place, positionAt, reveal, sameWindow, span,
} from './zoom-window.js';
import {
  chapterAt, formatTime, indexSegments, normalizeChapters, speakerPaths, splitAt,
} from './timeline.js';

const TAG = 'zanshin-segments-bar';
const SVG = 'http://www.w3.org/2000/svg';
const UNKNOWN_SPEAKER_COLOR = '#777777';

// How the bar feels, as in Zanshin.
const WHEEL_ZOOM = 0.003;        // change of span per wheel pixel
const WHEEL_PAN = 0.00125;       // spans per wheel pixel
const WHEEL_AXIS_LOCK_MS = 40;   // a wheel gesture keeps its axis until it pauses this long
const KEY_ZOOM = 0.0375;         // change of span per 60 Hz frame while W or S is held
const KEY_PAN = 0.015;           // spans per 60 Hz frame while A or D is held
const FRAME_MS = 1000 / 60;
const DRAG_THRESHOLD_PX = 3;     // less movement than this is a click
const SETTLE_MS = 450;           // the tooltip stays away this long after a pan or zoom-out
const FOLLOW_EDGE = 0.96;        // a playhead this far across a zoomed bar slides it onward,
const FOLLOW_LEAD = 0.1;         // putting the playhead here,
const FOLLOW_PAUSE_MS = 1000;    // but not within a second of the user moving the bar
const THUMBNAIL_BOX = { width: 160, height: 120 };
const TOOLTIP_MARGIN = 4;        // the tooltip may stick out this far past either end of the bar

const SLIDE_MS = 300;            // a bar that moves by itself to keep the playhead in view takes this long
const RESTORE_WAIT_MS = 500;     // a bar that comes back shows the whole recording this long,
const RESTORE_MS = 600;          // takes this long to where it was left,
const RESTORE_REST_MS = 2000;    // and stays there this long before it goes after the playhead again
const REDUCED = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };

// The YouTube look: the player's own progress bar, half as thick again at rest
// (the player's is 4 px) and growing less under the pointer (the player's
// grows by a half, and by one and a half times in the chapter under the
// pointer). It grows about its middle. At rest it lies 1 px inside its box,
// top and bottom, as the player's bar does in its own.
//
// It grows as the player's bar does, which is two scales, one on top of the
// other, each a CSS transition of 0.2 s along cubic-bezier(0.05, 0, 0, 1): the
// whole bar while the pointer is near, and the chapter under the pointer. The
// first goes back the way it came; the second is dropped at once when the
// pointer leaves the chapter. A bar without chapters is one piece, and grows
// as a chapter does: all of it, as thick as the chapter under the pointer.
const THIN_PX = 4 * 1.5;                 // the bar's height at rest,
const THIN_NEAR_PX = THIN_PX * 1.25;     // with the pointer near,
const THIN_RAISED_PX = THIN_PX * 2;      // and of the chapter under the pointer, or of a bar that has none
const THIN_BOX_PX = THIN_PX + 2;         // the element's own height
const GAP_PX = 4;                // between chapters: room of its own, as in the player's bar, not taken from them
const ROUND_PX = THIN_NEAR_PX / 2;       // how far the bar's round ends reach in
const REACH_UP_PX = 10;          // the pointer counts as near from this far above the bar
const REACH_DOWN_PX = 6;         // and this far below it
const GROW_MS = 200;             // a height takes this long to get where it belongs,
const GROW_EASE = bezier(0.05, 0, 0, 1);   // along this curve
// The playhead is Zanshin's time marker, as tall as it is there over a chapter
// at its tallest and shorter with the bar under it, down to this share less.
const HEAD_PX = 23;
const HEAD_SHRINK = 0.25;
// In the player the marker lies on any of the speakers' colours and on any picture, and it is about
// as light as several of them (gold, cyan, the lighter greens, a light picture). So it has a dark
// line 1 px wide down either side, as the crosshair of cs16.css has round its bars, and in that
// colour: light between two darks shows on anything, light or dark.
const HEAD_EDGE = '#292c21';
// Its colour there is Zanshin's yellow taken two thirds of the way to white. As it is in the app, the
// yellow is all but the gold of the third speaker, and a glance along the bar could not tell the
// marker from that speaker's stretches. Of all the tints of that yellow this is the one furthest from
// every colour a speaker can have, for usual sight and for red-green colour-blind sight alike. (Red is
// further still for usual sight, and next to nothing for the other two. A colour taken from whatever
// the marker lies on would come out as some other speaker's.)
const HEAD_COLOR = '#eae6c5';
// The bar's own ground, so that it reads the same over any picture: the grey of the track in the
// Zanshin app, opaque. It is about three times as bright as a black picture and as the darkest
// speaker's colour (3:1 is what WCAG asks between a graphic and what it lies on), so the bar keeps
// its outline on a dark picture and a dark speaker shows in it. It lies under every piece, where it
// shows when nobody speaks, and reaches BED_PX past the bar above, below and at its ends.
const TRACK_COLOR = '#595959';
const BED_PX = 1;
// A hairline round each piece, for dark speakers on a dark picture: every speaker's stretch of it
// is half-way between their colour made at least EDGE_FLOOR light (in OKLCH) and their colour with
// EDGE_WHITE of white in it, so a dark speaker gets a lighter edge of their own and a light one next to none.
const EDGE_FLOOR = 0.42;
const EDGE_WHITE = '15%';
const EDGE_QUIET = 0.12;                     // white, this strong, where nobody speaks

// The metal look.
/** The rail's ends are bare metal: the recording starts and stops this far in from them. */
export const LANE_INSET_PX = 16;
const RIM_PX = 3;                // metal above and below the groove
const GROOVE_PX = 11;            // the groove's height at rest,
const GROOVE_NEAR_PX = 15;       // and with the pointer near
const CUT_PX = 2;                // the width of a bridge where chapters meet
const SLACK_PX = 6;              // the pointer counts as near from this far above the rail at rest
const RISE_PX = (GROOVE_NEAR_PX - GROOVE_PX) / 2;   // the rail grows this much up and down
const SCREW_PX = 8;

// Both.
const HEAD_FADE_PX = 12;         // the playhead fades out over this distance past either end of the bar
const MORE_AFTER = 0.03;         // an end is fully shaded once this much of a bar width lies beyond it

const STYLE = `
  :host { display: block; position: relative; height: 16px; font: 12px system-ui, sans-serif;
    user-select: none; -webkit-user-select: none; }
  :host([hidden]) { display: none; }
  .track { position: absolute; inset: 0; box-sizing: border-box; cursor: pointer; touch-action: none;
    background: #595959; border: 1px solid; border-color: #292c21 #8c9284 #8c9284 #292c21; }
  .lane, .groove { position: absolute; inset: 0; pointer-events: none; }
  .fill { position: absolute; inset: 0; pointer-events: none; }
  .rail, .more, .cuts, .outline, .bed { display: none; }
  svg { position: absolute; display: block; pointer-events: none; }
  .segments { inset: 0; width: 100%; height: 100%; }
  .segments path, .edges path { transition: opacity 0.2s ease-in-out; }
  .segments path.faded, .edges path.faded { opacity: 0; }
  .chapters { left: 1px; top: -5px; width: calc(100% - 2px); height: 10px; }
  .chapters path { fill: none; stroke: #eddb61; stroke-width: 1px; vector-effect: non-scaling-stroke;
    shape-rendering: crispEdges; }
  /* The time marker of the Zanshin app (#time-tracker-marker in its MediaPlayer.css), as it is there. */
  .playhead { position: absolute; top: calc(50% - ${HEAD_PX / 2}px); width: 2px; height: ${HEAD_PX}px; margin-left: -1px;
    pointer-events: none; background: #c4b550;
    box-shadow: 0 0 4px rgb(255 255 255 / 0.7), 0 0 8px rgb(0 0 0 / 0.5); }
  .tooltip { position: absolute; z-index: 2147483647; left: 0; bottom: calc(100% + 12px);
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    transform: translateX(-50%); pointer-events: none;
    opacity: 0; transition: opacity 0.15s ease-in-out; color: #fff; }
  .tooltip.visible { opacity: 1; }
  .frame { position: relative; box-sizing: content-box; border: 1px solid #555; border-radius: 4px;
    background-color: #000; background-repeat: no-repeat; box-shadow: 0 2px 6px rgb(0 0 0 / 0.5); }
  .time { padding: 1px 4px; line-height: 15px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .frame .time { position: absolute; right: 0; bottom: 0; background: rgb(0 0 0 / 0.8); border-radius: 4px 0 3px 0; }
  .caption { display: flex; flex-direction: column-reverse; align-items: center; gap: 4px; }
  .dot { display: none; }
  .label, .caption > .time { background: #202124; border: 1px solid #555; border-radius: 4px; }
  .tooltip.pictured .caption > .time { display: none; }
  .label { max-width: 400px; padding: 1px 5px; line-height: 15px; font-size: 13px; color: #eddb61;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* ---- In a video player's controls ---- */
  :host([variant]) { font: 500 13px/16px "YouTube Noto", Roboto, Arial, Helvetica, sans-serif; }
  /* The track is only where the pointer is caught, with some slack above and below what is drawn. */
  :host([variant]) .track { background: none; border: 0; }
  :host([variant]) .chapters { display: none; }
  /* An end is shaded while more of the recording lies beyond it. */
  :host([variant]) .more { display: block; position: absolute; top: 0; bottom: 0; width: 18px; opacity: 0; }
  .more.before { left: 0; background: linear-gradient(to right, rgb(0 0 0 / 0.6), rgb(0 0 0 / 0)); }
  .more.after { right: 0; background: linear-gradient(to left, rgb(0 0 0 / 0.6), rgb(0 0 0 / 0)); }
  :host([variant]) .tooltip { bottom: calc(100% + 16px); gap: 8px; }
  :host([variant]) .frame { border: 2px solid #fff; border-radius: 10px; background-clip: padding-box;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.35); }
  :host([variant]) .frame .time { display: none; }
  :host([variant]) .caption { flex-direction: row; gap: 8px; max-width: min(420px, 90vw);
    padding: 7px 14px; border-radius: 999px; background: rgb(18 18 18 / 0.72);
    -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  :host([variant]) .tooltip.pictured .caption > .time { display: block; }
  :host([variant]) .label, :host([variant]) .caption > .time {
    padding: 0; border: 0; border-radius: 0; background: none; line-height: 16px; font-size: 13px; }
  :host([variant]) .label { max-width: none; min-width: 0; color: rgb(255 255 255 / 0.92); font-weight: 400; }
  :host([variant]) .dot { display: block; flex: none; width: 10px; height: 10px; border-radius: 50%;
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.85); }

  /* ---- YouTube: the player's own thin bar, with the recording in it ---- */
  :host([variant="youtube"]) { height: ${THIN_BOX_PX}px; }
  :host([variant="youtube"]) .track { inset: -${REACH_UP_PX}px 0 -${REACH_DOWN_PX}px; }
  /* The lane is as tall as a chapter gets; what shows of it is cut out piece by piece (see #cutOut). */
  :host([variant="youtube"]) .lane { inset: ${REACH_UP_PX - (THIN_RAISED_PX - THIN_BOX_PX) / 2}px 0 auto; height: ${THIN_RAISED_PX}px; }
  /* The bed is the bar's ground: the pieces' own shape, a little larger (see #cutOut). */
  :host([variant="youtube"]) .bed { display: block; position: absolute; inset: -${BED_PX}px; pointer-events: none;
    background: ${TRACK_COLOR}; }
  /* A hairline just inside the edge of every piece. The segments are drawn a second time in their
     edge colours and shown only through a stroke along the pieces' edges, whose outer half the
     groove's own cut-out takes away. One device pixel where there are two to a pixel. */
  :host([variant="youtube"]) .outline { display: block; inset: 0; width: 100%; height: 100%; }
  .outline mask path { fill: none; stroke: #fff; stroke-width: 1px; }
  @media (max-resolution: 1.5dppx) { .outline mask path { stroke-width: 2px; } }
  .outline .quiet { fill: rgb(255 255 255 / ${EDGE_QUIET}); }
  .edges path { fill: color-mix(in oklab, oklch(from var(--speaker) max(l, ${EDGE_FLOOR}) c h),
    color-mix(in srgb, #fff ${EDGE_WHITE}, var(--speaker))); }
  /* The playhead is Zanshin's own marker (above), about the middle of the bar; see #sizePlayhead for its height.
     Its glow is as it is there, with a dark edge down either side inside it (see HEAD_EDGE), and its
     yellow is a paler one (see HEAD_COLOR). */
  :host([variant="youtube"]) .playhead { background: ${HEAD_COLOR}; box-shadow: -1px 0 ${HEAD_EDGE}, 1px 0 ${HEAD_EDGE},
    0 0 4px rgb(255 255 255 / 0.7), 0 0 8px rgb(0 0 0 / 0.5); }
  /* The tooltip keeps its distance from the tallest the bar gets under it. */
  :host([variant="youtube"]) .tooltip { bottom: calc(100% + ${18 + (THIN_RAISED_PX - THIN_BOX_PX) / 2}px); }

  /* ---- Metal: a brushed-metal rail, the bar behind glass in its groove ---- */
  :host([variant="metal"]) { height: ${GROOVE_PX + 2 * RIM_PX}px; }
  :host([variant="metal"]) .track { inset: -${SLACK_PX}px 0 -4px; }
  :host([variant="metal"]) .rail { display: block; position: absolute; left: 0; right: 0;
    top: ${SLACK_PX}px; height: ${GROOVE_PX + 2 * RIM_PX}px;
    border-radius: 7px; pointer-events: none;
    background: repeating-linear-gradient(0deg, rgb(255 255 255 / 0.16) 0 1px, rgb(0 0 0 / 0.05) 1px 2px),
      linear-gradient(to bottom, #f4f4f4, #cdcdcd 44%, #a7a7a7 56%, #c2c2c2);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.95), inset 0 -1px 0 rgb(0 0 0 / 0.35),
      0 0 0 1px rgb(0 0 0 / 0.6), 0 3px 7px rgb(0 0 0 / 0.55);
    transition: top 0.12s cubic-bezier(0.2, 0, 0, 1), height 0.12s cubic-bezier(0.2, 0, 0, 1); }
  :host([variant="metal"][engaged]) .rail { top: ${SLACK_PX - RISE_PX}px; height: ${GROOVE_NEAR_PX + 2 * RIM_PX}px; }
  .screw { position: absolute; top: calc(50% - ${SCREW_PX / 2}px); width: ${SCREW_PX}px; height: ${SCREW_PX}px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 28%, #fff, #a5a5a5 55%, #6a6a6a);
    box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.6), 0 1px 0 rgb(255 255 255 / 0.8); }
  .screw::after { content: ""; position: absolute; left: 1px; right: 1px; top: 3.5px; height: 1px;
    background: rgb(0 0 0 / 0.6); transform: rotate(-32deg); }
  .screw:first-child { left: ${(LANE_INSET_PX - SCREW_PX) / 2}px; }
  .screw:last-child { right: ${(LANE_INSET_PX - SCREW_PX) / 2}px; }
  /* The lane is the stretch of the rail that shows the recording; everything in it is placed along it. */
  :host([variant="metal"]) .lane { inset: ${SLACK_PX + RIM_PX}px ${LANE_INSET_PX}px auto; height: ${GROOVE_PX}px;
    transition: top 0.12s cubic-bezier(0.2, 0, 0, 1), height 0.12s cubic-bezier(0.2, 0, 0, 1); }
  :host([variant="metal"][engaged]) .lane { top: ${SLACK_PX - RISE_PX + RIM_PX}px; height: ${GROOVE_NEAR_PX}px; }
  :host([variant="metal"]) .groove { border-radius: 2px; overflow: hidden; background: #2d3033;
    box-shadow: 0 1px 0 rgb(255 255 255 / 0.85), 0 -1px 0 rgb(0 0 0 / 0.4); }
  /* The glass: light along the top, the rail's shadow just inside the edge. */
  :host([variant="metal"]) .groove::after { content: ""; position: absolute; inset: 0; border-radius: inherit;
    background: linear-gradient(to bottom, rgb(255 255 255 / 0.36), rgb(255 255 255 / 0) 48%, rgb(0 0 0 / 0.08));
    box-shadow: inset 0 2px 2px rgb(0 0 0 / 0.45), inset 0 0 0 1px rgb(0 0 0 / 0.4); }
  /* Chapters meet at a bridge of the rail's metal across the groove. */
  :host([variant="metal"]) .cuts { display: block; position: absolute; inset: -1px 0; overflow: hidden; }
  .cut { position: absolute; left: ${-CUT_PX / 2}px; top: 0; bottom: 0; width: ${CUT_PX}px;
    background: linear-gradient(to bottom, #ededed, #a9a9a9);
    box-shadow: -1px 0 0 rgb(0 0 0 / 0.55), 1px 0 0 rgb(0 0 0 / 0.55); }
  /* The playhead is a fader cap riding on the rail. */
  :host([variant="metal"]) .playhead { top: ${-RIM_PX - 4}px; bottom: ${-RIM_PX - 4}px; width: 11px; height: auto; margin-left: -5.5px;
    border-radius: 2px;
    background: linear-gradient(to right, #1c1c1c, #5b5b5b 28%, #161616 50%, #4d4d4d 72%, #1a1a1a);
    box-shadow: 0 0 0 1px #000, 0 3px 6px rgb(0 0 0 / 0.65), inset 0 1px 0 rgb(255 255 255 / 0.35); }
  :host([variant="metal"]) .playhead::after { content: ""; position: absolute; left: 5px; width: 1px;
    top: 2px; bottom: 2px; background: #fff; }

  [hidden] { display: none !important; }
`;

export class SegmentsBar extends HTMLElement {
  // What is shown.
  #index = indexSegments([]);
  #colors = {};
  #duration = 0;
  #chapters = [];
  #chapterSource = [];
  #hidden = new Set();
  #highlighted = null;
  #thumbnails = null;
  #thumbnailBox = THUMBNAIL_BOX;
  #time = 0;
  #view = FULL_WINDOW;        // the window the bar shows, or is gliding to
  #shown = FULL_WINDOW;       // the window drawn
  #slide = null;              // { from, at, wait, length } while the bar glides: where it set out from, and when
  #motionFrame = 0;

  // Interaction.
  #pointer = null;            // { at, x, y } while the pointer is over the track; `at` is how far along the bar
  #hover = null;              // { time, speaker } last reported
  #drag = null;               // { id, x, moved }, and once it moved what it holds: { span, anchor, along }
  #justDragged = false;
  #suppressClick = false;
  #keys = new Set();
  #keysFrame = 0;
  #keysAt = 0;
  #wheelAxis = null;
  #wheelAt = -Infinity;
  #panning = false;
  #zoomingOut = false;
  #settleTimer = 0;
  #movedAt = -Infinity;       // when the user last zoomed or panned
  #inView = false;            // whether the playhead was inside the window at the last update
  #armed = true;              // whether reaching the right edge may slide the window on

  // DOM.
  #track = el('div', 'track');
  #rail = el('div', 'rail');
  #lane = el('div', 'lane');
  #bed = el('div', 'bed');
  #groove = el('div', 'groove');
  #fill = el('div', 'fill');
  #before = el('div', 'more before');
  #after = el('div', 'more after');
  #outline = svg('svg', { class: 'outline' });
  #outlinePath = svg('path');   // the pieces' edges, through which the edge colours show
  #edges = svg('svg', { class: 'edges', preserveAspectRatio: 'none', width: '100%', height: '100%' });
  #edgeGroups = [];           // the segments once more, stretch for stretch, for the edge colours
  #cutBox = el('div', 'cuts');
  #cutMarks = [];             // one bridge per place where chapters meet
  #segments = svg('svg', { class: 'segments', preserveAspectRatio: 'none' });
  #groups = [];               // one <g> per stretch of the recording that is drawn in one piece
  #shifts = [];               // how far each is moved along, in seconds
  #splits = null;             // the times the recording was split at to make them
  #paths = new Map();         // speaker -> their <path> in each stretch
  #memo = null;               // the layout last worked out (see #layout)
  #ticks = svg('svg', { class: 'chapters', preserveAspectRatio: 'none' });
  #tickPath = svg('path');
  #playhead = el('div', 'playhead');
  #tooltip = el('div', 'tooltip');
  #frame = el('div', 'frame');
  #frameTime = el('span', 'time');
  #caption = el('div', 'caption');
  #dot = el('span', 'dot');
  #label = el('div', 'label');
  #plainTime = el('span', 'time');
  #laneWidth = 0;             // of the recording's stretch of the bar in CSS pixels, kept by a ResizeObserver
  #resize = new ResizeObserver(() => this.#measure());
  #cuts = [];                 // where chapters meet, in seconds
  #engaged = false;           // whether the pointer is on the bar or in the slack around it
  // The YouTube look: heights on their way to where they belong, as fractions of the way there.
  #lift = still(0);           // the whole bar, towards its height with the pointer near
  #raise = new Map();         // piece -> the chapter under the pointer, towards its height there
  #growFrame = 0;
  #headSize = 0;              // the playhead's height as last set, 0 for the style sheet's own

  constructor() {
    super();
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.#ticks.append(this.#tickPath);
    this.#rail.append(el('div', 'screw'), el('div', 'screw'));
    this.#fill.append(this.#segments);
    const edge = svg('mask', { id: 'edge', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: '100%', height: '100%' });
    const edged = svg('g', { mask: 'url(#edge)' });
    edge.append(this.#outlinePath);
    edged.append(svg('rect', { class: 'quiet', width: '100%', height: '100%' }), this.#edges);
    this.#outline.append(edge, edged);
    this.#groove.append(this.#fill, this.#before, this.#after, this.#outline);
    this.#lane.append(this.#bed, this.#groove, this.#cutBox, this.#playhead);
    this.#track.append(this.#rail, this.#lane);
    this.#frame.append(this.#frameTime);
    this.#caption.append(this.#dot, this.#plainTime, this.#label);
    this.#tooltip.append(this.#frame, this.#caption);
    this.attachShadow({ mode: 'open' }).append(style, this.#ticks, this.#track, this.#tooltip);

    const track = this.#track;
    track.addEventListener('wheel', this.#onWheel, { passive: false });
    track.addEventListener('pointerdown', this.#onPointerDown);
    track.addEventListener('pointermove', this.#onPointerMove);
    track.addEventListener('pointerup', this.#onPointerUp);
    track.addEventListener('pointercancel', this.#onPointerUp);
    track.addEventListener('pointerleave', this.#onPointerLeave);
    track.addEventListener('click', this.#onClick);
    track.addEventListener('contextmenu', this.#onContextMenu);
    this.#render();
  }

  static observedAttributes = ['variant'];

  attributeChangedCallback() {
    // The looks differ in where things sit, and only one of them cuts the bar into pieces.
    if (this.#look !== 'youtube') {
      this.#groove.style.clipPath = '';
      this.#bed.style.clipPath = '';
      this.#playhead.style.height = '';
      this.#playhead.style.top = '';
      this.#headSize = 0;
    }
    this.#drawSegments();
    this.#measure();
    this.#draw();
  }

  /** 'youtube' or 'metal' in a player's controls; null for the bar as it is in Zanshin. */
  get #look() {
    return this.getAttribute('variant');
  }

  connectedCallback() {
    // The lane, not the element: it also changes size when the track appears with a recording.
    this.#resize.observe(this.#lane);
    this.#measure();
    // Capture, so the keys work whatever the page does with them afterwards.
    window.addEventListener('keydown', this.#onKeyDown, true);
    window.addEventListener('keyup', this.#onKeyUp, true);
    window.addEventListener('blur', this.#releaseKeys);
  }

  disconnectedCallback() {
    this.#resize.disconnect();
    window.removeEventListener('keydown', this.#onKeyDown, true);
    window.removeEventListener('keyup', this.#onKeyUp, true);
    window.removeEventListener('blur', this.#releaseKeys);
    this.#releaseKeys();
    clearTimeout(this.#settleTimer);
    cancelAnimationFrame(this.#growFrame);
    this.#growFrame = 0;
    this.#pointer = null;
    this.#drag = null;
    this.#jump(this.#view);
  }

  /*
   * =========================================================
   *   Inputs
   * =========================================================
   */

  /** { segments, colors, duration }, or null for nothing. Resets the zoom. */
  set recording(recording) {
    const duration = Number(recording?.duration);
    this.#duration = duration > 0 ? duration : 0;
    this.#index = indexSegments(this.#duration ? recording.segments ?? [] : []);
    this.#colors = recording?.colors ?? {};
    this.#chapters = normalizeChapters(this.#chapterSource, this.#duration);
    this.#view = FULL_WINDOW;
    this.#shown = FULL_WINDOW;
    this.#slide = null;
    this.#time = 0;
    this.#inView = false;
    this.#armed = true;
    this.#movedAt = -Infinity;
    cancelAnimationFrame(this.#motionFrame);
    this.#motionFrame = 0;
    this.#render();
  }

  /** Other colours for the same speakers; the zoom and the playhead stay as they are. */
  set colors(colors) {
    this.#colors = colors ?? {};
    for (const [speaker, paths] of this.#paths) {
      for (const path of paths) this.#colour(path, speaker);
    }
    this.#showTooltip();
  }

  /** [{ title, start, end? }] in seconds. */
  set chapters(chapters) {
    this.#chapterSource = chapters ?? [];
    this.#chapters = normalizeChapters(this.#chapterSource, this.#duration);
    this.#drawChapters();
    this.#updateHover();
  }

  /** The box a preview picture is scaled to fit: { width, height } in CSS pixels. */
  set thumbnailSize(size) {
    this.#thumbnailBox = size?.width > 0 && size?.height > 0 ? { width: size.width, height: size.height } : THUMBNAIL_BOX;
    this.#showTooltip();
  }

  /** Speaker IDs that are not drawn. */
  set hiddenSpeakers(speakers) {
    this.#hidden = new Set(speakers ?? []);
    this.#styleSpeakers();
  }

  /** While set, every other speaker is faded out. */
  set highlightedSpeaker(speaker) {
    this.#highlighted = speaker ?? null;
    this.#styleSpeakers();
  }

  /**
   * time => { url, width, height, x = 0, y = 0, sheetWidth = width, sheetHeight = height } for the
   * preview picture at that time (a whole image, or one tile of a sprite sheet), or null for none.
   */
  set thumbnails(lookup) {
    this.#thumbnails = typeof lookup === 'function' ? lookup : null;
    this.#updateHover();
  }

  get currentTime() {
    return this.#time;
  }

  set currentTime(seconds) {
    this.#time = Number.isFinite(seconds) ? seconds : 0;
    this.#placePlayhead();
    this.#follow();
  }

  /**
   * The part of the recording the bar is showing, or is on its way to showing,
   * as fractions: { start, end }.
   */
  get zoomWindow() {
    return this.#view;
  }

  /** Where on the page the preview above the pointer is while it shows, else null: for what should not lie over it. */
  get previewBox() {
    return this.#tooltip.classList.contains('visible') ? this.#tooltip.getBoundingClientRect() : null;
  }

  /** Slide a zoomed bar so that the playhead sits a tenth of the way across. */
  revealPlayhead() {
    if (this.#duration) this.#slideTo(reveal(this.#view, this.#time / this.#duration, FOLLOW_LEAD));
  }

  /** Back to the whole recording, at once. */
  resetZoom() {
    this.#jump(FULL_WINDOW);
  }

  /**
   * Come back to `view` ({ start, end } as fractions), where the bar was left,
   * as Zanshin's does: the whole recording first, and after a moment a glide
   * there. Moving the bar meanwhile calls it off. The bar is on its way from
   * the start, so `zoomWindow` is `view` at once.
   */
  restoreZoom(view) {
    if (!this.#duration || !Number.isFinite(view?.start) || !Number.isFinite(view?.end)) return;
    const target = place(view.end - view.start, view.start, 0);
    cancelAnimationFrame(this.#motionFrame);
    this.#motionFrame = 0;
    this.#slide = null;
    this.#view = target;
    this.#shown = isFull(target) || REDUCED.matches ? target : FULL_WINDOW;
    if (this.#shown !== target) {
      this.#slide = { from: FULL_WINDOW, at: 0, wait: RESTORE_WAIT_MS, length: RESTORE_MS };
      this.#motionFrame = requestAnimationFrame(this.#stepSlide);
      // The bar stays where it was left for a while, wherever the playhead is.
      this.#movedAt = performance.now() + RESTORE_WAIT_MS + RESTORE_MS + RESTORE_REST_MS - FOLLOW_PAUSE_MS;
      this.#inView = false;
    }
    this.#draw();
  }

  /*
   * =========================================================
   *   Drawing
   * =========================================================
   */

  #render() {
    this.#splits = null;        // other segments: draw them whatever they were split at before
    this.#track.hidden = !this.#duration;
    this.#measure();
    this.#drawChapters();
  }

  /**
   * One path per speaker for each stretch of the recording that is drawn in
   * one piece: each chapter in the YouTube look, which sets them a gap apart,
   * and the whole recording in the others.
   */
  #drawSegments() {
    const splits = this.#look === 'youtube' ? this.#cuts : [];
    const before = this.#splits;
    if (before && before.length === splits.length && before.every((time, index) => time === splits[index])) return;
    this.#splits = splits;
    this.#paths.clear();
    this.#edgeGroups = [];
    this.#groups = splitAt(this.#index.segments, splits).map(segments => {
      const group = svg('g');
      const edges = svg('g');
      for (const [speaker, d] of speakerPaths(segments)) {
        if (!this.#paths.has(speaker)) this.#paths.set(speaker, []);
        for (const home of [group, edges]) {
          const path = svg('path', { d });
          this.#colour(path, speaker);
          this.#paths.get(speaker).push(path);
          home.append(path);
        }
      }
      this.#edgeGroups.push(edges);
      return group;
    });
    this.#shifts = this.#groups.map(() => 0);
    this.#segments.replaceChildren(...this.#groups);
    this.#edges.replaceChildren(...this.#edgeGroups);
    this.#styleSpeakers();
  }

  #paint(speaker) {
    return this.#colors[speaker] ?? UNKNOWN_SPEAKER_COLOR;
  }

  /** A speaker's colour on one of their paths; the style sheet makes the edge colour of it. */
  #colour(path, speaker) {
    const paint = this.#paint(speaker);
    path.setAttribute('fill', paint);
    path.style.setProperty('--speaker', paint);
  }

  #styleSpeakers() {
    for (const [speaker, paths] of this.#paths) {
      for (const path of paths) {
        path.style.display = this.#hidden.has(speaker) ? 'none' : '';
        path.classList.toggle('faded', this.#highlighted !== null && this.#highlighted !== speaker);
      }
    }
  }

  #drawChapters() {
    // A chapter that starts with the recording needs no tick.
    const starts = this.#chapters.map(chapter => chapter.start)
      .filter(start => start > 0 && start < this.#duration);
    this.#tickPath.setAttribute('d', starts.map(start => `M${start} 0V1`).join(''));
    this.#ticks.toggleAttribute('hidden', starts.length === 0);
    const cuts = [...new Set(starts)];
    // Other chapters make other pieces; the same ones given again leave the pieces as tall as they are.
    if (cuts.length !== this.#cuts.length || cuts.some((cut, index) => cut !== this.#cuts[index])) this.#raise.clear();
    this.#cuts = cuts;
    this.#cutMarks = this.#cuts.map(() => el('div', 'cut'));
    this.#cutBox.replaceChildren(...this.#cutMarks);
    this.#drawSegments();
    this.#draw();
  }

  #measure() {
    const width = this.#lane.getBoundingClientRect().width;
    if (width === this.#laneWidth) return;
    this.#laneWidth = width;
    // Not only the marks: in the YouTube look the gaps take their share of the width from the recording.
    this.#draw();
  }

  /**
   * Where things are along the bar while it shows the window it shows.
   *
   *   place(seconds)   how far along the bar that time is, 0 to 1 across it
   *   ratioOf(along)   the other way round, as a ratio across the window shown
   *   scale            the share of the bar's width that shows the recording
   *
   * In most looks time runs evenly from end to end. The YouTube look lays the
   * bar out as the player lays out its own: every chapter gap has width of its
   * own, the recording has what is left, and so a time is where the player's
   * own bar has it. For that look there are also, per stretch between gaps,
   * lefts and rights (its ends, in pixels) and offsets (the gaps before it).
   * A gap opens as it comes in at an end of the bar, so that nothing jumps.
   */
  #layout() {
    const memo = this.#memo;
    if (memo && memo.shown === this.#shown && memo.width === this.#laneWidth && memo.cuts === this.#cuts &&
      memo.look === this.#look) return memo;
    return (this.#memo = this.#layoutOf(this.#shown));
  }

  /** The same for any window: where things would be if the bar showed `shown`. */
  #layoutOf(shown) {
    const width = this.#laneWidth;
    const cuts = this.#cuts;
    const look = this.#look;
    const duration = this.#duration;
    const even = seconds => locate(shown, seconds / duration);
    let layout = { scale: 1, place: even, ratioOf: along => along };
    if (look === 'youtube' && width > 0 && duration) {
      const count = cuts.length;
      const at = cuts.map(cut => even(cut) * width);
      const open = at.map(x => Math.min(1, Math.max(0, Math.min(x, width - x) / GAP_PX)));
      const gaps = open.reduce((sum, share) => sum + share, 0);
      // On a bar too short for its gaps they shrink, and half of it still shows the recording.
      const gap = Math.min(GAP_PX, gaps > 0 ? width / 2 / gaps : GAP_PX);
      const scale = 1 - gap * gaps / width;
      const offsets = new Float64Array(count + 1);
      for (let index = 0; index < count; index += 1) offsets[index + 1] = offsets[index] + gap * open[index];
      const lefts = new Float64Array(count + 1);
      const rights = new Float64Array(count + 1);
      for (let stretch = 0; stretch <= count; stretch += 1) {
        lefts[stretch] = scale * (stretch > 0 ? at[stretch - 1] : even(0) * width) + offsets[stretch];
        rights[stretch] = scale * (stretch < count ? at[stretch] : even(duration) * width) + offsets[stretch];
      }
      layout = {
        scale, offsets, lefts, rights,
        place(seconds) {
          let stretch = 0;
          while (stretch < count && cuts[stretch] <= seconds) stretch += 1;
          return scale * even(seconds) + offsets[stretch] / width;
        },
        ratioOf(along) {
          const x = along * width;
          for (let stretch = 0; stretch < count; stretch += 1) {
            if (x <= rights[stretch]) return (x - offsets[stretch]) / (scale * width);
            if (x < lefts[stretch + 1]) return even(cuts[stretch]);   // in the gap: where the chapters meet
          }
          return (x - offsets[count]) / (scale * width);
        },
      };
    }
    return Object.assign(layout, { shown, width, cuts, look });
  }

  /**
   * The window `width` wide, as a share of the recording, that has `anchor`
   * (a position in the recording) `along` of the way across the bar, or as near
   * to that as the ends of the recording allow.
   *
   * Where time runs evenly that takes one step. In the YouTube look the gaps
   * in sight have room of their own and come and go with the window, so the
   * window is closed in on: moving it one way only ever moves the anchor the
   * same way.
   */
  #holding(width, anchor, along) {
    const seconds = anchor * this.#duration;
    const windowAt = ratio => place(width, anchor, ratio);
    // How far past `along` the anchor is in the window that has it `ratio` of the way across in time.
    const past = ratio => this.#layoutOf(windowAt(ratio)).place(seconds) - along;
    // Fine enough that many small steps of a zoom do not add up to anything seen.
    const fine = 1e-4 / (this.#laneWidth || 1);       // a ten-thousandth of a pixel
    // A window stops at the ends of the recording, and past the ratios that put it there it does not
    // move at all. The search keeps to the ratios between: one begun outside them saw the anchor not
    // move, took that for being close, and stopped short of where it belongs.
    const shown = span(windowAt(along));
    const within = ratio => Math.min(anchor / shown, Math.max((anchor - (1 - shown)) / shown, ratio));
    const first = within(along);
    const off = past(first);
    if (!(Math.abs(off) > fine)) return windowAt(first);
    // The recording has at least half of the bar, so the anchor moves at least half as far as the window.
    let low = off > 0 ? within(first - 2 * off - fine) : first;
    let high = off > 0 ? first : within(first - 2 * off + fine);
    for (let step = 0; step < 40 && !sameWindow(windowAt(low), windowAt(high)); step += 1) {
      const middle = (low + high) / 2;
      const miss = past(middle);
      if (Math.abs(miss) <= fine) return windowAt(middle);
      if (miss > 0) high = middle;
      else low = middle;
    }
    return windowAt((low + high) / 2);
  }

  /**
   * Both SVGs are drawn in seconds, so zooming and panning only move their
   * view box; what the YouTube look sets a gap apart is moved along by the
   * gaps before it.
   */
  #draw() {
    const view = this.#shown;
    if (this.#duration) {
      const layout = this.#layout();
      const seconds = span(view) * this.#duration / layout.scale;     // from end to end of the bar
      const viewBox = `${tidy(view.start * this.#duration)} 0 ${tidy(seconds)} 1`;
      this.#segments.setAttribute('viewBox', viewBox);
      this.#edges.setAttribute('viewBox', viewBox);
      this.#ticks.setAttribute('viewBox', viewBox);
      this.#groups.forEach((group, stretch) => {
        const shift = layout.offsets ? tidy(layout.offsets[stretch] * seconds / layout.width) : 0;
        if (shift === this.#shifts[stretch]) return;
        this.#shifts[stretch] = shift;
        for (const moved of [group, this.#edgeGroups[stretch]]) {
          if (shift) moved.setAttribute('transform', `translate(${shift} 0)`);
          else moved.removeAttribute('transform');
        }
      });
    }
    this.#placeMarks();
    this.#placePlayhead();
    this.#updateHover();
  }

  /**
   * What a player look adds to the recording: where chapters meet, a gap
   * (YouTube) or a bridge (metal), and shade at an end that has more beyond it.
   * They keep their size in pixels however far the bar is zoomed, so they are
   * placed again whenever the window moves.
   */
  #placeMarks() {
    const look = this.#look;
    if (!look || !this.#duration) return;
    const view = this.#shown;
    const width = this.#laneWidth;
    const layout = this.#layout();

    if (look === 'youtube') {
      this.#cutOut(layout, width);
      this.#sizePlayhead();
    } else {
      this.#cutMarks.forEach((mark, index) => {
        const x = layout.place(this.#cuts[index]) * width;
        const seen = x > -3 && x < width + 3;
        mark.hidden = !seen;
        if (seen) mark.style.transform = `translateX(${pixels(x)}px)`;
      });
    }

    const shade = beyond => String(Math.min(1, Math.max(0, beyond / (MORE_AFTER * span(view)))));
    this.#before.style.opacity = shade(view.start);
    this.#after.style.opacity = shade(1 - view.end);
  }

  /**
   * The YouTube look shows the recording through one opening per chapter, a
   * gap apart: each as tall as that chapter is just now, the first and the
   * last in sight round at the bar's ends.
   */
  #cutOut(layout, width) {
    const pieces = [];
    for (let index = 0; index < (layout.lefts?.length ?? 0); index += 1) {
      const left = Math.max(0, layout.lefts[index]);
      const right = Math.min(width, layout.rights[index]);
      if (right > left) pieces.push({ index, left, right });
    }
    const middle = THIN_RAISED_PX / 2;
    // A piece's outline, `grow` larger above, below and round the bar's ends (the gaps between
    // chapters stay as wide as they are), and moved `shift` down and along.
    const shape = (grow, shift) => pieces.map(({ index, left, right }, place) => {
      const half = this.#heightOf(index) / 2 + grow;
      const reach = Math.min(ROUND_PX, (right - left) / 2);
      const first = place === 0;
      const last = place === pieces.length - 1;
      const from = pixels(left + (first ? reach : 0) + shift);
      const to = pixels(right - (last ? reach : 0) + shift);
      const top = pixels(middle - half + shift);
      const bottom = pixels(middle + half + shift);
      // Half an ellipse closes a round end: out to the bar's end and back.
      const round = (x, y) => `A${pixels(reach + grow)} ${pixels(half)} 0 0 1 ${x} ${y}`;
      return `M${from} ${top}H${to}${last ? round(to, bottom) : `V${bottom}`}` +
        `H${from}${first ? round(from, top) : ''}Z`;
    }).join('') || 'M0 0';
    const path = shape(0, 0);
    this.#groove.style.clipPath = `path("${path}")`;
    this.#outlinePath.setAttribute('d', path);
    // The bed's own box starts BED_PX up and to the left of the lane's.
    this.#bed.style.clipPath = `path("${shape(BED_PX, BED_PX)}")`;
  }

  /** How tall a piece of the bar is just now: one scale on top of the other, as in the player's bar. */
  #heightOf(piece) {
    return THIN_PX * (1 + (THIN_NEAR_PX / THIN_PX - 1) * this.#lift.value) *
      (1 + (THIN_RAISED_PX / THIN_NEAR_PX - 1) * (this.#raise.get(piece)?.value ?? 0));
  }

  /** The piece of the bar a time is in: 0 on a bar in one piece. */
  #pieceAt(time) {
    let piece = 0;
    while (piece < this.#cuts.length && this.#cuts[piece] <= time) piece += 1;
    return piece;
  }

  /** The piece of the bar the pointer is over, or -1. A bar without chapters is one piece, all of it. */
  #pieceUnderPointer() {
    const time = this.#hover?.time;
    if (time === undefined || time < 0 || time > this.#duration) return -1;
    return this.#pieceAt(time);
  }

  /**
   * The YouTube look: the bar grows while the pointer is near, the chapter
   * under the pointer further, along the curve of the player's own bar.
   */
  #aimHeights() {
    if (this.#look !== 'youtube') return;
    const over = this.#pieceUnderPointer();
    // A chapter the pointer has left comes down the way it went up. (The player's
    // own drops at once, which on this taller bar is a jolt.)
    for (const [piece, move] of this.#raise) {
      if (piece !== over) this.#raise.set(piece, headed(move, 0));
    }
    if (over >= 0) this.#raise.set(over, headed(this.#raise.get(over) ?? still(0), 1));
    this.#lift = headed(this.#lift, this.#pointer ? 1 : 0);
    const moving = [this.#lift, ...this.#raise.values()].filter(move => move.value !== move.to);
    if (REDUCED.matches) {
      for (const move of moving) arrive(move);
      this.#dropLowered();
      if (moving.length) this.#placeMarks();
    } else if (moving.length && !this.#growFrame) {
      this.#growFrame = requestAnimationFrame(this.#stepHeights);
    }
  }

  /** Chapters that are down again are as any other. */
  #dropLowered() {
    for (const [piece, move] of this.#raise) {
      if (move.to === 0 && move.value === 0) this.#raise.delete(piece);
    }
  }

  #stepHeights = now => {
    this.#growFrame = 0;
    let moving = advance(this.#lift, now);
    for (const move of this.#raise.values()) moving = advance(move, now) || moving;
    this.#dropLowered();
    this.#placeMarks();
    if (moving) this.#growFrame = requestAnimationFrame(this.#stepHeights);
  };

  /**
   * The YouTube look: the playhead is as tall as Zanshin's marker over a
   * chapter at its tallest, and shorter with the bar under it.
   */
  #sizePlayhead() {
    if (this.#look !== 'youtube') return;
    const short = (THIN_RAISED_PX - this.#heightOf(this.#pieceAt(this.#time))) / (THIN_RAISED_PX - THIN_PX);
    const size = pixels(HEAD_PX * (1 - HEAD_SHRINK * short));
    if (size === this.#headSize) return;
    this.#headSize = size;
    this.#playhead.style.height = `${size}px`;
    this.#playhead.style.top = `calc(50% - ${size / 2}px)`;
  }

  #placePlayhead() {
    this.#sizePlayhead();
    const across = this.#duration ? this.#layout().place(this.#time) : -1;
    // In a player the playhead slides out of sight past an end instead of vanishing at it.
    const slack = this.#look && this.#laneWidth > 0 ? HEAD_FADE_PX / this.#laneWidth : 0;
    const past = Math.max(0, -across, across - 1);
    const visible = past <= slack;
    this.#playhead.hidden = !visible;
    if (!visible) return;
    this.#playhead.style.left = `${across * 100}%`;
    this.#playhead.style.opacity = slack ? String(1 - past / slack) : '';
  }

  /*
   * =========================================================
   *   Hovering
   * =========================================================
   */

  #trackPointer(event) {
    this.#pointer = { at: this.#alongAt(event.clientX), x: event.clientX, y: event.clientY };
    this.#updateHover();
  }

  #onPointerLeave = () => {
    this.#pointer = null;
    this.#updateHover();
  };

  /** Recomputed on pointer moves and whenever the bar moves under a resting pointer. */
  #updateHover() {
    let hover = null;
    if (this.#pointer && this.#duration) {
      const time = positionAt(this.#shown, this.#pointerRatio()) * this.#duration;
      hover = { time, speaker: this.#index.at(time)?.speaker ?? null };
    }
    const changed = hover?.time !== this.#hover?.time || hover?.speaker !== this.#hover?.speaker;
    this.#hover = hover;
    const engaged = this.#pointer !== null;
    if (engaged !== this.#engaged) {
      this.#engaged = engaged;
      this.toggleAttribute('engaged', engaged);
    }
    if (changed) this.#emit('hover', hover);
    this.#aimHeights();
    this.#showTooltip();
  }

  #showTooltip() {
    const hover = this.#hover;
    // Not while the bar is moved about, nor over an end it has been pulled past.
    const visible = hover !== null && hover.time >= 0 && hover.time <= this.#duration &&
      !this.#panning && !this.#zoomingOut && !this.#drag?.moved && !this.#justDragged;
    this.#tooltip.classList.toggle('visible', visible);
    if (!visible) return;

    const time = formatTime(hover.time);
    const chapter = chapterAt(this.#chapters, hover.time);
    const picture = this.#thumbnails?.(hover.time) ?? null;
    this.#tooltip.classList.toggle('pictured', picture !== null);
    this.#label.hidden = chapter === null;
    this.#label.textContent = chapter?.title ?? '';
    this.#plainTime.textContent = time;
    const speaker = hover.speaker !== null && !this.#hidden.has(hover.speaker) ? hover.speaker : null;
    this.#dot.hidden = speaker === null;
    if (speaker !== null) this.#dot.style.background = this.#paint(speaker);
    this.#frame.hidden = picture === null;
    this.#frameTime.textContent = time;
    if (picture) this.#showPicture(picture);

    // Above the pointer, but never further past the ends of the bar than the margin.
    const host = this.getBoundingClientRect();
    const lane = this.#segments.getBoundingClientRect();
    const x = Math.min(lane.right, Math.max(lane.left, this.#pointer.x)) - host.left;
    const half = this.#tooltip.offsetWidth / 2;
    const low = half - TOOLTIP_MARGIN;
    const high = host.width - half + TOOLTIP_MARGIN;
    this.#tooltip.style.left = `${low <= high ? Math.min(high, Math.max(low, x)) : host.width / 2}px`;
  }

  #showPicture({ url, width, height, x = 0, y = 0, sheetWidth = width, sheetHeight = height }) {
    const scale = Math.min(this.#thumbnailBox.width / width, this.#thumbnailBox.height / height);
    const style = this.#frame.style;
    style.width = `${width * scale}px`;
    style.height = `${height * scale}px`;
    style.backgroundImage = `url(${JSON.stringify(url)})`;
    style.backgroundSize = `${sheetWidth * scale}px ${sheetHeight * scale}px`;
    style.backgroundPosition = `${-x * scale}px ${-y * scale}px`;
  }

  /*
   * =========================================================
   *   Seeking
   * =========================================================
   */

  #onClick = event => {
    if (this.#suppressClick) {
      this.#suppressClick = false;
      return;
    }
    const time = this.#timeAt(event.clientX);
    const segment = this.#index.at(time);
    if (!segment || this.#hidden.has(segment.speaker)) return;
    // A segment that began in an earlier chapter is, clicked in this one, played from where this one starts.
    const chapter = chapterAt(this.#chapters, time);
    this.#emit('seek', { time: Math.max(segment.start, chapter?.start ?? 0) });
  };

  #onContextMenu = event => {
    event.preventDefault();
    if (this.#duration) this.#emit('seek', { time: this.#timeAt(event.clientX) });
  };

  /*
   * =========================================================
   *   Zooming and panning
   * =========================================================
   */

  #onWheel = event => {
    event.preventDefault();
    if (!this.#duration) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;

    const now = performance.now();
    if (now - this.#wheelAt > WHEEL_AXIS_LOCK_MS) this.#wheelAxis = null;
    this.#wheelAxis ??= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    this.#wheelAt = now;

    if (this.#wheelAxis === 'x') {
      if (isFull(this.#shown) || dx === 0) return;
      this.#panning = true;
      this.#moveView(pan(this.#shown, dx * WHEEL_PAN * span(this.#shown)));
    } else if (dy !== 0) {
      this.#zoomingOut = dy > 0;
      // One event never zooms in further than five times, however fast the wheel.
      const factor = Math.max(0.2, 1 + dy * WHEEL_ZOOM);
      this.#moveView(this.#zoomed(this.#shown, factor, this.#alongAt(event.clientX)));
    }
  };

  /** `view` zoomed by `factor` (below 1 zooms in): what is `along` of the way across the bar stays there. */
  #zoomed(view, factor, along = this.#anchorAlong()) {
    const layout = this.#layoutOf(view);
    const anchor = positionAt(view, layout.ratioOf(along));
    // In a gap between chapters, what stays is where they meet.
    return this.#holding(span(view) * factor, anchor, layout.place(anchor * this.#duration));
  }

  #onPointerDown = event => {
    this.#suppressClick = false;
    if (event.button !== 0 || !this.#duration) return;
    event.preventDefault(); // no text selection while dragging
    this.#track.setPointerCapture(event.pointerId);
    this.#drag = { id: event.pointerId, x: event.clientX, moved: false };
  };

  /** Dragging holds the bar itself: what was under the pointer stays under it, up to an end of the recording. */
  #dragTo(drag, dx) {
    if (!drag.moved) {
      drag.moved = true;
      // Take hold of the bar where it is, even in mid-glide.
      const view = this.#shown;
      const layout = this.#layout();
      drag.span = span(view);
      drag.anchor = positionAt(view, layout.ratioOf(this.#alongAt(drag.x)));
      drag.along = layout.place(drag.anchor * this.#duration);
    }
    const width = this.#segments.getBoundingClientRect().width || 1;
    this.#moveView(this.#holding(drag.span, drag.anchor, drag.along + dx / width));
  }

  #onPointerMove = event => {
    const drag = this.#drag;
    if (drag?.id === event.pointerId) {
      const dx = event.clientX - drag.x;
      if (drag.moved || Math.abs(dx) >= DRAG_THRESHOLD_PX) this.#dragTo(drag, dx);
    }
    this.#trackPointer(event);
  };

  #onPointerUp = event => {
    const drag = this.#drag;
    if (drag?.id !== event.pointerId) return;
    this.#drag = null;
    if (drag.moved) {
      this.#suppressClick = true; // the click that ends a drag is not a seek
      this.#justDragged = true;
      this.#settle();
    }
  };

  #onKeyDown = event => {
    if (!this.#duration || this.hidden || event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) return;
    switch (event.code) {
      case 'KeyW':
      case 'KeyS':
      case 'KeyA':
      case 'KeyD':
        this.#keys.add(event.code);
        if (!this.#keysFrame) {
          this.#keysAt = performance.now();
          this.#keysFrame = requestAnimationFrame(this.#stepKeys);
        }
        break;
      case 'KeyV':
        this.revealPlayhead();
        break;
      case 'KeyG': {
        const chapter = this.#hover && chapterAt(this.#chapters, this.#hover.time);
        if (!chapter) return;
        this.#emit('seek', { time: chapter.start });
        break;
      }
      default:
        return;
    }
    // The key did something here, so it does nothing else on the page.
    event.preventDefault();
    event.stopPropagation();
  };

  #onKeyUp = event => {
    this.#keys.delete(event.code);
  };

  #releaseKeys = () => {
    this.#keys.clear();
    cancelAnimationFrame(this.#keysFrame);
    this.#keysFrame = 0;
  };

  /** Held keys zoom and pan at the same speed whatever the frame rate. */
  #stepKeys = now => {
    this.#keysFrame = 0;
    if (!this.#keys.size || !this.#duration) return;
    // A stalled tab resumes with one ordinary step, not one huge one.
    const frames = Math.min(now - this.#keysAt, 100) / FRAME_MS;
    this.#keysAt = now;

    let view = this.#shown;      // what is seen, even in mid-glide
    if (this.#keys.has('KeyW')) view = this.#zoomed(view, 1 - KEY_ZOOM * frames);
    if (this.#keys.has('KeyS')) {
      this.#zoomingOut = true;
      view = this.#zoomed(view, 1 + KEY_ZOOM * frames);
    }
    if (this.#keys.has('KeyA')) {
      this.#panning = true;
      view = pan(view, -KEY_PAN * frames * span(view));
    }
    if (this.#keys.has('KeyD')) {
      this.#panning = true;
      view = pan(view, KEY_PAN * frames * span(view));
    }
    this.#moveView(view);
    this.#keysFrame = requestAnimationFrame(this.#stepKeys);
  };

  /** Keys zoom around the pointer, else the playhead if it is in view, else the middle. */
  #anchorAlong() {
    if (this.#pointer) return this.#pointer.at;
    const across = this.#layout().place(this.#time);
    return across >= 0 && across <= 1 ? across : 0.5;
  }

  /** The user moved the window: it shows at once, which ends any glide and pauses following. */
  #moveView(view) {
    this.#movedAt = performance.now();
    this.#jump(view);
    this.#emit('interaction', null);
    this.#settle();
  }

  /** Show `view` now. */
  #jump(view) {
    cancelAnimationFrame(this.#motionFrame);
    this.#motionFrame = 0;
    this.#slide = null;
    const moved = !sameWindow(view, this.#view);
    this.#view = view;
    this.#shown = view;
    this.#draw();
    if (moved) this.#emit('zoom', view);
  }

  /** Glide to `view`, as Zanshin does: 0.3 s, easing in and out. */
  #slideTo(view) {
    if (sameWindow(view, this.#view)) return;
    if (REDUCED.matches) {
      this.#jump(view);
      return;
    }
    this.#view = view;
    this.#slide = { from: this.#shown, at: 0, wait: 0, length: SLIDE_MS };
    if (!this.#motionFrame) this.#motionFrame = requestAnimationFrame(this.#stepSlide);
    this.#emit('zoom', view);
  }

  #stepSlide = now => {
    this.#motionFrame = 0;
    const slide = this.#slide;
    if (!slide) return;
    slide.at ||= now;           // a glide starts with the first frame it is drawn in
    const share = Math.min(1, (now - slide.at - slide.wait) / slide.length);
    if (share <= 0) {           // not under way yet
      this.#motionFrame = requestAnimationFrame(this.#stepSlide);
      return;
    }
    const eased = share < 0.5 ? 4 * share ** 3 : 1 - (-2 * share + 2) ** 3 / 2;
    if (share >= 1) {
      this.#slide = null;
      this.#shown = this.#view;
    } else {
      this.#shown = this.#between(slide.from, this.#view, eased);
      this.#motionFrame = requestAnimationFrame(this.#stepSlide);
    }
    this.#draw();
  };

  /**
   * The window `share` of the way from one window to another. The window's
   * width goes evenly from the one to the other, and so does the place on the
   * bar of the glide's still point (see stillPoint); the window is the one
   * that has that point there.
   *
   * Where time runs evenly that is the same as taking both ends of the window
   * evenly from one to the other. In the YouTube look it is not. Every gap
   * that goes out of sight at an end hands its width back to the recording,
   * and with the ends taken evenly each one pushed everything a few pixels
   * towards its end of the bar: on a recording with many chapters, now left
   * and now right, many times in one glide. Held at the still point, a gap
   * that goes only moves things on the way they were going.
   */
  #between(from, to, share) {
    const mix = (a, b) => a + (b - a) * share;
    const anchor = stillPoint(from, to);
    const seconds = anchor * this.#duration;
    const along = mix(this.#layoutOf(from).place(seconds), this.#layoutOf(to).place(seconds));
    return this.#holding(mix(span(from), span(to)), anchor, along);
  }

  /** Bring the tooltip back once panning, dragging and zooming out have stopped for a moment. */
  #settle() {
    clearTimeout(this.#settleTimer);
    this.#settleTimer = setTimeout(() => {
      this.#panning = false;
      this.#zoomingOut = false;
      this.#justDragged = false;
      this.#showTooltip();
    }, SETTLE_MS);
  }

  /*
   * =========================================================
   *   Following the playhead
   * =========================================================
   */

  /**
   * Keeps the playhead in a zoomed window: nearing the right edge, or jumping
   * out of view by a seek, slides the window on. If the user moved the window
   * away from the playhead, it stays where they put it.
   */
  #follow() {
    if (!this.#duration) return;
    const position = this.#time / this.#duration;
    const across = locate(this.#view, position);
    const inView = across >= 0 && across <= 1;
    const dragging = this.#drag?.moved === true;
    const settled = performance.now() - this.#movedAt > FOLLOW_PAUSE_MS;

    if (settled && inView) {
      if (across <= FOLLOW_EDGE) {
        this.#armed = true;
      } else if (this.#armed && !dragging) {
        this.#armed = false;
        this.#slideTo(reveal(this.#view, position, FOLLOW_LEAD));
      }
    } else if (settled && this.#inView && !dragging) {
      this.#slideTo(reveal(this.#view, position, FOLLOW_LEAD));
    } else {
      this.#armed = true;
    }
    this.#inView = inView;
  }

  /*
   * =========================================================
   *   Helpers
   * =========================================================
   */

  /** How far along the bar a viewport x is, from 0 to 1. */
  #alongAt(clientX) {
    const { left, width } = this.#segments.getBoundingClientRect();
    return width > 0 ? Math.min(1, Math.max(0, (clientX - left) / width)) : 0;
  }

  /**
   * How far across the window shown the time at a viewport x is, from 0 to 1.
   * That is how far along the bar the x is, except in the YouTube look, where
   * chapter gaps take up room between the times.
   */
  #ratioAt(clientX) {
    return this.#layout().ratioOf(this.#alongAt(clientX));
  }

  /** The same for the pointer where it rests, worked out afresh: the bar may have moved under it. */
  #pointerRatio() {
    return this.#layout().ratioOf(this.#pointer.at);
  }

  #timeAt(clientX) {
    return positionAt(this.#shown, this.#ratioAt(clientX)) * this.#duration;
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

/** Register the element once; safe to call again. */
export function defineSegmentsBar() {
  if (!customElements.get(TAG)) customElements.define(TAG, SegmentsBar);
  return TAG;
}

function el(tag, className) {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

function svg(tag, attributes = {}) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

/**
 * The place in the recording that a glide from one window to another leaves
 * where it is: as far across the one as across the other. A glide that only
 * moves along has none, and one that zooms may have it out of sight; the
 * middle of where the glide is going stands in for it then.
 */
function stillPoint(from, to) {
  const grown = span(to) - span(from);
  if (Math.abs(grown) > 1e-9) {
    const point = (from.start * span(to) - to.start * span(from)) / grown;
    const across = locate(from, point);
    if (across >= 0 && across <= 1) return point;
  }
  return (to.start + to.end) / 2;
}

/** Whether the key press belongs to a text field rather than to the bar. */
function isTyping(event) {
  const target = event.composedPath()[0];
  return target instanceof Element &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

/*
 * A height on its way: `value` runs from `from` to `to`, both 0 or 1 or a
 * point between where it was turned round, as a CSS transition would take it.
 */
function still(value) {
  return { value, from: value, to: value, at: 0, length: 0 };
}

/**
 * The same height headed for `to`, from where it is. Turned round part-way it
 * takes only as long as it had come, as a CSS transition does.
 */
function headed(move, to) {
  if (move.to === to) return move;
  return { value: move.value, from: move.value, to, at: 0, length: GROW_MS * Math.abs(to - move.value) };
}

/** Where the height is at the frame drawn at `now`; whether it has further to go. */
function advance(move, now) {
  if (move.value === move.to) return false;
  move.at ||= now;              // as a transition, it starts with the first frame it is drawn in
  const share = move.length > 0 ? Math.min(1, (now - move.at) / move.length) : 1;
  move.value = share >= 1 ? move.to : move.from + (move.to - move.from) * GROW_EASE(share);
  return move.value !== move.to;
}

function arrive(move) {
  move.value = move.to;
}

/** CSS's cubic-bezier(x1, y1, x2, y2) as a function of the share of the time gone. */
function bezier(x1, y1, x2, y2) {
  const along = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  return share => {
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step += 1) {
      const middle = (low + high) / 2;
      if (along(x1, x2, middle) < share) low = middle;
      else high = middle;
    }
    return along(y1, y2, (low + high) / 2);
  };
}

/** Seconds without floating-point dust, for attributes. */
const tidy = seconds => Math.round(seconds * 1e4) / 1e4;

/** Pixels to the hundredth, for styles. */
const pixels = value => Math.round(value * 100) / 100;
