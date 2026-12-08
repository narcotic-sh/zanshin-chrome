"""Exercise the built extension end to end on the original interview.

Build first (`pnpm build`), then run:

    uv run --python 3.15 --with playwright python3 tests/verify.py [--fail MODE]

The extension's offscreen document streams the audio from YouTube's CDN into
senko.wgsl and diarizes it. Playwright cannot script offscreen documents, so
fault injection runs in a temporary copy of dist/ whose offscreen page loads
one extra script; nothing test-only ships in the real build.

The run is driven as a user would: the button among the player's controls
starts it, the segments come from what the extension stored, the bar and the
speakers panel are checked on the page and against the player's own bar and
tooltips, and the tab is then closed and the video opened again to see that the
result is still there, its bar hidden until the button is clicked.
"""
import argparse
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from time import monotonic

from playwright.sync_api import sync_playwright

VIDEO_ID = "jPVQ0grpoTE"
DURATION = 2895.721
# Decoded 16 kHz duration differs slightly from the container's: codec
# priming, trimming and resampler drain.
DURATION_TOLERANCE = 0.25
MODES = ("auto", "retry", "format", "duration", "lookup", "media", "hls")

# Offscreen-side faults: CDN range requests. Only the injection is simulated;
# every byte that is accepted comes from YouTube.
OFFSCREEN_FAULTS = r'''(() => {
  const mode = SIMULATED_FAILURE;
  const original = window.fetch;
  const evidence = { counts: {}, urls: [], bytes: {}, denied: 0 };
  const report = () => chrome.runtime.sendMessage({ type: 'zanshin:test-evidence', evidence });
  window.fetch = async function (url, options) {
    const range = options?.headers?.Range;
    if (typeof url !== 'string' || !range) return original.apply(this, arguments);
    const vision = new URL(url).searchParams.get('c') === 'VISIONOS';
    let index = evidence.urls.indexOf(url);
    if (index < 0) index = evidence.urls.push(url) - 1;
    const key = index + ' ' + range;
    evidence.counts[key] = (evidence.counts[key] || 0) + 1;
    const retryOnce = mode === 'retry' && index === 0 && range === 'bytes=2097152-4194303' && evidence.counts[key] === 1;
    if (retryOnce || (mode === 'media' && vision) || (mode === 'format' && index === 0)) {
      evidence.denied++;
      report();
      return new Response(null, { status: retryOnce ? 503 : 403 });
    }
    const response = await original.apply(this, arguments);
    if (response.status === 206) {
      const [start, end] = range.slice(6).split('-').map(Number);
      evidence.bytes[index] = (evidence.bytes[index] || 0) + end - start + 1;
    }
    report();
    return response;
  };
})();'''

# Page-side faults: player lookups.
PAGE_FAULTS = r'''(() => {
  const mode = SIMULATED_FAILURE;
  const original = window.fetch;
  window.fetch = async function (url, options) {
    if (typeof url !== 'string' || !url.includes('/youtubei/v1/player') || typeof options?.body !== 'string')
      return original.apply(this, arguments);
    const client = JSON.parse(options.body)?.context?.client?.clientName;
    if (client === 'VISIONOS' && mode === 'lookup') return new Response(null, { status: 503 });
    const response = await original.apply(this, arguments);
    if (!['VISIONOS', 'IOS_PRODUCER'].includes(client) || !response.ok) return response;
    const player = await response.clone().json();
    const formats = player.streamingData?.adaptiveFormats || [];
    if (client === 'VISIONOS' && mode === 'duration') {
      // One real, complete original recording with a mismatched expected timeline.
      player.videoDetails.lengthSeconds = String(Number(player.videoDetails.lengthSeconds) + 60);
      player.streamingData.adaptiveFormats = formats.filter(f =>
        f.itag === 251 && !f.isDrc && !f.isVb && f.audioTrack?.audioIsDefault !== false);
      if (!player.streamingData.adaptiveFormats.some(f => f.url)) throw Error('No duration test format');
    } else if (mode === 'hls') {
      for (const format of formats) delete format.url;
    } else {
      return response;
    }
    return new Response(JSON.stringify(player), { headers: { 'Content-Type': 'application/json' } });
  };
})();'''

EVIDENCE_LISTENER = '''
self.testEvidence = null;
chrome.runtime.onMessage.addListener(message => {
  if (message?.type === 'zanshin:test-evidence') self.testEvidence = message.evidence;
});
'''


def prepare_extension(directory, mode):
    built = Path(__file__).resolve().parents[1] / "dist"
    if not (built / "manifest.json").exists():
        raise SystemExit("dist/ is missing; run `pnpm build` first.")
    if mode == "auto":
        return built
    extension = directory / "extension"
    shutil.copytree(built, extension)
    (extension / "test-faults.js").write_text(OFFSCREEN_FAULTS.replace("SIMULATED_FAILURE", json.dumps(mode)))
    offscreen = extension / "offscreen.html"
    offscreen.write_text(offscreen.read_text().replace(
        '<script type="module"', '<script src="test-faults.js"></script>\n<script type="module"', 1))
    with (extension / "background.js").open("a") as f:
        f.write(EVIDENCE_LISTENER)
    return extension


CACHED_MODELS = """async () => {
  let files = 0, bytes = 0;
  for (const name of await caches.keys()) {
    if (!name.startsWith('senko-web:models:')) continue;
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      files += 1;
      bytes += Number(response.headers.get('x-senko-web-byte-length'));
    }
  }
  return { files, bytes };
}"""


def wait_for_prefetched_models(worker):
    """The install handler caches the manifest plus eight model files."""
    start = monotonic()
    while True:
        cached = worker.evaluate(CACHED_MODELS)
        if cached["files"] == 9:
            break
        if monotonic() - start > 120:
            raise TimeoutError(f"Install-time model prefetch did not finish: {cached}")
        worker.evaluate("() => new Promise(resolve => setTimeout(resolve, 250))")
    print(f"Models prefetched at install: {cached['files']} files, "
          f"{cached['bytes'] / 1e6:.1f} MB in {monotonic() - start:.1f} s")


def check_segments(result):
    segments = result["segments"]
    duration = result["durationSeconds"]
    if abs(duration - DURATION) > DURATION_TOLERANCE:
        raise ValueError(f"Decoded {duration:.3f} s; expected {DURATION} s")
    if not segments:
        raise ValueError("No speaker segments")
    speakers = {s["speaker"] for s in segments}
    if len(speakers) != result["speakerCount"]:
        raise ValueError(f"{len(speakers)} labelled speakers, reported {result['speakerCount']}")
    previous = 0.0
    for s in segments:
        if not (0 <= s["start"] < s["end"] <= duration + 0.01) or s["start"] < previous - 1e-6:
            raise ValueError(f"Malformed or unordered segment {s}")
        previous = s["start"]
    speech = sum(s["end"] - s["start"] for s in segments)
    print(f"{result['speakerCount']} speakers, {len(segments)} segments, {speech:.1f} s of speech, "
          f"{duration:.3f} s decoded")


def check_bar(bar, result, position):
    """The segments bar shows every speaker in a colour of its own and follows the video."""
    fills = bar["fills"]
    if not bar["shown"] or len(fills) != result["speakerCount"] or len(set(fills)) != len(fills) or "#777777" in fills:
        raise ValueError(f"The segments bar does not show one colour per speaker: {bar}")
    expected = 100 * position / result["durationSeconds"]
    if abs(bar["playhead"] - expected) > 1:
        raise ValueError(f"The bar's playhead is at {bar['playhead']}%, the video at {expected:.2f}%")
    if bar["height"] != 8 or bar["nativeOpacity"] != "0":
        raise ValueError(f"The bar is not in the progress bar's place: {bar}")
    print(f"Segments bar: {len(fills)} speaker colours {' '.join(fills)}, playhead at {bar['playhead']:.2f}%")


READ_BAR = """async () => {
    const container = document.querySelector('#movie_player .ytp-progress-bar-container');
    const bar = container.querySelector(':scope > zanshin-segments-bar');
    // The cross-fade with the player's progress bar takes a quarter of a second of rendered frames.
    const native = container.querySelector('.ytp-progress-bar');
    for (const start = performance.now(); performance.now() - start < 3000 && getComputedStyle(native).opacity !== '0';) {
        await new Promise(done => requestAnimationFrame(done));
    }
    return {
        shown: container.classList.contains('zanshin-on') && !bar.hidden,
        // One path per speaker in each chapter: the colours, once each.
        fills: [...new Set([...bar.shadowRoot.querySelectorAll('.segments path')].map(path => path.getAttribute('fill')))],
        playhead: parseFloat(bar.shadowRoot.querySelector('.playhead').style.left),
        height: bar.getBoundingClientRect().height,
        nativeOpacity: getComputedStyle(container.querySelector('.ytp-progress-bar')).opacity,
    };
}"""

READ_MARKERS = """() => {
    const player = document.querySelector('#movie_player');
    const middle = element => { const box = element.getBoundingClientRect(); return (box.left + box.right) / 2; };
    return {
        ours: middle(player.querySelector('zanshin-segments-bar').shadowRoot.querySelector('.playhead')),
        stock: middle(player.querySelector('.ytp-scrubber-container')),
    };
}"""
BAR_ON = "on => document.querySelector('#movie_player .ytp-progress-bar-container').classList.contains('zanshin-on') === on"


def check_markers(page, button):
    """The button swaps the segments bar for the player's own and back, and the playhead is in the same
    place on both: the bar is laid out as the player's is, chapter gaps and all."""
    ours = page.evaluate(READ_MARKERS)["ours"]
    button.click()
    page.wait_for_function(BAR_ON, arg=False, timeout=5000)
    if page.evaluate("() => document.querySelector('zanshin-speakers-panel')?.open"):
        raise ValueError("The button took the bar away but left the panel")
    stock = page.evaluate(READ_MARKERS)["stock"]
    button.click()
    page.wait_for_function(BAR_ON, arg=True, timeout=5000)
    if abs(ours - stock) > 1:
        raise ValueError(f"The bar's playhead is at {ours:.2f} px, the player's own at {stock:.2f} px")
    print(f"Playhead: at {ours:.2f} px on the segments bar, {stock:.2f} px on the player's own")


READ_TIP = """ours => {
    const player = document.querySelector('#movie_player');
    const tip = ours ? player.querySelector('.zanshin-bubble') : player.querySelector('.ytp-tooltip:not(.ytp-preview)');
    const pill = ours ? tip : tip.querySelector('.ytp-tooltip-bottom-text');
    const style = getComputedStyle(pill), box = pill.getBoundingClientRect();
    return { shown: getComputedStyle(tip).opacity === '1' && getComputedStyle(tip).display !== 'none', bottom: box.bottom, height: box.height,
             look: [style.fontSize, style.fontWeight, style.lineHeight, style.color, style.padding, style.borderRadius,
                    style.backgroundColor, style.backdropFilter, style.textShadow].join(' | ') };
}"""


def check_tooltips(page, button):
    """The labels of our buttons are made like the player's own tooltips and sit at the same height; with
    the segments bar on, all of them are higher by what the bar's top is above the player's own bar's."""
    def tip(ours):
        # Settings: a tooltip of text alone, as ours are (a key's badge makes the others 2 px taller).
        target = button if ours else page.locator("#movie_player .ytp-settings-button")
        page.mouse.move(640, 300)
        target.hover()
        page.wait_for_timeout(600)
        got = page.evaluate(READ_TIP, ours)
        if not got["shown"]:
            raise ValueError(f"No tooltip on {'our' if ours else 'the settings'} button: {got}")
        return got
    stock_on, ours_on = tip(False), tip(True)
    button.click()
    page.wait_for_function(BAR_ON, arg=False, timeout=5000)
    ours_off, stock_off = tip(True), tip(False)
    button.click()
    page.wait_for_function(BAR_ON, arg=True, timeout=5000)
    page.mouse.move(640, 300)
    # Ours has a second line (the right-click), of the same 15 px.
    if ours_off["look"] != stock_off["look"] or ours_off["height"] != stock_off["height"] + 15:
        raise ValueError(f"Our label is not made like the player's tooltips:\n  {ours_off}\n  {stock_off}")
    for ours, stock, state in ((ours_off, stock_off, "off"), (ours_on, stock_on, "on")):
        if abs(ours["bottom"] - stock["bottom"]) > 0.5:
            raise ValueError(f"With the bar {state} our label ends at {ours['bottom']} px, the player's tooltips at {stock['bottom']} px")
    lifted = stock_off["bottom"] - stock_on["bottom"]
    if lifted != 4:
        raise ValueError(f"The player's tooltips are {lifted} px higher with the segments bar on, not 4")
    print(f"Tooltips: ours as the player's ({ours_off['look']}), both {lifted:g} px higher with the segments bar on")


# How tall the bar is under the pointer, frame by frame from the moment the pointer arrives there:
# the segments bar's piece (from the shape it is cut to) or the player's own chapter.
GROWTH = """({ ours, x }) => new Promise(done => {
    const player = document.querySelector('#movie_player');
    let height;
    if (ours) {
        const bar = player.querySelector('zanshin-segments-bar'), groove = bar.shadowRoot.querySelector('.groove');
        const left = bar.shadowRoot.querySelector('.segments').getBoundingClientRect().left;
        height = () => {
            for (const part of (groove.style.clipPath.match(/path\\("(.*)"\\)/)?.[1] ?? '').split('Z')) {
                const n = (part.match(/-?[\\d.]+/g) ?? []).map(Number);      // M from top H to … V/A … bottom H from
                const [from, top, to] = n, bottom = /A/.test(part.split('H')[1]) ? n[9] : n[3];
                if (n.length && x - left >= from - 3 && x - left <= to + 3) return bottom - top;
            }
            return NaN;
        };
    } else {
        const list = [...player.querySelectorAll('.ytp-chapter-hover-container')].find(chapter => {
            const box = chapter.getBoundingClientRect(); return x >= box.left && x <= box.right; }).querySelector('.ytp-progress-list');
        height = () => list.getBoundingClientRect().height;
    }
    // The first height is read now, before the pointer moves: the next frame may already show it moved.
    const start = performance.now(), frames = [[0, height()]];
    const tick = now => { frames.push([now - start, height()]); if (now - start < 450) requestAnimationFrame(tick); else done(frames); };
    requestAnimationFrame(tick);
})"""


def check_growth(page, button):
    """The segments bar grows under the pointer along the same curve as the player's own bar. When the
    pointer leaves, the player's drops the hovered chapter's extra height at once; ours eases all the
    way down."""
    box = page.evaluate("""() => { const r = document.querySelector('#movie_player .ytp-progress-bar-container').getBoundingClientRect();
        return [r.left, r.top, r.width, r.height]; }""")
    x, y = box[0] + box[2] * 0.4, box[1] + box[3] / 2 - 2
    def curve(ours, enter):
        """[(ms since the last frame before the bar moved, share of the way from where it was to where it ends)],
        and the heights themselves."""
        page.mouse.move(*((x, y - 150) if enter else (x, y)))
        page.wait_for_timeout(500)
        page.evaluate("args => { window.zanshinGrowth = (" + GROWTH + ")(args); }", {"ours": ours, "x": x})
        page.mouse.move(*((x, y) if enter else (x, y - 150)))
        frames = page.evaluate("() => window.zanshinGrowth")
        first, last = frames[0][1], frames[-1][1]
        moved = next(i for i, (_, h) in enumerate(frames) if h != first)
        zero = frames[moved - 1][0]
        return [(t - zero, (h - first) / (last - first)) for t, h in frames[moved:]], [h for _, h in frames]
    def at(points, ms):
        if ms <= points[0][0]:
            return points[0][1]
        for (t0, v0), (t1, v1) in zip(points, points[1:]):
            if t0 <= ms <= t1:
                return v0 + (v1 - v0) * (ms - t0) / (t1 - t0)
        return points[-1][1]
    apart = lambda a, b: max(abs(at(a, ms) - at(b, ms)) for ms in range(40, 221, 20))
    grown, heights = curve(True, True)
    shrunk, left = curve(True, False)
    button.click()
    page.wait_for_function(BAR_ON, arg=False, timeout=5000)
    page.wait_for_timeout(400)
    stock_grown, stock_heights = curve(False, True)
    _, stock_left = curve(False, False)
    button.click()
    page.wait_for_function(BAR_ON, arg=True, timeout=5000)
    ends = lambda values: [round(values[0], 2), round(values[-1], 2)]
    if ends(heights) != [6, 12] or ends(stock_heights) != [4, 10] or ends(left) != [12, 6] or ends(stock_left) != [10, 4]:
        raise ValueError(f"Under the pointer the segments bar goes {ends(heights)} and back {ends(left)}, "
                         f"the player's own {ends(stock_heights)} and back {ends(stock_left)}")
    worst = apart(grown, stock_grown)
    if worst > 0.08:
        raise ValueError(f"The bar does not grow as the player's own does ({worst:.2f} apart):\n  {grown}\n  {stock_grown}")
    # Ours comes down the way it went up: never taller again, part-way for several frames, and about
    # as far along at the same times as when it grew (the two scales multiply, so not exactly).
    part_way = [h for h in left if 6.011 < h < 11.989]
    back = max(abs(at(shrunk, ms) - at(grown, ms)) for ms in range(40, 221, 20))
    if any(b > a + 0.011 for a, b in zip(left, left[1:])) or len(part_way) < 4 or back > 0.15:
        raise ValueError(f"On leaving, the segments bar does not ease down as it eased up ({back:.2f} apart): {left}")
    print(f"Growth under the pointer: 6 → 12 px on the player's own curve (within {worst:.2f} of it at every 20 ms), "
          f"and down again the same way when the pointer leaves ({len(part_way)} frames part-way)")


READ_PANEL = """() => {
    const panel = document.querySelector('zanshin-speakers-panel');
    if (!panel) return null;
    const box = element => element.getBoundingClientRect(), style = getComputedStyle(panel), own = box(panel);
    const at = box(document.querySelector('#movie_player .zanshin-button[data-state]'));
    const chrome = box(document.querySelector('#movie_player .ytp-chrome-bottom'));
    return {
        open: panel.open,
        home: panel.parentElement.id,
        seen: style.opacity === '1' && style.visibility === 'visible',
        onTop: document.elementFromPoint((own.left + own.right) / 2, (own.top + own.bottom) / 2) === panel,
        above: chrome.top - own.bottom,
        off: (own.left + own.right) / 2 - (at.left + at.right) / 2,
        size: [own.width, own.height],
        shares: [...panel.shadowRoot.querySelectorAll('.speaker .speaker-percentage')].map(share => share.textContent),
    };
}"""


def check_panel(page, button, speakers):
    """A right-click on the button puts the Zanshin app's speakers panel on the player above it, clear of
    the segments bar, with every speaker; another takes it away and leaves the bar."""
    button.click(button="right")
    page.wait_for_timeout(400)
    panel = page.evaluate(READ_PANEL)
    if not panel or not panel["open"] or not panel["seen"] or not panel["onTop"] or panel["home"] != "movie_player" \
            or len(panel["shares"]) != speakers or abs(panel["above"] - 28) > 0.5 or abs(panel["off"]) > 1:
        raise ValueError(f"The speakers panel did not come up above the button with every speaker: {panel}")
    button.click(button="right")
    page.wait_for_timeout(300)
    if page.evaluate("() => document.querySelector('zanshin-speakers-panel').open") or not page.evaluate(BAR_ON, True):
        raise ValueError("A second right-click should take the panel away and leave the segments bar")
    return panel


def stored_result(worker):
    """The diarization as the extension keeps it in chrome.storage.local."""
    key = f"video:{VIDEO_ID}"
    record = worker.evaluate("key => chrome.storage.local.get(key)", key).get(key)
    if not record:
        raise ValueError("Nothing was stored for the video")
    flat, speakers = record["segments"], record["speakers"]
    segments = [{"start": flat[i], "end": flat[i + 1], "speaker": speakers[flat[i + 2]]} for i in range(0, len(flat), 3)]
    return {"segments": segments, "speakerCount": len(speakers), "durationSeconds": record["duration"]}


def open_video(page):
    """Open the interview at 2:40 and hold it there, paused."""
    page.goto(f"https://www.youtube.com/watch?v={VIDEO_ID}&t=160s", wait_until="domcontentloaded")
    deadline = monotonic() + 30
    while not page.evaluate("""() => {
        const v = document.querySelector('#movie_player video');
        return v && v.currentTime >= 159 && v.readyState >= 3 && !v.seeking;
    }"""):
        if monotonic() >= deadline:
            seen = page.evaluate("""() => { const p = document.querySelector('#movie_player'), v = p?.querySelector('video');
                return { time: v?.currentTime, ready: v?.readyState, seeking: v?.seeking, state: p?.getPlayerState?.(),
                         ad: p?.classList.contains('ad-showing'), error: p?.querySelector('.ytp-error')?.innerText ?? null,
                         title: document.title }; }""")
            raise TimeoutError(f"Player did not load the interview: {seen}")
        page.wait_for_timeout(200)
    # Keep playback paused even if the site's startup code calls play again.
    page.evaluate("""() => {
        const video = document.querySelector('#movie_player video');
        video.pause();
        video.play = async () => {};
        video.addEventListener('play', () => video.pause());
    }""")


def run(directory, failure, reference, save, verbose=False):
    extension = prepare_extension(directory, failure)
    with sync_playwright() as playwright:
        context = playwright.chromium.launch_persistent_context(
            directory / "profile", channel="chromium", headless=True,
            args=[f"--disable-extensions-except={extension}", f"--load-extension={extension}"],
        )
        worker = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker")
        wait_for_prefetched_models(worker)
        page = context.pages[0]
        if failure != "auto":
            page.add_init_script(script=PAGE_FAULTS.replace("SIMULATED_FAILURE", json.dumps(failure)))
        open_video(page)
        button = page.locator("#movie_player .ytp-right-controls > .zanshin-button[data-state]")
        onward = page.locator("#movie_player .ytp-right-controls > .zanshin-next")
        button.wait_for()
        if onward.is_visible():
            raise ValueError("The next-speaker button is there before the speakers are known")
        if button.get_attribute("data-state") != "idle":
            raise ValueError("A video that was never done should offer to identify its speakers")
        # Let pending startup seeks settle before measuring movement caused by the run.
        page.wait_for_timeout(500)
        position = page.evaluate("document.querySelector('#movie_player video').currentTime")
        start = monotonic()
        button.click()
        messages = []
        percents = []
        while True:
            page.wait_for_timeout(250)
            message = button.get_attribute("data-status") or ""
            percent = button.locator(".zanshin-percent").text_content()
            if percent and (not percents or percents[-1] != percent):
                percents.append(percent)
            if message and (not messages or messages[-1] != message):
                messages.append(message)
                if verbose:
                    print(f"  [{monotonic() - start:6.1f}s] {message}", flush=True)
            if message.startswith("Complete"):
                break
            if message.startswith("Failed") or monotonic() - start > 900:
                raise RuntimeError(message or "Diarization timed out")
        elapsed = monotonic() - start
        if any("Downloading" in m for m in messages):
            raise ValueError("Models were downloaded on first use despite the install-time prefetch")
        after = page.evaluate("() => document.querySelector('#movie_player video').currentTime")
        if abs(after - position) > 0.25:
            raise ValueError(f"Playback moved from {position} to {after}")
        if button.get_attribute("data-state") != "ready":
            raise ValueError("The button does not show that the video is done")
        result = stored_result(worker)
        segments = result["segments"]
        bar = page.evaluate(READ_BAR)
        panel = page.evaluate(READ_PANEL)
        print(f"Click to segments: {elapsed:.2f}s. Player: {position:.3f}s → {after:.3f}s.")
        print("Progress:", " | ".join(messages[:3] + (["…"] if len(messages) > 6 else []) + messages[-3:]))
        print("Ring:", " ".join(percents[:4] + (["…"] if len(percents) > 8 else []) + percents[-4:]))
        print(message)
        if panel and panel["open"]:
            raise ValueError("The speakers panel should wait for a right-click on the button")
        panel = check_panel(page, button, result["speakerCount"])
        print(f"Speakers panel: on a right-click, {panel['size'][0]:g} × {panel['size'][1]:g} px above the button, "
              f"with {', '.join(panel['shares'])}")
        check_markers(page, button)
        check_tooltips(page, button)
        check_growth(page, button)

        # Close the tab, open the video again: the result is there without another run.
        page.close()
        page = context.new_page()
        open_video(page)
        button = page.locator("#movie_player .ytp-right-controls > .zanshin-button[data-state=ready]")
        onward = page.locator("#movie_player .ytp-right-controls > .zanshin-next")
        button.wait_for(timeout=10000)
        if button.get_attribute("data-status"):
            raise ValueError("The video was diarized again instead of being restored")
        # It comes back with the bar hidden: the player's own bar, with the two buttons.
        page.wait_for_timeout(1500)
        if page.evaluate(BAR_ON, True) or page.evaluate("() => document.querySelector('zanshin-speakers-panel')?.open") \
                or button.get_attribute("aria-pressed") != "false" or not onward.is_visible():
            raise ValueError("A video that was done before should open with the segments bar hidden")
        # The next-speaker button works all the same.
        now = page.evaluate("() => document.querySelector('#movie_player video').currentTime")
        current = next((s for s in segments if s["start"] <= now < s["end"]), None)
        expected = next(s["start"] for s in segments if s["start"] > now and s is not current)
        onward.click()
        page.wait_for_timeout(300)
        landed = page.evaluate("() => document.querySelector('#movie_player video').currentTime")
        if abs(landed - expected) > 0.05:
            raise ValueError(f"Next speaker went from {now:.2f} s to {landed:.2f} s, not to the next turn at {expected:.2f} s")
        button.click()
        again = page.evaluate(READ_BAR)
        if again["fills"] != bar["fills"] or not again["shown"]:
            raise ValueError(f"The stored result did not come back as it was: {again}")
        check_panel(page, button, result["speakerCount"])
        print(f"Reopened in a new tab: bar hidden, next speaker went {now:.2f} s → {landed:.2f} s, and the button "
              "brought bar and panel back from storage, no second run.")
        evidence = worker.evaluate("() => self.testEvidence ?? null") if failure != "auto" else None
        context.close()

    check_segments(result)
    check_bar(bar, result, after)

    if failure in ("lookup", "media", "duration") and "Complete · visionOS " in message:
        raise ValueError("The primary fault did not trigger failover")
    if failure == "hls" and " HLS ·" not in message:
        raise ValueError("Expected a real HLS diarization")
    if failure == "duration":
        if not evidence or len(evidence["urls"]) < 2:
            raise ValueError("The mismatched track was not followed by another track")
    if failure == "media" and (not evidence or not evidence["denied"]):
        raise ValueError("No visionOS media request was denied")
    if failure in ("retry", "format"):
        if not evidence or not evidence["denied"] or "Complete · visionOS " not in message:
            raise ValueError("Did not recover within the primary source")
        if failure == "retry":
            counts = {k: v for k, v in evidence["counts"].items() if k.startswith("0 ")}
            retried = counts.pop("0 bytes=2097152-4194303", 0)
            if retried != 2 or set(counts.values()) != {1} or len(evidence["urls"]) != 1:
                raise ValueError("Expected exactly one failed range to be retried")
        if failure == "format" and len(evidence["urls"]) < 2:
            raise ValueError("Expected a different original format")
    if save:
        save.write_text(json.dumps(segments, indent=2))
        print(f"Saved segments to {save}")
    if reference:
        expected = json.loads(reference.read_text())
        if expected != segments:
            raise ValueError("Segments differ from the supplied reference")
        print("Segments are identical to the supplied reference.")


def main():
    parser = argparse.ArgumentParser(description="Diarize the original interview through the extension.")
    parser.add_argument("--fail", choices=MODES, default="auto",
                        help="Select the failure to inject before verifying the full recording")
    parser.add_argument("--reference", type=Path, help="Compare segments with a saved JSON reference")
    parser.add_argument("--save", type=Path, help="Write the segments JSON to this path")
    parser.add_argument("--verbose", action="store_true", help="Print each status message as it appears")
    args = parser.parse_args()
    with TemporaryDirectory() as temp:
        run(Path(temp), args.fail, args.reference, args.save, args.verbose)


if __name__ == "__main__":
    main()
