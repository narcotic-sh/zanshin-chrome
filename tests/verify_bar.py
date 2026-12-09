"""Exercise the segments bar in headless Chromium on local pages (no YouTube, no network).

    pnpm build
    uv run --python 3.15 --with playwright python3 tests/verify_bar.py [--screenshot bar.png]

1. The bar alone: a page loads the extension's bar modules unbundled, and this
   script drives the bar with a real mouse, wheel and keyboard and checks what
   it draws and emits.
2. The extension's page script: the built dist/content-main.js runs on a
   stand-in watch page that enforces Trusted Types like YouTube does, with a
   stand-in player and a stand-in for the extension that keeps what is stored
   in a Map and answers the diarization request with a fixed result. Button,
   bar, speakers panel, steering of playback and persistence are all driven
   through the page as a user would.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DURATION = 3600.0
SEGMENTS = [
    {"start": 0, "end": 600, "speaker": "A"},
    {"start": 600, "end": 630, "speaker": "B"},
    {"start": 630, "end": 1200, "speaker": "A"},
    {"start": 1200, "end": 1210, "speaker": "C"},
    # 1210-1300: nobody speaks
    {"start": 1300, "end": 2400, "speaker": "A"},
    {"start": 2400, "end": 3000, "speaker": "B"},
    {"start": 3000, "end": 3600, "speaker": "C"},
]
COLORS = {"A": "#430000", "B": "#ecee6e", "C": "#9c8af2"}
SPRITE_SHEET = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=="
CHAPTERS = [{"title": "Opening", "start": 0}, {"title": "Middle", "start": 1500}, {"title": "Closing", "start": 3300}]


VIDEO_ID = "zanshinTest"
RESULT = {"videoId": VIDEO_ID, "source": "visionOS format 251", "audioTrack": None, "durationSeconds": DURATION,
          "speakerCount": 3, "processingMs": 1, "elapsedMs": 1, "segments": SEGMENTS, "speakerColors": COLORS}
PLAYER = {
    "playabilityStatus": {"status": "OK"},
    "videoDetails": {"videoId": VIDEO_ID, "lengthSeconds": str(int(DURATION)), "isLive": False},
    "streamingData": {"adaptiveFormats": [{
        "itag": 251, "mimeType": 'audio/webm; codecs="opus"', "bitrate": 128000, "contentLength": "1000",
        "url": "https://r1---sn-test.googlevideo.com/videoplayback?id=1"}]},
}
WATCH_PAGE = """<!doctype html>
<meta charset="utf-8">
<title>Stand-in watch page</title>
<link rel="icon" href="data:,">
<style>
  body { margin: 0; min-height: 100vh; background: #0f0f0f; }
  ytd-watch-flexy { display: flex; gap: 24px; padding: 24px; }
  #movie_player { position: relative; width: 800px; height: 450px; background: #000; }
  .ytp-chrome-bottom { position: absolute; left: 12px; right: 12px; bottom: 0; height: 62px; z-index: 59;
    transition: opacity 0.25s cubic-bezier(0, 0, 0.2, 1); }
  .ytp-autohide .ytp-chrome-bottom { opacity: 0; transition: opacity 0.1s cubic-bezier(0.4, 0, 1, 1); }
  .ytp-progress-bar-container { position: absolute; left: 0; right: 0; bottom: 56px; height: 6px; }
  .ytp-progress-bar { height: 100%; background: #f03; }
  .ytp-right-controls { position: absolute; right: 0; bottom: 4px; height: 48px; display: flex; }
  .ytp-button { width: 48px; height: 40px; border: 0; background: none; color: #fff; padding: 0; }
  #secondary { flex: none; width: 402px; }
</style>
<body>
<ytd-watch-flexy is-two-columns_>
  <div id="primary"><div id="primary-inner">
    <div id="movie_player">
      <video></video>
      <div class="ytp-chrome-bottom">
        <div class="ytp-progress-bar-container"><div class="ytp-progress-bar"></div></div>
        <div class="ytp-right-controls"><button class="ytp-button ytp-settings-button"></button></div>
      </div>
    </div>
    <div id="below"></div>
  </div></div>
  <div id="secondary"><div id="secondary-inner"><div id="related">Up next</div></div></div>
</ytd-watch-flexy>
<script>
  // The player: just enough of YouTube's API, with a clock the test can set.
  const player = document.querySelector('#movie_player');
  const video = player.querySelector('video');
  window.seeks = [];
  window.rate = 1;
  window.playing = false;
  let clock = 0;
  Object.defineProperties(video, {
    currentTime: { get: () => clock, set: time => { clock = time; } },
    paused: { get: () => !playing },
    seeking: { get: () => false },
    ended: { get: () => false },
  });
  player.seekTo = time => { seeks.push(time); clock = time; };
  player.getPlayerState = () => (playing ? 1 : 2);
  player.getPlayerResponse = () => null;
  player.getDuration = () => DURATION_JSON;
  player.getPlaybackRate = () => rate;
  player.setPlaybackRate = value => { rate = value; };
  window.wakes = 0;
  player.wakeUpControls = () => { wakes += 1; };
  window.ytcfg = { get: () => 'visitor' };

  // The extension: what content-bridge.js does, with a Map for chrome.storage.local.
  window.stored = new Map();
  window.calls = [];
  window.requests = 0;
  const post = message => window.postMessage(message, location.origin);
  const methods = {
    load: id => ({ result: stored.get('video:' + id) ?? null, state: stored.get('state:' + id) ?? null,
      prefs: stored.get('prefs') ?? null }),
    saveState: (id, state) => { stored.set('state:' + id, state); },
    savePrefs: prefs => { stored.set('prefs', prefs); },
    remove: id => { stored.delete('video:' + id); stored.delete('state:' + id); },
  };
  window.addEventListener('message', ({ data }) => {
    if (data?.zanshin === 'call') {
      calls.push([data.method, ...data.args]);
      post({ zanshin: 'reply', id: data.id, value: methods[data.method](...data.args) ?? null });
    } else if (data?.zanshin === 'request') {
      requests += 1;
      const event = event => post({ zanshin: 'event', id: data.id, event });
      event({ type: 'status', message: 'Diarizing', phase: 'diarize', fraction: 0.5 });
      window.finish = () => {
        stored.set('video:' + RESULT_JSON.videoId, RESULT_JSON);
        event({ type: 'result', result: RESULT_JSON });
      };
    }
  });
</script>
<script src="/dist/content-main.js"></script>
"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, content_type, headers=()):
        data = body.encode()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/watch"):
            # YouTube enforces Trusted Types: assigning a string to innerHTML throws.
            self.reply(WATCH_PAGE.replace("RESULT_JSON", json.dumps(RESULT)).replace("DURATION_JSON", str(DURATION)),
                       "text/html; charset=utf-8",
                       [("Content-Security-Policy", "require-trusted-types-for 'script'")])
        else:
            super().do_GET()

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if self.path == "/youtubei/v1/player":
            self.reply(json.dumps(PLAYER), "application/json")
        else:
            self.send_error(404)


class Bar:
    """The bar on the page, addressed in seconds rather than pixels."""

    def __init__(self, page):
        self.page = page

    def js(self, expression, argument=None):
        return self.page.evaluate(expression, argument)

    def load(self):
        self.js("r => { bar.recording = r; events.length = 0; }",
                {"segments": SEGMENTS, "colors": COLORS, "duration": DURATION})

    def window(self):
        return self.js("() => bar.zoomWindow")

    def box(self):
        return self.js("""() => {
            const r = bar.shadowRoot.querySelector('.segments').getBoundingClientRect();
            return { left: r.left, top: r.top, width: r.width, height: r.height };
        }""")

    def x_of(self, seconds):
        box, window = self.box(), self.window()
        across = (seconds / DURATION - window["start"]) / (window["end"] - window["start"])
        return box["left"] + across * box["width"]

    def y(self):
        box = self.box()
        return box["top"] + box["height"] / 2

    def frames(self):
        # Chromium delivers pointer moves with the next frame, after any key pressed meanwhile.
        self.js("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")

    def move_to(self, seconds):
        self.page.mouse.move(self.x_of(seconds), self.y())
        self.frames()

    def leave(self):
        self.page.mouse.move(5, 5)
        self.frames()
        # Under load the move can arrive a frame late; what follows must not find the pointer still on the bar.
        self.page.wait_for_function("() => !bar.hasAttribute('engaged')", timeout=5000)

    def click(self, seconds, button="left"):
        self.page.mouse.click(self.x_of(seconds), self.y(), button=button)

    def events(self, kind):
        return [e["detail"] for e in self.js("() => events") if e["type"] == kind]

    def clear_events(self):
        self.js("() => { events.length = 0; }")

    def tooltip(self):
        return self.js("""() => {
            const tip = bar.shadowRoot.querySelector('.tooltip');
            const text = selector => { const e = tip.querySelector(selector);
                return e.hidden || getComputedStyle(e).display === 'none' ? null : e.textContent; };
            const frame = tip.querySelector('.frame');
            return { visible: tip.classList.contains('visible'), label: text('.label'), time: text('.caption > .time'),
                     picture: frame.hidden ? null : { width: frame.style.width, image: frame.style.backgroundImage,
                                                       badge: frame.querySelector('.time').textContent } };
        }""")

    def playhead(self):
        return self.js("""() => { const p = bar.shadowRoot.querySelector('.playhead');
            return p.hidden ? null : parseFloat(p.style.left); }""")


def near(actual, expected, tolerance=1e-6):
    assert abs(actual - expected) <= tolerance, f"{actual} is not within {tolerance} of {expected}"


# The pieces the YouTube look cuts the bar into, measured from the shape it clips to:
# [{ left, right, top, height, round }] in pixels of the lane; round counts the piece's round ends.
PIECES = """shape => {
    const d = (shape ?? bar.shadowRoot.querySelector('.groove').style.clipPath).match(/path\\("(.*)"\\)/)?.[1] ?? '';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    document.body.append(svg);
    const pieces = d.split(/Z/i).filter(part => part.trim()).map(part => {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', part + 'Z');
        svg.append(path);
        const box = path.getBBox();
        return { left: box.x, right: box.x + box.width, top: box.y, height: box.height, round: (part.match(/A/gi) ?? []).length };
    });
    svg.remove();
    return pieces;
}"""


def edge_colour(colour, floor=0.42, white=0.15):
    """The colour of a speaker's stretch of the bar's hairline, as the bar's style sheet has it: half-way
    in OKLab between the speaker's colour made at least `floor` light and that colour with `white` of
    white in it."""
    def to_lab(rgb):
        r, g, b = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in (v / 255 for v in rgb))
        l, m, s = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
                   0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
        l, m, s = l ** (1 / 3), m ** (1 / 3), s ** (1 / 3)
        return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
                0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)
    def to_rgb(lab):
        L, a, b = lab
        l, m, s = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
        linear = (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
                  -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
        return [round(255 * min(1, max(0, c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055))) for c in linear]
    own = to_lab(colour)
    raised = (max(own[0], floor), own[1], own[2])
    whitened = to_lab([(1 - white) * c + white * 255 for c in colour])
    return to_rgb([(a + b) / 2 for a, b in zip(raised, whitened)])


def painted(page, x, y):
    """The colour of the pixel at a point of the page, as [r, g, b]."""
    import base64
    shot = "data:image/png;base64," + base64.b64encode(page.screenshot()).decode()
    return page.evaluate("""async ({ shot, x, y }) => {
        const image = await createImageBitmap(await (await fetch(shot)).blob());
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        return [...context.getImageData(Math.round(x * devicePixelRatio), Math.round(y * devicePixelRatio), 1, 1).data].slice(0, 3);
    }""", {"shot": shot, "x": x, "y": y})


def contrast(page, x, y, count=32):
    """How far apart the lightest and the darkest of `count` pixels in a row are, from 0 to 255."""
    import base64
    shot = "data:image/png;base64," + base64.b64encode(page.screenshot()).decode()
    return page.evaluate("""async ({ shot, x, y, count }) => {
        const image = await createImageBitmap(await (await fetch(shot)).blob());
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const reds = [...context.getImageData(Math.round(x * devicePixelRatio), Math.round(y * devicePixelRatio), count, 1).data].filter((_, at) => at % 4 === 0);
        return Math.max(...reds) - Math.min(...reds);
    }""", {"shot": shot, "x": x, "y": y, "count": count})


def picture(page, path):
    """A zoomed bar with chapters, playhead and tooltip, for looking at."""
    bar = Bar(page)
    bar.load()
    bar.js("c => { bar.chapters = c; bar.currentTime = 1000; }", CHAPTERS)
    bar.move_to(1800)
    page.mouse.wheel(0, -160)
    page.wait_for_timeout(600)
    bar.move_to(1650)
    page.wait_for_timeout(300)
    page.screenshot(path=str(path))


def check(page):
    bar = Bar(page)
    bar.load()
    width = bar.box()["width"]
    second = DURATION / width  # seconds per pixel when the bar shows everything

    # --- drawing ---------------------------------------------------------
    drawn = bar.js("""() => [...bar.shadowRoot.querySelectorAll('.segments path')].map(p =>
        ({ fill: p.getAttribute('fill'), d: p.getAttribute('d') }))""")
    assert [p["fill"] for p in drawn] == ["#430000", "#ecee6e", "#9c8af2"], drawn
    assert drawn[1]["d"] == "M600 0H630V1H600ZM2400 0H3000V1H2400Z", drawn[1]
    assert bar.js("() => bar.shadowRoot.querySelector('.segments').getAttribute('viewBox')") == "0 0 3600 1"
    near(bar.box()["height"], 14, 0.01)
    # What is painted, not only what is in the DOM: sample pixels of a screenshot.
    def pixel(seconds):
        return bar.js("""async ({ shot, x, y }) => {
            const image = await createImageBitmap(await (await fetch(shot)).blob());
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            const [r, g, b] = context.getImageData(Math.round(x * devicePixelRatio), Math.round(y * devicePixelRatio), 1, 1).data;
            return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
        }""", {"shot": shot, "x": bar.x_of(seconds), "y": bar.y()})
    import base64
    shot = "data:image/png;base64," + base64.b64encode(page.screenshot()).decode()
    assert pixel(300) == "#430000" and pixel(2700) == "#ecee6e" and pixel(3300) == "#9c8af2", "segment colours"
    assert pixel(1250) == "#595959", "the track shows where nobody speaks"

    # --- seeking ---------------------------------------------------------
    bar.click(615)
    assert bar.events("seek") == [{"time": 600}], "a click seeks to the start of the segment under it"
    bar.clear_events()
    bar.click(1250)
    assert bar.events("seek") == [], "a click between segments does nothing"
    bar.click(1800, button="right")
    (seek,) = bar.events("seek")
    near(seek["time"], 1800, second)
    bar.clear_events()
    # A press that wobbles by a pixel is still a click.
    x = bar.x_of(2500)
    page.mouse.move(x, bar.y()); page.mouse.down(); page.mouse.move(x + 1, bar.y()); page.mouse.up()
    assert bar.events("seek") == [{"time": 2400}]
    bar.clear_events()

    # --- wheel -----------------------------------------------------------
    bar.move_to(1800)
    page.mouse.wheel(0, -100)
    window = bar.window()
    near(window["end"] - window["start"], 0.7)
    near(window["start"], 0.5 - 0.5 * 0.7)          # the time under the pointer stays put
    assert bar.js("() => bar.shadowRoot.querySelector('.segments').getAttribute('viewBox')") == "540 0 2520 1"
    assert bar.events("interaction"), "zooming is reported"
    page.wait_for_timeout(60)                        # let the wheel gesture end
    page.mouse.wheel(0, -100000)                     # one violent event zooms in five times at most
    near(bar.window()["end"] - bar.window()["start"], 0.14)
    for _ in range(30):
        page.mouse.wheel(0, -200)
    window = bar.window()
    near(window["end"] - window["start"], 0.05)     # and never past a twentieth of the recording
    near((window["start"] + window["end"]) / 2, 0.5, 1e-3)
    page.wait_for_timeout(60)
    before = bar.window()
    page.mouse.wheel(120, 0)                         # sideways: pan by 120 * 0.00125 spans
    near(bar.window()["start"] - before["start"], 120 * 0.00125 * 0.05)
    near(bar.window()["end"] - bar.window()["start"], 0.05)
    page.wait_for_timeout(60)
    page.mouse.wheel(0, 100000)
    assert bar.window() == {"start": 0, "end": 1}, "zooming out ends at the whole recording"
    page.wait_for_timeout(60)
    page.mouse.wheel(300, 0)
    assert bar.window() == {"start": 0, "end": 1}, "nothing to pan when everything is shown"

    # --- dragging --------------------------------------------------------
    page.wait_for_timeout(60)
    bar.move_to(1800)
    page.mouse.wheel(0, -500 / 3)                    # span 0.5: 900 s .. 2700 s
    near(bar.window()["start"], 0.25)
    bar.clear_events()
    x = bar.x_of(1800)
    page.mouse.move(x, bar.y()); page.mouse.down()
    page.mouse.move(x - width / 10, bar.y(), steps=4)
    near(bar.window()["start"], 0.25 + 0.05)         # the recording moves with the pointer
    page.mouse.move(x - width, bar.y() + 200, steps=4)  # far outside the bar: still dragging, stops at the end
    near(bar.window()["end"], 1)
    page.mouse.up()
    assert bar.events("seek") == [], "the click that ends a drag does not seek"
    near(bar.window()["end"] - bar.window()["start"], 0.5)

    # --- keyboard --------------------------------------------------------
    bar.leave()                                      # off the bar: keys zoom around the playhead or the middle
    bar.js("() => { bar.currentTime = 2700; }")      # at the middle of 1800 s .. 3600 s
    page.keyboard.down("w"); page.wait_for_timeout(250); page.keyboard.up("w")
    window = bar.window()
    span_now = window["end"] - window["start"]
    assert 0.1 < span_now < 0.45, window
    near((0.75 - window["start"]) / span_now, 0.5)   # zoomed around the playhead, which stays in the middle
    page.keyboard.down("a"); page.wait_for_timeout(200); page.keyboard.up("a")
    assert bar.window()["start"] < window["start"] - 0.01
    near(bar.window()["end"] - bar.window()["start"], span_now)
    page.wait_for_timeout(100)
    held = bar.window()
    page.wait_for_timeout(100)
    assert bar.window() == held, "nothing moves once the keys are released"
    page.keyboard.down("s"); page.wait_for_timeout(1500); page.keyboard.up("s")
    assert bar.window() == {"start": 0, "end": 1}
    page.focus("#text")
    page.keyboard.down("w"); page.wait_for_timeout(150); page.keyboard.up("w")
    assert bar.window() == {"start": 0, "end": 1}, "typing in a text field does not zoom"
    assert page.input_value("#text") == "w"
    page.evaluate("() => document.activeElement.blur()")
    page.keyboard.down("Meta"); page.keyboard.down("d"); page.wait_for_timeout(100)
    page.keyboard.up("d"); page.keyboard.up("Meta")
    assert bar.window() == {"start": 0, "end": 1}, "shortcuts with a modifier are left alone"

    # --- playhead --------------------------------------------------------
    bar.js("() => { bar.currentTime = 900; }")
    near(bar.playhead(), 25)
    bar.js("() => { bar.currentTime = 4000; }")
    assert bar.playhead() is None

    # --- hovering --------------------------------------------------------
    page.wait_for_timeout(500)                       # past the pause after zooming out
    bar.clear_events()
    bar.move_to(2700)
    tip = bar.tooltip()
    assert tip["visible"] and tip["time"] == "45:00" and tip["label"] is None and tip["picture"] is None, tip
    hover = bar.events("hover")[-1]
    assert hover["speaker"] == "B"; near(hover["time"], 2700, second)
    bar.move_to(1250)
    assert bar.events("hover")[-1]["speaker"] is None
    bar.js("c => { bar.chapters = c; }", CHAPTERS)
    assert bar.tooltip()["label"] == "Opening"
    bar.move_to(1600)
    assert bar.tooltip()["label"] == "Middle"
    ticks = bar.js("() => bar.shadowRoot.querySelector('.chapters path').getAttribute('d')")
    assert ticks == "M1500 0V1M3300 0V1", ticks      # no tick for the chapter at 0
    bar.clear_events()
    page.keyboard.press("g")
    assert bar.events("seek") == [{"time": 1500}], "G seeks to the start of the chapter under the pointer"
    bar.js("""sheet => { bar.thumbnails = time => ({ url: sheet, width: 160, height: 90,
        x: 160 * (Math.floor(time / 10) % 5), y: 0, sheetWidth: 800, sheetHeight: 450 }); }""", SPRITE_SHEET)
    tip = bar.tooltip()
    assert tip["picture"] and tip["picture"]["badge"] == "26:40" and tip["time"] is None, tip
    assert tip["picture"]["width"] == "160px" and "data:image/gif" in tip["picture"]["image"], tip
    bar.js("() => { bar.thumbnails = null; }")
    page.mouse.wheel(0, 50)                          # zooming out hides the tooltip for a moment
    assert not bar.tooltip()["visible"]
    page.wait_for_timeout(600)
    assert bar.tooltip()["visible"]
    bar.leave()
    assert not bar.tooltip()["visible"] and bar.events("hover")[-1] is None

    # --- speakers --------------------------------------------------------
    bar.js("() => { bar.hiddenSpeakers = ['B']; }")
    bar.clear_events()
    bar.click(2700)
    assert bar.events("seek") == [], "a hidden speaker's segment cannot be clicked"
    shot = "data:image/png;base64," + base64.b64encode(page.screenshot()).decode()
    assert pixel(2700) == "#595959", "and is not drawn"
    bar.js("() => { bar.hiddenSpeakers = []; bar.highlightedSpeaker = 'C'; }")
    faded = bar.js("() => [...bar.shadowRoot.querySelectorAll('.segments path')].map(p => p.classList.contains('faded'))")
    assert faded == [True, True, False], faded
    page.wait_for_timeout(350)                       # the fade takes 0.2 s
    shot = "data:image/png;base64," + base64.b64encode(page.screenshot()).decode()
    assert pixel(300) == "#595959" and pixel(3300) == "#9c8af2"
    bar.js("() => { bar.highlightedSpeaker = null; }")

    # --- following the playhead -------------------------------------------
    bar.load()
    bar.move_to(900)
    page.mouse.wheel(0, -200)                        # span 0.4 around 900 s: 540 s .. 1980 s
    bar.leave()
    window = bar.window()
    near(window["start"], 0.15, 1e-3); near(window["end"], 0.55, 1e-3)   # to the pixel the mouse sits on
    bar.js("() => { bar.currentTime = 1000; }")
    page.wait_for_timeout(1100)                      # following waits a second after the user moved the bar
    bar.js("() => { bar.currentTime = 1940; }")      # 97% across
    page.wait_for_timeout(450)
    window = bar.window()
    near(window["end"] - window["start"], 0.4)
    near((1940 / DURATION - window["start"]) / 0.4, 0.1, 1e-6)   # slid on: the playhead is a tenth across
    bar.js("() => { bar.currentTime = 300; }")       # a seek out of view is followed too
    page.wait_for_timeout(450)
    near(bar.window()["start"], 300 / DURATION - 0.1 * 0.4, 1e-9)
    near(bar.playhead(), 10, 1e-6)
    # ...but not when the user moved the bar away from the playhead.
    bar.move_to(700)
    page.mouse.wheel(900, 0)
    bar.leave()
    away = bar.window()
    assert bar.playhead() is None
    page.wait_for_timeout(1100)
    bar.js("() => { bar.currentTime = 301; }")
    page.wait_for_timeout(450)
    assert bar.window() == away
    page.keyboard.press("v")                         # V brings the playhead back
    page.wait_for_timeout(450)
    assert bar.playhead() is not None
    bar.js("() => bar.resetZoom()")
    assert bar.window() == {"start": 0, "end": 1}

    # --- no recording ------------------------------------------------------
    bar.js("() => { bar.recording = null; }")
    assert bar.js("() => bar.shadowRoot.querySelector('.track').hidden")
    page.keyboard.press("w")
    assert bar.window() == {"start": 0, "end": 1}


FRAMES = """() => {
    // Every window the bar draws from now on, one per frame it changes in: [start, width] in seconds.
    const svg = bar.shadowRoot.querySelector('.segments');
    window.frames = [];
    const read = () => svg.getAttribute('viewBox').split(' ').map(Number);
    const tick = () => {
        const [start, , width] = read();
        const last = frames[frames.length - 1];
        if (!last || last[0] !== start || last[1] !== width) frames.push([start, width]);
        window.sampling = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(window.sampling);
    tick();
}"""


def check_youtube_look(page):
    """The look of the player's own progress bar: thin, in pieces a gap apart where chapters meet, round
    at its ends, taller while the pointer is near and tallest in the chapter under it, a dot for the playhead."""
    bar = Bar(page)
    bar.js("() => bar.setAttribute('variant', 'youtube')")
    bar.load()
    bar.js("() => { bar.chapters = []; bar.currentTime = 1800; }")
    pieces = lambda: bar.js(PIECES)
    lane = bar.box()
    host = bar.js("() => { const r = bar.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }")
    # Half as thick again at rest as the player's own 4 px; a quarter more with the pointer near, twice
    # as thick in the chapter under it, or all along a bar without chapters. At rest the bar lies 1 px
    # inside its box, top and bottom.
    rest, close, raised = 6, 7.5, 12
    assert host["height"] == rest + 2 and lane["height"] == raised, (host, lane)
    assert lane["left"] == host["left"] and lane["width"] == host["width"], "the recording runs from end to end"
    near(lane["top"], host["top"] - (raised - host["height"]) / 2)
    width = lane["width"]
    def shape(expected):
        got = pieces()
        assert len(got) == len(expected), got
        for piece, (left, right, height, round_ends) in zip(got, expected):
            near(piece["left"], left, 0.011); near(piece["right"], right, 0.011)
            near(piece["height"], height, 0.011); near(piece["top"], (raised - height) / 2, 0.011)
            assert piece["round"] == round_ends, got

    # --- without chapters: one bar, slim at rest and with the pointer near as thick as a chapter under it
    bar.leave()
    shape([(0, width, rest, 2)])
    bar.move_to(1800)
    assert bar.js("() => bar.hasAttribute('engaged')")
    shape([(0, width, raised, 2)])
    page.mouse.move(bar.x_of(1800), host["top"] - 9)          # the pointer counts as near from 10 px above
    bar.frames()
    shape([(0, width, raised, 2)])
    page.mouse.move(bar.x_of(1800), host["top"] - 12)
    bar.frames()
    shape([(0, width, rest, 2)])
    assert not bar.js("() => bar.hasAttribute('engaged')")

    # --- with chapters: pieces 4 px apart, the one under the pointer thickest ----------------------
    # As in the player's own bar the gaps have room of their own, and the recording what is left.
    bar.js("c => { bar.chapters = c; }", CHAPTERS)
    room = width - 2 * 4
    first, second = room * 1500 / DURATION, room * 3300 / DURATION + 4
    def pieces_are(a, b, c):
        shape([(0, first, a, 1), (first + 4, second, b, 0), (second + 4, width, c, 1)])
    pieces_are(rest, rest, rest)
    # The bar's own ground lies under every piece and reaches 1 px past the bar above, below and at
    # its two ends, not into the gaps: the same pieces, in a box that starts 1 px up and to the left.
    bed = bar.js(PIECES, bar.js("() => bar.shadowRoot.querySelector('.bed').style.clipPath"))
    assert [piece["round"] for piece in bed] == [1, 0, 1], bed
    for place, (under, piece) in enumerate(zip(bed, pieces())):
        near(under["left"] - 1, piece["left"] - (place == 0), 0.011); near(under["right"] - 1, piece["right"] + (place == 2), 0.011)
        near(under["top"] - 1, piece["top"] - 1, 0.011); near(under["height"], piece["height"] + 2, 0.011)
    assert bar.js("""() => { const bed = bar.shadowRoot.querySelector('.bed'), lane = bed.parentElement.getBoundingClientRect(), box = bed.getBoundingClientRect();
        return [lane.left - box.left, lane.top - box.top, box.right - lane.right, box.bottom - lane.bottom, bed.nextElementSibling.className]; }""") == [1, 1, 1, 1, "groove"]
    # A hairline runs just inside the edge of every piece: the segments once more, in their edge
    # colours, seen only through a stroke along the pieces' own shape, inside the groove, whose cut-out
    # takes the outer half of the stroke away.
    outline = bar.js("""() => { const root = bar.shadowRoot, line = root.querySelector('.groove > .outline'), box = e => e.getBoundingClientRect();
        const path = line.querySelector('mask > path'), style = getComputedStyle(path), edges = line.querySelector('.edges');
        const twins = part => [...root.querySelectorAll(part + ' > g')].map(g => [g.getAttribute('transform'), [...g.children].map(p => [p.getAttribute('d'), p.getAttribute('fill')])]);
        return { d: path.getAttribute('d'), shown: getComputedStyle(line).display, fill: style.fill, stroke: style.stroke,
                 width: style.strokeWidth, last: root.querySelector('.groove').lastElementChild === line,
                 masked: edges.parentElement.getAttribute('mask'), mask: path.parentElement.id,
                 views: [edges.getAttribute('viewBox'), root.querySelector('.segments').getAttribute('viewBox')],
                 same: JSON.stringify(twins('.edges')) === JSON.stringify(twins('.segments')), groups: twins('.edges').length,
                 box: [box(line).width, box(line).height], groove: [box(root.querySelector('.groove')).width, box(root.querySelector('.groove')).height] }; }""")
    assert bar.js(PIECES, f'path("{outline["d"]}")') == bar.js(PIECES), outline
    assert outline["shown"] == "block" and outline["last"] and outline["fill"] == "none", outline
    assert outline["stroke"] == "rgb(255, 255, 255)" and outline["width"] in ("1px", "2px"), outline
    assert outline["masked"] == f'url(#{outline["mask"]})' and outline["box"] == outline["groove"], outline
    assert outline["views"][0] == outline["views"][1] and outline["same"] and outline["groups"] == 3, outline
    box = bar.js("() => bar.shadowRoot.querySelector('.segments').getAttribute('viewBox').split(' ').map(Number)")
    near(box[0], 0); near(box[2], DURATION * width / room, 1e-3)
    shifts = bar.js("""() => [...bar.shadowRoot.querySelectorAll('.segments > g')].map(g =>
        g.transform.baseVal.numberOfItems ? g.transform.baseVal.consolidate().matrix.e : 0)""")
    assert len(shifts) == 3 and shifts[0] == 0, shifts          # each chapter's segments, moved along by the gaps before
    near(shifts[1], 4 * DURATION / room, 1e-3); near(shifts[2], 8 * DURATION / room, 1e-3)
    # The segments keep to their pieces when the bar's width changes, and on a bar drawn while out of
    # sight, where it has no width: both are drawn again for the width the bar turns out to have.
    def drawn_for(wide, share=1, gaps=2):
        box, second = bar.js("""() => [bar.shadowRoot.querySelector('.segments').getAttribute('viewBox').split(' ').map(Number),
            bar.shadowRoot.querySelectorAll('.segments > g')[1].transform.baseVal.consolidate().matrix.e]""")
        across = share * DURATION * wide / (wide - 4 * gaps)
        near(box[2], across, 1e-3); near(second, 4 * across / wide, 1e-3)
    bar.js("() => { document.querySelector('#stage').style.width = '600px'; }")
    bar.frames()
    narrow = bar.box()["width"]
    assert narrow < width - 200, narrow
    drawn_for(narrow)
    bar.js("() => { bar.hidden = true; }")
    bar.frames()
    bar.js("() => { bar.restoreZoom({ start: 0.25, end: 0.75 }); bar.hidden = false; }")     # there at once: motion is reduced here
    bar.frames()
    assert bar.window() == {"start": 0.25, "end": 0.75}, bar.window()
    drawn_for(narrow, share=0.5, gaps=1)                        # 15:00 to 45:00, with the gap at 25:00 in it
    bar.js("() => { bar.resetZoom(); document.querySelector('#stage').style.width = ''; }")
    bar.frames()
    drawn_for(width)
    bar.move_to(1800)
    pieces_are(close, raised, close)
    bar.move_to(300)
    pieces_are(raised, close, close)
    # A time is where the player's own bar has it: along the recording's share of the bar, past the gaps before it.
    for seconds, gaps in ((900, 0), (1499, 0), (1500, 1), (2700, 1), (3450, 2)):
        bar.js("t => { bar.currentTime = t; }", seconds)
        near(bar.playhead() / 100 * width, room * seconds / DURATION + 4 * gaps, 0.001)
    # And the other way round: what is under the pointer, and what a click there seeks to.
    bar.clear_events()
    page.mouse.move(lane["left"] + room * 2700 / DURATION + 4, bar.y())
    bar.frames()
    near(bar.events("hover")[-1]["time"], 2700, DURATION / room)
    page.mouse.move(lane["left"] + first + 2, bar.y())             # in a gap: where the chapters meet
    bar.frames()
    near(bar.events("hover")[-1]["time"], 1500, 1e-6)
    # A segment that began in the chapter before (A, from 21:40) is played from where this chapter starts.
    bar.clear_events()
    bar.click(1800)
    bar.click(1400)
    bar.click(2700)
    assert bar.events("seek") == [{"time": 1500}, {"time": 1300}, {"time": 2400}], bar.events("seek")
    bar.js("() => { bar.currentTime = 1800; }")
    bar.leave()
    pieces_are(rest, rest, rest)

    # --- what is painted: the speakers' colours in the bar, the page through the gaps ---------------
    # The page is given the stage's colour for this: the haze round the bar blurs what is behind it, and
    # one colour blurred is still that colour.
    bar.js("() => { document.body.style.background = '#202124'; }")
    bar.frames()
    backdrop = painted(page, lane["left"] + 100, host["top"] - 8)      # the stage the bar lies on
    assert backdrop == [0x20, 0x21, 0x24], backdrop
    middle = lane["top"] + raised / 2
    assert painted(page, bar.x_of(300), middle) == [0x43, 0x00, 0x00], "a speaker's own colour"
    assert painted(page, bar.x_of(2700), middle) == [0xec, 0xee, 0x6e]
    assert painted(page, lane["left"] + first + 2, middle) == backdrop, "nothing is drawn between chapters"
    # Whole pixels either side of the gap, clear of its soft edges and of the hairline inside them.
    assert painted(page, lane["left"] + first - 3, middle) == [0x43, 0x00, 0x00], "and all of a chapter up to its end"
    assert painted(page, lane["left"] + first + 7, middle) == [0x43, 0x00, 0x00]
    # The hairline: the top row of a piece is, for each speaker, half-way between their colour made
    # light enough and their colour with a little white in it: a dark speaker's shows, a light one's
    # hardly; where nobody speaks it is a little white over the track.
    for at, colour in ((300, (0x43, 0x00, 0x00)), (2700, (0xec, 0xee, 0x6e))):
        edge = painted(page, bar.x_of(at), middle - rest / 2)
        assert all(abs(a - b) <= 3 for a, b in zip(edge, edge_colour(colour))), (edge, edge_colour(colour))
    assert sum(edge_colour((0x43, 0x00, 0x00))) - 0x43 > 90 and sum(edge_colour((0xec, 0xee, 0x6e))) - sum((0xec, 0xee, 0x6e)) < 20
    # The bar's own ground: the Zanshin app's track grey, opaque, where nobody speaks and in a rim
    # 1 px wide above and below every piece, and nothing beyond that.
    track = [0x59, 0x59, 0x59]
    assert painted(page, bar.x_of(300), middle - rest / 2 - 1) == track, "the rim above a speaker's stretch"
    assert painted(page, bar.x_of(300), middle + rest / 2) == track, "and below it"
    assert painted(page, bar.x_of(300), middle - rest / 2 - 2) == backdrop, "nor above the rim of a bar that is slim at rest"
    assert painted(page, bar.x_of(300), middle + rest / 2 + 1) == backdrop
    assert painted(page, bar.x_of(1250), middle) == track, "where nobody speaks"
    quiet = painted(page, bar.x_of(1250), middle - rest / 2)
    assert all(abs(a - (0.88 * b + 0.12 * 255)) <= 2 for a, b in zip(quiet, track)), (quiet, track)
    assert bar.js("""() => [getComputedStyle(bar.shadowRoot.querySelector('.bed')).backgroundColor,
        getComputedStyle(bar.shadowRoot.querySelector('.groove')).backgroundColor]""") == ["rgb(89, 89, 89)", "rgba(0, 0, 0, 0)"]
    # So the bar is painted the same whatever picture it lies on: on a black one and on a white one
    # the rim, a speaker's stretch, the hairline and the track are the very same pixels.
    def on(colour):
        bar.js("c => { document.body.style.background = document.querySelector('#stage').style.background = c; }", colour)
        bar.frames()
        return [painted(page, bar.x_of(at), middle + dy) for at in (300, 1250, 2700)
                for dy in (-rest / 2 - 1, -rest / 2, 0, rest / 2)]
    dark, light = on("#000"), on("#fff")
    assert dark == light and dark[0] == track, (dark, light)
    assert painted(page, bar.x_of(300), middle - rest / 2 - 2) == [0xff, 0xff, 0xff]
    # It is three times as bright as a black picture and as the darkest of speakers: 3:1 is what WCAG
    # asks between a graphic and what it lies on.
    luminance = lambda rgb: sum(w * (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
                                for w, c in zip((0.2126, 0.7152, 0.0722), (v / 255 for v in rgb)))
    ratio = lambda a, b: (max(luminance(a), luminance(b)) + 0.05) / (min(luminance(a), luminance(b)) + 0.05)
    assert ratio(track, (0, 0, 0)) > 2.99 and ratio(track, (0x06, 0x00, 0x3a)) > 2.8, (ratio(track, (0, 0, 0)), ratio(track, (0x06, 0x00, 0x3a)))
    bar.js("() => { document.querySelector('#stage').style.background = ''; }")
    bar.frames()

    # --- a haze round the bar: the picture is blurred most next to the bar and less and less away from it
    # An element of its own, outside what the bar is in: four layers one on top of another, each a blur of
    # what is behind it, from 22 px above the bar's middle to 14 px below it and 12 px past either end.
    haze = bar.js("""() => { const own = haze.getBoundingClientRect(), box = bar.getBoundingClientRect(), layers = [...haze.shadowRoot.querySelectorAll('i')];
        return { next: haze.nextElementSibling.id, inside: haze.contains(bar), strength: haze.strength, idle: haze.hasAttribute('idle'),
                 blurs: layers.map(layer => getComputedStyle(layer).backdropFilter), opacities: layers.map(layer => getComputedStyle(layer).opacity),
                 masked: layers.every(layer => getComputedStyle(layer).maskImage.includes('linear-gradient')),
                 above: box.top + box.height / 2 - own.top, below: own.bottom - box.top - box.height / 2, sides: [box.left - own.left, own.right - box.right] }; }""")
    assert haze["next"] == "controls" and not haze["inside"] and haze["strength"] == 1 and not haze["idle"], haze
    assert haze["blurs"] == ["blur(2px)", "blur(5px)", "blur(8px)", "blur(13px)"] and haze["opacities"] == ["1"] * 4 and haze["masked"], haze
    assert [haze["above"], haze["below"], haze["sides"]] == [22, 14, [12, 12]], haze
    # What is painted, on a stage of black and white stripes 4 px wide: the stripes are whole away from the
    # bar, gone next to it, and in between they fade, above the bar over a longer way than below it.
    bar.js("""() => { document.body.style.background = 'repeating-linear-gradient(90deg, #000 0 4px, #fff 4px 8px)';
        document.querySelector('#stage').style.background = 'none'; }""")
    bar.frames()
    stripes = lambda dy, at=600: contrast(page, bar.x_of(at), middle + dy)
    assert stripes(-40) == 255 and stripes(20) == 255, (stripes(-40), stripes(20))
    assert stripes(-5) <= 10 and stripes(5) <= 10, (stripes(-5), stripes(5))
    fading = [stripes(dy) for dy in (-22, -18, -14)]
    assert fading[0] > fading[1] + 40 > fading[2] + 80 and fading[2] <= 30, fading
    fading = [stripes(dy) for dy in (12, 10, 6)]
    assert fading[0] > fading[1] + 40 > fading[2] + 80 and fading[2] <= 30, fading
    # Along the bar it thins out the same way past the bar's ends.
    assert contrast(page, lane["left"] - 16, middle - 6, 4) == 255 and contrast(page, lane["left"] + 12, middle - 6, 8) <= 10
    # It follows the bar: narrower with it,
    bar.js("() => { document.querySelector('#stage').style.width = '600px'; }")
    bar.frames()
    assert bar.js("() => [haze.getBoundingClientRect().width - bar.getBoundingClientRect().width, bar.getBoundingClientRect().left - haze.getBoundingClientRect().left]") == [24, 12]
    bar.js("() => { document.querySelector('#stage').style.width = ''; }")
    bar.frames()
    # away with a bar that is hidden, there again with it,
    state = "() => [haze.strength, haze.hasAttribute('idle'), getComputedStyle(haze).display]"
    bar.js("() => { bar.hidden = true; }")
    bar.frames()
    assert bar.js(state) == [0, True, "none"], bar.js(state)
    bar.js("() => { bar.hidden = false; }")
    bar.frames()
    assert bar.js(state) == [1, False, "block"], bar.js(state)
    # and as strong, frame for frame, as what the bar is in is opaque. A player's controls come and go by
    # their opacity, and inside them nothing could be blurred until they were fully back: out here the haze
    # is part-way in when they are part-way in.
    bar.js("() => { const controls = document.querySelector('#controls'); controls.style.transition = 'opacity 0.4s linear'; controls.style.opacity = '0'; }")
    page.wait_for_timeout(600)
    assert bar.js(state) == [0, True, "none"], bar.js(state)
    bar.js("() => { document.querySelector('#controls').style.opacity = '1'; }")
    page.wait_for_timeout(160)
    strength, opacity = bar.js("() => [haze.strength, Number(getComputedStyle(document.querySelector('#controls')).opacity)]")
    assert 0.1 < strength < 0.9 and abs(strength - opacity) < 0.1, (strength, opacity)
    assert bar.js("() => [...haze.shadowRoot.querySelectorAll('i')].map(layer => Number(getComputedStyle(layer).opacity))") == [strength] * 4
    page.wait_for_timeout(500)
    assert bar.js(state) == [1, False, "block"], bar.js(state)
    bar.js("() => { const controls = document.querySelector('#controls'); controls.style.transition = controls.style.opacity = ''; }")
    bar.js("() => { document.body.style.background = ''; document.querySelector('#stage').style.background = ''; }")
    bar.frames()

    # --- the playhead is the Zanshin app's own time marker: as tall as it is there (23 px) over a chapter
    # at its tallest, and shorter with the bar under it, by a quarter at most. In the player it has a dark
    # edge 1 px wide down either side, inside its glow, in the colour of the edges of cs16.css's crosshair,
    # and its yellow is a paler one, which no speaker's colour comes near.
    marker = """() => { const head = bar.shadowRoot.querySelector('.playhead'), style = getComputedStyle(head), box = head.getBoundingClientRect();
        return { width: box.width, height: box.height, centre: [(box.left + box.right) / 2, (box.top + box.bottom) / 2],
                 colour: style.backgroundColor, shadow: style.boxShadow, radius: style.borderRadius, transform: style.transform }; }"""
    zanshins = {"width": 2, "colour": "rgb(234, 230, 197)", "radius": "0px", "transform": "none",
                "shadow": "rgb(41, 44, 33) -1px 0px 0px 0px, rgb(41, 44, 33) 1px 0px 0px 0px, "
                          "rgba(255, 255, 255, 0.7) 0px 0px 4px 0px, rgba(0, 0, 0, 0.5) 0px 0px 8px 0px"}
    def marker_is(height):
        got = bar.js(marker)
        assert {key: got[key] for key in zanshins} == zanshins, got
        near(got["height"], height, 0.011)
        near(got["centre"][0], lane["left"] + room * 0.5 + 4, 0.01); near(got["centre"][1], host["top"] + host["height"] / 2, 0.01)
    marker_is(23 * 0.75)                             # on a bar at rest
    bar.move_to(2700)
    marker_is(23)                                    # in the chapter under the pointer
    bar.move_to(300)
    marker_is(23 * (1 - 0.25 * (raised - close) / (raised - rest)))   # the pointer near, but on another chapter
    bar.leave()
    marker_is(23 * 0.75)
    # What is painted where the marker lies on a speaker as light as itself (B, #ecee6e), and where it
    # stands out above the bar on a white picture: the marker's colour between two dark edges.
    bar.js("() => { bar.currentTime = 2700; document.body.style.background = document.querySelector('#stage').style.background = '#fff'; }")
    bar.frames()
    centre = bar.js("() => { const box = bar.shadowRoot.querySelector('.playhead').getBoundingClientRect(); return (box.left + box.right) / 2; }")
    for dy in (0, -6):
        across = [painted(page, centre + dx, middle + dy) for dx in (-2, -1, 0, 1)]
        edges, line = (across[0], across[3]), across[1:3]
        assert all(max(pixel) <= 80 for pixel in edges), (dy, across)                                    # dark either side,
        assert all(abs(a - b) <= 40 for pixel in line for a, b in zip(pixel, (234, 230, 197))), (dy, across)   # the marker between
    bar.js("() => { bar.currentTime = 1800; document.body.style.background = document.querySelector('#stage').style.background = ''; }")
    bar.frames()

    # --- zoomed: the gaps go with the recording, and both ends in sight are round -------------------
    page.mouse.move(lane["left"] + room * 0.5 + 4, bar.y())       # on 30:00
    bar.frames()
    page.mouse.wheel(0, -100)                        # 0.7 of the recording, with 30:00 still under the pointer
    # One gap in sight now, before the pointer: 30:00 is half the bar along, the gap and the rest before it.
    start = 0.5 - 0.7 * (width / 2 - 4) / (width - 4)
    near(bar.window()["start"], start, 1e-5); near(bar.window()["end"], start + 0.7, 1e-5)
    cut = (width - 4) * (1500 - start * DURATION) / 2520
    shape([(0, cut, close, 1), (cut + 4, width, raised, 1)])
    box = bar.js("() => bar.shadowRoot.querySelector('.segments').getAttribute('viewBox').split(' ').map(Number)")
    near(box[0], start * DURATION, 0.05); near(box[2], 2520 * width / (width - 4), 1e-3)
    shades = bar.js("() => ['.more.before', '.more.after'].map(part => getComputedStyle(bar.shadowRoot.querySelector(part)).opacity)")
    assert shades == ["1", "1"], "an end is shaded while more of the recording lies beyond it"
    bar.click(2700)
    assert bar.events("seek")[-1] == {"time": 2400}
    page.mouse.wheel(0, 100000)
    bar.leave()
    pieces_are(rest, rest, rest)

    # --- zooming and dragging hold what is under the pointer, whichever gaps come and go --------------
    bar.js("c => { bar.chapters = c; }", [{"title": f"Part {part + 1}", "start": part * 300} for part in range(12)])
    # Where a time is drawn: through the transform of the stretch of the recording it is in.
    drawn = """seconds => { const groups = bar.shadowRoot.querySelectorAll('.segments > g');
        return new DOMPoint(seconds, 0).matrixTransform(groups[Math.floor(seconds / 300)].getScreenCTM()).x; }"""
    x = round(bar.js(drawn, 1730))                   # a whole pixel, in the sixth of twelve chapters
    held = bar.js("""x => new DOMPoint(x, 0).matrixTransform(
        bar.shadowRoot.querySelectorAll('.segments > g')[5].getScreenCTM().inverse()).x""", x)
    page.mouse.move(x, bar.y())
    bar.frames()
    def holds(to=None):
        bar.frames()
        near(bar.js(drawn, held), x if to is None else to, 0.05)
    for step in [-7] * 12 + [-40] * 40 + [9] * 12 + [55] * 30:     # slowly and fast, in to the limit and out again
        page.mouse.wheel(0, step)
        holds()
    near(bar.window()["start"], 0); near(bar.window()["end"], 1)
    page.mouse.wheel(0, -400)                        # a third of the recording
    holds()
    page.mouse.down()
    for moved in (-40, -150, -310, -120, 90):        # gaps leave at one end and come in at the other
        page.mouse.move(x + moved, bar.y(), steps=3)
        holds(x + moved)
    page.mouse.up()
    page.mouse.move(x, bar.y())
    page.mouse.wheel(0, 100000)
    bar.js("c => { bar.chapters = c; }", CHAPTERS)
    bar.leave()
    pieces_are(rest, rest, rest)

    # --- with motion allowed the heights ease, as the player's own bar's do ---------------------------
    page.emulate_media(reduced_motion="no-preference")
    page.wait_for_timeout(500)                       # past the pause after zooming out
    bar.js("""() => {
        const groove = bar.shadowRoot.querySelector('.groove');
        window.shapes = [];
        const tick = () => {
            if (shapes[shapes.length - 1] !== groove.style.clipPath) shapes.push(groove.style.clipPath);
            window.shaping = requestAnimationFrame(tick);
        };
        tick();
    }""")
    page.mouse.move(bar.x_of(1800), bar.y())
    page.wait_for_timeout(500)
    shapes = bar.js("() => { cancelAnimationFrame(shaping); return shapes; }")
    heights = [[piece["height"] for piece in bar.js(PIECES, shape)] for shape in shapes]
    for got, expected in ((heights[0], [rest, rest, rest]), (heights[-1], [close, raised, close])):
        assert all(abs(a - b) <= 0.011 for a, b in zip(got, expected)), (got, expected)
    assert 5 <= len(heights) <= 30, f"a fraction of a second of frames, not a jump: {len(heights)}"
    for before, after in zip(heights, heights[1:]):
        assert all(b >= a for a, b in zip(before, after)), "taller with every frame"
    # The player's own curve, cubic-bezier(0.05, 0, 0, 1): fast at first, then a long way to settle.
    grown = [(a - rest) / (close - rest) for a, _, _ in heights]
    assert grown[2] > 0.3 and grown[4] < 0.9, grown
    # A chapter the pointer has left comes down as it went up, while the next one rises.
    page.mouse.move(bar.x_of(300), bar.y())
    bar.frames()
    left = [piece["height"] for piece in bar.js(PIECES)]
    assert close < left[1] < raised and close < left[0] < raised, left
    page.wait_for_timeout(300)
    pieces_are(raised, close, close)
    # Off the bar altogether, it is down over a fifth of a second, never in one step.
    bar.js("""() => { window.shapes = [];
        const tick = () => {
            const shape = bar.shadowRoot.querySelector('.groove').style.clipPath;
            if (shapes[shapes.length - 1] !== shape) shapes.push(shape);
            window.shaping = requestAnimationFrame(tick);
        };
        tick();
    }""")
    bar.leave()
    page.wait_for_timeout(500)
    shapes = bar.js("() => { cancelAnimationFrame(shaping); return shapes; }")
    falling = [bar.js(PIECES, shape)[0]["height"] for shape in shapes]
    near(falling[0], raised, 0.011); near(falling[-1], rest, 0.011)
    assert all(b <= a + 1e-9 for a, b in zip(falling, falling[1:])), falling
    assert sum(rest + 0.011 < h < raised - 0.011 for h in falling) >= 4, f"eased, not dropped: {falling}"
    assert max(a - b for a, b in zip(falling, falling[1:])) < 0.75 * (raised - rest), falling
    pieces_are(rest, rest, rest)

    # --- another look, and back ---------------------------------------------------------------------
    bar.js("() => bar.setAttribute('variant', 'metal')")
    assert bar.js("() => bar.shadowRoot.querySelector('.groove').style.clipPath") == "", "only this look cuts the bar up"
    assert bar.js("() => getComputedStyle(bar.shadowRoot.querySelector('.outline')).display") == "none", "or outlines its pieces"
    assert bar.js("() => [getComputedStyle(bar.shadowRoot.querySelector('.bed')).display, bar.shadowRoot.querySelector('.bed').style.clipPath]") == ["none", ""], "or lays a ground under them"
    bar.frames()
    assert bar.js("() => [haze.strength, haze.hasAttribute('idle')]") == [0, True], "or has a haze round it"
    assert bar.js("() => bar.shadowRoot.querySelectorAll('.segments > g').length") == 1, "or sets its chapters apart"
    assert bar.js("() => bar.shadowRoot.querySelector('.segments').getAttribute('viewBox')") == "0 0 3600 1"
    bar.js("() => bar.setAttribute('variant', 'youtube')")
    pieces_are(rest, rest, rest)
    page.emulate_media(reduced_motion="reduce")
    bar.js("() => { bar.removeAttribute('variant'); bar.recording = null; }")


def check_motion(page):
    """With motion allowed, zooming, panning and dragging still show at once and stop at the limits, as
    in Zanshin; only a bar that moves by itself, to bring the playhead into view, glides there."""
    bar = Bar(page)
    bar.js("() => bar.setAttribute('variant', 'metal')")
    bar.load()
    bar.js("c => { bar.chapters = c; bar.currentTime = 1800; }", CHAPTERS)
    drawn = lambda: bar.js("() => bar.shadowRoot.querySelector('.segments').getAttribute('viewBox')")
    def frames_of(action, wait=500):
        bar.js(FRAMES)
        action()
        page.wait_for_timeout(wait)
        return bar.js("() => frames")

    # --- the look: the speakers' own colours, a bridge where chapters meet, a cap for the playhead --
    fills = bar.js("() => [...bar.shadowRoot.querySelectorAll('.segments path')].map(p => p.getAttribute('fill'))")
    assert fills == list(COLORS.values()), fills
    lane = bar.box()
    cuts = bar.js("""() => [...bar.shadowRoot.querySelectorAll('.cut')].map(cut => {
        const r = cut.getBoundingClientRect(); return cut.hidden ? null : (r.left + r.right) / 2; })""")
    assert len(cuts) == 2, cuts                       # none for the chapter that starts the recording
    near(cuts[0], lane["left"] + lane["width"] * 1500 / DURATION, 0.01)
    near(cuts[1], lane["left"] + lane["width"] * 3300 / DURATION, 0.01)
    near(bar.playhead(), 50)

    # --- a zoom shows at once ------------------------------------------------------------------------
    bar.move_to(900)                                  # a quarter of the way across
    frames = frames_of(lambda: page.mouse.wheel(0, -100))
    near(bar.window()["start"], 0.075); near(bar.window()["end"], 0.775)
    assert frames == [[0, 3600], [270, 2520]], frames
    cuts = bar.js("() => [...bar.shadowRoot.querySelectorAll('.cut')].map(cut => cut.getBoundingClientRect().left + 1)")
    near(cuts[0], lane["left"] + lane["width"] * (1500 - 270) / 2520, 0.01)   # the bridges go with the recording

    # --- at its widest the bar stays put, and a drag stops at an end of the recording ----------------
    page.mouse.wheel(0, 100000)
    assert drawn() == "0 0 3600 1"
    frames = frames_of(lambda: page.mouse.wheel(0, 100))
    assert frames == [[0, 3600]] and bar.window() == {"start": 0, "end": 1}, frames
    page.mouse.wheel(0, -200)                         # 540 s .. 1980 s
    assert drawn() == "540 0 1440 1", drawn()
    y = bar.y()
    page.mouse.move(lane["left"] + 100, y)
    page.mouse.down()
    page.mouse.move(lane["left"] + 100 + lane["width"] * 0.5, y, steps=8)   # 720 s to the right: 180 s too far
    bar.frames()
    assert drawn() == "0 0 1440 1" and bar.window()["start"] == 0, drawn()
    frames = frames_of(page.mouse.up)
    assert frames == [[0, 1440]], frames

    # --- the bar glides only when it moves by itself: here to put the playhead a tenth of the way across
    page.wait_for_timeout(500)
    frames = frames_of(lambda: bar.js("() => bar.revealPlayhead()"))
    near(bar.window()["start"], (1800 - 144) / DURATION)
    assert frames[0] == [0, 1440] and frames[-1] == [1656, 1440], (frames[0], frames[-1])
    assert 8 <= len(frames) <= 30, f"about 0.3 s of frames, not a jump: {len(frames)}"
    starts = [start for start, _ in frames]
    assert starts == sorted(starts) and all(width == 1440 for _, width in frames)
    # What the user does meanwhile works on what is on screen, and ends the glide.
    bar.js("() => { bar.currentTime = 200; bar.revealPlayhead(); }")
    page.wait_for_timeout(120)
    page.mouse.wheel(0, 100000)
    assert drawn() == "0 0 3600 1" and bar.window() == {"start": 0, "end": 1}
    page.wait_for_timeout(400)
    assert drawn() == "0 0 3600 1"

    # --- a bar that comes back to where it was left, as Zanshin's does: the whole recording for half a
    # second, then 0.6 s of gliding there. It is on its way from the start, and nobody is told: they asked.
    bar.leave()
    bar.clear_events()
    left = {"start": 0.5, "end": 0.75}
    frames = frames_of(lambda: bar.js("view => bar.restoreZoom(view)", left), wait=400)
    assert bar.window() == left and frames == [[0, 3600]], (bar.window(), frames)
    page.wait_for_timeout(350)                        # 0.75 s in: under way
    start, width = map(float, drawn().split(" ")[::2])
    assert 0 < start < 1800 and 900 < width < 3600, drawn()
    page.wait_for_timeout(600)
    frames = bar.js("() => frames")
    assert drawn() == "1800 0 900 1" and 16 <= len(frames) <= 60, (drawn(), len(frames))
    starts, widths = [start for start, _ in frames], [width for _, width in frames]
    assert starts == sorted(starts) and widths == sorted(widths, reverse=True), "one glide, in and along"
    assert bar.events("zoom") == []
    # It stays there for two seconds, wherever the playhead is, and follows it again after that.
    bar.js("() => { bar.currentTime = 2690; }")      # nearly at the right edge
    page.wait_for_timeout(600)
    assert drawn() == "1800 0 900 1"
    page.wait_for_timeout(1700)
    bar.js("() => { bar.currentTime = 2690; }")
    page.wait_for_timeout(500)
    assert drawn() == "2600 0 900 1", drawn()
    assert bar.events("zoom") == [{"start": 2600 / DURATION, "end": 3500 / DURATION}], bar.events("zoom")
    # Moving the bar meanwhile calls it off: what the user does stays.
    bar.js("() => bar.resetZoom()")
    bar.move_to(900)
    bar.js("view => bar.restoreZoom(view)", left)
    page.wait_for_timeout(200)                        # while it still shows the whole recording
    page.mouse.wheel(0, -100)                         # 270 s .. 2790 s, from what is on screen
    page.wait_for_timeout(1300)
    assert drawn() == "270 0 2520 1", drawn()
    near(bar.events("zoom")[-1]["start"], 0.075); near(bar.events("zoom")[-1]["end"], 0.775)
    page.mouse.wheel(0, 100000)
    bar.js("() => { bar.currentTime = 1800; }")

    # --- with reduced motion the bar is where it was asked to be even then ---------------------------
    page.emulate_media(reduced_motion="reduce")
    bar.move_to(900)
    page.mouse.wheel(0, -100)
    bar.js("() => { bar.currentTime = 1000; bar.revealPlayhead(); }")
    assert drawn() == f"{1000 - 252} 0 2520 1", drawn()
    page.mouse.wheel(0, 100000)
    assert drawn() == "0 0 3600 1"
    bar.js("view => bar.restoreZoom(view)", left)
    assert drawn() == "1800 0 900 1" and bar.window() == left, drawn()
    page.mouse.wheel(0, 100000)
    page.emulate_media(reduced_motion="no-preference")

    # --- a glide on a bar with many chapters, in the YouTube look -----------------------------------
    # There every gap between chapters has width of its own, and one that goes out of sight at an end
    # of the bar hands it back to the recording. A glide that took the window's two ends evenly from
    # where they were to where they were going was pushed about by that, now left and now right as
    # gaps went at either end. It holds its still point instead, and nothing on the bar turns round
    # on the way: not near that point, nor to either side of it.
    bar.js("() => bar.setAttribute('variant', 'youtube')")
    bar.js("duration => { bar.chapters = Array.from({ length: 33 }, (_, i) => ({ title: `c${i}`, start: i * duration / 33 })); }", DURATION)
    target = {"start": 0.3152, "end": 0.5292}
    for share in (0.40, 0.37, 0.48):
        seen = bar.js("""async ([seconds, target]) => {
            bar.resetZoom(); bar.currentTime = seconds;
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
            const head = bar.shadowRoot.querySelector('.playhead'), width = bar.shadowRoot.querySelector('.lane').getBoundingClientRect().width, seen = [];
            bar.restoreZoom(target);
            for (const from = performance.now(); performance.now() - from < 1300;) {
                await new Promise(done => requestAnimationFrame(done));
                seen.push(parseFloat(head.style.left) / 100 * width);
            }
            return seen; }""", [share * DURATION, target])
        steps = [b - a for a, b in zip(seen, seen[1:]) if abs(b - a) > 1e-9]
        way = 1 if seen[-1] > seen[0] else -1
        assert len(steps) > 20, steps                                                            # it glided,
        assert sum(-way * step for step in steps if way * step < 0) < 0.5, (share, steps)        # next to none of it backwards,
        near(bar.window()["start"], target["start"], 1e-9); near(bar.window()["end"], target["end"], 1e-9)   # to where it was sent
    # The window that holds a place on the bar keeps to the recording: at its very start, where the place
    # asked for cannot be had, the first step of a zoom already has the anchor as near to it as can be.
    bar.js("() => { bar.resetZoom(); bar.currentTime = 0.4 * 3600; }")
    bar.frames()
    bar.js("() => bar.restoreZoom({ start: 0.3152, end: 0.5292 })")
    page.wait_for_timeout(540)                                    # just under way
    early = bar.js("() => bar.shadowRoot.querySelector('.segments').getAttribute('viewBox').split(' ').map(Number)")
    assert 0 < early[0] < 60 and early[2] < 3600 / (1 - 4 * 32 / lane["width"]), early   # already off the start of the recording, a little
    page.wait_for_timeout(900)
    bar.js("() => { bar.resetZoom(); bar.chapters = []; }")
    bar.js("() => bar.removeAttribute('variant')")


def check_page_script(page):
    """The built page script on the stand-in watch page, under Trusted Types: the button identifies the
    speakers, the bar takes the progress bar's place, the panel steers playback, and all of it comes back."""
    js = page.evaluate
    button = page.locator(".ytp-right-controls > .zanshin-button[data-state]")
    onward = page.locator(".ytp-right-controls > .zanshin-next")
    panel = page.locator("zanshin-speakers-panel")
    shown = "() => document.querySelector('.ytp-progress-bar-container').classList.contains('zanshin-on')"
    opacity = "selector => getComputedStyle(document.querySelector(selector)).opacity"
    def calls(method):
        page.wait_for_timeout(50)                    # messages to the extension arrive a turn later
        return [call[1:] for call in js("() => calls") if call[0] == method]
    HINT = "Right-click for the speakers panel"      # the second line of the button's label
    SHARES, TIME = ["63.1%", "17.5%", "16.9%"], "[37:50]"
    undrawn = """() => [...bar.shadowRoot.querySelectorAll('.segments path')]
        .filter(path => path.style.display === 'none').map(path => path.getAttribute('fill'))"""
    def settle():
        page.wait_for_timeout(350)                   # the bar and the progress bar cross-fade in 0.25 s

    # --- before: a button among the controls, and the player as it was -----
    button.wait_for()
    assert button.get_attribute("data-state") == "idle" and button.get_attribute("aria-label") == "Identify speakers"
    assert js("() => [...document.querySelector('.ytp-right-controls').children].map(child => child.className.split(' ').pop())") == \
        ["zanshin-next", "zanshin-button", "ytp-settings-button"]
    assert not onward.is_visible(), "no next-speaker button before the speakers are known"
    assert not js(shown) and js(opacity, ".ytp-progress-bar") == "1"
    assert panel.count() == 0
    # The label is made like the player's own tooltips, and sits where they do: 11 px above the control bar.
    button.hover()
    page.wait_for_timeout(300)
    bubble = """() => { const tip = document.querySelector('.zanshin-bubble'), style = getComputedStyle(tip), box = tip.getBoundingClientRect();
        const chrome = document.querySelector('.ytp-chrome-bottom').getBoundingClientRect(), on = document.querySelector('.zanshin-button:hover').getBoundingClientRect();
        return { text: tip.textContent, shown: style.opacity === '1' && style.visibility === 'visible', above: chrome.top - box.bottom,
                 off: (box.left + box.right) / 2 - (on.left + on.right) / 2, padding: style.padding, radius: style.borderRadius,
                 colour: style.color, background: style.backgroundColor, weight: style.fontWeight, line: style.lineHeight, shadow: style.textShadow }; }"""
    tip = js(bubble)
    # Centred on its button, but for staying inside the control bar (this one is near its end).
    assert tip["text"] == "Identify speakers" and tip["shown"] and tip["above"] == 11 and abs(tip["off"]) < 2, tip
    assert [tip["padding"], tip["radius"], tip["colour"], tip["background"], tip["weight"], tip["line"], tip["shadow"]] == \
        ["5px 9px", "8px", "rgb(238, 238, 238)", "rgba(0, 0, 0, 0.3)", "500", "15px", "rgb(0, 0, 0) 0px 0px 2px"], tip
    # The pointer on the button keeps the player's controls up; elsewhere the player hides them as ever.
    page.wait_for_timeout(1200)
    assert js("() => wakes") >= 1, "the controls stay while the pointer is on the button"
    page.mouse.move(300, 200)
    page.wait_for_timeout(100)
    js("() => { wakes = 0; }")
    page.wait_for_timeout(1300)
    assert js("() => wakes") == 0, "the player hides its controls as ever while nothing is going on"
    button.hover()

    # --- identifying -------------------------------------------------------
    button.click()
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]').dataset.state === 'working' && window.finish")
    label = button.get_attribute("aria-label")
    assert "48%" in label and "Listening · 30:00 of 1:00:00" in label, label   # 2% + 93% of a half, rounded down
    # The pointer anywhere on the player keeps its controls up while it works, so the progress can be watched.
    page.mouse.move(300, 200)
    js("() => { wakes = 0; }")
    page.wait_for_timeout(1300)
    assert js("() => wakes") >= 1, js("() => wakes")   # once a second
    page.mouse.move(1200, 600)
    page.wait_for_timeout(100)
    woken = js("() => wakes")
    page.wait_for_timeout(1300)
    assert js("() => wakes") == woken, "but not with the pointer elsewhere"
    js("() => finish()")
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]').dataset.state === 'ready'")
    assert button.get_attribute("data-status").startswith("Complete · visionOS format 251")
    assert button.get_attribute("aria-pressed") == "true" and button.get_attribute("aria-label") == f"Hide speakers. {HINT}"

    # --- the bar in the progress bar's place -------------------------------
    settle()
    state = js("""() => {
        const box = element => { const r = element.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
        const bar = document.querySelector('.ytp-progress-bar-container > zanshin-segments-bar');
        window.bar = bar;
        return { fills: [...bar.shadowRoot.querySelectorAll('.segments path')].map(p => p.getAttribute('fill')),
                 bar: box(bar), progress: box(document.querySelector('.ytp-progress-bar-container')),
                 variant: bar.getAttribute('variant') };
    }""")
    assert js(shown) and js(opacity, ".ytp-progress-bar") == "0" and js(opacity, "zanshin-segments-bar") == "1"
    assert state["fills"] == list(COLORS.values()) and state["variant"] == "youtube", state
    # Where the progress bar was: a little taller, and two pixels above its bottom edge.
    assert state["progress"][3] - state["progress"][1] == 6 and state["bar"][3] - state["bar"][1] == 8, state
    assert [state["bar"][0], state["bar"][2], state["bar"][3]] == [state["progress"][0], state["progress"][2], state["progress"][3] - 2]
    # The controls' tooltips go up with it: by the 4 px its top is above the player's own bar's.
    raise_of = "() => getComputedStyle(document.querySelector('#movie_player')).getPropertyValue('--zanshin-raise').trim()"
    assert js(raise_of) == "4px"
    button.hover()
    page.wait_for_timeout(300)
    tip = js(bubble)
    assert tip["text"] == "Hide speakers" + HINT and tip["above"] == 15, tip
    lines = js("() => [...document.querySelector('.zanshin-bubble').children].map(part => [part.textContent, getComputedStyle(part).display])")
    assert lines == [["Hide speakers", "inline"], [HINT, "block"]], lines
    onward.hover()
    page.wait_for_timeout(300)
    tip = js(bubble)
    assert tip["text"] == "Next speaker" and tip["shown"] and tip["above"] == 15 and abs(tip["off"]) < 0.01, tip
    # The pointer on this button keeps the controls up as well; off it, with nothing going on, not.
    js("() => { wakes = 0; }")
    page.wait_for_timeout(1300)
    assert js("() => wakes") >= 1, "the controls stay while the pointer is on the next-speaker button"
    page.mouse.move(300, 200)
    page.wait_for_timeout(100)
    js("() => { wakes = 0; }")
    page.wait_for_timeout(1300)
    assert js("() => wakes") == 0, "and go as ever once it has left"
    assert not js(bubble.replace(".zanshin-button:hover", ".zanshin-button"))["shown"]

    bar = Bar(page)
    # The player's own look: one thin bar from end to end (this video has no chapters), round at both ends.
    lane = bar.box()
    assert [lane["left"], lane["left"] + lane["width"]] == [state["bar"][0], state["bar"][2]], lane
    def thickness():
        page.wait_for_timeout(250)                   # the bar grows and shrinks in a fraction of a second
        (piece,) = js(PIECES)
        near(piece["left"], 0, 0.011); near(piece["right"], lane["width"], 0.011); assert piece["round"] == 2, piece
        return piece["height"]
    bar.leave()
    assert thickness() == 6 and not js("() => bar.hasAttribute('engaged')")
    bar.move_to(1800)
    near(thickness(), 12, 0.011); assert js("() => bar.hasAttribute('engaged')")   # as thick as a chapter under the pointer
    page.mouse.move(bar.x_of(1800), state["bar"][1] - 8)
    bar.frames()
    near(thickness(), 12, 0.011)                     # a little above the bar still counts
    page.mouse.move(bar.x_of(1800), state["bar"][1] - 30)
    bar.frames()
    assert thickness() == 6
    bar.click(2700)
    assert js("() => seeks") == [2400], "a click seeks YouTube's player to the start of the segment"
    bar.frames()
    near(bar.playhead(), 2400 / DURATION * 100, 1e-3)   # and the playhead follows the video
    bar.leave()

    # --- the next-speaker button: on a turn with a click, back one with a right-click, as in Zanshin --
    assert onward.is_visible() and onward.get_attribute("aria-label") == "Next speaker"
    js("() => { seeks.length = 0; }")
    onward.click()                                   # from B at 40:00
    onward.click()
    assert js("() => seeks") == [3000], "on to C, who has the last turn"
    js("() => { seeks.length = 0; video.currentTime = 1250; }")
    onward.click()                                   # from a silence
    onward.click(button="right")                     # at the very start of A's turn: back to the turn before
    js("() => { video.currentTime = 1310; }")
    onward.click(button="right")                     # 10 s into it: back to its start
    assert js("() => seeks") == [1300, 1200, 1300], js("() => seeks")
    page.mouse.move(300, 200)

    # --- the haze round the bar: outside the controls, right under them, and in and out with them -----
    round_bar = """() => { const haze = document.querySelector('zanshin-bar-haze'), own = haze.getBoundingClientRect(), box = bar.getBoundingClientRect();
        return { parent: haze.parentElement.id, next: haze.nextElementSibling.className, stack: getComputedStyle(haze).zIndex, strength: haze.strength,
                 above: box.top + box.height / 2 - own.top, sides: [box.left - own.left, own.right - box.right] }; }"""
    assert js(round_bar) == {"parent": "movie_player", "next": "ytp-chrome-bottom", "stack": "59", "strength": 1, "above": 22, "sides": [12, 12]}, js(round_bar)
    js("() => document.querySelector('#movie_player').classList.add('ytp-autohide')")
    page.wait_for_timeout(300)
    assert js("() => [document.querySelector('zanshin-bar-haze').strength, getComputedStyle(document.querySelector('zanshin-bar-haze')).display]") == [0, "none"]
    js("() => document.querySelector('#movie_player').classList.remove('ytp-autohide')")
    page.wait_for_timeout(90)
    hazed, faded = js("() => [document.querySelector('zanshin-bar-haze').strength, Number(getComputedStyle(document.querySelector('.ytp-chrome-bottom')).opacity)]")
    assert 0.1 < hazed < 1 and abs(hazed - faded) < 0.15, (hazed, faded)   # coming in with the controls, not after them
    page.wait_for_timeout(400)
    assert js(round_bar)["strength"] == 1

    # --- an ad gets the player's own progress bar back ---------------------
    js("() => document.querySelector('#movie_player').classList.add('ad-showing')")
    bar.frames(); settle()
    assert not js(shown) and js(opacity, ".ytp-progress-bar") == "1" and js("() => bar.hidden")
    js("() => document.querySelector('#movie_player').classList.remove('ad-showing')")
    bar.frames(); settle()
    assert js(shown) and not js("() => bar.hidden")

    # --- the speakers panel: the Zanshin app's own, on the player above the button -------------------
    opened = "() => document.querySelector('zanshin-speakers-panel').open"
    seen = """() => { const panel = document.querySelector('zanshin-speakers-panel'), style = getComputedStyle(panel);
        return style.opacity === '1' && style.visibility === 'visible' && style.pointerEvents !== 'none'; }"""
    menu = lambda name: (panel.locator(".header").click(button="right"), panel.get_by_role("menuitem", name=name).click())
    assert not js(opened), "a fresh result shows on the bar; the panel waits for a right-click on the button"
    button.click(button="right")
    settle()
    assert js(opened) and js(seen) and js(shown)
    assert js("() => document.querySelector('zanshin-speakers-panel').parentElement.id") == "movie_player"
    place = js("""() => { const box = e => e.getBoundingClientRect(), panel = box(document.querySelector('zanshin-speakers-panel'));
        const at = box(document.querySelector('.zanshin-button[data-state]')), chrome = box(document.querySelector('.ytp-chrome-bottom'));
        const player = box(document.querySelector('#movie_player'));
        return { above: chrome.top - panel.bottom, off: (panel.left + panel.right) / 2 - (at.left + at.right) / 2,
                 right: player.right - panel.right, left: panel.left - player.left, width: panel.width, height: panel.height }; }""")
    # 24 px above the control bar, and the bar's 4 px: clear of the segments bar. Centred on the
    # button or as near to that as the player's side allows.
    assert place["above"] == 28 and (abs(place["off"]) <= 0.5 or abs(place["right"] - 12) <= 0.5), place
    button.hover()
    page.wait_for_timeout(300)
    assert not js(bubble)["shown"], "the panel is where the label would be"
    # Once the player has put its controls away the panel is closed, and stays so when they are back.
    js("() => document.querySelector('#movie_player').classList.add('ytp-autohide')")
    bar.frames(); settle()
    assert not js(seen) and not js(opened) and js(shown), "the bar stays"
    js("() => document.querySelector('#movie_player').classList.remove('ytp-autohide')")
    bar.frames(); settle()
    assert not js(opened), "it takes another right-click"
    button.click(button="right")
    settle()
    assert js(opened) and js(seen)
    # It gives way to the bar's preview while that would lie under it, open all the while, and is back
    # when the preview has moved on or gone.
    yields = """() => { const panel = document.querySelector('zanshin-speakers-panel'), own = panel.getBoundingClientRect(), tip = bar.previewBox;
        return { yielding: panel.hasAttribute('yielding'), opacity: getComputedStyle(panel).opacity, open: panel.open,
                 over: Boolean(tip) && tip.right > own.left && tip.left < own.right && tip.bottom > own.top && tip.top < own.bottom }; }"""
    bar.move_to(3400)
    bar.frames(); settle()
    assert js(yields) == {"yielding": True, "opacity": "0", "open": True, "over": True}, js(yields)
    bar.move_to(300)
    bar.frames(); settle()
    assert js(yields) == {"yielding": False, "opacity": "1", "open": True, "over": False}, js(yields)
    bar.move_to(3400)
    bar.frames(); settle()
    assert js(yields)["yielding"]
    bar.leave()
    bar.frames(); settle()
    assert js(yields) == {"yielding": False, "opacity": "1", "open": True, "over": False}, js(yields)
    # And it gives way to an ad.
    js("() => document.querySelector('#movie_player').classList.add('ad-showing')")
    bar.frames(); settle()
    assert not js(seen)
    js("() => document.querySelector('#movie_player').classList.remove('ad-showing')")
    bar.frames(); settle()
    assert js(seen)
    # As the app's SpeakersPanel.svelte in its Panel.svelte: a header, one entry per speaker (checkbox,
    # colour, share, and the room for a speed), longest first, and three buttons under them.
    rows = panel.locator(".speaker")
    made = js("""() => { const root = document.querySelector('zanshin-speakers-panel').shadowRoot, style = selector => getComputedStyle(root.querySelector(selector));
        const box = selector => root.querySelector(selector).getBoundingClientRect();
        return { header: [root.querySelector('.header').textContent, box('.header').height, style('.header').padding, style('.header').fontSize],
                 container: [style('.panel-container').backgroundColor, style('.panel-container').borderRadius, style('.panel-container').borderTopColor],
                 inner: [style('.inner').padding, style('.inner').maxHeight], top: [style('.toplevel-container').gap, style('.toplevel-container').paddingBottom],
                 grid: [style('.speakers-container').display, style('.speakers-container').gridAutoFlow, style('.speakers-container').gap,
                        root.querySelector('.speakers-container').style.gridTemplateColumns, root.querySelector('.speakers-container').style.gridTemplateRows],
                 entry: [...root.querySelector('.speaker').children].map(e => e.className), within: [...root.querySelector('.speaker-inner').children].map(e => e.localName + '.' + e.classList[0]),
                 square: [box('.speaker-color-square').width, box('.speaker-color-square').height, style('.speaker-color-square').marginLeft],
                 share: [style('.speaker-percentage').color, style('.speaker-percentage').fontSize, style('.speaker-percentage').marginRight],
                 speed: [box('.speed-dropdown').width, box('.speed-dropdown').height, style('.speed-dropdown').visibility],
                 buttons: [...root.querySelectorAll('.buttons-container button')].map(b => b.textContent), compact: root.querySelector('.buttons-container').className,
                 right: [...root.querySelector('.header-right').children].map(e => e.className + (e.hidden ? ' (hidden)' : '')),
                 font: style('.cs-btn').fontFamily, extras: root.querySelectorAll('.close, .note, .more, .speaker-name, .cs-progress-bar').length }; }""")
    assert made["header"] == ["残心 / Zanshin", 25, "4px 4px 4px 7px", "16px"], made   # the app's name where the app says "Speakers"
    # 残心 is from a system font: it sits in the middle of the header all the same, not against its top.
    import base64
    shot = "data:image/png;base64," + base64.b64encode(page.screenshot()).decode()
    gaps = js("""async shot => {
        const root = document.querySelector('zanshin-speakers-panel').shadowRoot, box = selector => root.querySelector(selector).getBoundingClientRect();
        const header = box('.header'), kanji = box('.nav-brand [lang=ja]');
        const image = await createImageBitmap(await (await fetch(shot)).blob());
        const canvas = new OffscreenCanvas(image.width, image.height), context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const scale = devicePixelRatio, width = Math.round(kanji.width * scale), height = Math.round(header.height * scale);
        const data = context.getImageData(Math.round(kanji.left * scale), Math.round(header.top * scale), width, height).data;
        const lit = [];
        for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (data[4 * (y * width + x)] > 150) { lit.push(y); break; }
        return [lit[0] / scale, (height - 1 - lit[lit.length - 1]) / scale];
    }""", shot)
    assert abs(gaps[0] - gaps[1]) <= 1, f"above and below 残心 in the header: {gaps}"
    assert made["container"] == ["rgb(74, 89, 66)", "0px", "rgb(140, 146, 132)"], made    # cs16.css itself
    assert made["inner"] == ["6px 10px", "220px"] and made["top"] == ["10px", "5px"], made
    assert made["grid"] == ["grid", "column", "2px 4px", "repeat(1, 1fr)", "repeat(3, auto)"], made
    assert made["entry"] == ["cs-checkbox", "speaker-inner"] and made["within"] == ["svg.speaker-color-square", "p.speaker-percentage", "select.cs-select"], made
    assert made["square"] == [20, 20, "-1px"] and made["share"] == ["rgb(160, 170, 149)", "13.6px", "-5px"], made
    assert made["speed"] == [70, 25, "hidden"], "one column keeps the room for the speeds"
    assert made["buttons"] == ["Change Colors", "Speeds", "Skip Silences"] and made["compact"] == "buttons-container compact", made
    assert "ArialPixel" in made["font"] and made["extras"] == 0, made
    # At the right of the header, a gear: what the extension can do with a result.
    assert made["right"] == ["auto-skip-btn (hidden)", "gear-btn"], made
    gear = panel.get_by_role("button", name="Options")
    gear.click()
    assert panel.get_by_role("menuitem").all_text_contents() == ["Re-process", "Delete"] and gear.get_attribute("aria-expanded") == "true"
    gear.click()
    assert panel.get_by_role("menuitem").count() == 0 and gear.get_attribute("aria-expanded") == "false", "the gear closes its menu too"
    assert js("() => document.fonts.check('16px ArialPixel')"), "cs16's font is registered with the document"
    shares = rows.locator(".speaker-percentage").all_text_contents()
    assert shares == SHARES, shares
    rows.nth(0).locator(".speaker-percentage").click()
    assert rows.nth(0).locator(".speaker-percentage").text_content() == TIME, rows.nth(0).locator(".speaker-percentage").text_content()
    rows.nth(0).locator(".speaker-percentage").click()
    skip_unchecked = panel.get_by_role("button", name="Auto-skip unchecked speakers")
    assert not skip_unchecked.is_visible()

    # --- the other look: the menu swaps the player's own bar for a metal rail, and remembers ----------
    menu("Use the metal bar")
    assert js("() => bar.getAttribute('variant')") == "metal" and js("() => bar.shadowRoot.querySelector('.groove').style.clipPath") == ""
    assert calls("savePrefs")[-1] == [{"look": "metal"}]
    assert js(raise_of) == "13px", "the rail is taller still"
    panel.locator(".header").click(button="right")
    assert panel.get_by_role("menuitem", name="Use the YouTube bar").is_visible()
    page.keyboard.press("Escape")
    assert not panel.get_by_role("menuitem", name="Use the YouTube bar").is_visible() and js(opened), "Escape closes the menu first"
    # A metal rail with the recording in a groove, inset from the rail's ends.
    look = js("""() => { const root = bar.shadowRoot, box = e => e.getBoundingClientRect();
        const rail = box(root.querySelector('.rail')), lane = box(root.querySelector('.lane')), host = box(bar);
        return { rail: [rail.left, rail.right], lane: [lane.left, lane.right], screws: root.querySelectorAll('.screw').length,
                 metal: getComputedStyle(root.querySelector('.rail')).backgroundImage.includes('linear-gradient'),
                 host: [host.top, host.bottom] }; }""")
    assert look["rail"] == [state["bar"][0], state["bar"][2]] and look["screws"] == 2 and look["metal"], look
    assert look["lane"] == [state["bar"][0] + 16, state["bar"][2] - 16], look
    assert look["host"][1] - look["host"][0] == 17, "the rail keeps its thickness"
    near(look["host"][1], state["progress"][3] - 1, 0.01)
    # Slim until the pointer comes near: the groove is 11 px at rest, 15 px on the bar and in the slack around it.
    def heights():
        page.wait_for_timeout(200)                   # the rail grows and shrinks in 0.12 s
        return js("""() => ['.lane', '.rail'].map(part => bar.shadowRoot.querySelector(part).getBoundingClientRect().height)""")
    bar.leave()
    assert heights() == [11, 17] and not js("() => bar.hasAttribute('engaged')")
    bar.move_to(1800)
    assert heights() == [15, 21] and js("() => bar.hasAttribute('engaged')")
    page.mouse.move(bar.x_of(1800), look["host"][0] - 4)
    bar.frames()
    assert heights() == [15, 21], "a little above the rail still counts"
    page.mouse.move(bar.x_of(1800), look["host"][0] - 30)
    bar.frames()
    assert heights() == [11, 17]

    # Unchecking a speaker takes them off the bar, and playback jumps over them: if they are the
    # speaker of the moment it moves on at once, paused as it is.
    js("() => { playing = false; seeks.length = 0; video.currentTime = 2500; }")
    bar.frames()
    rows.nth(1).locator(".cs-checkbox__label").click()
    assert js("() => seeks") == [3000], js("() => seeks")
    assert not rows.nth(1).locator("input").is_checked()
    assert skip_unchecked.is_visible() and skip_unchecked.get_attribute("aria-pressed") == "true"
    assert js(undrawn) == [COLORS["B"]]
    page.wait_for_timeout(1600)                      # the same jump is not asked for twice in a row
    js("() => { seeks.length = 0; video.currentTime = 2500; playing = true; }")
    bar.frames()
    assert js("() => seeks") == [3000], "from an unchecked speaker to the next one worth hearing"
    page.wait_for_timeout(500)                       # choices are saved a moment after they are made
    assert calls("saveState")[-1][1]["hidden"] == ["B"], calls("saveState")
    # A seek into an unchecked speaker's turn lands at once where playback would have gone, paused or not.
    js("() => { playing = false; seeks.length = 0; }")
    bar.click(2700, button="right")
    bar.click(605, button="right")
    bar.click(900, button="right")
    assert js("() => seeks") == [3000, 630, 900], js("() => seeks")
    # The next-speaker button passes over them too.
    js("() => { seeks.length = 0; video.currentTime = 300; }")
    onward.click()
    js("() => { video.currentTime = 2000; }")
    onward.click()
    assert js("() => seeks") == [630, 3000], js("() => seeks")
    page.mouse.move(300, 200)
    js("() => { playing = true; }")

    # A row jumps to that speaker's next turn; from their last, round to their first.
    js("() => { seeks.length = 0; }")
    rows.nth(2).locator(".speaker-color-square").click()
    assert js("() => seeks") == [1200]

    # A speed per speaker, and the player's own speed back afterwards.
    js("() => { rate = 1.25; }")
    panel.get_by_role("button", name="Speeds").click()
    assert rows.nth(2).locator(".speed-dropdown").is_visible()
    rows.nth(2).locator(".speed-dropdown").select_option("2")
    bar.frames()
    assert js("() => rate") == 2, "C is speaking at 20:00"
    js("() => { video.currentTime = 300; }")
    bar.frames()
    assert js("() => rate") == 1, "A has no speed of their own"
    panel.get_by_role("button", name="Speeds").click()
    assert js("() => rate") == 1.25
    panel.get_by_role("button", name="Speeds").click()   # and on again, for what follows
    js("() => { video.currentTime = 1205; }")
    bar.frames()
    assert js("() => rate") == 2

    # --- the button hides the bar, for the player's own, and brings it back ---
    button.click()
    settle()
    assert not js(opened), "and the panel goes with it"
    assert not js(shown) and js("() => bar.hidden") and js(opacity, ".ytp-progress-bar") == "1", "the player's own bar is back"
    assert button.get_attribute("aria-pressed") == "false" and button.get_attribute("aria-label") == f"Show speakers. {HINT}"
    assert js(raise_of) == "", "and its tooltips are where they were"
    page.keyboard.press("w")
    assert js("() => bar.zoomWindow") == {"start": 0, "end": 1}, "a bar that is not shown takes no keys"
    # What the panel set up holds with the bar hidden: unchecked speakers are skipped, each speaker has
    # their speed, a seek lands past what is skipped, and the next-speaker button passes it over.
    assert js("() => rate") == 2, "C is still speaking, at their speed"
    js("() => { seeks.length = 0; video.currentTime = 605; }")
    bar.frames(); bar.frames()
    assert js("() => seeks") == [630] and js("() => rate") == 1, "B is skipped, and A has no speed of their own"
    js("() => { playing = false; seeks.length = 0; video.currentTime = 2000; }")
    onward.click()
    assert js("() => seeks") == [3000], "on past B, who is unchecked"
    button.click()
    settle()
    assert not js(opened) and js(shown) and not js("() => bar.hidden") and js(opacity, ".ytp-progress-bar") == "0"
    assert button.get_attribute("aria-pressed") == "true" and button.get_attribute("aria-label") == f"Hide speakers. {HINT}"
    assert js(undrawn) == [COLORS["B"]], "and the bar is as it was left"
    button.click(button="right")
    assert js(opened)
    panel.get_by_role("button", name="Speeds").click()
    assert js("() => rate") == 1.25
    # A right-click closes the panel again and leaves the bar, and so does Escape; a click then takes
    # the bar away too, and from there a right-click brings both.
    button.click(button="right")
    assert not js(opened) and js(shown) and button.get_attribute("aria-pressed") == "true"
    button.click(button="right")
    assert js(opened)
    page.keyboard.press("Escape")
    assert not js(opened) and js(shown)
    button.click()
    assert not js(opened) and not js(shown)
    button.click(button="right")
    assert js(opened) and js(shown)
    panel.get_by_role("button", name="Speeds").click()   # on again, to be found on coming back

    # --- the part of the recording the bar shows is kept with the video; a bar that comes up again shows
    # the whole recording and then glides back to it, as Zanshin's does ---
    view_box = "() => bar.shadowRoot.querySelector('.segments').getAttribute('viewBox')"
    button.click(button="right")                     # the panel out of the way
    bar.move_to(1800)
    page.mouse.wheel(0, -200)                        # 1080 s .. 2520 s
    kept = js("() => bar.zoomWindow")
    near(kept["start"], 0.3); near(kept["end"], 0.7)
    page.wait_for_timeout(500)                       # kept a moment after, as the other choices are
    assert calls("saveState")[-1][1]["zoom"] == kept, calls("saveState")[-1]
    page.mouse.move(300, 200)
    button.click()
    settle()
    button.click()
    assert js("() => bar.zoomWindow") == kept and js(view_box) == "0 0 3600 1", js(view_box)
    page.wait_for_timeout(1300)
    assert js(view_box) == "1080 0 1440 1", js(view_box)
    button.click()

    page.wait_for_timeout(500)

    # --- leaving and coming back -------------------------------------------
    go = """path => { history.pushState(null, '', path); document.dispatchEvent(new Event('yt-navigate-finish')); }"""
    js(go, "/watch?v=another0001")
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]').dataset.state === 'idle'")
    assert not js(shown) and panel.count() == 0 and button.get_attribute("data-video") == "another0001"
    js("() => { playing = false; seeks.length = 0; rate = 1.25; video.currentTime = 2500; }")   # paused in B's turn
    js(go, f"/watch?v={VIDEO_ID}")
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]').dataset.state === 'ready'")
    assert js("() => requests") == 1, "a video that was done is not done again"
    # It comes back with the bar hidden, however it was left, and with what was set up for it in force
    # from the start: B, unchecked before, is skipped at once, and C has their speed.
    settle()
    assert not js(shown) and not js(opened) and js(opacity, ".ytp-progress-bar") == "1"
    assert button.get_attribute("aria-pressed") == "false" and onward.is_visible()
    assert js("() => seeks") == [3000], js("() => seeks")
    js("() => { seeks.length = 0; video.currentTime = 605; playing = true; }")
    bar.frames(); bar.frames()
    assert js("() => seeks") == [630]
    js("() => { video.currentTime = 1205; }")
    bar.frames()
    assert js("() => rate") == 2
    js("() => { playing = false; seeks.length = 0; video.currentTime = 2000; }")
    onward.click()
    assert js("() => seeks") == [3000], "and the next-speaker button passes B over"
    button.click(button="right")
    assert js(shown) and js(opened) and js(undrawn) == [COLORS["B"]], "shown, the bar is as it was left"
    # It goes back to the part of the recording it was left showing, though the playhead is elsewhere.
    assert js("() => bar.zoomWindow") == kept and js(view_box) == "0 0 3600 1", js(view_box)
    page.wait_for_timeout(1300)
    assert js(view_box) == "1080 0 1440 1", js(view_box)
    panel.get_by_role("button", name="Speeds").click()
    assert js("() => rate") == 1.25, "the player's own speed back"
    panel.get_by_role("button", name="Speeds").click()
    assert rows.nth(2).locator(".speed-dropdown").input_value() == "2"
    assert js("() => bar.getAttribute('variant')") == "metal", "and so does the bar's look"
    menu("Use the YouTube bar")
    assert js("() => bar.getAttribute('variant')") == "youtube" and calls("savePrefs")[-1][0]["look"] == "youtube"
    assert js("() => { const r = bar.getBoundingClientRect(); return r.bottom - r.top; }") == 8
    js(go, "/")
    assert button.count() == 0 and onward.count() == 0 and panel.count() == 0 and not js(shown), "nothing is left on other pages"
    js(go, f"/watch?v={VIDEO_ID}")
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]')?.dataset.state === 'ready'")
    button.click(button="right")

    # --- processing again: the panel makes way for the button's progress, and the new result shows ---
    gear.click()
    panel.get_by_role("menuitem", name="Re-process").click()
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]').dataset.state === 'working' && requests === 2")
    assert not js(opened)
    js("() => finish()")
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]').dataset.state === 'ready'")
    assert js(shown) and not js(opened)
    button.click(button="right")

    # --- removing ------------------------------------------------------------
    gear.click()
    panel.get_by_role("menuitem", name="Delete").click()
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]').dataset.state === 'idle'")
    assert calls("remove") == [[VIDEO_ID]] and not js(shown) and not onward.is_visible()
    assert not js("() => document.querySelector('zanshin-speakers-panel').open")
    assert js("() => stored.has('video:' + new URL(location.href).searchParams.get('v'))") is False

    # --- chapters, on to another video from this one --------------------------
    # YouTube hands the new page's data to the navigation's event, while its page still holds the data of
    # the video before for a moment. The chapters and their titles are the new video's all the same.
    def page_data(video, chapters):
        return {"currentVideoEndpoint": {"watchEndpoint": {"videoId": video}},
                "playerOverlays": {"playerOverlayRenderer": {"decoratedPlayerBarRenderer": {"decoratedPlayerBarRenderer": {
                    "playerBar": {"multiMarkersPlayerBarRenderer": {"markersMap": [{"key": "DESCRIPTION_CHAPTERS", "value": {
                        "chapters": [{"chapterRenderer": {"title": {"simpleText": chapter["title"]},
                                                          "timeRangeStartMillis": chapter["start"] * 1000}}
                                     for chapter in chapters]}}]}}}}}}}
    onward_id = "chapters0001"
    js("""([result, before, after]) => {
        stored.set('video:' + result.videoId, result);
        document.querySelector('ytd-watch-flexy').data = before;
        history.pushState(null, '', '/watch?v=' + result.videoId);
        document.dispatchEvent(new CustomEvent('yt-navigate-finish', { detail: { response: { response: after } } }));
        document.dispatchEvent(new Event('yt-page-data-updated'));
    }""", [{**RESULT, "videoId": onward_id},
           page_data(VIDEO_ID, [{"title": "Before", "start": 0}, {"title": "Still before", "start": 900}]),
           page_data(onward_id, CHAPTERS)])
    page.wait_for_function("() => document.querySelector('.zanshin-button[data-state]').dataset.state === 'ready'")
    button.click()
    settle()
    bar.move_to(1800)
    assert bar.tooltip()["label"] == "Middle", bar.tooltip()
    bar.leave()


def main():
    parser = argparse.ArgumentParser(description="Check the segments bar in headless Chromium.")
    parser.add_argument("--screenshot", type=Path, help="Save a picture of the bar with its tooltip")
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel="chromium", headless=True)
            # Scale 1: Chromium reports wheel deltas in device pixels.
            # The exact checks of where things land run with reduced motion; what moves has its own.
            page = browser.new_page(viewport={"width": 1280, "height": 400}, device_scale_factor=1,
                                    reduced_motion="reduce")
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
            origin = f"http://127.0.0.1:{server.server_port}"
            page.goto(f"{origin}/tests/bar-harness.html")
            page.wait_for_function("() => window.bar")
            check(page)
            check_youtube_look(page)
            page.emulate_media(reduced_motion="no-preference")
            check_motion(page)
            if not (ROOT / "dist" / "content-main.js").exists():
                raise SystemExit("dist/ is missing; run `pnpm build` first.")
            page.set_viewport_size({"width": 1280, "height": 620})
            page.goto(f"{origin}/watch?v={VIDEO_ID}")
            check_page_script(page)
            if args.screenshot:
                sharp = browser.new_page(viewport={"width": 1280, "height": 200}, device_scale_factor=2)
                sharp.goto(f"{origin}/tests/bar-harness.html")
                sharp.wait_for_function("() => window.bar")
                picture(sharp, args.screenshot)
            browser.close()
            if errors:
                raise AssertionError("Page errors: " + " | ".join(errors))
    finally:
        server.shutdown()
    print("Segments bar: drawing, seeking, wheel, drag, keyboard, hover, speakers and following all behave,")
    print("the player's own look is thin, in pieces at chapters and taller under the pointer,")
    print("zooming, panning and dragging show at once and only the bar's own moves glide,")
    print("and the built page script identifies, shows the bar and the app's panel, steers playback, goes on to the")
    print("next speaker, keeps what was set up with the bar hidden and from the moment a page opens, glides back")
    print("to the part of the recording the bar was left showing, removes and")
    print("has the chapters of a video come to from another,")
    print("on a stand-in player under Trusted Types.")


if __name__ == "__main__":
    main()
