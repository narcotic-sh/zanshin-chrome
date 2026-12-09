// Page-world side of the extension on YouTube watch pages.
//
// A button among the player's controls identifies the speakers of the video:
// the extension streams the original audio into the local diarizer (see
// page/lookup.js and content-bridge.js) and keeps the result, so a video that
// was done once is ready every time it is opened again.
//
// A video with a result has a second button, which goes on to the next
// speaker's turn. The first button then shows and hides the segments bar: in
// place of the player's progress bar, fading in and out with the controls,
// broken at chapters, with YouTube's own preview pictures above the pointer.
// It looks like the player's own bar, or, if chosen in the panel's menu, like
// a brushed-metal rail. A page always opens with the bar hidden.
//
// A right-click on the first button opens the speakers panel, the Zanshin
// app's own, on the player above the button, and closes it again. What it
// sets up for a video (unchecked speakers skipped, silences skipped, speeds
// per speaker) is kept with the video and holds whether the bar shows or not,
// from the moment the page opens. The colours and the part of the recording
// the bar was left showing are kept with it too: a bar that comes up again
// glides back to that part, as Zanshin's does.
import { defineBarHaze } from './bar/haze.js';
import { LANE_INSET_PX, defineSegmentsBar } from './bar/segments-bar.js';
import * as bridge from './page/bridge.js';
import { createPlayerButton } from './page/button.js';
import { addStyle } from './page/dom.js';
import { diarizeVideo } from './page/lookup.js';
import { defineSpeakersPanel } from './page/panel.js';
import {
  COLOR_SET_COUNT, colorsForSet, formatDuration, nextSegmentStart, nextTurn, previousTurn, segmentIndexAt, skipTarget,
  speakerName, speakerStats,
} from './page/playback.js';
import {
  adShowing, chaptersOf, contentVideo, mountPoints, moviePlayer, seekTo, storyboardOf, watchedVideoId,
} from './page/youtube.js';

(() => {
  if (window.zanshinLoaded) return; // injected twice, e.g. after the extension was reloaded
  window.zanshinLoaded = true;

  // How far the top of the segments bar at rest is above the top of the player's own bar at rest.
  const RAISE_PX = { youtube: 4, metal: 13 };
  // The speakers panel sits above the button, this far above the control bar (the button's label,
  // page/button.js, is 11 px above it), clear of the segments bar at its tallest,
  const PANEL_GAP_PX = 24;
  const PANEL_EDGE_PX = 12;   // and no nearer than this to the player's sides.
  // It gives way to the bar's preview picture from this near, and comes back from a little further.
  const PANEL_YIELD_PX = 6;
  const PANEL_RETURN_PX = 10;

  addStyle('zanshin-player-style', `
    /* The segments bar takes the place of the player's progress bar, and gives it back during ads. */
    /* It is thicker than the player's own bar, and sits above that bar's bottom edge: all that
       is thicker is so upwards, and more, and the picture above the pointer goes up with it. */
    .ytp-progress-bar-container > zanshin-segments-bar { position: absolute; left: 0; right: 0; bottom: 2px;
      opacity: 0; pointer-events: none; transition: opacity 0.25s ease; }
    .ytp-progress-bar-container > zanshin-segments-bar[variant="metal"] { bottom: 1px; }
    /* The tooltips of the controls, the player's and ours (page/button.js), keep their distance
       from the bar: they go up by as much as the segments bar's top is above the player's bar's. */
    #movie_player.zanshin-bar-on { --zanshin-raise: ${RAISE_PX.youtube}px; }
    #movie_player.zanshin-bar-on:has(zanshin-segments-bar[variant="metal"]) { --zanshin-raise: ${RAISE_PX.metal}px; }
    #movie_player.zanshin-bar-on > .ytp-tooltip.ytp-bottom:not(.ytp-preview) { margin-top: calc(-1 * var(--zanshin-raise)); }
    .ytp-progress-bar-container.zanshin-on > zanshin-segments-bar { opacity: 1; pointer-events: auto; }
    @starting-style { .ytp-progress-bar-container.zanshin-on > zanshin-segments-bar { opacity: 0; } }
    .ytp-progress-bar-container > :not(zanshin-segments-bar) { transition: opacity 0.25s ease; }
    .ytp-progress-bar-container.zanshin-on > :not(zanshin-segments-bar) { opacity: 0 !important;
      pointer-events: none !important; }
    /* SponsorBlock draws its segments into the progress bar. They stay, as a line under the
       segments bar and as long as the recording's stretch of it (the metal rail's ends are bare),
       while that shows the whole video. */
    .ytp-progress-bar-container.zanshin-on > .ytp-progress-bar:has(> #previewbar) { opacity: 1 !important; }
    .ytp-progress-bar-container.zanshin-on > .ytp-progress-bar:has(> #previewbar) > :not(#previewbar) { opacity: 0 !important; }
    .ytp-progress-bar-container.zanshin-on #previewbar { transform: none !important; top: auto !important;
      bottom: -6px !important; height: 3px !important; left: 0 !important; width: 100% !important;
      border-radius: 2px; overflow: hidden; transition: opacity 0.2s ease; }
    .ytp-progress-bar-container.zanshin-on:has(> zanshin-segments-bar[variant="metal"]) #previewbar {
      left: ${LANE_INSET_PX}px !important; width: calc(100% - ${2 * LANE_INSET_PX}px) !important; }
    .ytp-progress-bar-container.zanshin-on.zanshin-zoomed #previewbar { opacity: 0 !important; }
  `);

  const PREVIEW_BOX = { width: 240, height: 135 };
  const SAVE_DELAY_MS = 400;
  const freshState = () => ({
    hidden: [], speeds: {}, speedsOn: false, skipSilences: false, autoSkip: null, colorSet: 0, zoom: null,
  });

  /*
   * =========================================================
   *   Parts
   * =========================================================
   */

  const bar = document.createElement(defineSegmentsBar());
  bar.thumbnailSize = PREVIEW_BOX;
  // The picture is blurred round the bar. That is a part of its own, outside the controls: see bar/haze.js.
  const haze = document.createElement(defineBarHaze());
  haze.target = bar;
  const panel = document.createElement(defineSpeakersPanel());
  const button = createPlayerButton({ onClick: onButton, onMenu: onPanel, onNext: () => turn(1), onPrevious: () => turn(-1) });

  // What happens on the bar and the panel is theirs: the player underneath
  // must not also seek, pause, open its menu or go full screen.
  for (const part of [bar, panel]) {
    for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu',
      'touchstart', 'touchend', 'wheel']) {
      part.addEventListener(type, event => event.stopPropagation());
    }
  }

  /*
   * =========================================================
   *   The video on this page
   * =========================================================
   */

  // { id, status: 'idle' | 'working' | 'ready' | 'error', result, state, run, error, ... }
  let session = null;
  let prefs = { look: 'youtube' };
  let barOn = false;      // whether the segments bar shows for this video; what the panel set up holds either way
  let panelOpen = false;  // whether the speakers panel is up, which it is only while the bar shows
  let yielding = false;   // whether it is out of the way of the bar's preview picture just now

  /** The bar looks like the player's own unless the metal rail was chosen. */
  function applyLook() {
    const look = prefs.look === 'metal' ? 'metal' : 'youtube';
    if (bar.getAttribute('variant') !== look) bar.setAttribute('variant', look);
    panel.look = look;
  }
  applyLook();

  function refresh() {
    const id = watchedVideoId();
    if (id !== (session?.id ?? null)) {
      leave();
      if (id) {
        session = { id, status: 'idle', result: null, state: freshState(), run: null, error: '' };
        restore(session);
      }
    }
    mount();
    render();
  }

  /** A video that was done before comes back with what was chosen for it. */
  async function restore(mine) {
    let found;
    try {
      found = await bridge.call('load', mine.id);
    } catch {
      return; // The extension is gone (reloaded or removed); the button still explains itself when clicked.
    }
    if (session !== mine) return;
    if (found.prefs) prefs = found.prefs;
    applyLook();
    if (found.result && mine.status === 'idle') adopt(mine, found.result, found.state, { fresh: false });
  }

  function leave() {
    if (!session) return;
    session.run?.abort();
    restoreRate(session);
    clearTimeout(saveTimer);
    if (session.dirty) saveNow(session);
    session = null;
    show(false, false);
    bar.recording = null;
    panel.remove();
  }

  function adopt(mine, result, state, { fresh }) {
    mine.result = result;
    mine.state = state ?? freshState();
    mine.status = 'ready';
    mine.error = '';
    mine.stats = speakerStats(result.segments, result.durationSeconds);
    mine.hovered = null;
    mine.pointed = null;
    mine.current = undefined;
    mine.savedHidden = null;
    mine.lastSkip = null;
    mine.skip = null;
    // Speakers the stored choices name but this result does not have are forgotten.
    const known = new Set(mine.stats.map(stat => stat.speaker));
    mine.state.hidden = mine.state.hidden.filter(speaker => known.has(speaker));
    if (mine.state.hidden.length >= known.size) mine.state.hidden = [];

    bar.recording = { segments: result.segments, colors: colorsOf(mine), duration: result.durationSeconds };
    panel.speakers = mine.stats.map(stat => ({ id: stat.speaker, name: speakerName(stat.speaker), seconds: stat.seconds, share: stat.share }));
    refreshExtras();
    for (const delay of [1500, 5000]) setTimeout(() => { if (session === mine) refreshExtras(); }, delay);
    mount();
    // Speeds per speaker take the player's speed over, and hand it back when they go.
    if (mine.state.speedsOn) mine.baseRate ??= moviePlayer()?.getPlaybackRate?.() ?? 1;
    // A fresh result shows itself on the bar; one from before waits for the button, with its choices in force.
    show(fresh, false);
    moveOn(mine);
  }

  const colorsOf = mine => colorsForSet(mine.result.speakerColors, mine.state.colorSet);

  /** Chapters and preview pictures come from YouTube, which may have them a moment after the page. */
  function refreshExtras() {
    if (!session?.result) return;
    const duration = session.result.durationSeconds;
    bar.chapters = chaptersOf(session.id, duration);
    bar.thumbnails = storyboardOf(session.id, duration, PREVIEW_BOX.width);
  }

  /*
   * =========================================================
   *   Identifying speakers
   * =========================================================
   */

  function onButton() {
    if (!session) return;
    if (session.status === 'working') session.run.abort();
    else if (session.status === 'ready') show(!barOn, false);
    else identify(session);
  }

  /** A right-click on the button: the speakers panel, and the bar with it; again, and the panel goes. */
  function onPanel() {
    if (session?.status !== 'ready') return false;
    show(true, !panelOpen);
    return true;
  }

  const PHASES = {
    prepare: () => 'Finding the audio',
    models: status => (/Downloading/.test(status.message) ? 'Downloading models · ' + status.message.split('Downloading ')[1] : 'Loading models'),
    audio: () => 'Reading the audio',
    diarize: (status, duration) => (duration > 0 && status.fraction !== null
      ? `Listening · ${formatDuration(status.fraction * duration)} of ${formatDuration(duration)}` : 'Listening'),
    cluster: () => 'Telling the speakers apart',
    finish: () => 'Finishing',
  };
  // The ring follows the listening, which is nearly all of the work; what comes after is short.
  const progressOf = status => ({
    diarize: status.fraction === null ? null : 0.02 + 0.93 * status.fraction,
    cluster: 0.96,
    finish: 0.99,
  }[status.phase] ?? null);

  async function identify(mine) {
    const run = new AbortController();
    const previous = mine.status;
    mine.run = run;
    mine.status = 'working';
    mine.progress = null;
    mine.detail = PHASES.prepare();
    mine.error = '';
    render();
    const started = performance.now();
    try {
      const duration = moviePlayer()?.getDuration?.() ?? 0;
      const result = await diarizeVideo(mine.id, run.signal, status => {
        if (session !== mine || mine.run !== run) return;
        mine.progress = progressOf(status);
        mine.detail = (PHASES[status.phase] ?? PHASES.prepare)(status, duration);
        button.element.dataset.status = status.message;
        render();
      });
      if (session !== mine) return;
      mine.run = null;
      button.element.dataset.status = `Complete · ${result.source} · ${((performance.now() - started) / 1000).toFixed(1)} s`;
      restoreRate(mine);
      // A fresh result starts from fresh choices, except the colours someone had picked.
      adopt(mine, result, { ...freshState(), colorSet: mine.state.colorSet }, { fresh: true });
      mine.dirty = true;
      saveNow(mine);
    } catch (error) {
      if (session !== mine) return;
      mine.run = null;
      if (mine.result) {
        // Identifying again failed or was cancelled: what was there stays.
        mine.status = 'ready';
        render();
        button.flash(run.signal.aborted ? 'Cancelled' : 'Couldn’t identify again');
      } else if (run.signal.aborted) {
        mine.status = previous === 'error' ? 'idle' : previous;
        render();
        button.flash('Cancelled');
      } else {
        mine.status = 'error';
        mine.error = plainReason(error);
        button.element.dataset.status = 'Failed · ' + error.message;
        render();
      }
    } finally {
      run.abort();
    }
  }

  /** The many technical reasons, reduced to one a person can act on. */
  function plainReason(error) {
    const message = String(error?.message || error);
    if (/not responding/i.test(message)) return 'The extension was updated. Reload the page';
    if (/WebGPU|not supported|unsupported/i.test(message)) return 'This browser cannot run the speaker model (WebGPU is needed)';
    if (/no finite audio|isLive|live/i.test(message)) return 'Live videos cannot be analysed';
    if (/Failed to fetch|NetworkError|network/i.test(message)) return 'The audio could not be downloaded. Check the connection';
    return 'The audio could not be read';
  }

  /*
   * =========================================================
   *   Placing the parts
   * =========================================================
   */

  let mountTimer = 0;

  /** Put button, bar and panel where they belong; try again shortly while the page is still building. */
  function mount() {
    clearTimeout(mountTimer);
    if (!session) {
      button.unmount();
      bar.remove();
      haze.remove();
      return;
    }
    const { controls, chrome, progress } = mountPoints();
    if (controls && chrome) button.mount(controls, chrome);
    if (progress && bar.parentElement !== progress) progress.append(bar);
    // The haze lies right under the controls: before them among what they are in, and as high in the stack.
    if (chrome && haze.nextElementSibling !== chrome) {
      chrome.before(haze);
      haze.style.zIndex = getComputedStyle(chrome).zIndex;
    }
    let settled = Boolean(controls && chrome && progress);
    if (session.result) settled = placePanel() && settled;
    if (!settled) mountTimer = setTimeout(mount, 500);
    showBar(barWanted());
  }

  /**
   * The speakers panel is on the player, centred above our button as far as the
   * player's sides allow, over where the button's label would be (and as much
   * higher as the label is while the segments bar shows).
   */
  let placedAt = 0;
  function placePanel() {
    placedAt = performance.now();
    if (!session?.result) return true;
    const { player, chrome } = mountPoints();
    if (!player || !chrome || !button.element.isConnected) return false;
    if (panel.parentElement !== player) player.append(panel);
    // Hidden controls are no measure of where they are.
    if (!panelOpen || player.classList.contains('ytp-autohide')) return true;
    const from = player.getBoundingClientRect();
    const at = button.element.getBoundingClientRect();
    const width = panel.offsetWidth;
    const centred = at.left + at.width / 2 - from.left - width / 2;
    const left = `${Math.round(Math.max(PANEL_EDGE_PX, Math.min(from.width - width - PANEL_EDGE_PX, centred)))}px`;
    const bottom = `calc(${Math.round(from.bottom - chrome.getBoundingClientRect().top) + PANEL_GAP_PX}px + var(--zanshin-raise, 0px))`;
    if (panel.style.left !== left) panel.style.left = left;
    if (panel.dataset.bottom !== bottom) {
      panel.dataset.bottom = bottom;
      panel.style.bottom = bottom;
    }
    return true;
  }

  const barWanted = () => Boolean(session?.result) && barOn && !adShowing();

  function showBar(shown) {
    const progress = bar.parentElement;
    progress?.classList.toggle('zanshin-on', shown && bar.isConnected);
    moviePlayer()?.classList.toggle('zanshin-bar-on', shown && bar.isConnected);
    for (const other of document.querySelectorAll('.ytp-progress-bar-container.zanshin-on')) {
      if (other !== progress) other.classList.remove('zanshin-on');
    }
    bar.hidden = !shown;
  }

  /**
   * Show the segments bar in the progress bar's place, with or without the
   * panel, or hide both: the player's own bar again. Playback goes on as the
   * panel has it either way.
   */
  function show(on, panels) {
    const was = barOn;
    barOn = Boolean(on) && Boolean(session?.result);
    panelOpen = barOn && Boolean(panels);
    panel.open = panelOpen && !adShowing();
    // A bar that comes up again goes back to the part of the recording it was left showing.
    if (barOn && !was && session.state.zoom) bar.restoreZoom(session.state.zoom);
    showBar(barWanted());
    placePanel();
    render();
  }

  /*
   * =========================================================
   *   Showing the state
   * =========================================================
   */

  function render() {
    if (!session) return;
    if (session.status === 'working') button.setWorking(session.progress, session.detail);
    else if (session.status === 'ready') button.setReady(barOn, true);
    else if (session.status === 'error') { if (button.element.dataset.state !== 'error') button.setError(session.error); }
    else button.setIdle();
    button.element.dataset.video = session.id;
    button.setNext(Boolean(session.result));
    button.setPanel(panelOpen);
    if (!session.result) return;

    const { state } = session;
    const colors = colorsOf(session);
    bar.colors = colors;
    bar.hiddenSpeakers = state.hidden;
    bar.highlightedSpeaker = session.pointed;
    const autoSkip = state.autoSkip ?? true;
    panel.sync({
      colors,
      hidden: state.hidden,
      speeds: state.speeds,
      speedsOn: state.speedsOn,
      skipSilences: state.skipSilences,
      autoSkip,
      current: session.current ?? null,
      playing: session.playing === true,
      pointed: session.hovered,
    });
  }

  const skipOptions = mine => ({
    duration: mine.result.durationSeconds,
    hidden: new Set(mine.state.hidden),
    autoSkip: mine.state.hidden.length > 0 && (mine.state.autoSkip ?? true),
    skipSilences: mine.state.skipSilences,
  });

  /*
   * =========================================================
   *   Remembering choices
   * =========================================================
   */

  let saveTimer = 0;

  function changed() {
    if (!session?.result) return;
    session.skip = null; // the choices the skipping works from have changed
    keep(session);
    render();
  }

  /** Save what was chosen for the video, a moment from now. */
  function keep(mine) {
    mine.dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveNow(mine), SAVE_DELAY_MS);
  }

  function saveNow(mine) {
    mine.dirty = false;
    bridge.call('saveState', mine.id, mine.state).catch(() => {});
  }

  /*
   * =========================================================
   *   The panel's controls
   * =========================================================
   */

  function setHidden(mine, hidden) {
    const all = mine.stats.map(stat => stat.speaker);
    mine.state.hidden = all.filter(speaker => hidden.includes(speaker));
    if (mine.state.hidden.length >= all.length) mine.state.hidden = []; // never nobody
    // Skipping unchecked speakers is on from the first one unchecked, and
    // forgotten again once all are back.
    if (!mine.state.hidden.length) mine.state.autoSkip = null;
    changed();
    moveOn(mine);
  }

  function toggleSpeaker(mine, speaker) {
    mine.savedHidden = null;
    const hidden = mine.state.hidden;
    setHidden(mine, hidden.includes(speaker) ? hidden.filter(other => other !== speaker) : [...hidden, speaker]);
  }

  function soloSpeaker(mine, speaker) {
    mine.savedHidden = null;
    setHidden(mine, mine.stats.map(stat => stat.speaker).filter(other => other !== speaker));
  }

  /** Everyone back for a moment, and the same choice again: C in Zanshin. */
  function toggleEveryone(mine) {
    if (mine.savedHidden) {
      const saved = mine.savedHidden;
      mine.savedHidden = null;
      mine.state.hidden = saved.hidden;
      mine.state.autoSkip = saved.autoSkip;
      changed();
      moveOn(mine);
    } else if (mine.state.hidden.length) {
      mine.savedHidden = { hidden: mine.state.hidden, autoSkip: mine.state.autoSkip };
      mine.state.hidden = [];
      changed();
    }
  }

  function setSpeeds(mine, on) {
    if (on === mine.state.speedsOn) return;
    mine.state.speedsOn = on;
    if (on) mine.baseRate = moviePlayer()?.getPlaybackRate?.() ?? 1;
    else restoreRate(mine);
    changed();
  }

  /** Hand the player back the speed it had before speeds per speaker took over. */
  function restoreRate(mine) {
    if (mine.baseRate === undefined || mine.baseRate === null) return;
    const player = moviePlayer();
    if (player?.getPlaybackRate?.() !== mine.baseRate) player?.setPlaybackRate?.(mine.baseRate);
    mine.baseRate = null;
  }

  panel.addEventListener('action', ({ detail }) => {
    const mine = session;
    if (!mine?.result) return;
    switch (detail.type) {
      case 'toggle': toggleSpeaker(mine, detail.speaker); break;
      case 'solo': soloSpeaker(mine, detail.speaker); break;
      case 'next': {
        if (mine.state.hidden.includes(detail.speaker)) break;
        const start = nextSegmentStart(mine.result.segments, detail.speaker, contentVideo()?.currentTime ?? 0);
        if (start !== null) seek(start);
        break;
      }
      case 'point':
        mine.pointed = detail.speaker;
        bar.highlightedSpeaker = detail.speaker;
        break;
      case 'speed':
        mine.state.speeds = { ...mine.state.speeds, [detail.speaker]: detail.speed };
        changed();
        break;
      case 'speeds': setSpeeds(mine, !mine.state.speedsOn); break;
      case 'silences': mine.state.skipSilences = !mine.state.skipSilences; changed(); moveOn(mine); break;
      case 'autoskip': mine.state.autoSkip = !(mine.state.autoSkip ?? true); changed(); moveOn(mine); break;
      case 'colors': mine.state.colorSet = (mine.state.colorSet + 1) % COLOR_SET_COUNT; changed(); break;
      case 'reset-colors': mine.state.colorSet = 0; changed(); break;
      case 'look':
        prefs = { ...prefs, look: prefs.look === 'metal' ? 'youtube' : 'metal' };
        applyLook();
        bridge.call('savePrefs', prefs).catch(() => {});
        break;
      // The panel makes way for the button, which shows how far along it is.
      case 'rerun': show(barOn, false); identify(mine); break;
      case 'copy':
        navigator.clipboard.writeText(JSON.stringify(mine.result.segments, null, 2)).then(
          () => button.flash('Copied to the clipboard'), () => button.flash('Could not copy'));
        break;
      case 'remove': forget(mine); break;
    }
  });

  async function forget(mine) {
    try {
      await bridge.call('remove', mine.id);
    } catch {
      button.flash('Could not remove it');
      return;
    }
    if (session !== mine) return;
    restoreRate(mine);
    clearTimeout(saveTimer);
    Object.assign(mine, { status: 'idle', result: null, state: freshState(), dirty: false });
    show(false, false);
    bar.recording = null;
  }

  /*
   * =========================================================
   *   Following and steering playback
   * =========================================================
   */

  /**
   * As in Zanshin, a seek into what is being skipped lands at once where
   * playback would have jumped to, playing or not.
   */
  function seek(time) {
    const player = moviePlayer();
    const mine = session;
    const target = mine?.result ? skipTarget(mine.result.segments, time, { ...skipOptions(mine), minimum: 0 }) : time;
    if (!seekTo(target)) return;
    // As in Zanshin, seeking a video that has not been started starts it.
    if ([-1, 5].includes(player.getPlayerState?.())) player.playVideo?.();
  }

  /**
   * As in Zanshin, playback does not wait in what has just been set to be
   * skipped (the speaker of the moment unchecked, say): it goes on at once to
   * where it would have jumped to, playing or paused. A video that has not been
   * started stays where it is; steer() sees to it once it plays.
   */
  function moveOn(mine) {
    const video = contentVideo();
    if (mine !== session || !mine?.result || !video || video.ended) return;
    if ([-1, 5].includes(moviePlayer()?.getPlayerState?.())) return;
    const time = video.currentTime;
    const target = skipTarget(mine.result.segments, time, { ...skipOptions(mine), minimum: 0 });
    if (target === time) return;
    mine.lastSkip = { target, at: performance.now() };
    seekTo(target);
  }

  /**
   * On to the next speaker's turn, or back to the one before, as Zanshin's
   * button does. Speakers that are being skipped are passed over.
   */
  function turn(direction) {
    const mine = session;
    const video = contentVideo();
    if (!mine?.result || !video) return;
    const { hidden, autoSkip } = skipOptions(mine);
    const unheard = segment => autoSkip && hidden.has(segment.speaker);
    const target = (direction > 0 ? nextTurn : previousTurn)(mine.result.segments, video.currentTime, unheard);
    if (target !== null) seek(target);
  }

  /**
   * The player hides its controls from a resting pointer, except on its own
   * progress bar: ours counts too, and so do our buttons, and anywhere on the
   * player while the speakers are being identified, so that the progress can be
   * watched.
   */
  let wokenAt = 0;
  function keepControls() {
    if (performance.now() - wokenAt < 1000) return;
    wokenAt = performance.now();
    const player = moviePlayer();
    if (typeof player?.wakeUpControls === 'function') player.wakeUpControls();
    else player?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
  }

  bar.addEventListener('seek', ({ detail }) => seek(detail.time));
  // The part of the recording the bar shows is kept with the video, however it came to show it.
  bar.addEventListener('zoom', ({ detail }) => {
    if (!session?.result) return;
    session.state.zoom = detail.end - detail.start < 1 ? { start: detail.start, end: detail.end } : null;
    keep(session);
  });
  // Zooming and panning by key must be seen to be believed.
  bar.addEventListener('interaction', keepControls);
  bar.addEventListener('hover', ({ detail }) => {
    if (!session?.result) return;
    session.overBar = detail !== null;
    const hovered = detail?.speaker ?? null;
    if (hovered === session.hovered) return;
    session.hovered = hovered;
    render();
  });

  /** Skip what is not to be heard, and play each speaker at their speed. */
  function steer(video) {
    const mine = session;
    if (!mine?.result || video.paused || video.seeking || video.ended) return;
    const time = video.currentTime;
    const segments = mine.result.segments;
    mine.skip ??= skipOptions(mine);
    if (mine.skip.autoSkip || mine.skip.skipSilences) {
      const target = skipTarget(segments, time, mine.skip);
      // A seek takes a moment to land: the same jump is not asked for twice.
      const repeated = mine.lastSkip && mine.lastSkip.target === target && performance.now() - mine.lastSkip.at < 1500;
      if (target !== time && !repeated) {
        mine.lastSkip = { target, at: performance.now() };
        seekTo(target);
        return;
      }
    }
    if (mine.state.speedsOn) {
      const index = segmentIndexAt(segments, time);
      if (index >= 0) {
        const rate = mine.state.speeds[segments[index].speaker] ?? 1;
        const player = moviePlayer();
        if (player?.getPlaybackRate?.() !== rate) player?.setPlaybackRate?.(rate);
      }
    }
  }

  // The bar's playhead moves with every frame; steering also runs on the
  // video's own clock, which keeps ticking in a background tab.
  function frame() {
    requestAnimationFrame(frame);
    haze.follow();
    const mine = session;
    if (mine && (button.element.matches(':hover') || button.next.matches(':hover'))) keepControls();
    else if (mine?.status === 'working' && moviePlayer()?.matches(':hover')) keepControls();
    if (!mine?.result) return;
    const wanted = barWanted();
    if (wanted === bar.hidden) showBar(wanted);
    if (mine.overBar || (panelOpen && panel.matches(':hover'))) keepControls();
    // Once the player has put its controls away the panel is closed: it takes another right-click to bring it back.
    if (panelOpen && moviePlayer()?.classList.contains('ytp-autohide')) show(true, false);
    // The panel gives way to an ad, and follows the button it sits above.
    const panelWanted = panelOpen && !adShowing();
    if (panel.open !== panelWanted) panel.open = panelWanted;
    if (panelWanted && performance.now() - placedAt > 250) placePanel();
    // It also gives way to the bar's preview picture for as long as that would lie under it.
    const preview = panelWanted ? bar.previewBox : null;
    if (preview) {
      const own = panel.getBoundingClientRect();
      const near = yielding ? PANEL_RETURN_PX : PANEL_YIELD_PX;   // no flicker at the edge
      yielding = preview.right > own.left - near && preview.left < own.right + near &&
        preview.bottom > own.top - near && preview.top < own.bottom + near;
    } else {
      yielding = false;
    }
    if (panel.hasAttribute('yielding') !== yielding) panel.toggleAttribute('yielding', yielding);
    const view = bar.zoomWindow;
    bar.parentElement?.classList.toggle('zanshin-zoomed', view.end - view.start < 1 - 1e-9);
    const video = contentVideo();
    if (!video) return;
    bar.currentTime = video.currentTime;
    steer(video);
    const index = segmentIndexAt(mine.result.segments, video.currentTime);
    const current = index >= 0 ? mine.result.segments[index].speaker : null;
    const playing = !video.paused && !video.ended;
    if (current !== mine.current || playing !== mine.playing) {
      mine.current = current;
      mine.playing = playing;
      render();
    }
  }
  requestAnimationFrame(frame);

  document.addEventListener('timeupdate', event => {
    if (event.target === contentVideo()) steer(event.target);
  }, true);
  // A finished video shows the whole recording again.
  document.addEventListener('ended', event => {
    if (session?.result && event.target === contentVideo()) bar.resetZoom();
  }, true);
  document.addEventListener('loadedmetadata', () => refreshExtras(), true);
  document.addEventListener('yt-page-data-updated', () => { refreshExtras(); mount(); });
  document.addEventListener('fullscreenchange', () => mount());
  window.addEventListener('resize', () => placePanel());

  /*
   * =========================================================
   *   Keys
   * =========================================================
   */

  // As in Zanshin: X shows or hides the speaker under the pointer, O leaves
  // only them, C brings everyone back for a moment. They act only while the
  // pointer is on the bar or the panel, so that elsewhere the keys keep their
  // meaning on YouTube (C is captions).
  window.addEventListener('keydown', event => {
    const mine = session;
    if (!mine?.result || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (!['KeyX', 'KeyO', 'KeyC'].includes(event.code)) return;
    const target = event.composedPath()[0];
    if (target instanceof Element && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    const overPanel = panelOpen && panel.matches(':hover');
    if (!mine.overBar && !overPanel) return;
    const speaker = overPanel ? panel.hoveredSpeaker : mine.hovered;
    if (event.code === 'KeyC') toggleEveryone(mine);
    else if (!speaker) return;
    else if (event.code === 'KeyX') toggleSpeaker(mine, speaker);
    else soloSpeaker(mine, speaker);
    event.preventDefault();
    event.stopPropagation();
  }, true);

  // Escape closes the panel, once its own small menu is out of the way.
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panelOpen && !panel.menuOpen) show(true, false);
  }, true);

  document.addEventListener('yt-navigate-finish', refresh);
  window.addEventListener('pagehide', () => { if (session?.dirty) saveNow(session); });
  refresh();
})();
